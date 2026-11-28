import { randomUUID } from "node:crypto";
import { asc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { itemCitations, materials, reviewerSets, sourceChunks, srsStates, studyItems } from "@/db/schema";
import { ApiError, errorResponse, readJson } from "@/lib/api-error";
import type { GenerateReviewerResponse } from "@/lib/dto";
import { generateReviewer, itemTypeForMethod } from "@/lib/generator";
import { initialSrsState } from "@/lib/srs";
import { generateSchema, type StudyMethodType } from "@/lib/validation";

export const runtime = "nodejs";
const methodTitle: Record<StudyMethodType, string> = {
  flashcards: "Flashcards", active_recall: "Active Recall", blurting: "Blurting",
};

export async function POST(request: Request) {
  try {
    const input = generateSchema.parse(await readJson(request));
    const db = getDb();
    const filter = eq(materials.id, input.materialId);
    const material = db.select().from(materials).where(filter).get();
    if (!material) throw new ApiError(404, "MATERIAL_NOT_FOUND", "This material could not be found.");
    if (material.status === "needs_ocr_warning") {
      throw new ApiError(422, "NEEDS_OCR", "This material needs selectable text. Run optical character recognition or paste the text first.");
    }
    const chunks = db.select().from(sourceChunks).where(eq(sourceChunks.materialId, material.id))
      .orderBy(asc(sourceChunks.chunkIndex)).all();
    const generated = await generateReviewer({
      chunks, methodType: input.methodType, materialType: material.fileType, maxItems: input.maxItems,
    }, input.generationMode, input.allowExternalLlm);
    const now = new Date();
    const reviewerSetId = randomUUID();
    const itemType = itemTypeForMethod[input.methodType];
    db.transaction((tx) => {
      if (!tx.select({ id: materials.id }).from(materials).where(filter).get()) {
        throw new ApiError(404, "MATERIAL_NOT_FOUND", "This material could not be found.");
      }
      tx.insert(reviewerSets).values({
        id: reviewerSetId, materialId: material.id, methodType: input.methodType, generationMode: input.generationMode,
        privacyScope: generated.privacyScope,
        title: material.title + " — " + methodTitle[input.methodType], createdAt: now.toISOString(),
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
      privacyScope: generated.privacyScope,
    };
    return Response.json(response, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
