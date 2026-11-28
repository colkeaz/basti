import { sql } from "drizzle-orm";
import { check, index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { PrivacyScope } from "@/lib/dto";
import type { DiagnosticInput, GenerationMode, ItemType, MaterialType, SrsAlgorithm, StudyMethodType } from "@/lib/validation";

export const studyProfiles = sqliteTable("study_profile", {
  id: text("id").primaryKey(),
  createdAt: text("created_at").notNull(),
});

export const diagnosticResults = sqliteTable("diagnostic_result", {
  id: text("id").primaryKey(),
  profileId: text("profile_id").notNull().references(() => studyProfiles.id, { onDelete: "cascade" }),
  input: text("input_json", { mode: "json" }).$type<DiagnosticInput>().notNull(),
  resultJson: text("result_json").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [index("diagnostic_profile_idx").on(table.profileId)]);

export const spaces = sqliteTable("space", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  description: text("description").notNull().default(""),
  createdAt: text("created_at").notNull(),
});

export const materials = sqliteTable("material", {
  id: text("id").primaryKey(),
  spaceId: text("space_id").references(() => spaces.id, { onDelete: "cascade" }),
  title: text("title").notNull(),
  fileType: text("file_type").$type<MaterialType>().notNull(),
  fileSizeBytes: integer("file_size_bytes").notNull(),
  sha256Hash: text("sha256_hash").notNull(),
  status: text("status").$type<"ready" | "needs_ocr_warning">().notNull(),
  pageCount: integer("page_count"),
  warnings: text("warnings_json", { mode: "json" }).$type<string[]>().notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [index("material_space_idx").on(table.spaceId)]);

export const sourceChunks = sqliteTable("source_chunk", {
  id: text("id").primaryKey(),
  materialId: text("material_id").notNull().references(() => materials.id, { onDelete: "cascade" }),
  chunkIndex: integer("chunk_index").notNull(),
  pageOrSlide: integer("page_or_slide"),
  sectionHeading: text("section_heading"),
  charStart: integer("char_start").notNull(),
  charEnd: integer("char_end").notNull(),
  content: text("content").notNull(),
}, (table) => [uniqueIndex("chunk_material_idx").on(table.materialId, table.chunkIndex)]);

export const reviewerSets = sqliteTable("reviewer_set", {
  id: text("id").primaryKey(),
  materialId: text("material_id").references(() => materials.id, { onDelete: "cascade" }),
  spaceId: text("space_id").references(() => spaces.id, { onDelete: "cascade" }),
  methodType: text("method_type").$type<StudyMethodType>().notNull(),
  generationMode: text("generation_mode").$type<GenerationMode>().notNull(),
  privacyScope: text("privacy_scope").$type<PrivacyScope>().notNull().default("local"),
  title: text("title").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [
  index("reviewer_material_idx").on(table.materialId),
  index("reviewer_space_idx").on(table.spaceId),
  check("reviewer_has_source", sql`${table.materialId} IS NOT NULL OR ${table.spaceId} IS NOT NULL`),
]);

export const studyItems = sqliteTable("study_item", {
  id: text("id").primaryKey(),
  reviewerSetId: text("reviewer_set_id").notNull().references(() => reviewerSets.id, { onDelete: "cascade" }),
  position: integer("position").notNull(),
  itemType: text("item_type").$type<ItemType>().notNull(),
  prompt: text("prompt").notNull(),
  answer: text("answer").notNull(),
  metadataJson: text("metadata_json"),
  groundingStatus: text("grounding_status").$type<"verified" | "unverified">().notNull(),
}, (table) => [index("item_reviewer_idx").on(table.reviewerSetId, table.position)]);

export const itemCitations = sqliteTable("item_citation", {
  studyItemId: text("study_item_id").notNull().references(() => studyItems.id, { onDelete: "cascade" }),
  sourceChunkId: text("source_chunk_id").notNull().references(() => sourceChunks.id, { onDelete: "cascade" }),
  quoteExcerpt: text("quote_excerpt").notNull(),
  locationLabel: text("location_label").notNull(),
}, (table) => [
  primaryKey({ columns: [table.studyItemId, table.sourceChunkId] }),
  index("citation_chunk_idx").on(table.sourceChunkId),
]);

export const srsStates = sqliteTable("srs_state", {
  studyItemId: text("study_item_id").primaryKey().references(() => studyItems.id, { onDelete: "cascade" }),
  algorithm: text("algorithm").$type<SrsAlgorithm>().notNull(),
  stability: real("stability").notNull(),
  difficulty: real("difficulty").notNull(),
  easeFactor: real("ease_factor").notNull(),
  intervalDays: real("interval_days").notNull(),
  reps: integer("reps").notNull(),
  lapses: integer("lapses").notNull(),
  dueAt: text("due_at").notNull(),
  lastReviewAt: text("last_review_at"),
  schedulerState: integer("scheduler_state").notNull(),
  learningStep: integer("learning_step").notNull(),
}, (table) => [index("srs_due_idx").on(table.dueAt, table.studyItemId)]);

export const reviewLogs = sqliteTable("review_log", {
  id: text("id").primaryKey(),
  studyItemId: text("study_item_id").notNull().references(() => studyItems.id, { onDelete: "cascade" }),
  algorithm: text("algorithm").$type<SrsAlgorithm>().notNull(),
  rating: integer("rating").notNull(),
  durationMs: integer("duration_ms").notNull(),
  previousStateJson: text("previous_state_json").notNull(),
  nextStateJson: text("next_state_json").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [index("review_item_idx").on(table.studyItemId)]);

export const blurtAttempts = sqliteTable("blurt_attempt", {
  id: text("id").primaryKey(),
  reviewerSetId: text("reviewer_set_id").notNull().references(() => reviewerSets.id, { onDelete: "cascade" }),
  sectionLabel: text("section_label").notNull(),
  userText: text("user_text").notNull(),
  durationSeconds: integer("duration_seconds").notNull(),
  coverageScore: real("coverage_score").notNull(),
  gapReportJson: text("gap_report_json").notNull(),
  createdAt: text("created_at").notNull(),
}, (table) => [index("blurt_reviewer_idx").on(table.reviewerSetId)]);
