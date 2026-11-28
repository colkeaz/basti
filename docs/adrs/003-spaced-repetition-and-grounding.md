---
title: "ADR-003: Spaced Repetition Engines (FSRS & SM-2) & Source Grounding"
type: adr
owner_agent: researcher
status: approved
tags:
  - studyhelp
  - domain/pedagogy
  - method/fsrs
  - method/sm2
  - phase/1-prebuild
updated: 2026-11-28
---

# ADR-003: Spaced Repetition Engines (FSRS & SM-2) & Source Grounding

> **Navigation:** Back to [[00-MOC]] | Related: [[01-project-context]], [[02-proposed-architecture]], [[05-sources-and-licensing]]

## Status
Accepted (2026-11-28)

## Context
Basti's flashcards and gap-to-deck loop require scientifically grounded spaced-repetition scheduling and strict provenance back to the student's uploaded material so learners can verify every answer against primary lecture notes.

## Decision
1. **Default Scheduler — FSRS (`ts-fsrs` v6, `MIT`):** Use `open-spaced-repetition/ts-fsrs` with target retention `0.90` based on the DSR memory model (Ye et al., 2022).
2. **Optional Toggle — Classic SM-2:** Provide an independent, clean-room TypeScript implementation of Dr. Piotr A. Woźniak's published 1990 SM-2 mathematical formula with explicit attribution and SuperMemo trademark disclaimer (no proprietary SM-15+ algorithms).
3. **Mandatory Provenance:** Every `StudyItem` (flashcard, active recall question, and blurting key-concept) must store at least one `ItemCitation` linking `source_chunk_id`, `location_label` (`Page N`, `Slide N`, `Section`), and verbatim `quote_excerpt`.

## Alternatives Considered
- **SM-2 Only:** Simpler, but misses FSRS's modern memory-stability accuracy gains.
- **FSRS Only:** Drops familiarity for learners accustomed to classic Anki/SM-2 ease factors.

## Consequences
- `SchedulerAdapter` unifies both engines behind a single pure-TypeScript interface, keeping UI and DB storage decoupled.
- Every study session supports a collapsible Citation Drawer showing exact source context.

## Links
- [[00-MOC]]
- [[01-project-context]]
- [[02-proposed-architecture]]
- [[05-sources-and-licensing]]
