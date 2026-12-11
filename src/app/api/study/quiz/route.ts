import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { getReviewer } from "@/db/study";
import { ApiError, errorResponse, readJson } from "@/lib/api-error";
import { idSchema } from "@/lib/validation";

const answersSchema = z.record(idSchema, z.int().min(0).max(3));
const quizSchema = z.object({ reviewerSetId: idSchema, runId: idSchema, answers: answersSchema });
export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const input = quizSchema.parse(await readJson(request));
    const result = getDb().transaction((tx) => {
      const { set, items } = getReviewer(input.reviewerSetId);
      if (set.methodType !== "quiz") throw new ApiError(422, "NOT_QUIZ", "This activity is not a quiz.");
      const previous = tx.get<{ reviewerSetId: string; answersJson: string }>(sql`
        SELECT reviewer_set_id AS reviewerSetId, answers_json AS answersJson FROM quiz_run WHERE id = ${input.runId}`);
      if (previous && previous.reviewerSetId !== set.id) throw new ApiError(409, "RUN_EXISTS", "Start a new quiz attempt.");
      const answers = previous ? answersSchema.parse(JSON.parse(previous.answersJson)) : input.answers;
      const selected = items.filter(({ id }) => Object.hasOwn(answers, id));
      if (!selected.length || (!previous && selected.length !== Object.keys(answers).length)) {
        throw new ApiError(409, "QUIZ_CHANGED", "The quiz changed. Reload it to continue.");
      }
      const now = new Date().toISOString();
      if (!previous) tx.run(sql`INSERT INTO quiz_run (id, reviewer_set_id, answers_json)
        VALUES (${input.runId}, ${set.id}, ${JSON.stringify(answers)})`);
      const questions = selected.map((item) => {
        const { options } = z.object({ options: z.array(z.string()).length(4) }).parse(JSON.parse(item.metadataJson ?? "{}"));
        const correct = options.indexOf(item.answer);
        const chosen = answers[item.id];
        const passed = correct === chosen;
        if (!previous) tx.run(sql`INSERT INTO practice_attempt (id, study_item_id, rating, created_at)
          VALUES (${randomUUID()}, ${item.id}, ${passed ? 3 : 1}, ${now})`);
        return { id: item.id, chosen, correct, passed, citations: item.citations };
      });
      return { score: questions.filter(({ passed }) => passed).length, questions };
    }, { behavior: "immediate" });
    return Response.json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
