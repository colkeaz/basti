import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray } from "drizzle-orm";
import { getDb } from "@/db";
import { itemCitations, materials, reviewerSets, srsStates, studyItems } from "@/db/schema";
import { retrieveChunks } from "@/db/retrieval";
import { requireSpace } from "@/db/spaces";
import { ApiError, errorResponse, readJson } from "@/lib/api-error";
import type { GenerateReviewerResponse } from "@/lib/dto";
import { generateReviewer, itemTypeForMethod } from "@/lib/generator";
import { sanitizeMaterialTitle } from "@/lib/ingestion/validate-file";
import { initialSrsState } from "@/lib/srs";
import { generateSchema, type StudyMethodType } from "@/lib/validation";

export const runtime = "nodejs";
const methodTitle: Record<StudyMethodType, string> = {
  flashcards: "Flashcards", active_recall: "Active Recall", blurting: "Blurting", self_explanation: "Self-Explanation",
};

export async function POST(request: Request) {
  try {
    const input = generateSchema.parse(await readJson(request));
    const db = getDb();
    const space = input.spaceId ? requireSpace(db, input.spaceId) : undefined;
    const material = input.materialId ? db.select().from(materials).where(eq(materials.id, input.materialId)).get() : undefined;
    if (input.materialId && !material) throw new ApiError(404, "MATERIAL_NOT_FOUND", "This material could not be found.");
    if (material?.status === "needs_ocr_warning") {
      throw new ApiError(422, "NEEDS_OCR", "This material needs selectable text. Run optical character recognition or paste the text first.");
    }
    const memberIds = input.materialIds && [...new Set(input.materialIds)];
    const memberFilter = space ? and(eq(materials.spaceId, space.id), memberIds ? inArray(materials.id, memberIds) : undefined) : undefined;
    const members = space ? db.select().from(materials).where(memberFilter)
      .orderBy(asc(materials.createdAt), asc(materials.id)).all() : [];
    if (memberIds && members.length !== memberIds.length) {
      throw new ApiError(400, "INVALID_SPACE_MATERIALS", "Choose materials that belong to this space.");
    }
    const selected = material ? [material] : members.filter((member) => member.status === "ready");
    if (!selected.length) throw new ApiError(422, "NO_READY_MATERIALS", "This space has no ready materials in the selection.");
    const chunks = retrieveChunks(selected.map(({ id }) => id), input.focus ?? "", input.section ?? "", input.generationMode === "llm");
    if (!chunks.length) throw new ApiError(422, "NO_EVIDENCE", "No source passages match. Try a different topic or widen your material selection.");
    const materialsById = space ? Object.fromEntries(selected.map(({ id, title, fileType }) => [id, { title, fileType }])) : undefined;
    const generated = await generateReviewer({
      chunks, methodType: input.methodType, materialType: selected[0].fileType, maxItems: input.maxItems, focus: input.focus,
      materialsById, includeMaterialTitleInCitation: Boolean(space),
    }, input.generationMode, input.allowExternalLlm);
    if (!generated.items.length) throw new ApiError(422, "NO_STUDY_ITEMS", "No usable items were generated. Change the topic or try offline generation.");
    const now = new Date();
    const reviewerSetId = randomUUID();
    const itemType = itemTypeForMethod[input.methodType];
    db.transaction((tx) => {
      if (material && !tx.select({ id: materials.id }).from(materials).where(eq(materials.id, material.id)).get()) {
        throw new ApiError(404, "MATERIAL_NOT_FOUND", "This material could not be found.");
      }
      const currentSpace = space ? requireSpace(tx, space.id) : undefined;
      if (currentSpace) {
        const currentIds = new Set(tx.select({ id: materials.id }).from(materials)
          .where(and(memberFilter, eq(materials.status, "ready"))).all().map(({ id }) => id));
        if (selected.some(({ id }) => !currentIds.has(id))) {
          throw new ApiError(409, "INVALID_SPACE_MATERIALS", "Space materials changed during generation. Try again.");
        }
      }
      const defaultTitle = (material?.title ?? currentSpace?.title ?? "Study Space") + " — " + methodTitle[input.methodType];
      const title = space && input.title ? sanitizeMaterialTitle(input.title) || defaultTitle : defaultTitle;
      tx.insert(reviewerSets).values({
        id: reviewerSetId, materialId: material?.id ?? null, spaceId: space?.id ?? null,
        methodType: input.methodType, generationMode: input.generationMode,
        privacyScope: generated.privacyScope,
        title, createdAt: now.toISOString(),
      }).run();
      for (const [position, item] of generated.items.entries()) {
        const id = randomUUID();
        tx.insert(studyItems).values({
          id, reviewerSetId, position, itemType, prompt: item.prompt, answer: item.answer, groundingStatus: item.groundingStatus,
        }).run();
        tx.insert(itemCitations).values({
          studyItemId: id, sourceChunkId: item.sourceChunkId, quoteExcerpt: item.quoteExcerpt, locationLabel: item.locationLabel,
        }).run();
        if (itemType === "flashcard") tx.insert(srsStates).values(initialSrsState(id, now)).run();
      }
    }, { behavior: "immediate" });
    const response: GenerateReviewerResponse = {
      reviewerSetId, itemCount: generated.items.length, unverifiedCount: generated.unverifiedCount,
      privacyScope: generated.privacyScope, excerptCount: generated.excerptCount, requestedCount: input.maxItems,
    };
    return Response.json(response, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
