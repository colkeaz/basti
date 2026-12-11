import { and, asc, count, eq, inArray, lte } from "drizzle-orm";
import { ApiError } from "@/lib/api-error";
import type { DueItemsResponse, ReviewerSetDetail, StudyItem } from "@/lib/dto";
import type { GenerationMode } from "@/lib/validation";
import { getDb } from "./index";
import { itemCitations, materials, reviewerSets, sourceChunks, spaces, srsStates, studyItems } from "./schema";

type ItemRow = typeof studyItems.$inferSelect;
type StateRow = typeof srsStates.$inferSelect;
type ItemResult = { item: ItemRow; srsState: StateRow | null; generationMode: GenerationMode };

function hydrateItems<T extends ItemResult>(rows: T[]) {
  const citationsByItem = new Map<string, StudyItem["citations"]>();
  if (rows.length) {
    const citations = getDb().select().from(itemCitations)
      .where(inArray(itemCitations.studyItemId, rows.map((row) => row.item.id)))
      .orderBy(asc(itemCitations.sourceChunkId)).all();
    for (const citation of citations) {
      const group = citationsByItem.get(citation.studyItemId) ?? [];
      group.push(citation);
      citationsByItem.set(citation.studyItemId, group);
    }
  }
  return rows.map(({ item, srsState, ...fields }) => ({
    id: item.id,
    reviewerSetId: item.reviewerSetId,
    itemType: item.itemType,
    prompt: item.prompt,
    answer: item.answer,
    metadataJson: item.metadataJson,
    groundingStatus: item.groundingStatus,
    citations: citationsByItem.get(item.id) ?? [],
    srsState,
    ...fields,
  }));
}

export function getReviewer(setId: string, limit = 50, offset = 0): ReviewerSetDetail {
  const db = getDb();
  const result = db.select({ set: reviewerSets, materialTitle: materials.title, spaceTitle: spaces.title })
    .from(reviewerSets).leftJoin(materials, eq(materials.id, reviewerSets.materialId))
    .leftJoin(spaces, eq(spaces.id, reviewerSets.spaceId))
    .where(eq(reviewerSets.id, setId)).get();
  if (!result) throw new ApiError(404, "REVIEWER_NOT_FOUND", "This reviewer set could not be found.");
  const filter = eq(studyItems.reviewerSetId, setId);
  const itemCount = db.select({ value: count() }).from(studyItems).where(filter).get()?.value ?? 0;
  const citedMaterials = db.selectDistinct({ id: materials.id, title: materials.title }).from(studyItems)
    .innerJoin(itemCitations, eq(itemCitations.studyItemId, studyItems.id))
    .innerJoin(sourceChunks, eq(sourceChunks.id, itemCitations.sourceChunkId))
    .innerJoin(materials, eq(materials.id, sourceChunks.materialId))
    .where(filter).orderBy(asc(materials.title)).all();
  const sourceMaterialTitles = [...new Set(citedMaterials.map(({ title }) => title))];
  const rows = db.select({ item: studyItems, srsState: srsStates }).from(studyItems)
    .leftJoin(srsStates, eq(studyItems.id, srsStates.studyItemId))
    .where(filter).orderBy(asc(studyItems.position)).limit(limit).offset(offset).all();
  return {
    set: {
      ...result.set, materialTitle: result.materialTitle ?? result.spaceTitle ?? "Study Space",
      spaceTitle: result.spaceTitle, sourceMaterialTitles, sourceMaterialIds: citedMaterials.map(({ id }) => id), itemCount,
    },
    items: hydrateItems(rows.map((row) => ({ ...row, generationMode: result.set.generationMode }))),
  };
}

export function hideQuizAnswers(detail: ReviewerSetDetail): ReviewerSetDetail {
  return detail.set.methodType === "quiz"
    ? { ...detail, items: detail.items.map((item) => ({ ...item, answer: "", citations: [] })) }
    : detail;
}

export function getDueItems(now: Date, limit: number, offset: number, setId?: string): DueItemsResponse {
  const db = getDb();
  const filter = and(
    lte(srsStates.dueAt, now.toISOString()),
    eq(studyItems.itemType, "flashcard"),
    eq(studyItems.groundingStatus, "verified"),
    setId ? eq(studyItems.reviewerSetId, setId) : undefined,
  );
  const dueCount = db.select({ value: count() }).from(srsStates)
    .innerJoin(studyItems, eq(srsStates.studyItemId, studyItems.id)).where(filter).get()?.value ?? 0;
  const rows = db.select({
    item: studyItems,
    srsState: srsStates,
    generationMode: reviewerSets.generationMode,
    reviewerSetTitle: reviewerSets.title,
    materialTitle: materials.title,
    spaceTitle: spaces.title,
  }).from(srsStates)
    .innerJoin(studyItems, eq(srsStates.studyItemId, studyItems.id))
    .innerJoin(reviewerSets, eq(studyItems.reviewerSetId, reviewerSets.id))
    .leftJoin(materials, eq(reviewerSets.materialId, materials.id))
    .leftJoin(spaces, eq(reviewerSets.spaceId, spaces.id))
    .where(filter).orderBy(asc(srsStates.dueAt), asc(srsStates.studyItemId)).limit(limit).offset(offset).all();
  return { dueCount, items: hydrateItems(rows).map((item) => ({
    ...item, materialTitle: item.materialTitle ?? item.spaceTitle ?? "Study Space",
  })) };
}
