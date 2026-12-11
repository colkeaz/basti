import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { blurtAttempts, itemCitations, reviewerSets, srsStates, studyItems } from "@/db/schema";
import { ApiError, errorResponse, readJson } from "@/lib/api-error";
import { initialSrsState } from "@/lib/srs";
import { idSchema } from "@/lib/validation";

export const runtime = "nodejs";
const inputSchema = z.object({ attemptId: idSchema });

export async function POST(request: Request) {
  try {
    const { attemptId } = inputSchema.parse(await readJson(request));
    const result = getDb().transaction((tx) => {
      const attempt = tx.select().from(blurtAttempts).where(eq(blurtAttempts.id, attemptId)).get();
      if (!attempt) throw new ApiError(404, "ATTEMPT_NOT_FOUND", "This recall attempt could not be found.");
      const existing = tx.get<{ deckId: string }>(sql`SELECT deck_id AS deckId FROM saved_gap WHERE attempt_id = ${attemptId}`);
      if (existing) {
        const count = tx.select({ id: studyItems.id }).from(studyItems).where(eq(studyItems.reviewerSetId, existing.deckId)).all().length;
        return { ...existing, count };
      }
      const source = tx.select().from(reviewerSets).where(eq(reviewerSets.id, attempt.reviewerSetId)).get()!;
      const report = z.object({ missed: z.array(z.object({
        studyItemId: idSchema.optional(), sourceChunkId: idSchema,
      })) }).parse(JSON.parse(attempt.gapReportJson));
      const cards = report.missed.flatMap((gap) => {
        if (!gap.studyItemId) return [];
        const item = tx.select().from(studyItems).where(eq(studyItems.id, gap.studyItemId)).get();
        if (item?.reviewerSetId !== source.id || item.groundingStatus !== "verified") return [];
        const citation = tx.select().from(itemCitations).where(eq(itemCitations.studyItemId, item.id)).all()
          .find(({ sourceChunkId }) => sourceChunkId === gap.sourceChunkId);
        return citation ? [{ item, citation }] : [];
      });
      if (!cards.length) throw new ApiError(422, "NO_GAPS", "There are no remaining cited gaps to save.");
      const deckId = randomUUID();
      const now = new Date();
      tx.insert(reviewerSets).values({ ...source, id: deckId, title: source.title + " ? Missed concepts",
        methodType: "flashcards", createdAt: now.toISOString() }).run();
      cards.forEach(({ item, citation }, position) => {
        const id = randomUUID();
        tx.insert(studyItems).values({ ...item, id, reviewerSetId: deckId, position, itemType: "flashcard",
          prompt: "Explain " + item.prompt }).run();
        tx.insert(itemCitations).values({ ...citation, studyItemId: id }).run();
        tx.insert(srsStates).values(initialSrsState(id, now)).run();
      });
      tx.run(sql`INSERT INTO saved_gap (attempt_id, deck_id) VALUES (${attemptId}, ${deckId})`);
      return { deckId, count: cards.length };
    }, { behavior: "immediate" });
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
