---
title: "Basti — Proposed System Architecture & Technical Specification"
type: architecture
owner_agent: builder
status: approved
tags:
  - studyhelp
  - domain/architecture
  - method/fsrs
  - method/sm2
  - method/blurting
  - phase/1-prebuild
updated: 2026-11-28
---

# Proposed System Architecture & Technical Specification

> **Navigation:** Back to [[00-MOC]] | Related: [[01-project-context]], [[03-guardrails]], [[05-sources-and-licensing]], [[design/user-flows-and-wireframes]], [[handoffs/03-builder-handoff]], [[adrs/001-tech-stack]], [[adrs/002-hybrid-reviewer-generation]], [[adrs/003-spaced-repetition-and-grounding]]

## Tech Stack Options & Trade-Offs

| Option | Stack | Strengths | Trade-Offs | Verdict |
| :--- | :--- | :--- | :--- | :--- |
| **Option A (Selected — see [[adrs/001-tech-stack]])** | **Next.js `16.x` (App Router) + TypeScript + Tailwind CSS `4.x` + Radix UI + `@phosphor-icons/react` `2.x` + Zod `4.x` + Drizzle ORM `0.45.x` + `better-sqlite3` `13.x`** | Single repo and single process; end-to-end TypeScript + Zod validation; server-side document parsing keeps files & optional API keys off the browser; zero external DB setup; Node 24 Windows prebuilt SQLite binaries; Drizzle schema migrates cleanly to PostgreSQL later. | Requires Node.js runtime for `better-sqlite3` (not edge-runtime compatible without swapping driver). | **Selected** — lowest operational complexity with full-stack type safety. |
| **Option B** | **Vite + React + Hono (Node/Bun API) + Drizzle + SQLite** | Fast Vite HMR; minimal Hono HTTP layer; explicit client/server separation. | Two build/dev processes to coordinate; manual SSR/routing setup if needed later. | Strong alternative if a pure SPA + standalone API is preferred. |
| **Option C** | **Next.js + Supabase (PostgreSQL + Auth + Storage)** | Multi-user authentication, cloud blob storage, and RLS out of the box. | Requires external cloud account, keys, and local Docker/CLI on day one; heavier privacy surface for student uploads. | Defer to Phase 3+ unless multi-user cloud sync is required in MVP. |

---

## System Architecture

The architecture separates UI presentation, HTTP/Zod boundaries, document ingestion, reviewer generation (behind a pluggable `ReviewerGenerator` port), grounding verification, and pure-TypeScript study engines.

```mermaid
flowchart TD
    UI["Web UI: Discover / Library / Study Studio"]
    API["Next.js Route Handlers + Zod Schemas"]
    DIAG["Study Method Discovery Engine"]
    PARSE["Document Ingestion Pipeline (PDF / DOCX / PPTX / MD / TXT)"]
    CHUNK["Citation-Aware Chunker (Page / Slide / Heading / Offsets)"]
    GEN["ReviewerGenerator Port"]
    DET["OfflineDeterministicGenerator (TF-IDF / Definitions / Cloze)"]
    LLM["Optional LlmAdapter (BYOK / Ollama via Vercel AI SDK)"]
    GROUND["Anti-Hallucination Grounding Validator"]
    ENG["Study Engines: FSRS / SM-2 Scheduler + Blurt Gap Checker + Recall Quiz"]
    DB["SQLite via Drizzle ORM (Local-First)"]

    UI --> API
    API --> DIAG
    API --> PARSE --> CHUNK --> DB
    CHUNK --> GEN
    GEN --> DET --> GROUND
    GEN -. optional opt-in .-> LLM --> GROUND
    GROUND --> DB
    API --> ENG --> DB
```

---

## Document Ingestion & Citation-Preserving Pipeline

Every uploaded material passes through a strict 5-stage pipeline designed to preserve exact provenance (`page_or_slide`, `section_heading`, `char_start`, `char_end`):

1. **Boundary Validation:**
   - Enforce max upload size (**25 MB**) and max page count (**300 pages**) per [[03-guardrails#Performance & Resilience Guardrails]].
   - Verify **magic bytes** (`%PDF-` for PDF, `PK\x03\x04` ZIP signature for `.docx`/`.pptx`, UTF-8 text check for `.md`/`.txt`) rather than trusting file extensions alone.
   - For ZIP-based formats (`.docx`, `.pptx`), enforce a decompression byte ceiling (**50 MB uncompressed**) in `fflate` to block zip-bomb attacks.
2. **Format-Specific Extraction:**
   - **PDF:** `unpdf` / `pdfjs-dist` extracts text page-by-page, recording `page_or_slide = pageNumber`.
   - **DOCX:** `fflate` unzips `word/document.xml` (under the shared `<= 50 MB` zip-bomb ceiling) and `fast-xml-parser` extracts paragraphs and heading styles (`pStyle`) for `section_heading` without `mammoth`'s transitive `jszip` dependency.
   - **PPTX:** `fflate` unzips `ppt/slides/slide*.xml` and `ppt/notesSlides/*.xml`; `fast-xml-parser` extracts text runs in slide order, recording `page_or_slide = slideNumber`.
   - **MD / TXT / Raw Paste:** Heading-aware splitter tracks `#` Markdown headings or blank-line paragraphs.
3. **Scanned-PDF & Empty-Text Guard:**
   - Compute extracted character density per page. If a PDF yields `< 40` characters per page across `>= 80%` of pages, mark status `needs_ocr_warning` and surface an actionable message explaining that scanned image-only PDFs require OCR (post-MVP) or text paste.
4. **Citation-Aware Chunking:**
   - Split normalized text into target chunks of **400–800 tokens** with **60-token overlap** within the same section/page boundary so provenance labels never blur across pages or slides.
5. **Reviewer Generation & Grounding Gate:**
   - **Offline Mode (Default):** `OfflineDeterministicGenerator` extracts key terms, definitions (`X is defined as...`, `X: ...`), heading-to-body summaries, cloze deletions, and high-salience sentences (TF-IDF + structural cues) directly from `SourceChunk`s, guaranteeing 100% verbatim `quote_excerpt` provenance.
   - **Optional LLM Mode:** When explicitly enabled by the user (BYOK or local Ollama), `LlmAdapter` requests structured JSON (`zod` schema) containing `prompt`, `answer`, `source_chunk_id`, and `quote_excerpt`.
   - **Mandatory Grounding Validator:** Verifies `source_chunk_id` exists in the target material and `quote_excerpt` matches normalized text within that chunk. Items failing verification are dropped or flagged `grounding_status = 'unverified'` per [[03-guardrails#Anti-Hallucination & Source Grounding]].

---

## Data Schema (Drizzle ORM / SQLite)

The schema is defined in Drizzle ORM so it runs embedded on SQLite in MVP and migrates to PostgreSQL with minimal dialect changes.

```mermaid
erDiagram
    STUDY_PROFILE ||--o{ DIAGNOSTIC_RESULT : produces
    MATERIAL ||--|{ SOURCE_CHUNK : "split into"
    MATERIAL ||--o{ REVIEWER_SET : generates
    REVIEWER_SET ||--|{ STUDY_ITEM : contains
    STUDY_ITEM ||--|{ ITEM_CITATION : "grounded in"
    SOURCE_CHUNK ||--o{ ITEM_CITATION : referenced_by
    STUDY_ITEM ||--o| SRS_STATE : "scheduled by"
    STUDY_ITEM ||--o{ REVIEW_LOG : records
    REVIEWER_SET ||--o{ BLURT_ATTEMPT : tracks

    MATERIAL {
        string id PK
        string title
        string file_type
        int file_size_bytes
        string sha256_hash
        string status
        datetime created_at
    }
    SOURCE_CHUNK {
        string id PK
        string material_id FK
        int chunk_index
        int page_or_slide
        string section_heading
        int char_start
        int char_end
        string content
    }
    REVIEWER_SET {
        string id PK
        string material_id FK
        string method_type
        string generation_mode
        string title
        datetime created_at
    }
    STUDY_ITEM {
        string id PK
        string reviewer_set_id FK
        string item_type
        string prompt
        string answer
        string metadata_json
        string grounding_status
    }
    ITEM_CITATION {
        string study_item_id FK
        string source_chunk_id FK
        string quote_excerpt
        string location_label
    }
    SRS_STATE {
        string study_item_id PK
        string algorithm
        float stability
        float difficulty
        float ease_factor
        int interval_days
        int reps
        int lapses
        datetime due_at
    }
    BLURT_ATTEMPT {
        string id PK
        string reviewer_set_id FK
        string section_label
        string user_text
        float coverage_score
        string gap_report_json
        datetime created_at
    }
```

---

## API Contracts (Zod-Validated Route Handlers)

| Endpoint | Method | Request Body / Query | Response Payload |
| :--- | :--- | :--- | :--- |
| `/api/diagnostic/evaluate` | `POST` | `{ domain, materialType, daysUntilExam, familiarity, dailyMinutes }` | `{ primaryMethod, secondaryMethod, rationale, cadence, citations[] }` |
| `/api/materials` | `POST` | `multipart/form-data` (`file` or `rawText`, `title`) | `{ materialId, status, pageCount, chunkCount, warnings[] }` |
| `/api/materials` | `GET` | Optional `?q=` search | `{ materials[] }` with chunk/set counts |
| `/api/materials/[id]` | `DELETE` | Path `id` | `{ deleted: true }` (cascades chunks, sets, items, logs) |
| `/api/reviewers/generate` | `POST` | `{ materialId, methodType, generationMode, maxItems, allowExternalLlm }` | `{ reviewerSetId, itemCount, unverifiedCount }` |
| `/api/reviewers/[id]` | `GET` | Path `id` | `{ set, items[] }` (each item includes `citations[]` and `srsState`) |
| `/api/study/srs/due` | `GET` | Optional `?setId=` & `?limit=20` | `{ dueCount, items[] }` |
| `/api/study/srs/review` | `POST` | `{ studyItemId, rating: 1\|2\|3\|4, algorithm: 'fsrs'\|'sm2', durationMs }` | `{ nextDueAt, intervalDays, state }` |
| `/api/study/blurting/evaluate` | `POST` | `{ reviewerSetId, sectionLabel, userText, durationSeconds }` | `{ attemptId, coverageScore, recalled[], partial[], missed[] }` |
| `/api/export/[setId]` | `GET` | `?format=json\|anki_csv` | Downloadable JSON or Anki-importable CSV with citations |

### Upload Rejection Status Contract (`POST /api/materials`)
Semantic RFC 9110 4xx status codes returned by the ingestion boundary:
- `400` — `EMPTY_UPLOAD`, `UNSAFE_ARCHIVE` (path traversal or unsafe archive directory marker)
- `413` — `UPLOAD_TOO_LARGE` (>25 MB), `TOO_MANY_PAGES` (>300 pages), `ARCHIVE_TOO_LARGE` (>50 MB expanded)
- `415` — `INVALID_FILE_TYPE` (magic-byte mismatch), `INVALID_TEXT` (non-UTF-8 or binary control bytes)
- `422` — `UNREADABLE_DOCUMENT` (truncated/corrupted PDF), `CORRUPT_ARCHIVE` (corrupted DOCX/PPTX ZIP)

---

## Study Engine Specifications

### 1. Study Method Discovery Engine
Pure deterministic scoring function mapping the 5 diagnostic inputs to weighted method scores:
- **Short timeline (`<= 2 days`) + prose/concepts** -> Prioritizes **Blurting** + **Active Recall** (rapid gap discovery; spaced repetition has insufficient intervals to compound).
- **Medium/Long timeline (`>= 3 days`) + high-volume facts/terms** -> Prioritizes **FSRS Spaced Repetition** + **Active Recall**.
- **Problem-solving / STEM derivations** -> Prioritizes **Interleaved Practice** + **Feynman Self-Explanation** + **Active Recall**.
Every recommendation attaches explicit citations from [[05-sources-and-licensing]].

### 2. Spaced Repetition Engine (`SchedulerAdapter`)
- **FSRS (Default):** Wraps `ts-fsrs` (`open-spaced-repetition/ts-fsrs`, MIT) using the DSR (Difficulty, Stability, Retrievability) model with target retention `0.90`. Computes exact interval previews for ratings `1` (Again), `2` (Hard), `3` (Good), `4` (Easy).
- **Classic SM-2 (Toggle):** Clean-room implementation of Dr. Piotr A. Woźniak's 1990 SM-2 formula (`EF' = max(1.3, EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)))`, mapping 4 UI ratings to quality scores `q ∈ {1, 3, 4, 5}`).

### 3. Blurting Concept-Gap Checker
1. Extracts target key concepts (`concept`, `aliases/keywords`, `source_chunk_id`, `location_label`, `quote_excerpt`) for the selected section.
2. Normalizes student free-recall text (lowercase, punctuation strip, light stemming/synonym matching) and scores each concept:
   - **Recalled:** Primary term + supporting context tokens matched.
   - **Partial:** Core term mentioned without key supporting relationship/definition.
   - **Missed:** Concept absent from student text.
3. Optional LLM rubric pass (when opted in) refines paraphrased matches while preserving deterministic `source_chunk_id` citations.
4. Returns structured diff plus a one-click action to convert any *Missed* concept into a scheduled FSRS flashcard.

---

## v1.1 Addendum: Subject/Course Spaces & Multi-Material Synthesis

- **Schema Extension:** Added `space` (`id`, `title`, `description`, `created_at`), nullable `material.space_id` (`ON DELETE CASCADE`), and nullable `reviewer_set.material_id` + nullable `reviewer_set.space_id` (`CHECK (material_id IS NOT NULL OR space_id IS NOT NULL)`), upgraded in-place on legacy SQLite databases with `PRAGMA foreign_keys = OFF` outside the rebuild transaction and `PRAGMA foreign_key_check` verification before commit.
- **Spaces & Filing API:**
  - `GET /api/spaces` & `POST /api/spaces` — list spaces (including full unfiltered `materials: SpaceMaterialOption[]` with per-material chunk counts, up to 50 saved space-level `reviewerSets`, and `unfiledMaterialCount`) and create sanitized spaces.
  - `PATCH /api/spaces/[id]` & `DELETE /api/spaces/[id]` — rename/update or hard-delete a space inside an immediate transaction returning `{ deleted: true, deletedMaterialIds, deletedReviewerSetIds, deletedStudyItemIds }` (covering cascaded and pruned items across surviving spaces).
  - `PATCH /api/materials/[id]` — move/assign a lecture between spaces or `"unfiled"` (`{ spaceId: string | null }`).
  - `DELETE /api/materials/[id]` — returns `{ deleted: true, deletedReviewerSetIds, deletedStudyItemIds }`, pruning uncited `study_item`s in surviving space reviewers and deleting emptied sets.
- **Multi-Material Grounded Generation & Batch Upload:**
  - `POST /api/reviewers/generate` accepts either `{ materialId, ... }` (single-material) or `{ spaceId, materialIds?, title?, ... }` (up to 500 selected lectures in that space). Chunks are interleaved round-robin across selected materials (`interleaveChunksByMaterial`) before offline or LLM synthesis, and citations prefix `[Material Title] · ` alongside each file's native `Page` / `Slide` label.
  - `BatchUploadPanel` supports multi-file selection and drag-and-drop with a component-scoped global concurrency ceiling of `2` (`POST /api/materials` per file) for partial-failure resilience and Vercel `4.5 MB` request-body compatibility.
