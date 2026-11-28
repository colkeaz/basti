import { strToU8, zipSync } from "fflate";

const noteLines = [
  "Watershed is the land area that drains to a common outlet.",
  "Tributary is a smaller stream that flows into a larger river.",
  "Infiltration is the movement of water from the surface into soil.",
  "Runoff is water that flows over the land surface after precipitation.",
];

export const studyNotes = "# Watersheds\n\n" + noteLines.join("\n\n") + "\n";
export const testModel = "basti-e2e-grounding";

const wordMime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const slideMime = "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const officeNs = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const relNs = "http://schemas.openxmlformats.org/package/2006/relationships";
const mimeNs = "http://schemas.openxmlformats.org/package/2006/content-types";

function relationships(target: string, type = "officeDocument") {
  return '<Relationships xmlns="' + relNs + '"><Relationship Id="rId1" Type="' + officeNs + '/' + type +
    '" Target="' + target + '"/></Relationships>';
}

function contentTypes(...parts: [string, string][]) {
  const overrides = parts.map(([path, type]) => '<Override PartName="/' + path + '" ContentType="' + type + '"/>');
  return '<Types xmlns="' + mimeNs + '"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    overrides.join("") + "</Types>";
}

const wordPath = "word/document.xml";
const word = {
  "[Content_Types].xml": contentTypes([wordPath, wordMime + ".main+xml"]),
  "_rels/.rels": relationships(wordPath),
  [wordPath]: '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
    noteLines.map((line) => "<w:p><w:r><w:t>" + line + "</w:t></w:r></w:p>").join("") +
    "</w:body></w:document>",
};

const presentationPath = "ppt/presentation.xml";
const slidePath = "ppt/slides/slide1.xml";
const presentationNs = "http://schemas.openxmlformats.org/presentationml/2006/main";
const slides = {
  "[Content_Types].xml": contentTypes([presentationPath, slideMime + ".main+xml"],
    [slidePath, "application/vnd.openxmlformats-officedocument.presentationml.slide+xml"]),
  "_rels/.rels": relationships(presentationPath),
  [presentationPath]: '<p:presentation xmlns:p="' + presentationNs + '" xmlns:r="' + officeNs +
    '"><p:sldIdLst><p:sldId id="256" r:id="rId1"/></p:sldIdLst><p:sldSz cx="9144000" cy="6858000"/>' +
    '<p:notesSz cx="6858000" cy="9144000"/></p:presentation>',
  "ppt/_rels/presentation.xml.rels": relationships("slides/slide1.xml", "slide"),
  [slidePath]: '<p:sld xmlns:p="' + presentationNs + '" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">' +
    '<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
    '<p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr txBox="1"/><p:nvPr/>' +
    "</p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>" +
    noteLines.map((line) => "<a:p><a:r><a:t>" + line + "</a:t></a:r></a:p>").join("") +
    "</p:txBody></p:sp></p:spTree></p:cSld></p:sld>",
};

function officeArchive(parts: Record<string, string>): Buffer {
  const files = Object.fromEntries(Object.entries(parts).map(([path, text]) => [path, strToU8(text)]));
  return Buffer.from(zipSync(files, { level: 0, mtime: new Date(2024, 0, 1) }));
}

function imageOnlyPdf(): Buffer {
  const pixels = Buffer.from([0, 255, 255, 0]);
  const commands = "q 100 0 0 100 0 0 cm /Scan Do Q\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Count 1 /Kids [3 0 R] >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 100 100] /Resources << /XObject << /Scan 5 0 R >> >> /Contents 4 0 R >>",
    "<< /Length " + commands.length + " >>\nstream\n" + commands + "endstream",
    "<< /Type /XObject /Subtype /Image /Width 2 /Height 2 /ColorSpace /DeviceGray /BitsPerComponent 8 /Length " +
      pixels.length + " >>\nstream\n" + pixels.toString("latin1") + "\nendstream",
  ];

  let body = "%PDF-1.4\n";
  const offsets = ["0000000000 65535 f \n"];
  for (const [index, object] of objects.entries()) {
    offsets.push(String(body.length).padStart(10, "0") + " 00000 n \n");
    body += (index + 1) + " 0 obj\n" + object + "\nendobj\n";
  }
  const xref = body.length;
  body += "xref\n0 " + offsets.length + "\n" + offsets.join("") + "trailer\n<< /Size " +
    offsets.length + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n";
  return Buffer.from(body, "latin1");
}

function file<Name extends string>(name: Name, mimeType: string, buffer: Buffer) {
  return { name, mimeType, buffer };
}

export const validNotes = [
  file("watershed-notes.md", "text/markdown", Buffer.from(studyNotes)),
  file("watershed-word.docx", wordMime, officeArchive(word)),
  file("watershed-slides.pptx", slideMime, officeArchive(slides)),
];

export const scannedPdf = file("raster-only.pdf", "application/pdf", imageOnlyPdf());

// The stored member has an inconsistent declared size and contains no compressed data.
const oversizedMetadata = officeArchive(word);
const unsignedSizeField = 22;
oversizedMetadata.writeUInt32LE(50 * 1024 * 1024 + 1, unsignedSizeField);

export const invalidUploads = [
  file("spoofed.pdf", "application/pdf", Buffer.from("This file is plain text.")),
  file("truncated.pdf", "application/pdf", scannedPdf.buffer.subarray(0, 80)),
  file("invalid-size.docx", wordMime, oversizedMetadata),
  // An empty directory marker normalizes to the archive root and has no file to extract.
  file("unsafe-path.pptx", slideMime, officeArchive({ ...slides, "ppt/../": "" })),
];
