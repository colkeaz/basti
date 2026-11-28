---
title: "Handoff 03: Builder Phase 2 Readiness"
type: handoff
owner_agent: builder
status: approved
tags:
  - studyhelp
  - agent/builder
  - domain/architecture
  - domain/security
  - phase/1-prebuild
updated: 2026-11-28
---

# Handoff 03: Builder -> Phase 2 Readiness

> **Navigation:** Back to [[00-MOC]] | Related: [[04-agent-workflow]], [[02-proposed-architecture]], [[03-guardrails]], [[adrs/000-adr-template]], [[handoffs/02-designer-handoff]]

## Metadata
- **From Agent:** Builder
- **To Agent(s):** User (Approval Gate), Tester & Polisher (Phase 2/3)
- **Phase / Gate:** Phase 1 -> Phase 2 Gate

## Outputs Produced
- [[02-proposed-architecture]] (tech stack comparison, Mermaid architecture & ERD, 5-stage ingestion pipeline, Zod API contracts, study engine specs)
- [[03-guardrails]] (6-category auditable guardrails)
- [[adrs/000-adr-template]]

## Decisions Made
1. **Recommended Stack (Option A):** Next.js (App Router) + TypeScript + Tailwind CSS + Radix UI + Drizzle ORM + SQLite (`better-sqlite3`) for single-process simplicity, server-side file parsing, and clean PostgreSQL portability.
2. **Hybrid `ReviewerGenerator` Port:** Built around a deterministic offline extractor by default, with an optional opt-in LLM adapter (BYOK or local Ollama via Vercel AI SDK) behind the same Zod + Grounding Validator boundary.
3. **Security & Grounding Boundaries:** Magic-byte header checks, 25 MB / 300-page ceiling, 50 MB `fflate` decompression cap, DOMPurify HTML sanitization, cascading hard delete, and programmatic quote-to-chunk verification.

## Open Questions / Blockers
All 5 Phase 1 decisions are **Resolved** and locked in ADRs:
1. Hybrid reviewer generation -> [[adrs/002-hybrid-reviewer-generation]]
2. Local-first SQLite persistence -> [[adrs/001-tech-stack]]
3. Option A (Next.js 16 + Drizzle + `better-sqlite3`) -> [[adrs/001-tech-stack]]
4. MIT License -> [[adrs/004-licensing-and-brand]]
5. **Basti** brand & Minimalist Editorial UI -> [[adrs/004-licensing-and-brand]]

Phase 2 scaffolding awaits final user approval of the Phase 2 Implementation Plan.

## Explicit Handoff Notes
- **For User / Orchestrator:** Once the 5 decisions above are confirmed, lock them as ADRs using [[adrs/000-adr-template]] and begin Phase 2 scaffolding.
- **For Tester (Phase 2/3):** Prepare unit tests for pure engines (Diagnostic Scorer, `SchedulerAdapter`, Blurting Gap Checker, Grounding Validator) and torture tests for corrupted files, zip bombs, scanned PDFs, and `localStorage` draft recovery.

## Review Gate Checklist
- [x] Outputs cross-linked in [[00-MOC]]
- [x] All Designer requirements from [[handoffs/02-designer-handoff]] mapped to API/UI contracts
- [x] Zero application code written during Phase 1
