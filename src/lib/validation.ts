import { z } from "zod";

export const idSchema = z.string().uuid();
export const studyMethodSchema = z.enum(["blurting", "active_recall", "flashcards", "self_explanation"]);
export const artifactKindSchema = z.enum(["study_guide", "quiz"]);
export const reviewerKindSchema = z.union([studyMethodSchema, artifactKindSchema]);
export type ReviewerKind = z.infer<typeof reviewerKindSchema>;
export const generationModeSchema = z.enum(["offline", "llm"]);
export const algorithmSchema = z.enum(["fsrs", "sm2"]);
export const ratingSchema = z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]);
export const materialTypeSchema = z.enum(["pdf", "docx", "pptx", "md", "txt", "paste"]);
export const itemTypeSchema = z.enum(["flashcard", "question", "concept"]);
export const uploadLimitBytes = 25 * 1024 * 1024;

export const diagnosticSchema = z.object({
  domain: z.enum(["stem", "humanities", "medicine_law", "languages", "general"]),
  materialType: z.enum(["facts_terms", "concepts_prose", "problem_solving"]),
  daysUntilExam: z.int().min(0).max(365),
  familiarity: z.enum(["beginner", "intermediate", "reviewing"]),
  dailyMinutes: z.int().min(5).max(480),
});

export const uploadSchema = z.object({
  title: z.string().trim().min(1).max(200),
  spaceId: idSchema.optional(),
  file: z.instanceof(File).optional(),
  rawText: z.string().max(uploadLimitBytes).refine((text) => text.trim().length > 0).optional(),
}).refine(({ file, rawText }) => Boolean(file) !== Boolean(rawText), {
  message: "Provide either one file or pasted text.",
});

const pageQuery = z.object({
  limit: z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(1).max(50)).optional(),
  offset: z.string().regex(/^\d+$/).transform(Number).pipe(z.int().min(0).max(1_000_000)).optional(),
});
export const createSpaceSchema = z.object({
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).default(""),
});
export const updateSpaceSchema = z.object({
  title: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(500).optional(),
}).refine((v) => v.title !== undefined || v.description !== undefined, {
  message: "Provide a title or description to update.",
});
export const assignMaterialSpaceSchema = z.object({ spaceId: idSchema.nullable() });
export const spacesQuerySchema = pageQuery.extend({ q: z.string().trim().max(200).optional() });
export const materialsQuerySchema = spacesQuerySchema.extend({
  spaceId: z.union([idSchema, z.literal("unfiled")]).optional(),
});
export const reviewerQuerySchema = pageQuery;
export const dueQuerySchema = pageQuery.extend({ setId: idSchema.optional() });
export const generateSchema = z.object({
  materialId: idSchema.optional(),
  spaceId: idSchema.optional(),
  materialIds: z.array(idSchema).min(1).max(500).optional(),
  title: z.string().trim().min(1).max(200).optional(),
  methodType: studyMethodSchema,
  generationMode: generationModeSchema.default("offline"),
  maxItems: z.int().min(1).max(50).default(20),
  focus: z.string().trim().max(200).optional(),
  section: z.string().trim().max(300).optional(),
  allowExternalLlm: z.boolean().default(false),
}).refine((v) => Boolean(v.materialId) !== Boolean(v.spaceId), {
  message: "Choose one material or one space.",
}).refine((v) => !v.materialIds || Boolean(v.spaceId), {
  path: ["materialIds"],
  message: "Material selections require a space.",
}).refine((value) => value.generationMode !== "llm" || value.allowExternalLlm || Boolean(process.env.BASTI_OLLAMA_MODEL?.trim()), {
  path: ["allowExternalLlm"],
  message: "Enable external language model access for this material.",
});
export const reviewSchema = z.object({
  studyItemId: idSchema,
  rating: ratingSchema,
  algorithm: algorithmSchema.default("fsrs"),
  durationMs: z.int().min(0).max(86_400_000).default(0),
});
export const blurtSchema = z.object({
  reviewerSetId: idSchema,
  sectionLabel: z.string().trim().min(1).max(300).default("All sections"),
  userText: z.string().trim().max(100_000),
  durationSeconds: z.int().min(0).max(86_400).default(0),
});
export const exportQuerySchema = z.object({ format: z.enum(["json", "anki_csv"]).default("json") });
export const generatedItemSchema = z.object({
  prompt: z.string().trim().min(1).max(500),
  answer: z.string().trim().min(1).max(3000),
  sourceChunkId: idSchema,
  quoteExcerpt: z.string().trim().min(1).max(3000),
});

export type DiagnosticInput = z.infer<typeof diagnosticSchema>;
export type DiagnosticDomain = DiagnosticInput["domain"];
export type DiagnosticMaterialType = DiagnosticInput["materialType"];
export type DiagnosticFamiliarity = DiagnosticInput["familiarity"];
export type StudyMethodType = z.infer<typeof studyMethodSchema>;
export type GenerationMode = z.infer<typeof generationModeSchema>;
export type SrsAlgorithm = z.infer<typeof algorithmSchema>;
export type SrsRating = z.infer<typeof ratingSchema>;
export type MaterialType = z.infer<typeof materialTypeSchema>;
export type ItemType = z.infer<typeof itemTypeSchema>;
export type GenerateInput = z.infer<typeof generateSchema>;
export type ReviewInput = z.infer<typeof reviewSchema>;
export type BlurtInput = z.infer<typeof blurtSchema>;
