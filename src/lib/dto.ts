import type { blurtAttempts, itemCitations, materials, reviewerSets, sourceChunks, spaces, studyItems } from "@/db/schema";
import type { BlurtEvaluation } from "./blurting";
import type { SrsState } from "./srs";
import type { GenerationMode, MaterialType } from "./validation";

export type { AcademicCitation, DiagnosticRecommendation } from "./diagnostic";
export type { BlurtConceptResult } from "./blurting";
export type { SrsState } from "./srs";
export type PrivacyScope = "local" | "external";
export type DeleteMaterialResponse = {
  deleted: true;
  deletedReviewerSetIds: string[];
  deletedStudyItemIds: string[];
};
export type DeleteSpaceResponse = {
  deleted: true;
  deletedMaterialIds: string[];
  deletedReviewerSetIds: string[];
  deletedStudyItemIds: string[];
};
export type AssignMaterialSpaceResponse = { id: string; spaceId: string | null };
export type SourceChunkSummary = Omit<typeof sourceChunks.$inferSelect, "materialId">;
export type ReviewerSetSummary = typeof reviewerSets.$inferSelect & { itemCount: number };
export interface SpaceMaterialOption {
  id: string;
  title: string;
  fileType: MaterialType;
  status: MaterialRecord["status"];
  chunkCount: number;
  pageCount: number | null;
  createdAt: string;
}
export type SpaceSummary = typeof spaces.$inferSelect & {
  materialCount: number;
  readyMaterialCount: number;
  chunkCount: number;
  materials: SpaceMaterialOption[];
  reviewerSets: ReviewerSetSummary[];
  reviewerSetCount: number;
};
export type SpacesResponse = { spaces: SpaceSummary[]; totalCount: number; unfiledMaterialCount: number };
export type MaterialRecord = Omit<typeof materials.$inferSelect, "sha256Hash"> & {
  chunks: SourceChunkSummary[];
  chunkCount: number;
  reviewerSets: ReviewerSetSummary[];
  reviewerSetCount: number;
};
export type ItemCitation = typeof itemCitations.$inferSelect;
export type StudyItem = Omit<typeof studyItems.$inferSelect, "position"> & {
  generationMode: GenerationMode;
  citations: ItemCitation[];
  srsState: SrsState | null;
};
export interface ReviewerSetDetail {
  set: ReviewerSetSummary & { materialTitle: string; spaceTitle: string | null; sourceMaterialTitles: string[]; sourceMaterialIds?: string[] };
  items: StudyItem[];
}
export interface MaterialsResponse {
  materials: MaterialRecord[];
  totalCount: number;
}
export interface MaterialUploadResponse {
  materialId: string;
  status: MaterialRecord["status"];
  pageCount: number | null;
  chunkCount: number;
  warnings: string[];
}
export interface GenerateReviewerResponse {
  reviewerSetId: string;
  privacyScope: PrivacyScope;
  itemCount: number;
  unverifiedCount: number;
  excerptCount: number;
  requestedCount: number;
}
export interface DueItemsResponse {
  dueCount: number;
  items: Array<StudyItem & { reviewerSetTitle: string; materialTitle: string; spaceTitle: string | null }>;
}
export interface SrsReviewResponse {
  nextDueAt: string;
  intervalDays: number;
  state: SrsState;
}
export type BlurtEvaluationResponse = BlurtEvaluation & { attemptId: typeof blurtAttempts.$inferSelect.id };
