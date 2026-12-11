import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { DELETE as deleteMaterial, PATCH as moveMaterial } from "@/app/api/materials/[id]/route";
import { GET as listMaterials, POST as uploadMaterial } from "@/app/api/materials/route";
import { POST as generate } from "@/app/api/reviewers/generate/route";
import { DELETE as deleteSpace, PATCH as updateSpace } from "@/app/api/spaces/[id]/route";
import { GET as listSpaces, POST as createSpace } from "@/app/api/spaces/route";
import { retrieveChunks } from "@/db/retrieval";
import { POST as practice } from "@/app/api/study/practice/route";
import { GET as studyFocus } from "@/app/api/study/focus/route";
import { POST as evaluateBlurt } from "@/app/api/study/blurting/evaluate/route";
import { POST as saveGaps } from "@/app/api/study/blurting/save-gaps/route";
import { getDb } from "@/db";
import { materials, reviewerSets, sourceChunks, studyItems } from "@/db/schema";
import { getDueItems, getReviewer } from "@/db/study";
import type { DeleteMaterialResponse, DeleteSpaceResponse, GenerateReviewerResponse, SpacesResponse, SpaceSummary } from "@/lib/dto";
import { interleaveChunksByMaterial } from "@/lib/generator";
import { locationLabel } from "@/lib/generator/grounding";
import type { SourceChunk } from "@/lib/generator/types";
import { generateSchema } from "@/lib/validation";

const directory = mkdtempSync(join(tmpdir(), "basti-spaces-"));
const path = join(directory, "test.db");
const legacyMaterialId = randomUUID();
const legacySetId = randomUUID();
const createdAt = "2026-11-28T00:00:00.000Z";
const context = (id: string) => ({ params: Promise.resolve({ id }) });
const request = (method: string, body?: unknown, query = "") => new Request("http://localhost/api" + query, {
  method, headers: body === undefined ? undefined : { "content-type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});

beforeAll(() => {
  vi.stubEnv("BASTI_DB_PATH", path);
  vi.stubGlobal("bastiDb", undefined);
  const old = new Database(path);
  try {
    old.exec(`
      PRAGMA foreign_keys = ON;
      CREATE TABLE material (
        id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, file_type TEXT NOT NULL,
        file_size_bytes INTEGER NOT NULL, sha256_hash TEXT NOT NULL, status TEXT NOT NULL,
        page_count INTEGER, warnings_json TEXT NOT NULL, created_at TEXT NOT NULL
      );
      CREATE TABLE reviewer_set (
        id TEXT PRIMARY KEY NOT NULL, material_id TEXT NOT NULL REFERENCES material(id) ON DELETE CASCADE,
        method_type TEXT NOT NULL, generation_mode TEXT NOT NULL, privacy_scope TEXT NOT NULL DEFAULT 'local',
        title TEXT NOT NULL, created_at TEXT NOT NULL
      );
      CREATE TABLE source_chunk (
        id TEXT PRIMARY KEY NOT NULL, material_id TEXT NOT NULL REFERENCES material(id) ON DELETE CASCADE,
        chunk_index INTEGER NOT NULL, page_or_slide INTEGER, section_heading TEXT, char_start INTEGER NOT NULL,
        char_end INTEGER NOT NULL, content TEXT NOT NULL
      );
      CREATE TABLE study_item (
        id TEXT PRIMARY KEY NOT NULL, reviewer_set_id TEXT NOT NULL REFERENCES reviewer_set(id) ON DELETE CASCADE,
        position INTEGER NOT NULL, item_type TEXT NOT NULL, prompt TEXT NOT NULL, answer TEXT NOT NULL,
        metadata_json TEXT, grounding_status TEXT NOT NULL
      );
      CREATE TABLE item_citation (
        study_item_id TEXT NOT NULL REFERENCES study_item(id) ON DELETE CASCADE,
        source_chunk_id TEXT NOT NULL REFERENCES source_chunk(id) ON DELETE CASCADE,
        quote_excerpt TEXT NOT NULL, location_label TEXT NOT NULL, PRIMARY KEY (study_item_id, source_chunk_id)
      );
      CREATE TABLE srs_state (
        study_item_id TEXT PRIMARY KEY NOT NULL REFERENCES study_item(id) ON DELETE CASCADE,
        algorithm TEXT NOT NULL, stability REAL NOT NULL, difficulty REAL NOT NULL, ease_factor REAL NOT NULL,
        interval_days REAL NOT NULL, reps INTEGER NOT NULL, lapses INTEGER NOT NULL, due_at TEXT NOT NULL,
        last_review_at TEXT, scheduler_state INTEGER NOT NULL, learning_step INTEGER NOT NULL
      );
      CREATE TABLE blurt_attempt (
        id TEXT PRIMARY KEY NOT NULL, reviewer_set_id TEXT NOT NULL REFERENCES reviewer_set(id) ON DELETE CASCADE,
        section_label TEXT NOT NULL, user_text TEXT NOT NULL, duration_seconds INTEGER NOT NULL,
        coverage_score REAL NOT NULL, gap_report_json TEXT NOT NULL, created_at TEXT NOT NULL
      );
    `);
    old.prepare("INSERT INTO material VALUES (?, 'Legacy', 'paste', 10, 'hash', 'ready', NULL, '[]', ?)").run(legacyMaterialId, createdAt);
    old.prepare("INSERT INTO reviewer_set VALUES (?, ?, 'flashcards', 'llm', 'external', 'Legacy set', ?)").run(legacySetId, legacyMaterialId, createdAt);
    old.prepare("INSERT INTO source_chunk VALUES ('legacy-chunk', ?, 0, NULL, NULL, 0, 10, 'Old source')").run(legacyMaterialId);
    old.prepare("INSERT INTO study_item VALUES ('legacy-item', ?, 0, 'flashcard', 'Prompt', 'Answer', NULL, 'verified')").run(legacySetId);
    old.exec("INSERT INTO item_citation VALUES ('legacy-item', 'legacy-chunk', 'Old source', 'Section 1');");
    old.prepare("INSERT INTO srs_state VALUES ('legacy-item', 'fsrs', 1, 1, 2.5, 1, 1, 0, ?, NULL, 0, 0)").run(createdAt);
    old.prepare("INSERT INTO blurt_attempt VALUES ('legacy-attempt', ?, 'Section 1', 'Recall', 12, 1, '{}', ?)").run(legacySetId, createdAt);
  } finally {
    old.close();
  }
});

afterAll(() => {
  const globals = globalThis as typeof globalThis & { bastiDb?: ReturnType<typeof getDb> };
  globals.bastiDb?.$client.close();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  for (const suffix of ["", "-shm", "-wal"]) rmSync(path + suffix, { force: true });
  rmdirSync(directory);
});

async function newSpace(title: string) {
  const response = await createSpace(request("POST", { title }));
  expect(response.status).toBe(201);
  return await response.json() as SpaceSummary;
}

function seedMaterial(title: string, spaceId: string | null, fileType: "pdf" | "pptx" = "pdf",
  status: "ready" | "needs_ocr_warning" = "ready") {
  const id = randomUUID();
  const text = title + " means the movement of energy through the system.";
  getDb().insert(materials).values({
    id, title, spaceId, fileType, status, fileSizeBytes: 100, sha256Hash: "test", warnings: [], createdAt,
  }).run();
  getDb().insert(sourceChunks).values({
    id: randomUUID(), materialId: id, chunkIndex: 0, pageOrSlide: 2, charStart: 0, charEnd: text.length, content: text,
  }).run();
  return id;
}

async function generateSpace(spaceId: string, materialIds?: string[], title?: string) {
  const response = await generate(request("POST", { spaceId, materialIds, title, methodType: "flashcards" }));
  expect(response.status).toBe(201);
  return await response.json() as GenerateReviewerResponse;
}

it("upgrades legacy databases without losing dependent rows and can reopen the upgraded schema", () => {
  const db = getDb();
  const detail = getReviewer(legacySetId);
  expect(detail.set).toMatchObject({ materialId: legacyMaterialId, spaceId: null, privacyScope: "external" });
  expect(detail.items[0]).toMatchObject({ id: "legacy-item", srsState: { reps: 1 }, citations: [{ sourceChunkId: "legacy-chunk" }] });
  expect(db.$client.prepare("SELECT user_text FROM blurt_attempt WHERE id = 'legacy-attempt'").get()).toEqual({ user_text: "Recall" });
  expect(db.$client.pragma("foreign_key_check")).toEqual([]);
  expect(db.$client.pragma("foreign_keys", { simple: true })).toBe(1);
  db.$client.close();
  vi.stubGlobal("bastiDb", undefined);
  expect(getReviewer(legacySetId).items[0].id).toBe("legacy-item");
});

it("creates, searches, updates, and deletes spaces, and supports upload and material moves", async () => {
  const space = await newSpace(" Calculus\u202E ");
  expect(space).toMatchObject({ title: "Calculus", description: "", materialCount: 0 });
  const changed = await updateSpace(request("PATCH", { description: " Exam \u202E notes " }), context(space.id));
  expect(await changed.json()).toMatchObject({ description: "Exam  notes" });
  const form = new FormData();
  form.append("title", "Derivatives");
  form.append("rawText", "Derivatives measure change.");
  form.append("spaceId", space.id);
  const uploaded = await uploadMaterial(new Request("http://localhost/api/materials", { method: "POST", body: form }));
  expect(uploaded.status).toBe(201);
  const { materialId } = await uploaded.json();
  const listed = await listSpaces(request("GET", undefined, "?q=calc"));
  expect(await listed.json()).toMatchObject({
    totalCount: 1,
    spaces: [{ materialCount: 1, readyMaterialCount: 1, chunkCount: 1, reviewerSetCount: 0 }],
  });
  expect(await (await listMaterials(request("GET", undefined, "?spaceId=" + space.id))).json())
    .toMatchObject({ materials: [{ id: materialId, spaceId: space.id }] });
  const moved = await moveMaterial(request("PATCH", { spaceId: null }), context(materialId));
  expect(await moved.json()).toEqual({ id: materialId, spaceId: null });
  expect(await (await listMaterials(request("GET", undefined, "?spaceId=unfiled&q=Derivatives"))).json())
    .toMatchObject({ materials: [{ id: materialId, spaceId: null }] });
  expect((await moveMaterial(request("PATCH", { spaceId: randomUUID() }), context(materialId))).status).toBe(404);
  expect((await moveMaterial(request("PATCH", { spaceId: space.id }), context(materialId))).status).toBe(200);
  expect(await (await deleteSpace(request("DELETE"), context(space.id))).json()).toEqual({
    deleted: true, deletedMaterialIds: [materialId], deletedReviewerSetIds: [], deletedStudyItemIds: [],
  });
  expect((await updateSpace(request("PATCH", { title: "Missing" }), context(space.id))).status).toBe(404);
});

it("interleaves uneven material groups and resolves each citation format", () => {
  const chunk = (materialId: string, chunkIndex: number): SourceChunk => ({
    id: materialId + chunkIndex, materialId, chunkIndex, pageOrSlide: 2, sectionHeading: null,
    charStart: 0, charEnd: 1, content: "X",
  });
  const pdf = chunk("pdf", 0);
  const pptx = chunk("pptx", 0);
  const last = chunk("pdf", 1);
  expect(interleaveChunksByMaterial([pdf, last, pptx])).toEqual([pdf, pptx, last]);
  const byId = { pdf: { title: "Book", fileType: "pdf" }, pptx: { title: "Lecture", fileType: "pptx" } } as const;
  expect(locationLabel(pdf, "txt", byId, true)).toBe("Book · Page 2");
  expect(locationLabel(pptx, "txt", byId, true)).toBe("Lecture · Slide 2");
});

it("lists every Space material in creation order with its own chunk count", async () => {
  const space = await newSpace("Extended lecture list");
  expect(space.materials).toEqual([]);
  const ids = Array.from({ length: 24 }, (_, index) => seedMaterial("Lecture " + (index + 1), space.id));
  const scanned = seedMaterial("Scanned lecture", space.id, "pdf", "needs_ocr_warning");
  const recent = ids[0];
  const recentDate = "2026-11-29T00:00:00.000Z";
  getDb().update(materials).set({ createdAt: recentDate, pageCount: 12 }).where(eq(materials.id, recent)).run();
  getDb().delete(sourceChunks).where(eq(sourceChunks.materialId, scanned)).run();
  seedMaterial("Unfiled", null);

  const response = await listSpaces(request("GET", undefined, "?q=Extended&limit=1"));
  expect(response.status).toBe(200);
  const page: SpacesResponse = await response.json();
  const summary = page.spaces[0];
  expect(summary).toMatchObject({ materialCount: 25, readyMaterialCount: 24, chunkCount: 24 });
  expect(summary.materials.map(({ id }) => id)).toEqual([recent, ...[...ids.slice(1), scanned].sort()]);
  expect(summary.materials[0]).toEqual({
    id: recent, title: "Lecture 1", fileType: "pdf", status: "ready", chunkCount: 1, pageCount: 12, createdAt: recentDate,
  });
  expect(summary.materials.find(({ id }) => id === scanned)).toMatchObject({
    status: "needs_ocr_warning", chunkCount: 0, pageCount: null,
  });
});

it("accepts up to 500 material IDs when generating within a Space", () => {
  const materialIds = Array.from({ length: 500 }, () => randomUUID());
  const input = { spaceId: randomUUID(), materialIds, methodType: "flashcards" };
  expect(generateSchema.safeParse(input).success).toBe(true);
  expect(generateSchema.safeParse({ ...input, materialIds: [...materialIds, randomUUID()] }).success).toBe(false);
});

it("generates grounded space and subset reviewers, validates members, and prunes emptied sets", async () => {
  const space = await newSpace("Transport");
  const first = seedMaterial("Osmosis", space.id);
  const second = seedMaterial("Diffusion", space.id, "pptx");
  const scanned = seedMaterial("Scan", space.id, "pdf", "needs_ocr_warning");
  const foreign = seedMaterial("Foreign", null);
  const invalid = await generate(request("POST", { spaceId: space.id, materialIds: [first, foreign], methodType: "flashcards" }));
  expect(invalid.status).toBe(400);
  expect(await invalid.json()).toMatchObject({ code: "INVALID_SPACE_MATERIALS" });
  const noReady = await generate(request("POST", { spaceId: space.id, materialIds: [scanned], methodType: "flashcards" }));
  expect(noReady.status).toBe(422);
  expect(await noReady.json()).toMatchObject({ code: "NO_READY_MATERIALS" });

  const full = await generateSpace(space.id);
  const subset = await generateSpace(space.id, [first], " Custom\u202E deck ");
  const detail = getReviewer(full.reviewerSetId);
  expect(detail.set).toMatchObject({
    spaceId: space.id, materialId: null, spaceTitle: "Transport", materialTitle: "Transport",
    sourceMaterialTitles: ["Diffusion", "Osmosis"],
  });
  expect(detail.items.flatMap((item) => item.citations.map((citation) => citation.locationLabel)).sort())
    .toEqual(["Diffusion · Slide 2", "Osmosis · Page 2"]);
  const due = getDueItems(new Date(), 50, 0, full.reviewerSetId);
  expect(due.dueCount).toBe(2);
  expect(due.items).toEqual(expect.arrayContaining(detail.items.map((item) => expect.objectContaining({
    spaceTitle: "Transport", materialTitle: "Transport", id: item.id,
  }))));
  const subsetDetail = getReviewer(subset.reviewerSetId);
  expect(subsetDetail.set).toMatchObject({ title: "Custom deck", sourceMaterialTitles: ["Osmosis"] });
  const orphaned = detail.items.filter((item) => item.citations.some((citation) => citation.locationLabel === "Osmosis · Page 2"));
  expect(orphaned).toHaveLength(1);
  const response = await deleteMaterial(request("DELETE"), context(first));
  expect(response.status).toBe(200);
  const result: DeleteMaterialResponse = await response.json();
  expect(result.deletedReviewerSetIds).toEqual([subset.reviewerSetId]);
  expect(result.deletedStudyItemIds).toEqual([...orphaned, ...subsetDetail.items].map(({ id }) => id).sort());
  expect(getReviewer(full.reviewerSetId).set.sourceMaterialTitles).toEqual(["Diffusion"]);
  expect(getReviewer(full.reviewerSetId).items).toHaveLength(1);
  expect(getDb().select().from(studyItems).where(eq(studyItems.reviewerSetId, subset.reviewerSetId)).all()).toEqual([]);
});

it("returns every cascaded reviewer ID when deleting a space with more than 50 sets", async () => {
  const space = await newSpace("Large space");
  const materialId = seedMaterial("Lecture", space.id);
  const rows = Array.from({ length: 54 }, (_, index): typeof reviewerSets.$inferInsert => ({
    id: randomUUID(), materialId: index % 2 ? materialId : null, spaceId: index % 2 ? null : space.id,
    title: "Set", methodType: "flashcards", generationMode: "offline", createdAt,
  }));
  getDb().insert(reviewerSets).values(rows).run();
  const items = rows.map(({ id }): typeof studyItems.$inferInsert => ({
    id: randomUUID(), reviewerSetId: id, position: 0, itemType: "flashcard",
    prompt: "Prompt", answer: "Answer", groundingStatus: "verified",
  }));
  getDb().insert(studyItems).values(items).run();
  const response = await deleteSpace(request("DELETE"), context(space.id));
  expect(response.status).toBe(200);
  const result: DeleteSpaceResponse = await response.json();
  expect(result).toEqual({
    deleted: true, deletedMaterialIds: [materialId], deletedReviewerSetIds: rows.map(({ id }) => id).sort(),
    deletedStudyItemIds: items.map(({ id }) => id).sort(),
  });
  expect(getDb().select().from(reviewerSets).where(eq(reviewerSets.spaceId, space.id)).all()).toEqual([]);
});

it("prunes a reviewer in another space when its moved source is deleted", async () => {
  const original = await newSpace("Original space");
  const destination = await newSpace("New home");
  const materialId = seedMaterial("Lecture", original.id);
  const { reviewerSetId } = await generateSpace(original.id);
  const originalItemIds = getReviewer(reviewerSetId).items.map(({ id }) => id).sort();
  expect((await moveMaterial(request("PATCH", { spaceId: destination.id }), context(materialId))).status).toBe(200);
  const response = await deleteSpace(request("DELETE"), context(destination.id));
  expect(await response.json()).toEqual({
    deleted: true, deletedMaterialIds: [materialId], deletedReviewerSetIds: [reviewerSetId],
    deletedStudyItemIds: originalItemIds,
  });
  expect(getDb().select().from(reviewerSets).where(eq(reviewerSets.id, reviewerSetId)).get()).toBeUndefined();
});

it("reports a moved lecture's pruned Active Recall item when the destination space is deleted", async () => {
  const original = await newSpace("Original review space");
  const destination = await newSpace("Destination review space");
  const movedId = seedMaterial("Osmosis", original.id);
  seedMaterial("Diffusion", original.id, "pptx");
  const generated = await generate(request("POST", { spaceId: original.id, methodType: "active_recall" }));
  expect(generated.status).toBe(201);
  const { reviewerSetId }: GenerateReviewerResponse = await generated.json();
  const initialItems = getReviewer(reviewerSetId).items;
  const pruned = initialItems.filter((item) => item.citations.some(({ locationLabel }) => locationLabel === "Osmosis · Page 2"));
  const surviving = initialItems.filter((item) => item.citations.some(({ locationLabel }) => locationLabel === "Diffusion · Slide 2"));
  expect(pruned).toHaveLength(1);
  expect(surviving).toHaveLength(1);

  expect((await moveMaterial(request("PATCH", { spaceId: destination.id }), context(movedId))).status).toBe(200);
  const destinationSet = await generateSpace(destination.id);
  const cascadeItems = getReviewer(destinationSet.reviewerSetId).items;
  expect(cascadeItems).toHaveLength(1);
  const response = await deleteSpace(request("DELETE"), context(destination.id));
  expect(response.status).toBe(200);
  const result: DeleteSpaceResponse = await response.json();
  expect(result).toEqual({
    deleted: true,
    deletedMaterialIds: [movedId],
    deletedReviewerSetIds: [destinationSet.reviewerSetId],
    deletedStudyItemIds: [...pruned, ...cascadeItems].map(({ id }) => id).sort(),
  });
  expect(getReviewer(reviewerSetId).items).toEqual(surviving);
});

it("retrieves 20 focused targets beyond the opening context and respects selection and deletion", () => {
  expect(retrieveChunks([legacyMaterialId], "old source", "", false)).toHaveLength(1);
  const db = getDb();
  const materialId = randomUUID();
  db.insert(materials).values({
    id: materialId, title: "Review notes", fileType: "paste", sha256Hash: "review", fileSizeBytes: 100,
    status: "ready", warnings: [], createdAt,
  }).run();
  for (let position = 0; position < 40; position++) {
    db.insert(sourceChunks).values({
      id: randomUUID(), materialId, chunkIndex: position, charStart: 0, charEnd: 30,
      content: position < 20 ? "Course overview and introductory material." : `marker${position} contains the relevant procedure.`,
    }).run();
  }
  for (let position = 20; position < 40; position++) {
    const hits = retrieveChunks([materialId], `marker${position}`, "", true);
    expect(hits.map((hit) => hit.chunkIndex)).toEqual([position]);
    expect(retrieveChunks([legacyMaterialId], `marker${position}`, "", true)).toEqual([]);
  }
  db.delete(materials).where(eq(materials.id, materialId)).run();
  expect(retrieveChunks([materialId], "marker25", "", true)).toEqual([]);
});

it("records explanation ratings independently and saves cited blurt gaps once", async () => {
  const materialId = randomUUID();
  const db = getDb();
  db.insert(materials).values({
    id: materialId, title: "Evaporation", fileType: "paste", sha256Hash: "evaporation", fileSizeBytes: 100,
    status: "ready", warnings: [], createdAt,
  }).run();
  db.insert(sourceChunks).values({
    id: randomUUID(), materialId, chunkIndex: 0, charStart: 0, charEnd: 30,
    content: "Evaporation is the process by which liquid molecules escape into the air.",
  }).run();
  const explanation = await generate(request("POST", { materialId, methodType: "self_explanation" }));
  expect(explanation.status).toBe(201);
  const explanationId = (await explanation.json()).reviewerSetId;
  const question = getReviewer(explanationId).items[0];
  expect(question.prompt).toContain("your own words");
  for (const rating of [1, 2]) {
    expect((await practice(request("POST", { studyItemId: question.id, rating }))).status).toBe(200);
  }
  expect(getDueItems(new Date(), 50, 0, explanationId).dueCount).toBe(0);
  expect(await studyFocus(request("GET", undefined, "?materialId=" + materialId)).json()).toEqual({ topic: "Evaporation", misses: 2 });
  const blurt = await generate(request("POST", { materialId, methodType: "blurting" }));
  expect(blurt.status).toBe(201);
  const { reviewerSetId } = await blurt.json();
  const evaluated = await evaluateBlurt(request("POST", { reviewerSetId, userText: "" }));
  expect(evaluated.status).toBe(200);
  const { attemptId } = await evaluated.json();
  const first = await saveGaps(request("POST", { attemptId }));
  expect(first.status).toBe(200);
  const deck = await first.json();
  expect(await saveGaps(request("POST", { attemptId })).then((res) => res.json())).toEqual(deck);
  expect(getReviewer(deck.deckId).items[0]).toMatchObject({ itemType: "flashcard", citations: [expect.anything()] });
  expect(getDueItems(new Date(), 50, 0, deck.deckId).dueCount).toBe(1);
  db.delete(materials).where(eq(materials.id, materialId)).run();
});
