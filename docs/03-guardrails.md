---
title: "Basti — Project Guardrails & Quality Standards"
type: guardrails
owner_agent: builder
status: approved
tags:
  - studyhelp
  - domain/security
  - domain/ux
  - domain/architecture
  - phase/1-prebuild
updated: 2026-11-28
---

# Project Guardrails & Quality Standards

> **Navigation:** Back to [[00-MOC]] | Related: [[02-proposed-architecture]], [[04-agent-workflow]], [[design/user-flows-and-wireframes]]

This document defines the non-negotiable constraints audited by **Polisher** before any release (see [[04-agent-workflow]]).

---

## Technical & Architecture Guardrails

1. **Strict TypeScript & Boundary Validation:** Enable `"strict": true` in TypeScript. Every API route handler and external input (file metadata, LLM JSON responses, form submissions) must be validated with **Zod** schemas at the trust boundary.
2. **Pure Testable Study Engines:** The Diagnostic Scorer, FSRS/SM-2 Scheduler Adapter, Blurting Gap Checker, and Grounding Validator must be pure, side-effect-free TypeScript modules runnable in Vitest without booting Next.js or a database.
3. **Minimalism & Zero Speculative Abstractions:** Follow YAGNI discipline—no unused factories, no unrequested microservices, and no external dependencies when built-in APIs or already-installed packages suffice.
4. **Database Integrity:** All multi-table writes (material + chunks, reviewer set + items + citations, review log + SRS state update) must run inside explicit SQLite transactions.

---

## UX & Accessibility Guardrails

1. **WCAG 2.2 AA Compliance:** Minimum `4.5:1` contrast for normal text and `3:1` for large text/UI controls on warm monochrome and spot pastel tokens; visible focus rings (`:focus-visible`); semantic landmarks (`<main>`, `<nav>`, `<header>`); ARIA live regions for timer and feedback announcements; zero emojis in UI markup or copy (use `@phosphor-icons/react` icons).
2. **Keyboard-First Study Flow:** Every core study action must be operable without a mouse (`Space` to flip card, `1`–`4` to rate, `C` to toggle citation drawer, `Ctrl/Cmd + Enter` to submit blurt/quiz).
3. **Motion Safety:** Respect `prefers-reduced-motion: reduce` by disabling card-flip 3D transforms and animated transitions.
4. **Zero Lost Work (Draft Recovery):** Blurting canvas drafts and in-progress quiz responses must autosave to `localStorage` keyed by session ID so accidental tab refreshes or offline hiccups never discard student writing.
5. **Explicit UI States:** Every screen must handle empty, loading/parsing, error, and partial-warning states clearly with an actionable recovery button.

---

## Privacy & Student-Uploaded File Security

1. **Local-First Default:** Uploaded files, extracted chunks, study items, and review logs stay in the local SQLite database by default.
2. **Explicit Opt-In for External LLMs:** Raw document text is **never** sent to an external LLM API unless the user explicitly enables LLM mode and checks per-material consent. A persistent UI badge must show whether a session is running **100% Local** or **External LLM**.
3. **File Signature (Magic-Byte) Verification:** Validate uploaded files by inspecting binary headers (`%PDF-`, `PK\x03\x04` for `.docx`/`.pptx`, valid UTF-8 for `.md`/`.txt`)—never trust `Content-Type` or file extensions alone.
4. **Zip-Bomb & Path-Traversal Defense:** Bound `fflate` decompression for `.docx`/`.pptx` to `<= 50 MB` uncompressed total and reject archive entries with `..` path traversal. Sanitize filenames before display or storage.
5. **XSS & Output Sanitization:** Sanitize any rendered HTML/Markdown fragments (e.g., from `mammoth` or pasted notes) with **DOMPurify** before DOM injection. Never use `dangerouslySetInnerHTML` on unsanitized text.
6. **Zero PII Logging & Right-to-Erase:** Server logs must never print raw uploaded document text, student blurts, or API keys. Deleting a material via `DELETE /api/materials/[id]` must perform a hard cascading delete across chunks, reviewer sets, study items, citations, SRS states, and blurt attempts.

---

## Academic Integrity Guardrails

1. **Retrieval Coach, Not Assignment Solver:** UI copy and prompts frame the app as an active-learning and memory-retention tool. The system does not include features aimed at bypassing proctored exams or auto-completing graded coursework.
2. **Effort-Before-Reveal:** Active Recall quizzes and Blurting sessions must conceal reference answers and source excerpts during the retrieval phase to preserve the cognitive testing effect ([[05-sources-and-licensing]]).
3. **Primary-Source Accountability:** Every generated prompt encourages students to verify nuances against their original lecture slides or textbook via clickable provenance links.

---

## Performance & Resilience Guardrails

1. **Bounded Upload Ceilings:** Reject uploads exceeding **25 MB** or **300 pages** with a clear, friendly message suggesting splitting chapters.
2. **Scanned-PDF Graceful Handling:** Detect low-text-density PDFs (`< 40` chars/page across `>= 80%` of pages) and warn the user immediately instead of silently generating empty or garbage flashcards.
3. **Bounded Queries & Pagination:** Paginate flashcard lists and review queues (`<= 50` items per page) so large decks remain responsive on mobile and low-end laptops.
4. **LLM Resilience (When Enabled):** Enforce a `30s` request timeout, structured JSON retry (max 1 retry), and per-batch chunk token caps so large documents never blow up API budgets or hang the UI.

---

## Anti-Hallucination & Source Grounding

1. **Mandatory Provenance Contract:** Every generated flashcard, active-recall question, and blurting key-concept **must** reference at least one `source_chunk_id` and include a `quote_excerpt` + `location_label` (`Page N`, `Slide N`, or `Section`).
2. **Programmatic Grounding Verification:** Before persisting any generated item, the Grounding Validator normalizes whitespace/punctuation and verifies that `quote_excerpt` appears in the referenced `SourceChunk.content` (or meets a strict token-overlap threshold for paraphrased excerpts).
3. **Quarantine or Drop Ungrounded Outputs:** Items failing grounding verification are either dropped (default) or quarantined with `grounding_status = 'unverified'` and visually flagged with a warning badge—never silently presented as verified course facts.
4. **Generation Mode Transparency:** Every item displays whether it was produced by **Offline Extraction** or **LLM-Assisted Synthesis**.
