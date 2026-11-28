import { XMLParser, XMLValidator } from "fast-xml-parser";
import { getDocumentProxy } from "unpdf";
import { ApiError } from "../api-error";
import type { MaterialType } from "../validation";
import { archiveLimitBytes, decodeText, extractArchive, validatePageCount } from "./validate-file";

export interface ParsedSection {
  text: string;
  pageOrSlide: number | null;
  sectionHeading: string | null;
}

export interface ParsedDocument {
  sections: ParsedSection[];
  pageCount: number | null;
  warnings: string[];
  status: "ready" | "needs_ocr_warning";
}

type XmlNode = { [name: string]: XmlNode[] | string | Record<string, string> | undefined };
const xml = new XMLParser({
  preserveOrder: true,
  ignoreAttributes: false,
  parseTagValue: false,
  trimValues: false,
});

function parseXml(bytes: Uint8Array): XmlNode[] {
  const content = decodeText(bytes);
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/iu.test(content) || XMLValidator.validate(content) !== true) {
    throw new ApiError(422, "INVALID_XML", "The Office document contains invalid XML.");
  }
  return xml.parse(content) as XmlNode[];
}

const localName = (name: string) => name.split(":").at(-1);
const hasElement = (node: XmlNode, name: string) => Object.keys(node).some((key) => localName(key) === name);

function children(node: XmlNode, name: string): XmlNode[] {
  const key = Object.keys(node).find((key) => localName(key) === name);
  const value = key ? node[key] : undefined;
  return Array.isArray(value) ? value : [];
}

function* elements(nodes: XmlNode[], name: string): Generator<XmlNode> {
  const stack: Iterator<XmlNode>[] = [nodes.values()];
  while (stack.length) {
    const next = stack[stack.length - 1].next();
    if (next.done) {
      stack.pop();
      continue;
    }
    const node = next.value;
    if (hasElement(node, name)) {
      yield node;
    } else {
      const body = Object.values(node).find(Array.isArray);
      if (body) stack.push(body.values());
    }
  }
}

function attribute(node: XmlNode | undefined, name: string): string | undefined {
  const value = node?.[":@"];
  if (!value || Array.isArray(value) || typeof value !== "object") return;
  const exact = value["@_" + name];
  if (exact !== undefined) return exact;
  const key = Object.keys(value).find((key) => localName(key) === name);
  return key ? value[key] : undefined;
}

function textRuns(nodes: XmlNode[], separateRuns = false): string {
  return Array.from(elements(nodes, "t"), (run) =>
    children(run, "t").map((part) => typeof part["#text"] === "string" ? part["#text"] : "").join(""),
  ).join(separateRuns ? " " : "");
}

export function parsePlainText(text: string, markdown = false): ParsedSection[] {
  if (!markdown) return [{ text, pageOrSlide: null, sectionHeading: null }];
  const sections: ParsedSection[] = [];
  let heading: string | null = null;
  let start = 0;
  let fenced: string | undefined;
  for (const line of text.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/gu)) {
    const fence = /^\s*([\x60~])\1{2,}/u.exec(line[0])?.[1];
    if (fence) {
      if (!fenced) fenced = fence;
      else if (fenced === fence) fenced = undefined;
      continue;
    }
    if (fenced) continue;
    const match = /^\s{0,3}#{1,6}\s+([^\r\n]+?)\s*#*\s*$/u.exec(line[0]);
    if (!match) continue;
    if (line.index > start) sections.push({ text: text.slice(start, line.index), pageOrSlide: null, sectionHeading: heading });
    heading = match[1].trim();
    start = line.index + line[0].length;
  }
  if (start < text.length) sections.push({ text: text.slice(start), pageOrSlide: null, sectionHeading: heading });
  return sections;
}

function parseDocx(files: Map<string, Uint8Array>): ParsedDocument {
  const document = files.get("word/document.xml");
  if (!document) throw new ApiError(415, "INVALID_DOCX", "Choose a valid Word document.");
  const sections: ParsedSection[] = [];
  const headingStyles = new Set(["title", "subtitle"]);
  const styleDocument = files.get("word/styles.xml");
  if (styleDocument) {
    for (const style of elements(parseXml(styleDocument), "style")) {
      const nameTag = children(style, "style").find((child) => hasElement(child, "name"));
      const name = attribute(nameTag, "val") ?? "";
      const id = attribute(style, "styleId");
      if (id && /^(?:heading\s*[1-9]|title|subtitle)$/iu.test(name)) headingStyles.add(id.toLowerCase());
    }
  }
  let page = 1;
  let heading: string | null = null;
  let paragraphs: string[] = [];
  const flush = () => {
    if (paragraphs.length) sections.push({ text: paragraphs.join("\n\n"), pageOrSlide: null, sectionHeading: heading });
    paragraphs = [];
  };
  const documentNodes = parseXml(document);
  // Word emits rendered page breaks when pagination metadata is available.
  const hasRenderedPageBreaks = !elements(documentNodes, "lastRenderedPageBreak").next().done;
  for (const paragraph of elements(documentNodes, "p")) {
    const parts = children(paragraph, "p");
    const properties = parts.find((part) => hasElement(part, "pPr"));
    const style = properties ? attribute(elements([properties], "pStyle").next().value, "val") : undefined;
    const text = textRuns(parts).trim();
    if (style && (/^heading[1-9]$/iu.test(style) || headingStyles.has(style.toLowerCase()))) {
      flush();
      heading = text || null;
    } else if (text) {
      paragraphs.push(text);
    }
    if (hasRenderedPageBreaks) page += Array.from(elements(parts, "lastRenderedPageBreak")).length;
    else page += Array.from(elements(parts, "br")).filter((tag) => attribute(tag, "type") === "page").length;
    validatePageCount(page);
  }
  flush();
  const app = files.get("docProps/app.xml");
  if (app) {
    const pages = elements(parseXml(app), "Pages").next().value;
    const count = pages ? Number(children(pages, "Pages")[0]?.["#text"]) : NaN;
    if (Number.isSafeInteger(count) && count > page) page = count;
  }
  validatePageCount(page);
  return { sections, pageCount: page, warnings: [], status: "ready" };
}

function relationships(files: Map<string, Uint8Array>, path: string): XmlNode[] {
  const data = files.get(path);
  return data ? Array.from(elements(parseXml(data), "Relationship")) : [];
}

function parsePptx(files: Map<string, Uint8Array>): ParsedDocument {
  const presentation = files.get("ppt/presentation.xml");
  if (!presentation) throw new ApiError(415, "INVALID_PPTX", "Choose a valid PowerPoint document.");
  const slides = [...files.keys()].filter((name) => /^ppt\/slides\/slide\d+\.xml$/u.test(name))
    .sort((left, right) => Number(left.match(/\d+/u)?.[0]) - Number(right.match(/\d+/u)?.[0]));
  const slideRelationships = new Map(relationships(files, "ppt/_rels/presentation.xml.rels").map((tag) =>
    [attribute(tag, "Id"), attribute(tag, "Target")?.replace(/^\/?ppt\/|^\.\//u, "")],
  ));
  const slideIds = Array.from(elements(parseXml(presentation), "sldId"));
  // The formal presentation order may differ from the numbered filenames.
  const ordered = slideIds.map((tag) => {
    const attributes = tag[":@"];
    const key = attributes && Object.keys(attributes).find((name) => name.includes(":") && localName(name) === "id");
    return "ppt/" + slideRelationships.get(key ? attribute(tag, key.slice(2)) : attribute(tag, "id"));
  })
    .filter((path) => slides.includes(path));
  const paths = ordered.length === slideIds.length && ordered.length > 0 ? ordered : slides;
  validatePageCount(paths.length);
  const sections = paths.map((path, index) => {
    const slide = files.get(path)!;
    const relsPath = path.replace(/\/(slide\d+\.xml)$/u, "/_rels/$1.rels");
    const notesRelation = relationships(files, relsPath).find((tag) => attribute(tag, "Type")?.endsWith("/notesSlide"));
    const notesTarget = attribute(notesRelation, "Target")?.match(/^(?:\.\.\/|\/ppt\/)?(notesSlides\/notesSlide\d+\.xml)$/u);
    const notes = notesTarget ? files.get("ppt/" + notesTarget[1]) : files.get(path.replace(/slides\/slide/u, "notesSlides/notesSlide"));
    const body = Array.from(elements(parseXml(slide), "p"), (p) => textRuns(children(p, "p"))).filter(Boolean).join("\n");
    const notesBody = notes ? Array.from(elements(parseXml(notes), "sp"))
      .filter((shape) => attribute(elements([shape], "ph").next().value, "type") === "body")
      .map((shape) => textRuns([shape], true)).filter(Boolean).join("\n") : "";
    return { text: [body, notesBody].filter(Boolean).join("\n\n"), pageOrSlide: index + 1, sectionHeading: null };
  });
  return { sections, pageCount: paths.length, warnings: [], status: "ready" };
}

async function parsePdf(bytes: Uint8Array): Promise<ParsedDocument> {
  const document = await getDocumentProxy(bytes.slice(), { verbosity: 0 });
  try {
    const totalPages = document.numPages;
    validatePageCount(totalPages);
    const sections: ParsedSection[] = [];
    let sparsePages = 0;
    let textLength = 0;
    for (let pageOrSlide = 1; pageOrSlide <= totalPages; pageOrSlide += 1) {
      const page = await document.getPage(pageOrSlide);
      const content = await page.getTextContent();
      const text = content.items.map((item) => "str" in item ? item.str + (item.hasEOL ? "\n" : "") : "").join("");
      page.cleanup();
      textLength += text.length;
      if (textLength * 2 > archiveLimitBytes) {
        throw new ApiError(413, "PDF_TEXT_TOO_LARGE", "The extracted PDF text exceeds the processing limit. Split the PDF into smaller files.");
      }
      if (text.replace(/\s/gu, "").length < 40) sparsePages += 1;
      sections.push({ text, pageOrSlide, sectionHeading: null });
    }
    const isScanned = totalPages > 0 && sparsePages / totalPages >= 0.8;
    return {
      sections,
      pageCount: totalPages,
      status: isScanned ? "needs_ocr_warning" : "ready",
      warnings: isScanned ? ["Most pages have little selectable text. Run optical character recognition or paste text to study this material."] : [],
    };
  } finally {
    await document.loadingTask.destroy();
  }
}

export async function parseDocument(type: MaterialType, bytes: Uint8Array): Promise<ParsedDocument> {
  try {
    if (type === "pdf") return await parsePdf(bytes);
    if (type === "docx") return parseDocx(extractArchive(bytes));
    if (type === "pptx") return parsePptx(extractArchive(bytes));
    return { sections: parsePlainText(decodeText(bytes), type !== "txt"), pageCount: null, warnings: [], status: "ready" };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(422, "UNREADABLE_DOCUMENT", "The document could not be read. Try exporting a fresh copy or pasting text.", { cause: error });
  }
}
