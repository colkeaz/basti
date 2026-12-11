import { randomInt, randomUUID } from "node:crypto";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { itemCitations, materials, reviewerSets, studyItems } from "@/db/schema";
import { requireSpace } from "@/db/spaces";
import { retrieveChunks } from "@/db/retrieval";
import { ApiError, errorResponse, readJson } from "@/lib/api-error";
import { askExcerpts, askModel, prepareAsk } from "@/lib/generator/ask";
import { locationLabel } from "@/lib/generator/grounding";
import { artifactKindSchema, idSchema } from "@/lib/validation";

export const runtime = "nodejs";
const askSchema = z.object({
  prompt: z.string().trim().min(1).max(1000), kind: artifactKindSchema.optional(), focus: z.string().trim().max(200).optional(),
  spaceId: idSchema.optional(), materialIds: z.array(idSchema).min(1).max(500).optional(),
}).refine((value) => value.spaceId || value.materialIds?.length === 1, "Choose a course or one unfiled note.");

export async function POST(request: Request) {
  try {
    const input = askSchema.parse(await readJson(request));
    const { format, focus, count } = prepareAsk(input.prompt, input.kind, input.focus);
    if (!format) throw new ApiError(422, "CHOOSE_FORMAT", "Choose Study guide or Quiz.");
    const db = getDb();
    const space = input.spaceId ? requireSpace(db, input.spaceId) : null;
    const ids = [...new Set(input.materialIds ?? [])];
    const filter = and(space ? eq(materials.spaceId, space.id) : isNull(materials.spaceId), ids.length ? inArray(materials.id, ids) : undefined);
    const selected = db.select().from(materials).where(filter).all();
    if (ids.length && selected.length !== ids.length) throw new ApiError(422, "SOURCE_SCOPE", "One or more notes are outside this course.");
    const ready = selected.filter((material) => material.status === "ready");
    if (!ready.length) throw new ApiError(422, "NO_EVIDENCE", "Add a note with selectable text first.");
    const sources = ready.map(({ id }) => id);
    const chapter = focus.match(/^(?:chapter|section)\s+(\d+)$/iu)?.[1];
    const overview = !focus || /^(?:these|my|all|course|the) (?:notes|material|course)$/iu.test(focus);
    const chunks = chapter
      ? retrieveChunks(sources, "", focus, true).concat(
          retrieveChunks(sources, focus, "", true).filter(({ sectionHeading }) =>
            new RegExp("^" + focus.replace(/\s+/gu, "\\s+") + "(?:\\b|$)", "iu").test(sectionHeading ?? "")))
      : retrieveChunks(sources, overview ? "" : focus, "", true);
    const excerpts = askExcerpts(chunks, overview ? "" : focus);
    if (!excerpts.length) throw new ApiError(422, "NO_EVIDENCE", "No matching passages. Try a topic from your notes.");
    const items = await askModel({ prompt: input.prompt, format, count, excerpts, signal: request.signal });
    if (request.signal.aborted) throw new ApiError(408, "CANCELLED", "Generation cancelled.");
    if (!items.length) throw new ApiError(422, "NO_STUDY_ITEMS", "No usable questions or guide entries. Try different notes or a narrower topic.");
    const reviewerSetId = randomUUID();
    const now = new Date().toISOString();
    const title = (overview ? (space?.title ?? ready[0].title) : focus) + (format === "quiz" ? " · Quiz" : " · Study guide");
    const materialLookup = Object.fromEntries(ready.map(({ id, title, fileType }) => [id, { title, fileType }]));
    db.transaction((tx) => {
      if (request.signal.aborted) throw new ApiError(408, "CANCELLED", "Generation cancelled.");
      const readyNow = tx.select({ id: materials.id }).from(materials)
        .where(and(filter, inArray(materials.id, sources), eq(materials.status, "ready"))).all();
      if (readyNow.length !== sources.length) throw new ApiError(409, "SOURCES_CHANGED", "Your notes changed. Try again.");
      tx.insert(reviewerSets).values({ id: reviewerSetId, spaceId: space?.id ?? null, materialId: space ? null : ready[0].id,
        methodType: format, generationMode: "llm", privacyScope: "local", title, createdAt: now }).run();
      items.forEach(({ item, chunk }, position) => {
        const id = randomUUID();
        const quiz = "question" in item;
        const options = quiz ? [...item.distractors] : [];
        if (quiz) options.splice(randomInt(4), 0, item.answer);
        tx.insert(studyItems).values({ id, reviewerSetId, position,
          itemType: quiz ? "question" : "concept", prompt: quiz ? item.question : item.heading,
          answer: quiz ? item.answer : item.quote, groundingStatus: "verified",
          metadataJson: JSON.stringify(quiz ? { options } : { group: item.group, focus: overview ? "" : focus }) }).run();
        tx.insert(itemCitations).values({ studyItemId: id, sourceChunkId: chunk.id, quoteExcerpt: item.quote,
          locationLabel: locationLabel(chunk, ready[0].fileType, materialLookup, true) }).run();
      });
    }, { behavior: "immediate" });
    return Response.json({ reviewerSetId, kind: format, itemCount: items.length, requestedCount: format === "quiz" ? count : null }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
