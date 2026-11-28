import { describe, expect, it } from "vitest";
import { evaluateBlurt, type BlurtConcept } from "@/lib/blurting";

function concept(name: string, supportingText: string, aliases: string[] = []): BlurtConcept {
  return { concept: name, supportingText, aliases, sourceChunkId: name, locationLabel: "Page 2", quoteExcerpt: supportingText };
}

describe("blurting gap checker", () => {
  const concepts = [
    concept("Osmosis", "Water molecules move across a membrane."),
    concept("Diffusion", "Particles move along a concentration gradient."),
    concept("Active transport", "Requires energy."),
  ];

  it("returns recalled, partial, and missed concepts with source locations", () => {
    const result = evaluateBlurt("Osmosis moves water molecules through a membrane. I also remember diffusion.", concepts);
    expect(result.recalled.map((entry) => entry.concept)).toEqual(["Osmosis"]);
    expect(result.partial.map((entry) => entry.concept)).toEqual(["Diffusion"]);
    expect(result.missed[0]).toMatchObject({ concept: "Active transport", locationLabel: "Page 2" });
    expect(result.coverageScore).toBe(0.5);
  });

  it("accepts aliases and whole words, including light stemming", () => {
    const targets = [concept("Outer layer", "Protects cells.", ["membrane"])];
    expect(evaluateBlurt("The membranes protect cells.", targets).recalled).toHaveLength(1);
    expect(evaluateBlurt("The semimembrane protects cells.", targets).missed).toHaveLength(1);
  });

  it("handles empty attempts and empty reviewer concepts", () => {
    expect(evaluateBlurt("", concepts).missed).toHaveLength(3);
    expect(evaluateBlurt("", []).coverageScore).toBe(0);
  });
});
