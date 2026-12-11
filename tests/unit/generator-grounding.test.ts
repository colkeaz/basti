import { afterEach, describe, expect, it, vi } from "vitest";
import * as ai from "ai";
import { generateReviewer } from "@/lib/generator";
import { verifyGrounding } from "@/lib/generator/grounding";
import type { CandidateItem, SourceChunk } from "@/lib/generator/types";

vi.mock("ai", { spy: true });

const content = "Osmosis is the movement of water across a membrane.\nDiffusion moves particles down a gradient.";
const chunk: SourceChunk = {
  id: "chunk-a", materialId: "material-a", chunkIndex: 0, pageOrSlide: 2, sectionHeading: "Transport",
  charStart: 0, charEnd: content.length, content,
};
const request = { chunks: [chunk], methodType: "flashcards", materialType: "pdf", maxItems: 3 } as const;
const candidate: CandidateItem = { prompt: "What is osmosis?", answer: "the movement of water across a membrane", quoteExcerpt: content.split("\n")[0], sourceChunkId: chunk.id };

describe("reviewer grounding", () => {
  it("keeps exact substrings and reconstructs normalized citations as verbatim source", () => {
    const normalized = { ...candidate, quoteExcerpt: "OSMOSIS is the movement of water across a\n membrane" };
    const result = verifyGrounding([candidate, normalized], [chunk], "pdf");
    expect(result.unverifiedCount).toBe(0);
    expect(result.items).toHaveLength(2);
    expect(result.items[0]).toMatchObject({ quoteExcerpt: candidate.quoteExcerpt, locationLabel: "Page 2 · Transport" });
    expect(content).toContain(result.items[1].quoteExcerpt);
  });

  it("drops foreign chunks, altered claims, and changed math operators", () => {
    const mathChunk = { ...chunk, content: "The net result is x + y." };
    const result = verifyGrounding([
      { ...candidate, sourceChunkId: "another-material" },
      { ...candidate, quoteExcerpt: "Osmosis is the movement of rocks across a membrane." },
      { ...candidate, quoteExcerpt: "The net result is x - y." },
    ], [mathChunk], "pdf");
    expect(result).toEqual({ items: [], unverifiedCount: 3 });
  });

  it("generates deterministic study items with quotes for all three methods", async () => {
    for (const methodType of ["flashcards", "active_recall", "blurting"] as const) {
      const options = { ...request, methodType };
      const result = await generateReviewer(options, "offline", false);
      expect(result.items.length).toBeGreaterThan(0);
      expect(result.unverifiedCount).toBe(0);
      expect(result.privacyScope).toBe("local");
      for (const item of result.items) expect(content).toContain(item.quoteExcerpt);
      expect(await generateReviewer(options, "offline", false)).toEqual(result);
    }
  });

  it("requires consent before invoking any external adapter", async () => {
    await expect(generateReviewer(request, "llm", false)).rejects.toMatchObject({ code: "LLM_CONSENT_REQUIRED" });
  });
});

describe("Ollama reviewer generation", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each([
    [undefined, "http://127.0.0.1:11434/api/chat"],
    ["  http://127.0.0.1:11435/  ", "http://127.0.0.1:11435/api/chat"],
    ["http://localhost:11435///", "http://localhost:11435/api/chat"],
  ])("uses the loopback endpoint for %s", async (baseUrl, expectedEndpoint) => {
    vi.stubEnv("BASTI_OLLAMA_MODEL", "basti-test");
    vi.stubEnv("BASTI_OLLAMA_BASE_URL", baseUrl);
    const source = { ...chunk, id: "68f16586-ed26-4924-95f0-e748887e1623" };
    const item = { ...candidate, sourceChunkId: source.id };
    const fetchMock = vi.fn().mockResolvedValue(Response.json({
      message: { content: JSON.stringify({ items: [item] }) },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await generateReviewer({ ...request, chunks: [source] }, "llm", true);

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(expectedEndpoint, expect.objectContaining({
      method: "POST", redirect: "error",
    }));
    expect(result.items).toEqual([expect.objectContaining({ ...item, groundingStatus: "verified" })]);
    expect(result.privacyScope).toBe("local");
  });

  it.each(["http://example.com:11435", "https://localhost:11435", "malformed-url"])(
    "rejects %s before sending source text",
    async (baseUrl) => {
      vi.stubEnv("BASTI_OLLAMA_MODEL", "basti-test");
      vi.stubEnv("BASTI_OLLAMA_BASE_URL", baseUrl);
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      await expect(generateReviewer(request, "llm", true)).rejects.toMatchObject({
        status: 400,
        code: "INVALID_LLM_URL",
      });
      expect(fetchMock).not.toHaveBeenCalled();
    },
  );

  it("caps serialized input across excerpts, including multibyte text and JSON escapes", async () => {
    vi.stubEnv("BASTI_OLLAMA_MODEL", "basti-test");
    vi.stubEnv("BASTI_OLLAMA_BASE_URL", undefined);
    const chunks = Array.from({ length: 12 }, (_, index) => ({
      ...chunk,
      id: "source-" + index,
      content: '學😀"\\\n'.repeat(300),
    }));
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(Response.json({
      message: { content: '{"items":[]}' },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const title = "學😀 Notes";
    const materialsById = { [chunk.materialId]: { title, fileType: "pdf" as const } };
    await expect(generateReviewer({ ...request, chunks, materialsById }, "llm", true)).resolves.toMatchObject({
      items: [],
      unverifiedCount: 0,
      privacyScope: "local",
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0];
    const { messages } = JSON.parse(String(init?.body)) as { messages: { content: string }[] };
    expect(messages.reduce((bytes, message) => bytes + Buffer.byteLength(message.content), 0))
      .toBeLessThanOrEqual(4_000);
    const { sources } = JSON.parse(messages[1].content) as { sources: { id: string; sourceTitle: string; content: string }[] };
    expect(sources.length).toBeGreaterThan(0);
    expect(sources.length).toBeLessThan(chunks.length);
    for (const source of sources) {
      expect(source.sourceTitle).toBe(title);
      expect(chunks.find(({ id }) => id === source.id)?.content.startsWith(source.content)).toBe(true);
      expect(source.content).not.toMatch(/[\uD800-\uDBFF]$/u);
    }
  });
});

it("reports external privacy scope for gateway generation", async () => {
  vi.stubEnv("BASTI_OLLAMA_MODEL", undefined);
  vi.stubEnv("BASTI_LLM_MODEL", "test/model");
  vi.stubEnv("AI_GATEWAY_API_KEY", "test-key");
  const generateText = vi.mocked(ai.generateText);
  generateText.mockResolvedValueOnce({ output: { items: [] } } as Awaited<ReturnType<typeof ai.generateText>>);
  try {
    await expect(generateReviewer(request, "llm", true)).resolves.toMatchObject({
      items: [],
      unverifiedCount: 0,
      privacyScope: "external",
    });
    expect(generateText).toHaveBeenCalledTimes(1);
  } finally {
    generateText.mockReset();
    vi.unstubAllEnvs();
  }
});

it("rejects a fabricated answer and a real quote outside the submitted excerpt", () => {
  const longerSource = { ...chunk, content: content + " The moon is a satellite." };
  const fabricated = { ...candidate, answer: "Water becomes oxygen." };
  const disclosed = { ...candidate, prompt: candidate.quoteExcerpt };
  const outsideExcerpt = { ...candidate, quoteExcerpt: "The moon is a satellite.", answer: "a satellite" };
  expect(verifyGrounding([fabricated, outsideExcerpt, disclosed], [chunk], "pdf", undefined, false, true))
    .toEqual({ items: [], unverifiedCount: 3 });
  expect(verifyGrounding([outsideExcerpt], [longerSource], "pdf", undefined, false, true).items).toHaveLength(1);
});
