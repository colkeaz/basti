import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { reviewerSets, studyItems } from "@/db/schema";
import { ApiError, errorResponse, readJson } from "@/lib/api-error";
import { reviewSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const { studyItemId, rating } = reviewSchema.parse(await readJson(request));
    getDb().transaction((tx) => {
      const item = tx.select({ method: reviewerSets.methodType, grounding: studyItems.groundingStatus })
        .from(studyItems).innerJoin(reviewerSets, eq(reviewerSets.id, studyItems.reviewerSetId))
        .where(eq(studyItems.id, studyItemId)).get();
      if (!item) throw new ApiError(404, "ITEM_NOT_FOUND", "This study item could not be found.");
      if (item.grounding !== "verified" || !["active_recall", "self_explanation"].includes(item.method)) {
        throw new ApiError(422, "INVALID_PRACTICE_ITEM", "Choose a grounded practice question.");
      }
      tx.run(sql`INSERT INTO practice_attempt (id, study_item_id, rating, created_at)
        VALUES (${randomUUID()}, ${studyItemId}, ${rating}, ${new Date().toISOString()})`);
    }, { behavior: "immediate" });
    return Response.json({ saved: true });
  } catch (error) {
    return errorResponse(error);
  }
}
