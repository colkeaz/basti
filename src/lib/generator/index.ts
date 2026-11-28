import { ApiError } from "../api-error";
import type { PrivacyScope } from "../dto";
import type { GenerationMode, ItemType, StudyMethodType } from "../validation";
import { verifyGrounding } from "./grounding";
import { offlineGenerator } from "./offline";
import type { GenerationRequest } from "./types";

export type { CandidateItem, GenerationRequest, GroundedItem, ReviewerGenerator, SourceChunk } from "./types";

export const itemTypeForMethod: Record<StudyMethodType, ItemType> = {
  flashcards: "flashcard",
  active_recall: "question",
  blurting: "concept",
};

export async function generateReviewer(
  request: GenerationRequest,
  mode: GenerationMode,
  allowExternalLlm: boolean,
): Promise<ReturnType<typeof verifyGrounding> & { privacyScope: PrivacyScope }> {
  if (mode === "llm" && !allowExternalLlm) {
    throw new ApiError(400, "LLM_CONSENT_REQUIRED", "Enable language model access for this material first.");
  }
  if (mode === "llm") {
    const { llmGenerator } = await import("./llm");
    const { candidates, privacyScope } = await llmGenerator.generate(request);
    return { ...verifyGrounding(candidates, request.chunks, request.materialType), privacyScope };
  }
  const candidates = await offlineGenerator.generate(request);
  return { ...verifyGrounding(candidates, request.chunks, request.materialType), privacyScope: "local" };
}
