---
title: "Basti Knowledge Vault — Map of Content"
type: moc
owner_agent: orchestrator
status: approved
tags:
  - studyhelp
  - domain/architecture
  - domain/pedagogy
  - phase/1-prebuild
updated: 2026-11-28
---

# Basti Knowledge Vault — Map of Content (MOC)

This vault serves as the centralized, Obsidian-compatible and Graphify-ready knowledge graph for **Basti** (Study Helper Web Application). It establishes the pedagogical foundation, system architecture, guardrails, multi-agent workflow, design specifications, ADRs, and licensing registry.

## Phase Gate Status

| Phase | Scope | Status | Gate Owner |
| :--- | :--- | :--- | :--- |
| **Phase 1: Pre-Build Vault** | Knowledge vault, architecture options, UX flows, guardrails, ADRs (`001`–`004`), licensing, and agent handoffs | **Approved** | User Approved |
| **Phase 2: MVP Build** | Next.js 16 + SQLite scaffolding, ingestion pipeline, FSRS/SM-2, Blurting & Active Recall engines, Minimalist UI | **Complete** (32/32 Unit Tests, 0 TS Errors, 11/11 Static Pages + 14 Routes Built) | Builder + User |
| **Phase 3: Hardening & QA** | Torture-test suite (`DCM-3`: 12/12 E2E Approved), 6-section guardrail audit & privacy hardening (`DCM-4`, `DCM-6`–`DCM-9`) | **Approved / Release Ready** ([[handoffs/04-tester-handoff]], [[handoffs/05-polisher-handoff]]) | Tester + Polisher |

---

## Vault Structure & Index

```text
studyhelp/
├── LICENSE                                      # MIT License (default; Apache-2.0 optional)
├── THIRD_PARTY_NOTICES.md                       # Consolidated SPDX & algorithm attributions
└── docs/
    ├── 00-MOC.md                                # Root Map of Content (this file)
    ├── 01-project-context.md                    # Vision, personas, journeys, MVP scope, study methods
    ├── 02-proposed-architecture.md              # Stack options, pipeline, schema, API & engine contracts
    ├── 03-guardrails.md                         # Technical, UX, privacy, integrity, perf, grounding rules
    ├── 04-agent-workflow.md                     # 5-agent team charter, handoff rules, review loops
    ├── 05-sources-and-licensing.md              # Cognitive-science bibliography & SPDX license registry
    ├── design/
    │   └── user-flows-and-wireframes.md         # IA, user flows, wireframes, keyboard & WCAG 2.2 AA specs
    ├── adrs/
    │   ├── 000-adr-template.md                  # Architecture Decision Record template
    │   ├── 001-tech-stack.md                    # Option A: Next.js 16 + Drizzle + better-sqlite3
    │   ├── 002-hybrid-reviewer-generation.md    # Hybrid offline + optional BYOK/Ollama LLM
    │   ├── 003-spaced-repetition-and-grounding.md # FSRS + SM-2 + mandatory citations
    │   └── 004-licensing-and-brand.md           # MIT License, Basti brand & Minimalist UI
    └── handoffs/
        ├── 00-handoff-template.md               # Standard inter-agent handoff schema
        ├── 01-researcher-handoff.md             # Phase 1 Researcher -> Designer & Builder
        ├── 02-designer-handoff.md               # Phase 1 Designer -> Builder
        ├── 03-builder-handoff.md                # Phase 1 Builder -> Phase 2 Readiness
        ├── 04-tester-handoff.md                 # Phase 3 Tester -> Orchestrator & Builder
        └── 05-polisher-handoff.md               # Phase 3 Polisher -> All (Guardrail Audit)
```

### Core Pre-Build Documents
- [[01-project-context]] — Problem statement, target personas, core user journeys, MVP vs. post-MVP roadmap, and evidence-based study method definitions.
- [[02-proposed-architecture]] — Tech stack options with trade-offs, system architecture, citation-preserving ingestion pipeline, Drizzle/SQLite ERD, API contracts, and study engine specs.
- [[03-guardrails]] — Auditable guardrails covering technical quality, UX/accessibility, student-file privacy, academic integrity, performance, and anti-hallucination grounding.
- [[04-agent-workflow]] — Five-agent collaboration protocol (Researcher, Designer, Builder, Tester, Polisher), blocking review loops, and subagent contracts.
- [[05-sources-and-licensing]] — Verified peer-reviewed cognitive-science bibliography, FSRS/SM-2 citations, dependency SPDX license registry, and source-citation rules.

### Design, Decisions & Handoffs
- [[design/user-flows-and-wireframes]] — Information architecture, end-to-end user flows, ASCII wireframes, component hierarchy, design tokens, and WCAG 2.2 AA checklist.
- [[adrs/000-adr-template]] — Lightweight Architecture Decision Record template.
- [[adrs/001-tech-stack]] — Locks Option A: Next.js 16 + Drizzle ORM + `better-sqlite3`.
- [[adrs/002-hybrid-reviewer-generation]] — Locks Hybrid offline-first + optional BYOK/Ollama LLM port.
- [[adrs/003-spaced-repetition-and-grounding]] — Locks `ts-fsrs` + clean-room SM-2 + source citations.
- [[adrs/004-licensing-and-brand]] — Locks MIT License, **Basti** brand, and Minimalist Editorial UI.
- [[handoffs/00-handoff-template]] — Standard inter-agent handoff template.
- [[handoffs/01-researcher-handoff]] — Phase 1 Researcher handoff to Designer and Builder.
- [[handoffs/02-designer-handoff]] — Phase 1 Designer handoff to Builder.
- [[handoffs/03-builder-handoff]] — Phase 1 Builder handoff for Phase 2 readiness review.
- [[handoffs/04-tester-handoff]] — Phase 3 Tester handoff (`DCM-3` E2E & torture suite).
- [[handoffs/05-polisher-handoff]] — Phase 3 Polisher handoff (`DCM-4` 6-section guardrail audit).

---

## Knowledge Graph Taxonomy & Conventions

1. **Mandatory YAML Frontmatter:** Every markdown file in `docs/` must include `title`, `type`, `owner_agent`, `status`, `tags`, and `updated`.
2. **Tag Namespaces:**
   - `domain/*` — `domain/pedagogy`, `domain/architecture`, `domain/ux`, `domain/security`, `domain/licensing`
   - `method/*` — `method/blurting`, `method/active-recall`, `method/spaced-repetition`, `method/fsrs`, `method/sm2`, `method/feynman`, `method/interleaving`
   - `agent/*` — `agent/researcher`, `agent/designer`, `agent/builder`, `agent/tester`, `agent/polisher`
   - `phase/*` — `phase/1-prebuild`, `phase/2-mvp`, `phase/3-hardening`
3. **Wikilink Integrity:** All cross-references use exact Obsidian wikilink stems (with optional `#Exact Heading` anchors). Future Phase 2+ files that do not exist yet are referenced in inline code backticks rather than wikilinks so the graph stays 100% valid.
4. **Graphify Ingestion:** Docs avoid secret strings or `.env` dumps so `graphify` detects 100% of files cleanly. Once Phase 2 source code exists, `sync_project_graph.py` indexes the codebase AST alongside this vault.

```mermaid
flowchart LR
    MOC["00-MOC.md (Hub)"]
    CTX["01-project-context.md"]
    ARCH["02-proposed-architecture.md"]
    GUARD["03-guardrails.md"]
    WF["04-agent-workflow.md"]
    SRC["05-sources-and-licensing.md"]
    DES["design/user-flows-and-wireframes.md"]
    ADR["adrs/000-adr-template.md"]
    ADR1["adrs/001-tech-stack.md"]
    ADR2["adrs/002-hybrid-reviewer-generation.md"]
    ADR3["adrs/003-spaced-repetition-and-grounding.md"]
    ADR4["adrs/004-licensing-and-brand.md"]
    HT["handoffs/00-handoff-template.md"]
    H1["handoffs/01-researcher-handoff.md"]
    H2["handoffs/02-designer-handoff.md"]
    H3["handoffs/03-builder-handoff.md"]
    H4["handoffs/04-tester-handoff.md"]
    H5["handoffs/05-polisher-handoff.md"]

    MOC --> CTX & ARCH & GUARD & WF & SRC & DES & ADR & ADR1 & ADR2 & ADR3 & ADR4 & HT & H1 & H2 & H3 & H4 & H5
    H1 --> SRC & CTX & DES & ARCH
    H2 --> DES & CTX & GUARD
    H3 --> ARCH & GUARD
    CTX --> SRC
    ARCH --> GUARD & DES
    WF --> HT & H1 & H2 & H3 & H4 & H5
```
