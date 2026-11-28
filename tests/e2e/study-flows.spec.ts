import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { resolve } from "node:path";
import Database from "better-sqlite3";
import { expect, test as base, type APIRequestContext, type APIResponse, type Response } from "@playwright/test";
import type { GenerateReviewerResponse, MaterialUploadResponse, MaterialsResponse, ReviewerSetDetail } from "../../src/lib/dto";
import type { StudyMethodType } from "../../src/lib/validation";
import { invalidUploads, scannedPdf, studyNotes, testModel, validNotes } from "./fixtures/study-materials";

const test = base.extend<{ materialIds: Set<string> }>({
  materialIds: async ({ request }, use) => {
    const ids = new Set<string>();
    await use(ids);
    for (const id of ids) {
      const response = await request.delete(`/api/materials/${id}`);
      expect([200, 404], `cleanup failed for ${id}`).toContain(response.status());
    }
  },
});

const browserChannel = process.env.BASTI_E2E_BROWSER_CHANNEL;
if (browserChannel) test.use({ channel: browserChannel });

async function readJson<T>(response: APIResponse | Response): Promise<T> {
  expect(response.ok(), `${response.url()}: ${response.status()} ${await response.text()}`).toBe(true);
  return response.json();
}

async function trackUpload(response: APIResponse | Response, ids: Set<string>) {
  const body = await response.json().catch(() => null);
  if (typeof body?.materialId === "string") ids.add(body.materialId);
}

async function uploadNotes(request: APIRequestContext, materialIds: Set<string>) {
  const title = `Playwright watersheds ${randomUUID()}`;
  const uploaded = await readJson<MaterialUploadResponse>(await request.post("/api/materials", {
    multipart: { title, rawText: studyNotes + "\nStudy label: " + title },
  }));
  materialIds.add(uploaded.materialId);
  expect(uploaded).toMatchObject({ status: "ready", warnings: [] });
  return uploaded.materialId;
}

async function generateOffline(
  request: APIRequestContext, materialId: string, methodType: StudyMethodType, maxItems: number,
) {
  const result = await readJson<GenerateReviewerResponse>(await request.post("/api/reviewers/generate", {
    data: { materialId, methodType, generationMode: "offline", maxItems, allowExternalLlm: false },
  }));
  expect(result).toMatchObject({ itemCount: maxItems, unverifiedCount: 0 });
  return result.reviewerSetId;
}

async function readReviewer(request: APIRequestContext, id: string) {
  return readJson<ReviewerSetDetail>(await request.get(`/api/reviewers/${id}`));
}

const uploadErrors = {
  "spoofed.pdf": { status: 415, code: "INVALID_FILE_TYPE" },
  "truncated.pdf": { status: 422, code: "UNREADABLE_DOCUMENT" },
  "invalid-size.docx": { status: 413, code: "ARCHIVE_TOO_LARGE" },
  "unsafe-path.pptx": { status: 400, code: "UNSAFE_ARCHIVE" },
};

for (const file of invalidUploads) {
  const { status, code } = uploadErrors[file.name];
  test(`rejects ${file.name} with HTTP ${status} and leaves the library unchanged`, async ({ request, materialIds }) => {
    const title = `Invalid upload ${randomUUID()}`;
    const response = await request.post("/api/materials", { multipart: { title, file } });
    await trackUpload(response, materialIds);
    expect.soft(response.status(), await response.text()).toBe(status);
    expect.soft(await response.json()).toMatchObject({ code });

    const library = await readJson<MaterialsResponse>(await request.get("/api/materials", { params: { q: title } }));
    expect(library.materials).toEqual([]);
  });
}

for (const file of validNotes) {
  test(`ingests and cites valid ${file.name}`, async ({ request, materialIds }) => {
    const response = await request.post("/api/materials", {
      multipart: { title: `${file.name} ${randomUUID()}`, file },
    });
    await trackUpload(response, materialIds);
    const uploaded = await readJson<MaterialUploadResponse>(response);
    expect(uploaded).toMatchObject({ status: "ready", warnings: [] });
    expect(uploaded.chunkCount).toBeGreaterThan(0);

    const reviewer = await readReviewer(request, await generateOffline(request, uploaded.materialId, "flashcards", 1));
    expect(reviewer.items[0]).toMatchObject({
      groundingStatus: "verified",
      citations: [expect.objectContaining({
        sourceChunkId: expect.any(String),
        quoteExcerpt: expect.stringMatching(/Watershed|Tributary|Infiltration|Runoff/),
        locationLabel: expect.stringMatching(file.name.endsWith(".pptx") ? /^Slide 1\b/ : /Watersheds|Section \d+|Page \d+/),
      })],
    });
  });
}

test("raster-only PDF is accepted with an actionable optical character recognition warning", async ({ page, materialIds }) => {
  await page.goto("/library");
  const uploadPosted = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/materials" && response.request().method() === "POST",
  );
  await page.getByLabel("Choose study material file").setInputFiles(scannedPdf);
  const response = await uploadPosted;
  await trackUpload(response, materialIds);

  const upload = await readJson<MaterialUploadResponse>(response);
  expect(upload).toMatchObject({ status: "needs_ocr_warning", pageCount: 1, chunkCount: 0 });
  expect(upload.warnings.join(" ")).toMatch(/optical character recognition|\bOCR\b/i);
  await expect(page.getByText("Low-text / Scanned PDF detected")).toBeVisible();
  await page.getByRole("button", { name: "Switch to Paste Fallback" }).click();
  await expect(page.getByRole("textbox", { name: /lecture notes or chapter text/i })).toBeVisible();
});

test("drops generated citations with an absent quote or an unknown source chunk", async ({ request, materialIds }) => {
  expect(process.env.BASTI_OLLAMA_MODEL, "Start the Playwright web server with the fixture model from handoff 04.").toBe(testModel);
  const materialId = await uploadNotes(request, materialIds);
  const modelBaseUrl = new URL(process.env.BASTI_OLLAMA_BASE_URL?.trim() || "http://127.0.0.1:11434");
  if (modelBaseUrl.protocol !== "http:" || !["127.0.0.1", "localhost"].includes(modelBaseUrl.hostname)
    || modelBaseUrl.username || modelBaseUrl.password || modelBaseUrl.search || modelBaseUrl.hash) {
    throw new Error("BASTI_OLLAMA_BASE_URL must be a loopback HTTP URL for the grounding fixture.");
  }
  const chatPath = modelBaseUrl.pathname.replace(/\/+$/u, "") + "/api/chat";
  const modelPort = Number(modelBaseUrl.port || "80");
  const supportedPrompt = "Where does runoff flow?";
  let modelCalls = 0;
  const model = createServer(async (incoming, outgoing) => {
    try {
      if (incoming.method !== "POST" || incoming.url !== chatPath) {
        outgoing.writeHead(404).end();
        return;
      }
      const buffers: Buffer[] = [];
      for await (const data of incoming) buffers.push(Buffer.from(data));
      const input = JSON.parse(Buffer.concat(buffers).toString("utf8"));
      const { sources } = JSON.parse(input.messages[1].content);
      const source = sources[0];
      const quoteExcerpt = "Runoff is water that flows over the land surface after precipitation.";
      if (input.model !== testModel || !source.content.includes(quoteExcerpt)) {
        outgoing.writeHead(400).end();
        return;
      }

      modelCalls += 1;
      const supported = {
        prompt: supportedPrompt,
        answer: "Over the land surface.",
        sourceChunkId: source.id,
        quoteExcerpt,
      };
      const items = [
        supported,
        { ...supported, prompt: "Unsupported quote", quoteExcerpt: "Runoff flows uphill after sunlight." },
        { ...supported, prompt: "Unknown source", sourceChunkId: "00000000-0000-4000-8000-000000000001" },
      ];
      outgoing.writeHead(200, { "Content-Type": "application/json" })
        .end(JSON.stringify({ message: { content: JSON.stringify({ items }) } }));
    } catch {
      outgoing.writeHead(400).end();
    }
  });
  await new Promise<void>((ready, fail) => {
    model.once("error", fail);
    model.listen(modelPort, modelBaseUrl.hostname, ready);
  });

  try {
    const response = await request.post("/api/reviewers/generate", {
      data: { materialId, methodType: "flashcards", generationMode: "llm", maxItems: 3, allowExternalLlm: true },
    });
    const result = await readJson<GenerateReviewerResponse>(response);
    expect(modelCalls).toBe(1);
    expect(result).toMatchObject({ itemCount: 1, unverifiedCount: 2 });

    const reviewer = await readReviewer(request, result.reviewerSetId);
    expect(reviewer.items).toEqual([expect.objectContaining({
      prompt: supportedPrompt,
      groundingStatus: "verified",
      citations: [expect.objectContaining({ quoteExcerpt: expect.stringContaining("Runoff is water") })],
    })]);
  } finally {
    await new Promise<void>((closed, fail) => model.close((error) => error ? fail(error) : closed()));
  }
});

test("recovers an unsent blurt after reload and clears it after keyboard submission", async ({ page, request, materialIds }) => {
  const materialId = await uploadNotes(request, materialIds);
  const setId = await generateOffline(request, materialId, "blurting", 2);
  const detail = await readReviewer(request, setId);
  const excerpt = detail.items[0].citations[0].quoteExcerpt;
  const key = `basti:blurt-draft:${setId}`;
  const draft = "Water collects downhill.\nA tributary feeds a larger stream.";
  const canvas = page.getByRole("textbox", { name: "Free-recall writing area" });

  await page.goto(`/study/${setId}`);
  await expect(canvas).toBeVisible();
  await expect(page.getByText(excerpt, { exact: true })).toBeHidden();
  await canvas.fill(draft);
  await expect.poll(() => page.evaluate((draftKey) => localStorage.getItem(draftKey), key)).toBe(draft);
  await page.reload();
  await expect(canvas).toHaveValue(draft);
  await expect(page.getByText("Recovered your unsaved blurt draft from local storage")).toBeVisible();
  await expect(page.getByText(excerpt, { exact: true })).toBeHidden();

  const evaluated = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/study/blurting/evaluate" && response.request().method() === "POST",
  );
  await canvas.press("Control+Enter");
  expect((await evaluated).ok()).toBe(true);
  await expect.poll(() => page.evaluate((draftKey) => localStorage.getItem(draftKey), key)).toBeNull();
});

test("flips, opens source, escapes, and grades four cards using only the keyboard", async ({ page, request, materialIds }) => {
  const materialId = await uploadNotes(request, materialIds);
  const setId = await generateOffline(request, materialId, "flashcards", 4);
  const detail = await readReviewer(request, setId);
  const drawer = page.getByRole("dialog", { name: "Flashcard Source Provenance" });

  await page.goto(`/study/${setId}`);
  for (const [index, item] of detail.items.entries()) {
    await expect(page.getByRole("heading", { name: item.prompt, exact: true })).toBeVisible();
    await expect(page.getByText("Recall Prompt", { exact: true })).toBeVisible();
    await page.keyboard.press("Space");
    await expect(page.getByText("Answer Revealed", { exact: true })).toBeVisible();
    await expect(page.getByText(item.answer, { exact: true })).toBeVisible();

    await page.keyboard.press("c");
    await expect(drawer).toBeVisible();
    await expect(drawer.locator("blockquote").filter({ hasText: item.citations[0].quoteExcerpt })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();

    const reviewPosted = page.waitForResponse((response) =>
      new URL(response.url()).pathname === "/api/study/srs/review" && response.request().method() === "POST",
    );
    const rating = index + 1;
    await page.keyboard.press(String(rating));
    const reviewed = await reviewPosted;
    expect(reviewed.request().postDataJSON()).toMatchObject({ studyItemId: item.id, rating });
    expect(reviewed.ok(), await reviewed.text()).toBe(true);
  }
  await expect(page.getByRole("heading", { name: "Deck Complete" })).toBeVisible();
});

test("hard deletes the material and all persisted study records it owns", async ({ request, materialIds }) => {
  const materialId = await uploadNotes(request, materialIds);
  const deckId = await generateOffline(request, materialId, "flashcards", 1);
  const blurtId = await generateOffline(request, materialId, "blurting", 1);
  const { items: [card] } = await readReviewer(request, deckId);
  const { items: [concept] } = await readReviewer(request, blurtId);
  expect((await request.post("/api/study/srs/review", {
    data: { studyItemId: card.id, rating: 3, algorithm: "fsrs", durationMs: 1000 },
  })).ok()).toBe(true);
  expect((await request.post("/api/study/blurting/evaluate", {
    data: { reviewerSetId: blurtId, userText: "A watershed drains into a common outlet.", durationSeconds: 10 },
  })).ok()).toBe(true);

  const rows = [
    ["material", "id", materialId],
    ["source_chunk", "material_id", materialId],
    ["reviewer_set", "material_id", materialId],
    ["study_item", "reviewer_set_id", deckId],
    ["study_item", "reviewer_set_id", blurtId],
    ["item_citation", "study_item_id", card.id],
    ["item_citation", "study_item_id", concept.id],
    ["srs_state", "study_item_id", card.id],
    ["review_log", "study_item_id", card.id],
    ["blurt_attempt", "reviewer_set_id", blurtId],
  ];
  const db = new Database(resolve(process.env.BASTI_DB_PATH ?? "./data/basti.db"), { readonly: true, fileMustExist: true });
  try {
    const counts = rows.map(([table, column, id]) => ({
      label: `${table} for ${id}`,
      count: () => db.prepare(`SELECT COUNT(*) FROM ${table} WHERE ${column} = ?`).pluck().get(id) as number,
    }));
    for (const row of counts) expect(row.count(), row.label).toBeGreaterThan(0);

    const deleted = await readJson<{ deleted: true; deletedReviewerSetIds: string[] }>(
      await request.delete(`/api/materials/${materialId}`),
    );
    expect(deleted).toEqual({
      deleted: true,
      deletedReviewerSetIds: expect.arrayContaining([deckId, blurtId]),
    });
    expect(deleted.deletedReviewerSetIds).toHaveLength(2);
    materialIds.delete(materialId);

    for (const row of counts) expect(row.count(), row.label).toBe(0);
    for (const setId of [deckId, blurtId]) {
      expect((await request.get(`/api/reviewers/${setId}`)).status()).toBe(404);
    }
  } finally {
    db.close();
  }
});
