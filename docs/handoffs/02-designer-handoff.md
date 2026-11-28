---
title: "Handoff 02: Designer to Builder"
type: handoff
owner_agent: designer
status: approved
tags:
  - studyhelp
  - agent/designer
  - domain/ux
  - phase/1-prebuild
updated: 2026-11-28
---

# Handoff 02: Designer -> Builder

> **Navigation:** Back to [[00-MOC]] | Related: [[04-agent-workflow]], [[design/user-flows-and-wireframes]], [[01-project-context]], [[03-guardrails]], [[handoffs/01-researcher-handoff]], [[handoffs/03-builder-handoff]]

## Metadata
- **From Agent:** Designer
- **To Agent(s):** Builder
- **Phase / Gate:** Phase 1 — IA, User Flows, Wireframes & Accessibility Spec

## Outputs Produced
- [[design/user-flows-and-wireframes]] (4-route IA, end-to-end Mermaid flow, 4 ASCII wireframes, visual tokens, keyboard map, WCAG 2.2 AA checklist)
- User journeys in [[01-project-context]]
- UX & Accessibility requirements in [[03-guardrails]]

## Decisions Made
1. **Four-Route Information Architecture:** Capped top-level navigation to Dashboard (`/`), Discover (`/discover`), Library (`/library`), and Study Studio (`/study/[sessionId]`) to eliminate clutter during study sessions.
2. **2-Phase Blurting Canvas + One-Click Gap-to-Flashcard:** Implemented Researcher's effort-before-reveal rule (`[[handoffs/01-researcher-handoff]]`) with autosaved `localStorage` drafts and direct conversion of missed concepts into FSRS cards.
3. **Accessible Multi-Modal Status Indicators:** *Recalled / Partial / Missed* states pair color with explicit icons (`✓`, `~`, `✗`) and text labels, plus full keyboard shortcuts (`Space`, `1`–`4`, `C`, `Ctrl/Cmd+Enter`, `Esc`).

## Open Questions / Blockers
- **Resolved:** App name **Basti** and Warm Editorial Minimalist UI (`Geist Sans`, `Newsreader`, `Geist Mono`, `@phosphor-icons/react`, zero emojis) locked in [[adrs/004-licensing-and-brand]].

## Explicit Handoff Notes
- **For Builder:** Use Radix UI primitives for dialogs/drawers/radio groups so focus trapping and ARIA attributes work out of the box. Enforce `prefers-reduced-motion: reduce`, `localStorage` draft recovery on `/study/[sessionId]`, and clear visual badges distinguishing `100% Local` vs. `LLM-Assisted` and `Offline-Extracted` vs. `Unverified` items.

## Review Gate Checklist
- [x] Outputs cross-linked in [[00-MOC]]
- [x] Researcher pedagogical rules from [[handoffs/01-researcher-handoff]] incorporated
- [x] WCAG 2.2 AA and keyboard-first controls specified in [[03-guardrails]]
