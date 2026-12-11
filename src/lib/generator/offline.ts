import type { CandidateItem, GenerationRequest, ReviewerGenerator, SourceChunk } from "./types";

const stopWords = new Set("about after again also and are because been before being between both can could does during each from have into like many might more most must only other over same should some such than that the their them then there these they this those through under upon very was were what when where which while will with would you your".split(" "));
const words = (value: string) => value.toLowerCase().match(/[\p{L}][\p{L}\p{M}-]{2,}/gu)?.filter((word) => !stopWords.has(word)) ?? [];

function excerpts(chunk: SourceChunk): string[] {
  // Use source spans, including list items and definition lines, as citation excerpts.
  return Array.from(chunk.content.matchAll(/[^\r\n.!?]+(?:[.!?]+(?=\s|$)|(?=[^.!?]|$))|[^\r\n]+/gu), (match) => match[0].trim())
    .filter((line) => line.length >= 12 && line.length <= 700 && words(line).length >= 2);
}

function draft(
  chunk: SourceChunk, quote: string, method: GenerationRequest["methodType"], importance: (word: string) => number,
): { item: CandidateItem; bonus: number } | undefined {
  const definition = /^([\p{L}\p{N}][\p{L}\p{M}\p{N} \-()/]{1,65}?)(?:\s+is defined as\s+|\s+(?:is|are|means|refers to)\s+|\s*[:–—]\s+)(.{5,})$/iu.exec(quote);
  const heading = chunk.sectionHeading;
  const keyWord = words(quote).sort((left, right) => importance(right) - importance(left) || right.length - left.length)[0];
  if (!keyWord) return;
  const token = [...quote.matchAll(/[\p{L}][\p{L}\p{M}-]{2,}/gu)].find((match) => match[0].toLowerCase() === keyWord);
  if (!token) return;
  const term = definition?.[1] ?? token[0];
  let prompt: string;
  let answer: string;
  if (method === "self_explanation") {
    prompt = "Explain " + term + " in your own words. What does it mean here, and how would you explain it to a classmate?";
    answer = quote;
  } else if (definition) {
    prompt = method === "blurting" ? term : "What is " + term + "?";
    answer = definition[2];
  } else if (method === "blurting") {
    prompt = term;
    answer = quote;
  } else if (method === "active_recall") {
    prompt = heading && words(heading).some((word) => word !== keyWord && words(quote).includes(word))
      ? "What does " + heading.slice(0, 140) + " say about " + term + "?"
      : "What detail does the source give about " + term + "?";
    answer = quote;
  } else {
    prompt = (quote.slice(0, token.index) + " […] " + quote.slice(token.index! + token[0].length)).trim();
    answer = token[0];
  }
  if (prompt.length > 500) return;
  return {
    item: { prompt, answer, sourceChunkId: chunk.id, quoteExcerpt: quote },
    bonus: definition ? 5 : heading ? 1 : 0,
  };
}

export const offlineGenerator: ReviewerGenerator = {
  generate({ chunks, methodType, maxItems }) {
    const frequencies = new Map<string, number>();
    for (const chunk of chunks) {
      for (const word of new Set(words(chunk.content))) frequencies.set(word, (frequencies.get(word) ?? 0) + 1);
    }
    const inverseFrequency = (word: string) => 1 + Math.log((chunks.length + 1) / ((frequencies.get(word) ?? 0) + 1));
    const perChunk = chunks.map((chunk) => {
      const counts = new Map<string, number>();
      for (const word of words(chunk.content)) counts.set(word, (counts.get(word) ?? 0) + 1);
      const importance = (word: string) => (1 + Math.log(counts.get(word) ?? 1)) * inverseFrequency(word);
      return excerpts(chunk).flatMap((quote) => {
        const candidate = draft(chunk, quote, methodType, importance);
        if (!candidate) return [];
        const salient = [...new Set(words(quote))].map(importance).sort((left, right) => right - left).slice(0, 5);
        const score = candidate.bonus + salient.reduce((sum, value) => sum + value, 0) / salient.length;
        return [{ item: candidate.item, score }];
      }).sort((left, right) => right.score - left.score);
    }).filter((queue) => queue.length);
    const selected: CandidateItem[] = [];
    const seen = new Set<string>();
    for (let round = 0; perChunk.some((queue) => queue.length > round); round += 1) {
      const candidates = perChunk.flatMap((queue) => queue[round] ?? []).sort((left, right) => right.score - left.score);
      for (const { item } of candidates) {
        const identity = (methodType === "flashcards" ? item.quoteExcerpt : item.prompt).toLowerCase();
        if (seen.has(identity)) continue;
        seen.add(identity);
        selected.push(item);
        if (selected.length >= maxItems) return selected;
      }
    }
    return selected;
  },
};
