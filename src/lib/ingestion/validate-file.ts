import { Unzip, UnzipInflate } from "fflate";
import { ApiError } from "../api-error";
import { uploadLimitBytes, type MaterialType } from "../validation";

export const pageLimit = 300;
export const archiveLimitBytes = 50 * 1024 * 1024;
const textDecoder = new TextDecoder("utf-8", { fatal: true });

export function validateSize(size: number): void {
  if (size > uploadLimitBytes) {
    throw new ApiError(413, "UPLOAD_TOO_LARGE", "The 25 MB limit applies to each upload. Split the material into smaller files.");
  }
  if (size === 0) throw new ApiError(400, "EMPTY_UPLOAD", "Choose a file or paste some text.");
}

export function validatePageCount(pages: number): void {
  if (pages > pageLimit) {
    throw new ApiError(413, "TOO_MANY_PAGES", "The 300-page limit applies to each upload. Split the material into smaller files.");
  }
}

export function decodeText(bytes: Uint8Array): string {
  try {
    const text = textDecoder.decode(bytes);
    if (/[\u0000-\u0008\u000e-\u001f\u007f]/u.test(text)) throw new Error();
    return text;
  } catch {
    throw new ApiError(415, "INVALID_TEXT", "Choose a valid UTF-8 text file.");
  }
}

export function sanitizeMaterialTitle(title: string): string {
  return title.replace(/[\p{Cc}\p{Bidi_Control}]/gu, "").trim();
}

export function sanitizeFilename(filename: string): string {
  const basename = filename.replaceAll("\\", "/").split("/").at(-1) ?? "";
  return sanitizeMaterialTitle(basename).slice(0, 200);
}

export function validateFile(filename: string, bytes: Uint8Array): Exclude<MaterialType, "paste"> {
  validateSize(bytes.byteLength);
  const extension = /\.([^.]+)$/u.exec(sanitizeFilename(filename))?.[1].toLowerCase();
  const pdf = [37, 80, 68, 70, 45].every((byte, index) => bytes[index] === byte);
  const zip = bytes[0] === 80 && bytes[1] === 75 && bytes[2] === 3 && bytes[3] === 4;
  if (extension === "pdf" && pdf) return "pdf";
  if ((extension === "docx" || extension === "pptx") && zip) return extension;
  if (!pdf && !zip && (extension === "txt" || extension === "md")) {
    decodeText(bytes);
    return extension;
  }
  throw new ApiError(415, "INVALID_FILE_TYPE", "Choose a valid PDF, DOCX, PPTX, Markdown, or UTF-8 text file.");
}

function archiveEntryCount(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let end = bytes.length - 22; end >= Math.max(0, bytes.length - 65_557); end -= 1) {
    if (view.getUint32(end, true) !== 0x06054b50 || end + 22 + view.getUint16(end + 20, true) !== bytes.length) continue;
    const count = view.getUint16(end + 10, true);
    if (view.getUint32(end + 4, true) === 0 && view.getUint16(end + 8, true) === count
      && view.getUint32(end + 16, true) + view.getUint32(end + 12, true) === end) return count;
    break;
  }
  throw new Error("Invalid ZIP directory");
}

export function extractArchive(bytes: Uint8Array): Map<string, Uint8Array> {
  const files = new Map<string, Uint8Array>();
  const seen = new Set<string>();
  let expanded = 0;
  let completed = 0;
  const limitError = new ApiError(413, "ARCHIVE_TOO_LARGE", "The document expands beyond the 50 MB limit.");
  try {
    const entryCount = archiveEntryCount(bytes);
    if (entryCount < 1 || entryCount > 10_000) throw new Error("Invalid ZIP entry count");
    const unzip = new Unzip((file) => {
      const path = file.name.replaceAll("\\", "/");
      if (!path || path.startsWith("/") || /[:\u0000-\u001f]/u.test(path) || path.split("/").includes("..")) {
        throw new ApiError(400, "UNSAFE_ARCHIVE", "The document contains an unsafe archive path.");
      }
      if (seen.has(path) || seen.size >= entryCount) throw new Error("Unexpected ZIP entry");
      seen.add(path);
      if (file.originalSize != null && file.originalSize > archiveLimitBytes - expanded) throw limitError;
      const keep = path.endsWith(".xml") || path.endsWith(".rels");
      const chunks: Uint8Array[] = [];
      let length = 0;
      file.ondata = (error, chunk, final) => {
        if (error) throw error;
        expanded += chunk.length;
        if (expanded > archiveLimitBytes) throw limitError;
        length += chunk.length;
        if (keep && chunk.length) chunks.push(chunk);
        if (final) {
          if (file.originalSize != null && file.originalSize !== length) throw new Error("Incorrect ZIP entry size");
          completed += 1;
          if (!keep) return;
          const data = new Uint8Array(length);
          let offset = 0;
          for (const part of chunks) {
            data.set(part, offset);
            offset += part.length;
          }
          files.set(path, data);
        }
      };
      file.start();
    });
    unzip.register(UnzipInflate);
    // Small compressed input slices cap allocations before the next output-size check.
    const inputSlice = 8 * 1024;
    for (let start = 0; start < bytes.length; start += inputSlice) {
      const end = Math.min(bytes.length, start + inputSlice);
      unzip.push(bytes.subarray(start, end), end === bytes.length);
    }
    if (completed !== entryCount || !files.has("[Content_Types].xml")) throw new Error("Incomplete Office document");
    return files;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(422, "CORRUPT_ARCHIVE", "This Office document could not be opened.");
  }
}
