import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { eq } from "drizzle-orm";
import { expect, it, vi } from "vitest";
import { DELETE } from "@/app/api/materials/[id]/route";
import { getDb } from "@/db";
import { materials, reviewerSets, studyItems } from "@/db/schema";
import type { DeleteMaterialResponse } from "@/lib/dto";

it("preserves legacy sets during migration and returns every cascaded set ID", async () => {
  const directory = mkdtempSync(join(tmpdir(), "basti-dcm-8-"));
  const path = join(directory, "test.db");
  const materialId = randomUUID();
  const otherMaterialId = randomUUID();
  const legacySetId = randomUUID();
  const unrelatedSetId = randomUUID();
  const createdAt = "2026-11-28T00:00:00.000Z";
  vi.stubEnv("BASTI_DB_PATH", path);
  vi.stubGlobal("bastiDb", undefined);
  let db: ReturnType<typeof getDb> | undefined;
  try {
    const legacy = new Database(path);
    try {
      legacy.exec(`
        CREATE TABLE material (
          id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, file_type TEXT NOT NULL,
          file_size_bytes INTEGER NOT NULL, sha256_hash TEXT NOT NULL, status TEXT NOT NULL,
          page_count INTEGER, warnings_json TEXT NOT NULL, created_at TEXT NOT NULL
        );
        CREATE TABLE reviewer_set (
          id TEXT PRIMARY KEY NOT NULL, material_id TEXT NOT NULL REFERENCES material(id) ON DELETE CASCADE,
          method_type TEXT NOT NULL, generation_mode TEXT NOT NULL, title TEXT NOT NULL, created_at TEXT NOT NULL
        );
      `);
      legacy.prepare("INSERT INTO material VALUES (?, 'Notes', 'paste', 10, 'hash', 'ready', NULL, '[]', ?)").run(materialId, createdAt);
      legacy.prepare("INSERT INTO reviewer_set VALUES (?, ?, 'flashcards', 'llm', 'Legacy set', ?)").run(legacySetId, materialId, createdAt);
    } finally {
      legacy.close();
    }
    db = getDb();
    expect(db.select().from(reviewerSets).where(eq(reviewerSets.id, legacySetId)).get()).toMatchObject({
      title: "Legacy set",
      privacyScope: "local",
    });
    db.insert(materials).values({
      id: otherMaterialId, title: "Other notes", fileType: "paste", fileSizeBytes: 10,
      sha256Hash: "hash", status: "ready", warnings: [], createdAt,
    }).run();
    const additionalSets = Array.from({ length: 51 }, () => randomUUID());
    const sets = [
      ...additionalSets.map((id) => ({ id, materialId })),
      { id: unrelatedSetId, materialId: otherMaterialId },
    ];
    db.insert(reviewerSets).values(sets.map<typeof reviewerSets.$inferInsert>((set) => ({
      ...set, methodType: "flashcards", generationMode: "offline", title: "Set", createdAt,
    }))).run();
    const items = [legacySetId, ...sets.map(({ id }) => id)].map<typeof studyItems.$inferInsert>((reviewerSetId) => ({
      id: randomUUID(), reviewerSetId, position: 0, itemType: "flashcard",
      prompt: "Prompt", answer: "Answer", groundingStatus: "verified",
    }));
    db.insert(studyItems).values(items).run();

    const request = new Request("http://localhost/api/materials/" + materialId, { method: "DELETE" });
    const params = { params: Promise.resolve({ id: materialId }) };
    const response = await DELETE(request, params);
    expect(response.status).toBe(200);
    const body: DeleteMaterialResponse = await response.json();
    expect(body).toEqual({
      deleted: true,
      deletedReviewerSetIds: [legacySetId, ...additionalSets].sort(),
      deletedStudyItemIds: items.filter((item) => item.reviewerSetId !== unrelatedSetId).map(({ id }) => id).sort(),
    });
    expect(db.select({ id: materials.id }).from(materials).all()).toEqual([{ id: otherMaterialId }]);
    expect(db.select({ id: reviewerSets.id }).from(reviewerSets).all()).toEqual([{ id: unrelatedSetId }]);
    expect(db.select({ reviewerSetId: studyItems.reviewerSetId }).from(studyItems).all()).toEqual([{ reviewerSetId: unrelatedSetId }]);
    expect((await DELETE(request, params)).status).toBe(404);
  } finally {
    db?.$client.close();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    for (const suffix of ["", "-shm", "-wal"]) rmSync(path + suffix, { force: true });
    rmdirSync(directory);
  }
});
