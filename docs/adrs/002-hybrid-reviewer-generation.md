---
title: "ADR-002: Hybrid Offline-First & Optional LLM Reviewer Generation"
type: adr
owner_agent: builder
status: approved
tags:
  - studyhelp
  - domain/architecture
  - domain/security
  - phase/1-prebuild
updated: 2026-11-28
---

# ADR-002: Hybrid Offline-First & Optional LLM Reviewer Generation

> **Navigation:** Back to [[00-MOC]] | Related: [[02-proposed-architecture]], [[03-guardrails]]

## Status
Accepted (2026-11-28)

## Context
Students need reliable reviewer generation without mandatory API keys or leaking private lecture notes to external cloud providers, while power users may optionally want LLM-assisted synthesis (via BYOK OpenAI/Anthropic/Gemini or local Ollama) for paraphrased blurt grading and richer question phrasing.

## Decision
Implement a **Hybrid Dual-Engine `ReviewerGenerator` port**:
1. **Default (`offline`):** `OfflineDeterministicGenerator` runs 100% locally with zero network calls, extracting key terms, definitions, cloze deletions, and high-salience prompts directly from `SourceChunk`s.
2. **Optional Opt-In (`llm`):** `LlmAdapter` (via Vercel AI SDK `ai`, `Apache-2.0`) activates only when explicitly enabled per material with a clear UI privacy badge (`100% Local` vs. `External LLM`).
3. **Mandatory Grounding Gate:** Both engines pass through a programmatic `GroundingValidator` that verifies `source_chunk_id` existence and `quote_excerpt` match against stored chunk text before persistence.

## Alternatives Considered
- **LLM-Required:** Blocks offline use and forces API key setup.
- **Strictly Offline Only:** Sacrifices optional semantic paraphrase grading for users who want BYOK or local Ollama.

## Consequences
- Works immediately out of the box with zero API keys.
- Prevents hallucinated flashcards from silently entering trusted study decks.

## Links
- [[00-MOC]]
- [[02-proposed-architecture]]
- [[03-guardrails]]
