import { ApiError } from "../api-error";
import type { PrivacyScope } from "../dto";
import type { GenerationMode, ItemType, StudyMethodType } from "../validation";
import { verifyGrounding } from "./grounding";
import { offlineGenerator } from "./offline";
import type { GenerationRequest, SourceChunk } from "./types";

export type { CandidateItem, GenerationRequest, GroundedItem, ReviewerGenerator, SourceChunk } from "./types";

export const itemTypeForMethod: Record<StudyMethodType, ItemType> = {
  flashcards: "flashcard",
  active_recall: "question",
  blurting: "concept",
  self_explanation: "question",
};

export function interleaveChunksByMaterial(chunks: readonly SourceChunk[]): readonly SourceChunk[] {
  const groups = new Map<string, SourceChunk[]>();
  for (const chunk of chunks) {
    const group = groups.get(chunk.materialId);
    if (group) group.push(chunk);
    else groups.set(chunk.materialId, [chunk]);
  }
  if (groups.size < 2) return chunks;
  const ordered: SourceChunk[] = [];
  let active = [...groups.values()];
  for (let index = 0; active.length; index += 1) {
    const remaining: SourceChunk[][] = [];
    for (const group of active) {
      ordered.push(group[index]);
      if (index + 1 < group.length) remaining.push(group);
    }
    active = remaining;
  }
  return ordered;
}

export async function generateReviewer(
  request: GenerationRequest,
  mode: GenerationMode,
  allowExternalLlm: boolean,
): Promise<ReturnType<typeof verifyGrounding> & { privacyScope: PrivacyScope; excerptCount: number }> {
  if (mode === "llm" && !process.env.BASTI_OLLAMA_MODEL?.trim() && !allowExternalLlm) {
    throw new ApiError(400, "LLM_CONSENT_REQUIRED", "Enable language model access for this material first.");
  }
  const chunks = request.chunks;
  const orderedRequest = { ...request, chunks };
  const { materialType, materialsById, includeMaterialTitleInCitation } = request;
  if (mode === "llm") {
    const { llmGenerator } = await import("./llm");
    const { candidates, privacyScope, excerpts } = await llmGenerator.generate(orderedRequest);
    return { ...verifyGrounding(candidates, excerpts, materialType, materialsById, includeMaterialTitleInCitation, true), privacyScope, excerptCount: excerpts.length };
  }
  const candidates = await offlineGenerator.generate(orderedRequest);
  return { ...verifyGrounding(candidates, chunks, materialType, materialsById, includeMaterialTitleInCitation), privacyScope: "local", excerptCount: chunks.length };
}
