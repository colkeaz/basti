import { createHash, randomUUID } from "node:crypto";
import { and, asc, count, desc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { materials, reviewerSets, sourceChunks, studyItems } from "@/db/schema";
import { requireSpace } from "@/db/spaces";
import { ApiError, errorResponse, readQuery } from "@/lib/api-error";
import type { MaterialRecord, MaterialsResponse, MaterialUploadResponse } from "@/lib/dto";
import { chunkSections } from "@/lib/ingestion/chunker";
import { parseDocument } from "@/lib/ingestion/parsers";
import { sanitizeFilename, sanitizeMaterialTitle, validateFile, validateSize } from "@/lib/ingestion/validate-file";
import { materialsQuerySchema, uploadLimitBytes, uploadSchema } from "@/lib/validation";

export const runtime = "nodejs";
const requestLimit = uploadLimitBytes + 64 * 1024;

async function readUpload(request: Request): Promise<FormData> {
  const type = request.headers.get("Content-Type") ?? "";
  if (!type.toLowerCase().startsWith("multipart/form-data;") || !request.body) {
    throw new ApiError(415, "INVALID_MULTIPART", "Send a multipart upload.");
  }
  const oversized = new ApiError(413, "UPLOAD_TOO_LARGE", "The 25 MB limit applies to each upload. Split the material into smaller files.");
  if (Number(request.headers.get("Content-Length")) > requestLimit) throw oversized;
  let received = 0;
  const stream = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      received += chunk.length;
      if (received > requestLimit) throw oversized;
      controller.enqueue(chunk);
    },
  }));
  try {
    return await new Response(stream, { headers: { "Content-Type": type } }).formData();
  } catch (error) {
    if (error === oversized || received > requestLimit) throw oversized;
    throw new ApiError(400, "INVALID_MULTIPART", "The upload body could not be read.");
  }
}

export async function POST(request: Request) {
  try {
    const form = await readUpload(request);
    const filePart = form.get("file");
    const titlePart = form.get("title");
    const fallbackTitle = filePart instanceof File ? sanitizeFilename(filePart.name).replace(/\.[^.]+$/u, "") : "Pasted notes";
    const suppliedTitle = typeof titlePart === "string" ? sanitizeMaterialTitle(titlePart) : "";
    const title = suppliedTitle || fallbackTitle;
    const input = uploadSchema.parse({
      title, spaceId: form.get("spaceId") ?? undefined,
      file: filePart ?? undefined, rawText: form.get("rawText") ?? undefined,
    });
    if (input.file) validateSize(input.file.size);
    const bytes = input.file ? new Uint8Array(await input.file.arrayBuffer()) : new TextEncoder().encode(input.rawText);
    validateSize(bytes.length);
    const fileType = input.file ? validateFile(input.file.name, bytes) : "paste";
    const document = await parseDocument(fileType, bytes);
    const chunks = chunkSections(document.sections);
    if (!chunks.length && document.status !== "needs_ocr_warning") {
      throw new ApiError(422, "NO_TEXT", "There is no study text in this material. Choose another file or paste the text.");
    }
    const materialId = randomUUID();
    const createdAt = new Date().toISOString();
    const response: MaterialUploadResponse = {
      materialId, status: document.status, pageCount: document.pageCount, warnings: document.warnings, chunkCount: chunks.length,
    };
    getDb().transaction((tx) => {
      if (input.spaceId) requireSpace(tx, input.spaceId);
      tx.insert(materials).values({
        id: materialId, title: input.title, spaceId: input.spaceId, fileType, fileSizeBytes: bytes.length,
        sha256Hash: createHash("sha256").update(bytes).digest("hex"),
        status: response.status, pageCount: response.pageCount, warnings: response.warnings, createdAt,
      }).run();
      for (let start = 0; start < chunks.length; start += 100) {
        tx.insert(sourceChunks).values(chunks.slice(start, start + 100).map((chunk) => ({
          ...chunk, materialId, id: randomUUID(),
        }))).run();
      }
    }, { behavior: "immediate" });
    return Response.json(response, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function GET(request: Request) {
  try {
    const query = materialsQuerySchema.parse(readQuery(request));
    const db = getDb();
    const spaceFilter = query.spaceId === "unfiled" ? isNull(materials.spaceId)
      : query.spaceId ? eq(materials.spaceId, query.spaceId) : undefined;
    const filter = and(spaceFilter, query.q ? sql<boolean>`instr(lower(${materials.title}), lower(${query.q})) > 0` : undefined);
    const rows = db.select().from(materials).where(filter).orderBy(desc(materials.createdAt), asc(materials.id))
      .limit(query.limit ?? 20).offset(query.offset ?? 0).all();
    const records: MaterialRecord[] = rows.map(({ sha256Hash: _sha256Hash, ...record }) => {
      const chunkFilter = eq(sourceChunks.materialId, record.id);
      const setFilter = eq(reviewerSets.materialId, record.id);
      const chunks = db.select().from(sourceChunks).where(chunkFilter)
        .orderBy(asc(sourceChunks.chunkIndex)).limit(8).all()
        .map(({ materialId: _materialId, ...chunk }) => chunk);
      const sets = db.select().from(reviewerSets).where(setFilter)
        .orderBy(desc(reviewerSets.createdAt), asc(reviewerSets.id)).limit(50).all();
      return {
        ...record,
        chunks,
        chunkCount: db.select({ value: count() }).from(sourceChunks).where(chunkFilter).get()?.value ?? 0,
        reviewerSets: sets.map((set) => ({
          ...set,
          itemCount: db.select({ value: count() }).from(studyItems).where(eq(studyItems.reviewerSetId, set.id)).get()?.value ?? 0,
        })),
        reviewerSetCount: db.select({ value: count() }).from(reviewerSets).where(setFilter).get()?.value ?? 0,
      };
    });
    const response: MaterialsResponse = {
      materials: records, totalCount: db.select({ value: count() }).from(materials).where(filter).get()?.value ?? 0,
    };
    return Response.json(response);
  } catch (error) {
    return errorResponse(error);
  }
}
