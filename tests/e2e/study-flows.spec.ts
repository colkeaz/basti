import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { resolve } from "node:path";
import Database from "better-sqlite3";
import { expect, test as base, type APIRequestContext, type APIResponse, type Response } from "@playwright/test";
import type { AssignMaterialSpaceResponse, DeleteMaterialResponse, DeleteSpaceResponse, GenerateReviewerResponse, MaterialUploadResponse, MaterialsResponse, ReviewerSetDetail, SpaceSummary } from "../../src/lib/dto";
import type { StudyMethodType } from "../../src/lib/validation";
import { invalidUploads, scannedPdf, studyNotes, testModel, validNotes } from "./fixtures/study-materials";

const test = base.extend<{ materialIds: Set<string>; spaceIds: Set<string> }>({
  spaceIds: async ({ request }, use) => {
    const ids = new Set<string>();
    await use(ids);
    for (const id of ids) {
      const response = await request.delete("/api/spaces/" + id);
      expect([200, 404], "Space cleanup failed for " + id).toContain(response.status());
    }
  },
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
  await page.goto("/library?tab=notes");
  const uploadPosted = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/materials" && response.request().method() === "POST",
  );
  await page.getByLabel("Choose study material files").setInputFiles(scannedPdf);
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
        answer: quoteExcerpt,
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

    const deleted = await readJson<DeleteMaterialResponse>(
      await request.delete(`/api/materials/${materialId}`),
    );
    expect(deleted).toEqual({
      deleted: true,
      deletedReviewerSetIds: [deckId, blurtId].sort(),
      deletedStudyItemIds: [card.id, concept.id].sort(),
    });
    materialIds.delete(materialId);

    for (const row of counts) expect(row.count(), row.label).toBe(0);
    for (const setId of [deckId, blurtId]) {
      expect((await request.get(`/api/reviewers/${setId}`)).status()).toBe(404);
    }
  } finally {
    db.close();
  }
});

async function listSpaceMaterials(request: APIRequestContext, spaceId: string) {
  return (await readJson<MaterialsResponse>(await request.get("/api/materials", {
    params: { spaceId, limit: 50 },
  }))).materials;
}

test("creates a Course Space, ingests a mixed batch, and studies all or selected lectures", async ({ page, request, spaceIds }) => {
  test.setTimeout(60_000);
  const title = "Field Methods " + randomUUID();
  await page.goto("/library?tab=notes");
  await page.getByRole("button", { name: "New Space" }).click();
  const createDialog = page.getByRole("dialog", { name: "Create Course Space" });
  await createDialog.getByLabel("Space Title").fill(title);
  const createPosted = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/spaces" && response.request().method() === "POST",
  );
  await createDialog.getByRole("button", { name: "Create Space" }).click();
  const space = await readJson<SpaceSummary>(await createPosted);
  spaceIds.add(space.id);
  expect(space.title).toBe(title);
  await expect(page.getByRole("heading", { name: title, exact: true })).toBeVisible();

  const files = [
    { name: "Map Reading.md", mimeType: "text/markdown", buffer: Buffer.from("# Map Reading\n\nContour lines connect points at the same elevation.\n") },
    { name: "Soil Survey.txt", mimeType: "text/plain", buffer: Buffer.from("Porosity is the fraction of a soil sample occupied by voids.\n") },
    validNotes.find((file) => file.name.endsWith(".docx"))!,
  ];
  const invalid = invalidUploads.find((file) => file.name === "spoofed.pdf")!;
  await page.getByLabel("Choose study material files").setInputFiles([...files, invalid]);
  for (const file of files) {
    const row = page.getByRole("listitem").filter({ has: page.getByText(file.name, { exact: true }) });
    await expect(row.getByText(/Ingested \([1-9]\d* chunks?\)/)).toBeVisible();
  }
  const failed = page.getByRole("listitem").filter({ has: page.getByText(invalid.name, { exact: true }) });
  await expect(failed.getByText("Failed", { exact: true })).toBeVisible();
  await expect(page.getByText("Uploaded 4 of 4 files", { exact: true })).toBeVisible();

  const uploaded = await listSpaceMaterials(request, space.id);
  const expectedTitles = files.map(({ name }) => name.replace(/\.[^.]+$/, "")).sort();
  expect(uploaded.map(({ title: lecture }) => lecture).sort()).toEqual(expectedTitles);
  expect(uploaded.every(({ status }) => status === "ready")).toBe(true);
  await expect(page.getByText("3 of 3 lectures selected", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "FSRS / SM-2 Flashcards", exact: true }).click();
  const generate = async (reviewerTitle: string, expectedMaterialIds: string[]) => {
    await page.getByLabel("Custom Reviewer Title (Optional)").fill(reviewerTitle);
    const posted = page.waitForResponse((response) =>
      new URL(response.url()).pathname === "/api/reviewers/generate" && response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Generate Space Reviewer", exact: true }).click();
    const response = await posted;
    const payload = response.request().postDataJSON();
    expect(payload).toMatchObject({ spaceId: space.id, methodType: "flashcards", generationMode: "offline" });
    expect([...payload.materialIds].sort()).toEqual([...expectedMaterialIds].sort());
    return readJson<GenerateReviewerResponse>(response);
  };

  const all = await generate("All Field Methods Lectures", uploaded.map(({ id }) => id));
  const before = await readReviewer(request, all.reviewerSetId);
  expect(before.set.sourceMaterialTitles.slice().sort()).toEqual(expectedTitles);

  const removed = uploaded.find(({ title: lecture }) => lecture === "Soil Survey")!;
  await page.getByRole("checkbox", { name: /Soil Survey/ }).uncheck();
  await expect(page.getByText("2 of 3 lectures selected", { exact: true })).toBeVisible();
  const selected = await generate("Selected Field Methods Lectures", uploaded.filter(({ id }) => id !== removed.id).map(({ id }) => id));
  const subset = await readReviewer(request, selected.reviewerSetId);
  expect(subset.set.sourceMaterialTitles.slice().sort()).toEqual(expectedTitles.filter((name) => name !== removed.title));

  await page.goto("/study/" + all.reviewerSetId);
  await expect(page.getByRole("heading", { name: "All Field Methods Lectures" })).toBeVisible();
  await expect(page.getByText("Synthesized from 3 lectures", { exact: true })).toBeVisible();
  const drawer = page.getByRole("dialog", { name: "Flashcard Source Provenance" });
  const viewedTitles = new Set<string>();
  for (const item of before.items) {
    const citation = item.citations[0];
    const lecture = citation.locationLabel.split(" · ")[0];
    expect(expectedTitles).toContain(lecture);
    await expect(page.getByRole("heading", { name: item.prompt, exact: true })).toBeVisible();
    await page.keyboard.press("Space");
    await expect(page.getByRole("button", { name: "Source: " + citation.locationLabel, exact: false })).toBeVisible();
    if (!viewedTitles.has(lecture)) {
      await page.keyboard.press("c");
      await expect(drawer.getByText(citation.locationLabel, { exact: true })).toBeVisible();
      await expect(drawer.locator("blockquote").filter({ hasText: citation.quoteExcerpt })).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(drawer).toBeHidden();
      viewedTitles.add(lecture);
    }
    if (viewedTitles.size === expectedTitles.length) break;
    await page.keyboard.press("3");
  }
  expect([...viewedTitles].sort()).toEqual(expectedTitles);

  const removedItems = before.items.filter(({ citations }) => citations.some(({ locationLabel }) =>
    locationLabel.startsWith(removed.title + " · "),
  ));
  expect(removedItems.length).toBeGreaterThan(0);
  const erased = await readJson<DeleteMaterialResponse>(await request.delete("/api/materials/" + removed.id));
  expect(erased.deleted).toBe(true);
  expect(erased.deletedReviewerSetIds).not.toContain(all.reviewerSetId);
  expect(erased.deletedStudyItemIds).toEqual(removedItems.map(({ id }) => id).sort());
  const surviving = await readReviewer(request, all.reviewerSetId);
  expect(surviving.set.sourceMaterialTitles.slice().sort()).toEqual(expectedTitles.filter((name) => name !== removed.title));
  expect(surviving.items.map(({ id }) => id)).toEqual(before.items
    .filter(({ id }) => !removedItems.some((item) => item.id === id)).map(({ id }) => id));
  await page.reload();
  await expect(page.getByText("Synthesized from 2 lectures", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: surviving.items[0].prompt, exact: true })).toBeVisible();
});

test("moves an unfiled lecture and hard-deletes its Space with browser drafts", async ({ page, request, materialIds, spaceIds }) => {
  const title = "Coastal Survey " + randomUUID();
  const space = await readJson<SpaceSummary>(await request.post("/api/spaces", { data: { title } }));
  spaceIds.add(space.id);
  const movedId = await uploadNotes(request, materialIds);
  const unrelatedId = await uploadNotes(request, materialIds);
  const unfiled = await listSpaceMaterials(request, "unfiled");
  const moved = unfiled.find(({ id }) => id === movedId)!;
  const unrelatedSet = await generateOffline(request, unrelatedId, "blurting", 1);

  await page.goto("/library?space=unfiled&tab=notes");
  const movePosted = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/materials/" + movedId && response.request().method() === "PATCH",
  );
  const moveControl = page.getByRole("combobox", { name: "Move " + moved.title + " to Space", exact: true });
  await moveControl.selectOption(space.id);
  const moveResponse = await movePosted;
  expect(moveResponse.request().postDataJSON()).toEqual({ spaceId: space.id });
  expect(await readJson<AssignMaterialSpaceResponse>(moveResponse)).toEqual({ id: movedId, spaceId: space.id });
  await expect(moveControl).toBeHidden();
  await page.getByRole("button", { name: new RegExp(title) }).click();
  await expect(moveControl).toHaveValue(space.id);

  const lectureSet = await generateOffline(request, movedId, "flashcards", 1);
  const spaceSet = await readJson<GenerateReviewerResponse>(await request.post("/api/reviewers/generate", {
    data: { spaceId: space.id, methodType: "blurting", generationMode: "offline", maxItems: 1 },
  }));
  const lecture = await readReviewer(request, lectureSet);
  const spaceReviewer = await readReviewer(request, spaceSet.reviewerSetId);
  const card = lecture.items[0];
  const concept = spaceReviewer.items[0];
  const review = await request.post("/api/study/srs/review", {
    data: { studyItemId: card.id, rating: 3, algorithm: "fsrs" },
  });
  expect(review.ok(), await review.text()).toBe(true);
  const blurt = await request.post("/api/study/blurting/evaluate", {
    data: { reviewerSetId: spaceReviewer.set.id, userText: "Water flows toward a common outlet." },
  });
  expect(blurt.ok(), await blurt.text()).toBe(true);

  const removedKeys = ["basti:blurt-draft:" + spaceReviewer.set.id, "basti:recall-draft:" + lectureSet + ":" + card.id];
  const retainedKeys = ["basti:blurt-draft:" + unrelatedSet, "basti:recall-draft:" + unrelatedSet + ":other"];
  await page.evaluate((keys) => keys.forEach((key) => localStorage.setItem(key, "Synthetic study draft")), [...removedKeys, ...retainedKeys]);
  const db = new Database(resolve(process.env.BASTI_DB_PATH ?? "./data/basti.db"), { readonly: true, fileMustExist: true });
  try {
    const checks = [
      ["space", "id", space.id],
      ["material", "id", movedId],
      ["source_chunk", "material_id", movedId],
      ["reviewer_set", "id", lectureSet],
      ["reviewer_set", "id", spaceReviewer.set.id],
      ["study_item", "reviewer_set_id", lectureSet],
      ["study_item", "reviewer_set_id", spaceReviewer.set.id],
      ["item_citation", "study_item_id", card.id],
      ["item_citation", "study_item_id", concept.id],
      ["srs_state", "study_item_id", card.id],
      ["review_log", "study_item_id", card.id],
      ["blurt_attempt", "reviewer_set_id", spaceReviewer.set.id],
    ].map(([table, column, id]) => ({
      table,
      count: () => db.prepare("SELECT COUNT(*) FROM " + table + " WHERE " + column + " = ?").pluck().get(id) as number,
    }));
    for (const check of checks) expect(check.count(), check.table).toBeGreaterThan(0);

    await page.getByText("Course settings", { exact: true }).click();
    await page.getByRole("button", { name: "Delete Space", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Hard-delete Space?" });
    const deletionPosted = page.waitForResponse((response) =>
      new URL(response.url()).pathname === "/api/spaces/" + space.id && response.request().method() === "DELETE",
    );
    await dialog.getByRole("button", { name: "Permanently Delete Space" }).click();
    const deleted = await readJson<DeleteSpaceResponse>(await deletionPosted);
    expect(deleted).toEqual({
      deleted: true,
      deletedMaterialIds: [movedId],
      deletedReviewerSetIds: [lectureSet, spaceReviewer.set.id].sort(),
      deletedStudyItemIds: [card.id, concept.id].sort(),
    });
    spaceIds.delete(space.id);
    materialIds.delete(movedId);
    await expect(dialog).toBeHidden();
    for (const check of checks) expect(check.count(), check.table).toBe(0);
    expect((await readReviewer(request, unrelatedSet)).set.id).toBe(unrelatedSet);
    await expect.poll(() => page.evaluate((keys) => keys.map((key) => localStorage.getItem(key)), removedKeys)).toEqual([null, null]);
    expect(await page.evaluate((keys) => keys.map((key) => localStorage.getItem(key)), retainedKeys)).toEqual([
      "Synthetic study draft", "Synthetic study draft",
    ]);
  } finally {
    db.close();
  }
});

test("guides a student into self-explanation and resumes the same reviewer", async ({ page, request, materialIds }) => {
  const materialId = await uploadNotes(request, materialIds);
  await page.goto("/library?material=" + materialId);
  const guided = page.locator("#study-next");
  await guided.getByText("Study goal and preferences").click();
  await guided.getByLabel("Preferred activity").selectOption("self_explanation");
  await guided.getByRole("button", { name: "Start study session" }).click();
  await expect(page).toHaveURL(/study\//);
  const reviewerUrl = page.url();
  const reveal = page.getByRole("button", { name: "Reveal Reference Answer" });
  await expect(reveal).toBeDisabled();
  await page.getByLabel(/Your explanation/).fill("I think the water moves downhill.");
  await page.reload();
  await expect(page.getByLabel(/Your explanation/)).toHaveValue("I think the water moves downhill.");
  await reveal.click();
  await expect(page.getByText("Check your explanation against the source")).toBeVisible();
  await page.getByRole("link", { name: "Choose the next study activity" }).click();
  await expect(guided.getByRole("combobox", { name: "Activity", exact: true })).toHaveValue("self_explanation");
  await guided.getByRole("button", { name: "Start study session" }).click();
  await expect(page).toHaveURL(reviewerUrl);
});

test("asks within one course, saves a guide and grades a quiz built from it", async ({ page, request, spaceIds }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const course = await readJson<SpaceSummary>(await request.post("/api/spaces", { data: { title: "Water cycle" } }));
  spaceIds.add(course.id);
  const quote = "Evaporation happens when liquid water changes into vapor at the surface.";
  await readJson<MaterialUploadResponse>(await request.post("/api/materials", {
    multipart: { title: "Evaporation notes", spaceId: course.id, rawText: quote },
  }));
  const model = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/api/tags") { res.end(JSON.stringify({ models: [{ name: testModel, size: 100 }] })); return; }
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (body.messages[0].content.startsWith("Review study questions.")) {
      res.end(JSON.stringify({ message: { content: JSON.stringify({ accepted: [0] }) } }));
      return;
    }
    const quiz = body.messages[0].content.includes("multiple-choice");
    res.end(JSON.stringify({ message: { content: JSON.stringify({ items: [quiz
      ? { source: 1, quote, question: "What change happens during evaporation?", answer: "liquid water changes into vapor",
        distractors: ["a gas becomes liquid", "a liquid turns into ice", "ice becomes liquid"] }
      : { source: 1, quote, heading: "Evaporation", group: "Key ideas" }] }) } }));
  });
  await new Promise<void>((resolve) => model.listen(11435, "127.0.0.1", resolve));
  try {
    await page.goto("/library?space=" + course.id);
    await page.getByRole("textbox", { name: "Ask Basti" }).fill("Make a study guide about Evaporation");
    await page.getByRole("button", { name: "Generate", exact: true }).click();
    await page.getByRole("link", { name: "Open study guide" }).click();
    await expect(page.getByText(quote, { exact: true })).toBeVisible();
    const source = page.getByRole("button", { name: /Evaporation notes/ });
    await source.click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(source).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await page.getByRole("link", { name: "Make a quiz from this guide" }).click();
    await page.getByRole("button", { name: "Generate", exact: true }).click();
    await page.getByRole("link", { name: "Open quiz", exact: true }).click();
    await expect(page).toHaveURL(/\/study\/[\da-f-]+$/iu);
    const savedId = new URL(page.url()).pathname.split("/").at(-1)!;
    const preSubmit = await readReviewer(request, savedId);
    expect(preSubmit.items[0]).toMatchObject({ answer: "", citations: [] });
    await page.getByRole("radio", { name: "a gas becomes liquid", exact: true }).check();
    await page.getByRole("button", { name: "Submit quiz" }).click();
    await expect(page.getByText("You got 0 of 1 right")).toBeVisible();
    await page.getByRole("button", { name: "Retry missed questions" }).click();
    await page.getByRole("radio", { name: "liquid water changes into vapor" }).check();
    await page.getByRole("button", { name: "Submit quiz" }).click();
    await expect(page.getByText("You got 1 of 1 right")).toBeVisible();
    await page.goto("/library?space=" + course.id + "&tab=saved");
    await expect(page.getByRole("link", { name: /Evaporation.*Quiz/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Evaporation.*Study guide/ })).toBeVisible();
  } finally {
    await new Promise<void>((resolve) => model.close(() => resolve()));
  }
});
