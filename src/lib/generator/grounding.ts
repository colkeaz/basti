import type { MaterialType } from "../validation";
import type { CandidateItem, GroundedItem, SourceChunk } from "./types";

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

export function locationLabel(chunk: SourceChunk, type: MaterialType): string {
  const base = chunk.pageOrSlide == null ? "" : (type === "pptx" ? "Slide " : "Page ") + chunk.pageOrSlide;
  return [base, chunk.sectionHeading].filter(Boolean).join(" · ") || "Section " + (chunk.chunkIndex + 1);
}

export function verifyGrounding(
  candidates: readonly CandidateItem[],
  chunks: readonly SourceChunk[],
  type: MaterialType,
): { items: GroundedItem[]; unverifiedCount: number } {
  const byId = new Map(chunks.map((chunk) => [chunk.id, chunk]));
  const items: GroundedItem[] = [];
  let unverifiedCount = 0;
  for (const candidate of candidates) {
    const chunk = byId.get(candidate.sourceChunkId);
    const quoteExcerpt = chunk && findQuote(chunk.content, candidate.quoteExcerpt);
    if (!chunk || !quoteExcerpt) {
      unverifiedCount += 1;
      continue;
    }
    items.push({ ...candidate, quoteExcerpt, locationLabel: locationLabel(chunk, type), groundingStatus: "verified" });
  }
  return { items, unverifiedCount };
}
