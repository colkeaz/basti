import { randomUUID } from "node:crypto";
import { getDb } from "@/db";
import { blurtAttempts } from "@/db/schema";
import { getReviewer } from "@/db/study";
import { ApiError, errorResponse, readJson } from "@/lib/api-error";
import { evaluateBlurt } from "@/lib/blurting";
import type { BlurtEvaluationResponse } from "@/lib/dto";
import { blurtSchema } from "@/lib/validation";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const input = blurtSchema.parse(await readJson(request));
    const db = getDb();
    const response: BlurtEvaluationResponse = db.transaction((tx) => {
      const detail = getReviewer(input.reviewerSetId);
      if (detail.set.methodType !== "blurting") {
        throw new ApiError(422, "WRONG_REVIEWER_METHOD", "Choose a blurting reviewer set.");
      }
      const section = input.sectionLabel.toLowerCase();
      const entireSet = section === "all sections" || section === detail.set.title.toLowerCase();
      const concepts = detail.items.flatMap((item) => {
        if (item.groundingStatus !== "verified" || item.itemType !== "concept") return [];
        const citation = item.citations.find(({ locationLabel }) =>
          entireSet || locationLabel.toLowerCase() === section
          || locationLabel.toLowerCase().split(" · ").includes(section));
        if (!citation) return [];
        return [{ ...citation, concept: item.prompt, supportingText: item.answer, studyItemId: item.id }];
      });
      if (!concepts.length) throw new ApiError(422, "NO_CONCEPTS", "There are no grounded concepts in this section.");
      const result = evaluateBlurt(input.userText, concepts);
      const attemptId = randomUUID();
      tx.insert(blurtAttempts).values({
        id: attemptId, reviewerSetId: input.reviewerSetId, sectionLabel: input.sectionLabel,
        userText: input.userText, durationSeconds: input.durationSeconds, coverageScore: result.coverageScore,
        gapReportJson: JSON.stringify(result), createdAt: new Date().toISOString(),
      }).run();
      return { attemptId, ...result };
    }, { behavior: "immediate" });
    return Response.json(response);
  } catch (error) {
    return errorResponse(error);
  }
}
