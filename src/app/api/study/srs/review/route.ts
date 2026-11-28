import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { reviewLogs, srsStates, studyItems } from "@/db/schema";
import { ApiError, errorResponse, readJson } from "@/lib/api-error";
import type { SrsReviewResponse } from "@/lib/dto";
import { getScheduler, initialSrsState } from "@/lib/srs";
import { reviewSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const input = reviewSchema.parse(await readJson(request));
    const scheduler = await getScheduler(input.algorithm);
    const result: SrsReviewResponse = getDb().transaction((tx) => {
      const item = tx.select().from(studyItems).where(eq(studyItems.id, input.studyItemId)).get();
      if (!item) throw new ApiError(404, "ITEM_NOT_FOUND", "This study item could not be found.");
      if (item.groundingStatus !== "verified") throw new ApiError(422, "UNVERIFIED_ITEM", "Review requires a grounded study item.");
      const now = new Date();
      const existing = tx.select().from(srsStates).where(eq(srsStates.studyItemId, item.id)).get();
      const previous = existing?.algorithm === input.algorithm ? existing : initialSrsState(item.id, now, input.algorithm);
      const state = scheduler.review(previous, input.rating, now);
      tx.insert(srsStates).values(state).onConflictDoUpdate({ target: srsStates.studyItemId, set: state }).run();
      tx.insert(reviewLogs).values({
        id: randomUUID(), studyItemId: item.id, algorithm: input.algorithm, rating: input.rating,
        durationMs: input.durationMs, createdAt: now.toISOString(),
        previousStateJson: JSON.stringify(existing ?? previous), nextStateJson: JSON.stringify(state),
      }).run();
      return { nextDueAt: state.dueAt, intervalDays: state.intervalDays, state };
    }, { behavior: "immediate" });
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
