---
title: "Handoff 01: Researcher to Designer & Builder"
type: handoff
owner_agent: researcher
status: approved
tags:
  - studyhelp
  - agent/researcher
  - domain/pedagogy
  - domain/licensing
  - phase/1-prebuild
updated: 2026-11-28
---

# Handoff 01: Researcher -> Designer & Builder

> **Navigation:** Back to [[00-MOC]] | Related: [[04-agent-workflow]], [[01-project-context]], [[05-sources-and-licensing]], [[handoffs/02-designer-handoff]]

## Metadata
- **From Agent:** Researcher
- **To Agent(s):** Designer, Builder
- **Phase / Gate:** Phase 1 — Pre-Build Pedagogical & Licensing Foundation

## Outputs Produced
- [[01-project-context]] (problem statement, personas, evidence-based study methods matrix)
- [[05-sources-and-licensing]] (11 peer-reviewed cognitive-science citations, FSRS/SM-2 specs, 18-package SPDX registry)
- Root `LICENSE` (MIT) and `THIRD_PARTY_NOTICES.md`

## Decisions Made
1. **FSRS as Default Scheduler + SM-2 Toggle:** Selected `ts-fsrs` (MIT) as the primary spaced-repetition engine based on Ye et al. (2022), while retaining a clean-room Classic SM-2 (Woźniak, 1990) toggle with explicit attribution and trademark disclaimer.
2. **2-Phase Effort-Before-Reveal for Blurting & Active Recall:** Grounded in Roediger & Karpicke (2006) and Kornell, Hays, & Bjork (2009), free recall and retrieval attempts must happen with source answers concealed before corrective feedback is shown.
3. **Permissive Dependency Stack Only:** Chose `fflate` (MIT) + `fast-xml-parser` (MIT) for `.pptx` parsing instead of `jszip` (`MIT OR GPL-3.0`) to eliminate dual-license GPL ambiguity. All planned packages are MIT, ISC, BSD-2-Clause, or Apache-2.0.

## Open Questions / Blockers
- **Resolved:** MIT License locked in [[adrs/004-licensing-and-brand]].
- **Resolved:** Hybrid reviewer generation mode (offline deterministic + optional BYOK/Ollama LLM) locked in [[adrs/002-hybrid-reviewer-generation]].

## Explicit Handoff Notes
- **For Designer:** Ensure the Blurting Studio strictly separates Phase 1 (blank-slate recall, source hidden) from Phase 2 (gap diff + clickable citation drawer). Always display provenance (`Page N` / `Slide N`) on reveal.
- **For Builder:** Implement `SchedulerAdapter` around `ts-fsrs` and clean-room SM-2, enforce the Grounding Validator on every generated item, and do not install any package outside [[05-sources-and-licensing]] without re-running a license check.

## Review Gate Checklist
- [x] Outputs cross-linked in [[00-MOC]]
- [x] Pedagogical mechanisms backed by peer-reviewed citations in [[05-sources-and-licensing]]
- [x] Zero GPL/AGPL/SSPL dependencies in registry
