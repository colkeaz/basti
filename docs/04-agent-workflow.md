---
title: "Basti — Multi-Agent Team & Collaboration Workflow"
type: workflow
owner_agent: orchestrator
status: approved
tags:
  - studyhelp
  - agent/researcher
  - agent/designer
  - agent/builder
  - agent/tester
  - agent/polisher
  - phase/1-prebuild
updated: 2026-11-28
---

# Multi-Agent Team & Collaboration Workflow

> **Navigation:** Back to [[00-MOC]] | Related: [[03-guardrails]], [[handoffs/00-handoff-template]], [[handoffs/01-researcher-handoff]], [[handoffs/02-designer-handoff]], [[handoffs/03-builder-handoff]]

This project is executed by a coordinated team of **five specialized agents** operating through strictly separated role passes (or isolated subagents) connected via logged handoffs in `docs/handoffs/`.

---

## Five-Agent Team Charter

| Agent | Core Responsibilities | Primary Artifacts Owned |
| :--- | :--- | :--- |
| **1. Researcher** | Investigates cognitive-science methods (blurting, FSRS, SM-2, active recall, interleaving), benchmarks parsing/SRS libraries, verifies SPDX license compatibility, and logs all citations. | [[05-sources-and-licensing]], pedagogy in [[01-project-context]], `THIRD_PARTY_NOTICES.md`, [[handoffs/01-researcher-handoff]] |
| **2. Designer** | Designs information architecture, user flows (diagnostic -> upload -> study), ASCII/visual wireframes, component hierarchy, keyboard shortcuts, and WCAG 2.2 AA accessibility specs. | [[design/user-flows-and-wireframes]], user journeys in [[01-project-context]], UX rules in [[03-guardrails]], [[handoffs/02-designer-handoff]] |
| **3. Builder** | Implements frontend, backend route handlers, document ingestion pipeline, grounding validator, and study engines strictly per approved architecture and design specs. | [[02-proposed-architecture]], [[03-guardrails]], [[adrs/000-adr-template]], [[handoffs/03-builder-handoff]], Phase 2 application code |
| **4. Tester** | Writes unit, integration, and E2E tests (Vitest + Playwright); runs edge-case torture suite (corrupted uploads, 25 MB/scanned PDFs, zip bombs, empty inputs, offline/refresh recovery); files reproducible defect reports. | Automated test suites (`tests/`), `docs/handoffs/04-tester-handoff.md` (created in Phase 2/3) |
| **5. Polisher (QA & Hardening)** | Audits error handling, input sanitization, security headers, performance, responsive layout edge cases, and UX friction against [[03-guardrails]] before release. | Final release sign-off report, `docs/handoffs/05-polisher-handoff.md` (created in Phase 3) |

---

## Inter-Agent Communication & Handoff Protocol

Agents must never work in silos. Every completed role pass records a structured entry in `docs/handoffs/` using [[handoffs/00-handoff-template]] containing four mandatory sections:
1. **Outputs Produced** — Exact files created or updated.
2. **Decisions Made** — Choices locked and their rationale.
3. **Open Questions / Blockers** — Unresolved items requiring user or peer input.
4. **Explicit Handoff Notes** — Concrete instructions, constraints, and verification expectations for the receiving agent(s).

---

## Mandatory Review Loops & Release-Blocking Gates

```mermaid
sequenceDiagram
    participant R as Researcher
    participant D as Designer
    participant B as Builder
    participant T as Tester
    participant P as Polisher

    R->>D: Handoff 01: Pedagogical constraints (effort-before-reveal, citations)
    R->>B: Handoff 01: Approved SPDX libraries & FSRS/SM-2 specs
    D->>B: Handoff 02: IA, wireframes, keyboard map & WCAG 2.2 AA
    B->>D: UI fidelity & usability check on implemented views
    D-->>B: Sign-off or layout/a11y revisions
    B->>T: Feature slice complete + unit checks passing
    T->>B: Bug reports (blocks release if Critical/High > 0)
    T->>P: Torture suite green -> ready for hardening audit
    P->>P: Audit all 6 sections of 03-guardrails.md
    P-->>B: Hardening fixes required (if any) or Release Approved
```

### Blocking Gate Criteria
1. **Phase 1 -> Phase 2 Gate (User Approval):** Passed for **Basti** decisions ([[adrs/001-tech-stack]], [[adrs/002-hybrid-reviewer-generation]], [[adrs/003-spaced-repetition-and-grounding]], [[adrs/004-licensing-and-brand]]); Phase 2 implementation plan ready for final sign-off before scaffolding.
2. **Researcher -> Designer & Builder Gate:** Generated study tools accurately reflect real cognitive-science principles (e.g., blurting conceals source during Phase 1 recall; FSRS/SM-2 parameters match literature) and zero restricted licenses (GPL/AGPL/SSPL) are introduced.
3. **Designer <-> Builder Gate:** Implemented UI matches [[design/user-flows-and-wireframes]] component hierarchy, keyboard shortcuts, and WCAG 2.2 AA contrast/focus rules before marking a feature complete.
4. **Tester -> Builder & Polisher Gate:** Release readiness is **blocked** while any Critical or High severity defect remains open, or if corrupted-upload / scanned-PDF / refresh-recovery tests fail.
5. **Polisher -> All Gate:** Final pre-release sign-off requires 100% pass across all 6 guardrail categories in [[03-guardrails]].

---

## Phase 2+ Graph & Subagent Execution Notes

- When implementing Phase 2+, invoke specialized subagents (or strictly separated role passes) per task slice so Tester and Polisher review Builder's code with fresh context.
- After modifying application code in Phase 2+, run `python ~/.gemini/scripts/sync_project_graph.py .` to keep `graphify-out/graph.json` and the Obsidian vault synchronized with the codebase AST.
