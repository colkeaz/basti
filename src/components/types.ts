export type {
  DiagnosticDomain,
  DiagnosticFamiliarity,
  DiagnosticInput,
  DiagnosticMaterialType,
  GenerationMode,
  SrsAlgorithm,
  SrsRating,
  StudyMethodType,
} from "@/lib/validation";

export type {
  AcademicCitation,
  BlurtConceptResult,
  BlurtEvaluationResponse,
  DeleteMaterialResponse,
  DiagnosticRecommendation,
  DueItemsResponse,
  GenerateReviewerResponse,
  ItemCitation,
  MaterialRecord,
  MaterialsResponse,
  MaterialUploadResponse,
  PrivacyScope,
  ReviewerSetDetail,
  ReviewerSetSummary,
  SourceChunkSummary,
  SrsReviewResponse,
  SrsState,
  StudyItem,
} from "@/lib/dto";

export type GroundingStatus = "verified" | "unverified";
