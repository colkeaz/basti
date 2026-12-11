import type { MaterialType, StudyMethodType } from "../validation";
import type { ChunkDraft } from "../ingestion/chunker";

export interface SourceChunk extends ChunkDraft {
  id: string;
  materialId: string;
}

export interface GenerationRequest {
  chunks: readonly SourceChunk[];
  methodType: StudyMethodType;
  materialType: MaterialType;
  maxItems: number;
  focus?: string;
  materialsById?: Record<string, { title: string; fileType: MaterialType }>;
  includeMaterialTitleInCitation?: boolean;
}

export interface CandidateItem {
  prompt: string;
  answer: string;
  sourceChunkId: string;
  quoteExcerpt: string;
}

export interface GroundedItem extends CandidateItem {
  locationLabel: string;
  groundingStatus: "verified";
}

export interface ReviewerGenerator {
  generate(request: GenerationRequest): CandidateItem[] | Promise<CandidateItem[]>;
}
