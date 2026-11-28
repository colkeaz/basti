import { describe, expect, it } from "vitest";
import { evaluateDiagnostic } from "@/lib/diagnostic";
import { diagnosticSchema } from "@/lib/validation";

const input = { domain: "general", materialType: "concepts_prose", daysUntilExam: 2, familiarity: "beginner", dailyMinutes: 30 } as const;

describe("study method diagnostic", () => {
  it("prioritizes blurting and active recall for prose with a short timeline", () => {
    const result = evaluateDiagnostic(input);
    expect(result.primaryMethodKey).toBe("blurting");
    expect(result.secondaryMethodKey).toBe("active_recall");
    expect(result.cadence).toContain("18 minutes");
    expect(result.citations.length).toBeGreaterThan(0);
  });

  it("prioritizes spaced repetition for facts with time to space practice", () => {
    expect(evaluateDiagnostic({ ...input, materialType: "facts_terms", daysUntilExam: 3 }).primaryMethodKey)
      .toBe("flashcards");
  });

  it("recommends mixed problem types and self-explanation for problem solving", () => {
    const result = evaluateDiagnostic({ ...input, domain: "stem", materialType: "problem_solving" });
    expect(result.primaryMethod).toBe("Interleaved Practice");
    expect(result.secondaryMethod).toBe("Feynman Self-Explanation");
  });

  it("rejects invalid enum values and out-of-range inputs", () => {
    expect(diagnosticSchema.safeParse({ ...input, domain: "math", dailyMinutes: -1 }).success).toBe(false);
  });
});
