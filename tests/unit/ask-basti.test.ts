import { expect, it } from "vitest";
import { prepareAsk, validateArtifact } from "@/lib/generator/ask";
import type { SourceChunk } from "@/lib/generator/types";

const quote = "Evaporation happens when liquid water changes into vapor at the surface.";
const chunks: SourceChunk[] = [{ id: "a", materialId: "first", sectionHeading: "Evaporation",
  pageOrSlide: null, content: quote, charStart: 0, charEnd: quote.length, chunkIndex: 0 }];
const question = { source: 1, quote, question: "What change happens during evaporation?",
  answer: "liquid water changes into vapor", distractors: ["gas becomes liquid", "liquid becomes ice", "ice becomes liquid"] };

it("recognizes natural quiz and guide requests and asks for format when unclear", () => {
  expect(prepareAsk("Make me an eight-question quiz on Chapter 3")).toEqual({ format: "quiz", focus: "Chapter 3", count: 8 });
  expect(prepareAsk("Make a study guide from these notes")).toMatchObject({ format: "study_guide", focus: "these notes" });
  expect(prepareAsk("Make an 8-question quiz from this guide", undefined, "Evaporation")).toEqual({ format: "quiz", focus: "Evaporation", count: 8 });
  expect(prepareAsk("Can you help me with my course?").format).toBeUndefined();
});

it("rejects wrong excerpts, duplicate questions, and choices leaked by the prompt", () => {
  expect(validateArtifact({ items: [question, question, { ...question, source: 2 },
    { ...question, quote: "This quote was never in the notes." },
    { ...question, question: "What changes when liquid water changes into vapor?" },
    { ...question, distractors: ["Ice becomes liquid", "ice becomes liquid", "water freezes"] }] }, "quiz", chunks, 8)).toHaveLength(1);
});
