import type { ParsedSection } from "./parsers";

export interface ChunkDraft {
  chunkIndex: number;
  pageOrSlide: number | null;
  sectionHeading: string | null;
  charStart: number;
  charEnd: number;
  content: string;
}

const minTokens = 400;
const maxTokens = 800;
const overlap = 60;
// A bounded approximation without a model-specific tokenizer.
const tokenPattern = /[\p{L}\p{N}]{1,4}|[^\s\p{L}\p{N}]/gu;

export function chunkSections(sections: readonly ParsedSection[]): ChunkDraft[] {
  const chunks: ChunkDraft[] = [];
  let documentOffset = 0;
  for (const section of sections) {
    const text = section.text.replace(/\r\n?/gu, "\n").normalize("NFC");
    const tokens = text.matchAll(tokenPattern);
    let window: RegExpMatchArray[] = [];
    function emit(end: number) {
      const start = window[0].index!;
      const last = window[end - 1];
      const finish = last.index! + last[0].length;
      chunks.push({
        chunkIndex: chunks.length,
        pageOrSlide: section.pageOrSlide,
        sectionHeading: section.sectionHeading,
        charStart: documentOffset + start,
        charEnd: documentOffset + finish,
        content: text.slice(start, finish),
      });
    }
    // One token of lookahead gives the next boundary and avoids a duplicate final overlap.
    for (const token of tokens) {
      window.push(token);
      if (window.length !== maxTokens + 1) continue;
      let end = maxTokens;
      for (let candidate = maxTokens; candidate >= minTokens; candidate -= 1) {
        const before = window[candidate - 1];
        const gap = text.slice(before.index! + before[0].length, window[candidate].index);
        if (gap.includes("\n") || (/[.!?]/u.test(before[0]) && gap.length > 0)
          || (candidate === maxTokens && gap.length > 0)) {
          end = candidate;
          break;
        }
      }
      emit(end);
      let start = end - overlap;
      while (start < end && window[start - 1].index! + window[start - 1][0].length === window[start].index) start += 1;
      window = window.slice(start < end ? start : end - overlap);
    }
    if (window.length) emit(window.length);
    documentOffset += text.length + 1;
  }
  return chunks;
}
