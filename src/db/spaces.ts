import { and, asc, count, desc, eq, isNull, notExists, type SQL } from "drizzle-orm";
import { ApiError } from "@/lib/api-error";
import type { SpaceSummary } from "@/lib/dto";
import { getDb } from "./index";
import { itemCitations, materials, reviewerSets, sourceChunks, spaces, studyItems } from "./schema";

type SpaceRow = typeof spaces.$inferSelect;
type Store = Pick<ReturnType<typeof getDb>, "select" | "selectDistinct" | "delete">;

export function requireSpace(db: Store, id: string): SpaceRow {
  const space = db.select().from(spaces).where(eq(spaces.id, id)).get();
  if (!space) throw new ApiError(404, "SPACE_NOT_FOUND", "This space could not be found.");
  return space;
}

export function summarizeSpace(db: Store, space: SpaceRow): SpaceSummary {
  const members = eq(materials.spaceId, space.id);
  const sets = and(eq(reviewerSets.spaceId, space.id), isNull(reviewerSets.materialId));
  const materialOptions = db.select({
    id: materials.id,
    title: materials.title,
    fileType: materials.fileType,
    status: materials.status,
    chunkCount: count(sourceChunks.id),
    pageCount: materials.pageCount,
    createdAt: materials.createdAt,
  }).from(materials).leftJoin(sourceChunks, eq(sourceChunks.materialId, materials.id))
    .where(members).groupBy(materials.id).orderBy(desc(materials.createdAt), asc(materials.id)).all();
  const reviewerSetCount = db.select({ value: count() }).from(reviewerSets).where(sets).get()!.value;
  const summaries = db.select().from(reviewerSets).where(sets)
    .orderBy(desc(reviewerSets.createdAt), asc(reviewerSets.id)).limit(50).all().map((set) => ({
      ...set,
      itemCount: db.select({ value: count() }).from(studyItems)
        .where(eq(studyItems.reviewerSetId, set.id)).get()!.value,
    }));
  return {
    ...space,
    materials: materialOptions,
    materialCount: materialOptions.length,
    readyMaterialCount: materialOptions.filter((material) => material.status === "ready").length,
    chunkCount: materialOptions.reduce((sum, material) => sum + material.chunkCount, 0),
    reviewerSetCount,
    reviewerSets: summaries,
  };
}

export function findSpaceSetsCitingMaterials(db: Store, materialFilter: SQL): string[] {
  return db.selectDistinct({ id: reviewerSets.id }).from(materials)
    .innerJoin(sourceChunks, eq(sourceChunks.materialId, materials.id))
    .innerJoin(itemCitations, eq(itemCitations.sourceChunkId, sourceChunks.id))
    .innerJoin(studyItems, eq(studyItems.id, itemCitations.studyItemId))
    .innerJoin(reviewerSets, eq(reviewerSets.id, studyItems.reviewerSetId))
    .where(and(materialFilter, isNull(reviewerSets.materialId))).orderBy(asc(reviewerSets.id))
    .all().map(({ id }) => id);
}

export function pruneUncitedSpaceItems(db: Store, setIds: readonly string[]) {
  const deletedReviewerSetIds: string[] = [];
  const deletedStudyItemIds: string[] = [];
  for (const id of setIds) {
    const items = eq(studyItems.reviewerSetId, id);
    const prunedItems = db.delete(studyItems).where(and(items, notExists(db.select({ id: itemCitations.sourceChunkId })
      .from(itemCitations).where(eq(itemCitations.studyItemId, studyItems.id)))))
      .returning({ id: studyItems.id }).all();
    for (const item of prunedItems) deletedStudyItemIds.push(item.id);
    const result = db.delete(reviewerSets).where(and(eq(reviewerSets.id, id),
      notExists(db.select({ id: studyItems.id }).from(studyItems).where(items)))).run();
    if (result.changes) deletedReviewerSetIds.push(id);
  }
  return { deletedReviewerSetIds, deletedStudyItemIds };
}
