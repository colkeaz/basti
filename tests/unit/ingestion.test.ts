import { strToU8, zipSync } from "fflate";
import { describe, expect, it, vi } from "vitest";
import { chunkSections } from "@/lib/ingestion/chunker";
import { parseDocument, parsePlainText } from "@/lib/ingestion/parsers";
import { archiveLimitBytes, extractArchive, sanitizeFilename, sanitizeMaterialTitle, validateFile, validatePageCount, validateSize } from "@/lib/ingestion/validate-file";
import { uploadLimitBytes } from "@/lib/validation";

const officeArchive = (entries: Record<string, string | Uint8Array>) => zipSync({
  "[Content_Types].xml": strToU8("<Types/>"),
  ...Object.fromEntries(Object.entries(entries).map(([name, entry]) => [name, typeof entry === "string" ? strToU8(entry) : entry])),
});

function makePdf(pageText: string[], textOperator = "Tj") {
  const pages = pageText.map((_, index) => String(index * 2 + 4) + " 0 R");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [" + pages.join(" ") + "] /Count " + pages.length + " >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  for (const [index, text] of pageText.entries()) {
    const stream = text ? "BT /F1 12 Tf 72 700 Td (" + text + ") " + textOperator + " ET" : "";
    objects.push("<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents " + (index * 2 + 5) + " 0 R >>");
    objects.push("<< /Length " + stream.length + " >>\nstream\n" + stream + "\nendstream");
  }
  let pdf = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const offset = pdf.length;
    pdf += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
    return offset;
  });
  const xrefOffset = pdf.length;
  pdf += "xref\n0 " + (objects.length + 1) + "\n0000000000 65535 f \n";
  for (const offset of offsets) pdf += String(offset).padStart(10, "0") + " 00000 n \n";
  pdf += "trailer\n<< /Root 1 0 R /Size " + (objects.length + 1) + " >>\nstartxref\n" + xrefOffset + "\n%%EOF";
  return strToU8(pdf);
}

describe("document ingestion", () => {
  it("cleans supplied titles and fallback filenames while preserving normal multilingual text", () => {
    expect(sanitizeMaterialTitle(" \u0000Bio\u202Elogy \u0085אבג\u200F / 分子\u2069 "))
      .toBe("Biology אבג / 分子");
    expect(sanitizeFilename("C:\\notes\\Bio\u007Flogy\u202D.pdf")).toBe("Biology.pdf");
    expect(sanitizeMaterialTitle("\u202E\u0000\u2066")).toBe("");
  });

  it("requires matching signatures and valid UTF-8 text", () => {
    expect(validateFile("lecture.PDF", strToU8("%PDF-1.4"))).toBe("pdf");
    expect(() => validateFile("lecture.pdf", strToU8("plain text"))).toThrow(/valid PDF/);
    expect(() => validateFile("lecture.txt", Uint8Array.of(255))).toThrow(/UTF-8/);
    expect(validateFile("lecture.md", strToU8("# Definitions"))).toBe("md");
  });

  it("enforces upload, page, and archive bounds", () => {
    expect(() => validateSize(uploadLimitBytes + 1)).toThrow(/25 MB/);
    expect(() => validatePageCount(301)).toThrow(/300-page/);
    expect(() => extractArchive(officeArchive({ "large.bin": new Uint8Array(archiveLimitBytes + 1) }))).toThrow(/50 MB/);
  });

  it("rejects traversal and invalid Office files", async () => {
    expect(() => extractArchive(officeArchive({ "../notes.xml": "<bad/>" }))).toThrow(/unsafe archive path/);
    expect(() => extractArchive(officeArchive({ "word/document.xml": "<document/>" }).slice(0, -22))).toThrow(/could not be opened/);
    await expect(parseDocument("docx", officeArchive({ "ppt/presentation.xml": "<p:sld/>" }))).rejects.toThrow(/valid Word/);
  });

  it("preserves Word headings and text across consecutive runs", async () => {
    const bytes = officeArchive({ "word/document.xml": '<w:document xmlns:w="urn:w"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Osmosis</w:t></w:r></w:p><w:p><w:r><w:t>Solvent </w:t></w:r><w:r><w:t>moves through a membrane.</w:t></w:r></w:p></w:body></w:document>' });
    const outcome = await parseDocument("docx", bytes);
    expect(outcome.sections).toEqual([{ pageOrSlide: null, sectionHeading: "Osmosis", text: "Solvent moves through a membrane." }]);
  });

  it("keeps PowerPoint presentation order and links speaker notes to the right slide", async () => {
    const bytes = officeArchive({
      "ppt/presentation.xml": '<p:presentation xmlns:p="urn:p" xmlns:r="urn:r"><p:sldIdLst><p:sldId r:id="rId2" id="257"/><p:sldId id="256" r:id="rId1"/></p:sldIdLst></p:presentation>',
      "ppt/_rels/presentation.xml.rels": '<Relationships><Relationship Id="rId1" Target="slides/slide1.xml"/><Relationship Id="rId2" Target="slides/slide2.xml"/></Relationships>',
      "ppt/slides/slide1.xml": '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><a:p><a:r><a:t>Second slide text.</a:t></a:r></a:p></p:sld>',
      "ppt/slides/slide2.xml": '<p:sld xmlns:p="urn:p" xmlns:a="urn:a"><a:p><a:r><a:t>First slide text.</a:t></a:r></a:p></p:sld>',
      "ppt/slides/_rels/slide2.xml.rels": '<Relationships><Relationship Type="urn:rel/notesSlide" Target="../notesSlides/notesSlide7.xml"/></Relationships>',
      "ppt/notesSlides/notesSlide7.xml": '<p:notes xmlns:p="urn:p" xmlns:a="urn:a"><p:sp><p:ph type="body"/><a:p><a:r><a:t>Speaker notes.</a:t></a:r></a:p></p:sp></p:notes>',
    });
    const outcome = await parseDocument("pptx", bytes);
    expect(outcome.sections.map(({ text, pageOrSlide }) => [text, pageOrSlide])).toEqual([
      ["First slide text.\n\nSpeaker notes.", 1], ["Second slide text.", 2],
    ]);
  });

  it("flags sparse PDFs and retains the page number for selectable text", async () => {
    const text = "This page has enough selectable text for a normal document ingestion";
    const outcome = await parseDocument("pdf", makePdf(["", "", text, "", ""]));
    expect(outcome.status).toBe("needs_ocr_warning");
    expect(outcome.warnings).toHaveLength(1);
    expect(outcome.pageCount).toBe(5);
    expect(chunkSections(outcome.sections)).toEqual([expect.objectContaining({ content: text, pageOrSlide: 3 })]);
  });

  it("suppresses PDF warnings with document tokens and preserves the unreadable upload error", async () => {
    const marker = "PrivatePdfOperator";
    const logs = [
      vi.spyOn(console, "log").mockImplementation(() => {}),
      vi.spyOn(console, "warn").mockImplementation(() => {}),
      vi.spyOn(console, "error").mockImplementation(() => {}),
    ];
    try {
      await parseDocument("pdf", makePdf(["Test page"], marker));
      await expect(parseDocument("pdf", strToU8("%PDF-1.4\n" + marker)))
        .rejects.toMatchObject({ status: 422, code: "UNREADABLE_DOCUMENT" });
      for (const log of logs) {
        expect(log.mock.calls.flat().map(String).join("\n")).not.toContain(marker);
      }
    } finally {
      for (const log of logs) log.mockRestore();
    }
  });

  it("preserves section boundaries, source offsets, and overlap", () => {
    const body = "Some notes explain osmosis and water transport. ".repeat(125);
    const sections = parsePlainText("# Osmosis\n" + body + "\n# Diffusion\nParticles move along a gradient.", true);
    const chunks = chunkSections(sections);
    const osmosis = chunks.filter((chunk) => chunk.sectionHeading === "Osmosis");
    expect(osmosis.length).toBeGreaterThan(1);
    expect(osmosis[1].charStart).toBeLessThan(osmosis[0].charEnd);
    expect(body.slice(osmosis[0].charStart, osmosis[0].charEnd)).toBe(osmosis[0].content);
    expect(chunks.at(-1)).toMatchObject({ sectionHeading: "Diffusion", content: "Particles move along a gradient." });
  });
});
