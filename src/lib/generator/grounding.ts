import type { MaterialType } from "../validation";
import type { CandidateItem, GenerationRequest, GroundedItem, SourceChunk } from "./types";

const matchTokens = /[\p{L}\p{M}\p{N}]+|[$€£¥+−\-*/<>=&%^~√∑∞°±×÷≠≤≥]/gu;
const tokens = (value: string) => [...value.matchAll(matchTokens)];
const normalized = (value: string) => value.normalize("NFKC").toLowerCase();

function findQuote(content: string, excerpt: string): string | undefined {
  if (!excerpt.trim()) return;
  if (content.includes(excerpt)) return excerpt;
  const quoteTokens = tokens(excerpt).map((token) => normalized(token[0]));
  if (!quoteTokens.length) return;
  const sourceTokens = tokens(content);
  const sourceValues = sourceTokens.map((token) => normalized(token[0]));
  const exactWords = sourceValues.findIndex((token, index) =>
    token === quoteTokens[0] && quoteTokens.every((value, offset) => value === sourceValues[index + offset]),
  );
  if (exactWords < 0) return;
  const last = sourceTokens[exactWords + quoteTokens.length - 1];
  return content.slice(sourceTokens[exactWords].index, last.index! + last[0].length);
}

export function locationLabel(
  chunk: SourceChunk, fallbackType: MaterialType, materialsById?: GenerationRequest["materialsById"],
  includeMaterialTitleInCitation = false,
): string {
  const material = materialsById?.[chunk.materialId];
  const type = material?.fileType ?? fallbackType;
  const base = chunk.pageOrSlide == null ? "" : (type === "pptx" ? "Slide " : "Page ") + chunk.pageOrSlide;
  const location = [base, chunk.sectionHeading].filter(Boolean).join(" · ") || "Section " + (chunk.chunkIndex + 1);
  return includeMaterialTitleInCitation && material ? material.title + " · " + location : location;
}

export function verifyGrounding(
  candidates: readonly CandidateItem[],
  chunks: readonly SourceChunk[],
  type: MaterialType,
  materialsById?: GenerationRequest["materialsById"],
  includeMaterialTitleInCitation = false,
  exact = false,
): { items: GroundedItem[]; unverifiedCount: number } {
  const byId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const items: GroundedItem[] = [];
  let unverifiedCount = 0;
  const seen = new Set<string>();
  for (const candidate of candidates) {
    const chunk = byId.get(candidate.sourceChunkId);
    const quoteExcerpt = chunk && (exact
      ? chunk.content.includes(candidate.quoteExcerpt) ? candidate.quoteExcerpt : undefined
      : findQuote(chunk.content, candidate.quoteExcerpt));
    const key = candidate.prompt.toLowerCase().replace(/\s+/gu, " ");
    if (!chunk || !quoteExcerpt || (exact && !quoteExcerpt.includes(candidate.answer)) || (exact && (seen.has(key) || key.includes(candidate.answer.toLowerCase().replace(/\s+/gu, " "))))) {
      unverifiedCount += 1;
      continue;
    }
    seen.add(key);
    items.push({
      ...candidate, quoteExcerpt, groundingStatus: "verified",
      locationLabel: locationLabel(chunk, type, materialsById, includeMaterialTitleInCitation),
    });
  }
  return { items, unverifiedCount };
}
