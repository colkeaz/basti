export interface BlurtConcept {
  concept: string;
  aliases?: string[];
  supportingText: string;
  sourceChunkId: string;
  locationLabel: string;
  quoteExcerpt: string;
  studyItemId?: string;
}

export interface BlurtConceptResult extends Omit<BlurtConcept, "supportingText" | "aliases"> {
  status: "recalled" | "partial" | "missed";
  matchedKeywords: string[];
  missingKeywords: string[];
}

export interface BlurtEvaluation {
  coverageScore: number;
  recalled: BlurtConceptResult[];
  partial: BlurtConceptResult[];
  missed: BlurtConceptResult[];
}

const stopWords = new Set("a an and are as at be been but by can could did do does for from had has have how if in into is it its may might of on or our should so than that the their them then there these this those to was were what when where which who why will with would you your".split(" "));

function stem(word: string): string {
  if (word.length > 5 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3).replace(/(.)\1$/u, "$1");
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2).replace(/(.)\1$/u, "$1");
  if (word.length > 3 && word.endsWith("s") && !/(?:ss|us|is)$/u.test(word)) return word.slice(0, -1);
  return word;
}

function tokenize(text: string): string[] {
  return text.normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)?.filter((word) => !stopWords.has(word)) ?? [];
}

function phrasePositions(values: string[], phrase: string[]): number[] {
  if (!phrase.length) return [];
  const positions: number[] = [];
  for (let index = 0; index <= values.length - phrase.length; index += 1) {
    if (phrase.every((word, offset) => values[index + offset] === word)) positions.push(index);
  }
  return positions;
}

export function evaluateBlurt(userText: string, concepts: readonly BlurtConcept[]): BlurtEvaluation {
  const studentWords = tokenize(userText).map(stem);
  const result: BlurtEvaluation = { coverageScore: 0, recalled: [], partial: [], missed: [] };
  for (const { supportingText, aliases = [], ...concept } of concepts) {
    const termWords = new Set([concept.concept, ...aliases].flatMap(tokenize).map(stem));
    const keywords = [...new Map(tokenize(supportingText).filter((word) => !termWords.has(stem(word)))
      .map((word) => [stem(word), word])).entries()]
      .sort((left, right) => right[1].length - left[1].length).slice(0, 8);
    const starts = [concept.concept, ...aliases].flatMap((term) => phrasePositions(studentWords, tokenize(term).map(stem)));
    let context = new Set<string>();
    let best = -1;
    for (const start of starts) {
      const candidate = new Set(studentWords.slice(Math.max(0, start - 16), start + 32));
      const hits = keywords.filter(([root]) => candidate.has(root)).length;
      if (hits > best) {
        best = hits;
        context = candidate;
      }
    }
    const matchedKeywords = keywords.filter(([root]) => context.has(root)).map(([, word]) => word);
    const missingKeywords = keywords.filter(([root]) => !context.has(root)).map(([, word]) => word);
    const status = starts.length === 0 ? "missed"
      : matchedKeywords.length >= Math.ceil(keywords.length / 2) ? "recalled" : "partial";
    result[status].push({ ...concept, status, matchedKeywords, missingKeywords });
  }
  if (concepts.length) result.coverageScore = (result.recalled.length + result.partial.length * 0.5) / concepts.length;
  return result;
}
