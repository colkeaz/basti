---
title: "ADR-004: MIT Licensing, Basti Brand & Minimalist Editorial UI"
type: adr
owner_agent: designer
status: approved
tags:
  - studyhelp
  - domain/ux
  - domain/licensing
  - phase/1-prebuild
updated: 2026-11-28
---

# ADR-004: MIT Licensing, Basti Brand & Minimalist Editorial UI

> **Navigation:** Back to [[00-MOC]] | Related: [[05-sources-and-licensing]], [[design/user-flows-and-wireframes]]

## Status
Accepted (2026-11-28)

## Context
The project needs a permissive open-source license compatible with all dependencies, a distinct product identity (**Basti**), and a calm, distraction-free visual system suited for sustained reading and active recall.

## Decision
1. **Open-Source License:** Release **Basti** under the **MIT License** (`LICENSE`, `Copyright (c) 2026 Basti Contributors`), with full SPDX notices in `THIRD_PARTY_NOTICES.md`.
2. **Brand Name:** **Basti**.
3. **Minimalist Editorial UI Tokens:**
   - **Typography:** `Geist Sans` (UI/body), `Newsreader` (editorial headings/quotes), `Geist Mono` (`<kbd>`, timers, citations).
   - **Surface & Borders:** Warm monochrome `#F7F6F3` canvas, `#FFFFFF` cards (`1px solid #EAEAEA`, `8px`–`12px` radius, zero heavy drop shadows) in light mode; `#141413` canvas and `#1C1B19` cards (`1px solid #2A2927`) in dark mode.
   - **Semantic Pastels (WCAG 2.2 AA `>= 4.5:1`):** Recalled `#EDF3EC`/`#26532A`, Partial `#FBF3DB`/`#7A5100`, Missed `#FDEBEC`/`#9F2F2D`, Citation `#E1F3FE`/`#185782`.
   - **Iconography & Copy:** `@phosphor-icons/react` (`MIT`) instead of generic thin-line icon packs; **zero emojis** anywhere in UI markup, headings, or copy.

## Alternatives Considered
- **Apache-2.0 License:** Also compatible, but MIT is simpler for a local-first open-source study tool.
- **Generic SaaS UI / Lucide Icons:** Rejected in favor of editorial typography and Phosphor's cohesive stroke weight.

## Consequences
- All dependency licenses remain 100% MIT-compatible (`MIT`, `ISC`, `BSD-2-Clause`, `Apache-2.0`).
- UI stays calm, readable, keyboard-first, and WCAG 2.2 AA compliant.

## Links
- [[00-MOC]]
- [[05-sources-and-licensing]]
- [[design/user-flows-and-wireframes]]
