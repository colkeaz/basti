---
title: "Basti — Information Architecture, User Flows & Wireframes"
type: design
owner_agent: designer
status: approved
tags:
  - studyhelp
  - domain/ux
  - method/blurting
  - method/active-recall
  - method/spaced-repetition
  - phase/1-prebuild
updated: 2026-11-28
---

# Information Architecture, User Flows & Wireframes

> **Navigation:** Back to [[00-MOC]] | Related: [[01-project-context]], [[02-proposed-architecture]], [[03-guardrails]], [[handoffs/02-designer-handoff]], [[adrs/004-licensing-and-brand]]

---

## Information Architecture (4 Primary Spaces)

To minimize cognitive load during study, navigation is capped at four top-level routes:

| Route | Space | Primary Purpose |
| :--- | :--- | :--- |
| `/` | **Dashboard** | Today's due FSRS/SM-2 card count, active materials, weak-concept radar (low blurt coverage / high difficulty), and one-click resume. |
| `/discover` | **Study Method Discovery** | 5-question diagnostic wizard returning a ranked evidence-based study stack, session cadence, and cognitive-science citations. |
| `/library` | **Material Library** | Upload dropzone (`.pdf`, `.docx`, `.pptx`, `.md`, `.txt`) + raw text paste, provenance chunk preview, and method-specific reviewer generator. |
| `/study/[sessionId]` | **Study Studio** | Distraction-free full-focus runner for **Blurting Canvas**, **Active Recall Quiz**, and **Spaced Repetition Deck** with collapsible Citation Drawer. |

---

## End-to-End User Flow

```mermaid
flowchart TD
    START["Dashboard (/)"] --> DISC["Discover (/discover): 5-Question Diagnostic"]
    DISC --> REC["Ranked Method Stack + Citations"]
    REC --> LIB["Library (/library): Upload File or Paste Text"]
    START --> LIB
    LIB --> PARSE["Parse & Chunk w/ Page/Slide Provenance"]
    PARSE -->|Low-text PDF| WARN["Scanned PDF Warning + Paste Fallback"]
    PARSE -->|Valid chunks| GEN["Generate Reviewer (Offline or Optional LLM)"]
    GEN --> STUDIO["Study Studio (/study/[sessionId])"]
    STUDIO -->|Blurting| BLURT1["Phase 1: Timed Blank Canvas (Source Hidden)"]
    BLURT1 --> BLURT2["Phase 2: Concept Gap Diff + Citations"]
    BLURT2 -->|Missed concepts| SRS["Spaced Repetition Deck (FSRS / SM-2)"]
    STUDIO -->|Active Recall| QUIZ["Prompt -> Attempt -> Reveal + Citation"]
    STUDIO -->|Flashcards| SRS
```

---

## Wireframes

### 1. Study Method Discovery (`/discover`)

```text
+----------------------------------------------------------------------+
| [Basti]         Dashboard   Discover*   Library      [Local-Only]    |
+----------------------------------------------------------------------+
|  Step 2 of 5  [========------------]                                 |
|                                                                      |
|  What best describes your study material?                            |
|  ( ) High-volume facts, terms, or vocabulary                         |
|  (*) Conceptual processes, essays, or lecture chapters               |
|  ( ) Problem-solving, formulas, or multi-step derivations            |
|                                                                      |
|  [ <- Back ]                                        [ Continue -> ]  |
+----------------------------------------------------------------------+
|  Result Preview (after Step 5):                                      |
|  PRIMARY: Blurting (Free Recall + Gap Check)                         |
|  COMPLEMENTARY: Spaced Repetition (FSRS) for missed concepts         |
|  Why: Roediger & Karpicke (2006); Kornell et al. (2009)              |
|  [ Apply Stack to Library Upload -> ]                                |
+----------------------------------------------------------------------+
```

### 2. Material Library & Reviewer Generator (`/library`)

```text
+----------------------------------------------------------------------+
|  Upload Study Material                                               |
|  +----------------------------------------------------------------+  |
|  |  Drop .pdf, .docx, .pptx, .md, .txt (Max 25 MB / 300 pages)    |  |
|  |  or [ Paste Lecture Notes ]                                    |  |
|  +----------------------------------------------------------------+  |
|                                                                      |
|  Uploaded Materials (Local SQLite)                                   |
|  +----------------------------------------------------------------+  |
|  | Biology_Ch4_Respiration.pdf  | 18 pages | 24 chunks | [Delete] |  |
|  | Generate: [x] Blurting  [x] Active Recall  [x] FSRS Flashcards |  |
|  | Mode: (•) 100% Offline Extractor  ( ) LLM-Assisted (Opt-In)    |  |
|  | [ Generate Grounded Reviewer -> ]                              |  |
|  +----------------------------------------------------------------+  |
+----------------------------------------------------------------------+
```

### 3. Blurting Studio — 2-Phase Flow (`/study/[sessionId]`)

**Phase 1 (Effort-Before-Reveal — Source Concealed):**
```text
+----------------------------------------------------------------------+
|  <- Back to Library    Blurting: Ch. 4 Cellular Respiration  [04:12] |
+----------------------------------------------------------------------+
|  Write everything you remember from this section. Do not worry       |
|  about perfection — gaps will be highlighted when you submit.        |
|  +----------------------------------------------------------------+  |
|  | Glycolysis happens in the cytoplasm and breaks glucose into    |  |
|  | pyruvate, yielding 2 net ATP and NADH...                       |  |
|  |                                                                |  |
|  +----------------------------------------------------------------+  |
|  Draft autosaved locally · 42 words       [ Submit & Check Gaps -> ] |
+----------------------------------------------------------------------+
```

**Phase 2 (Concept Gap Diff + Citation Drawer):**
```text
+--------------------------------------------+-------------------------+
|  Coverage: 62% (5 Recalled · 1 Partial · 2 Missed) | Citation Drawer |
|                                            | [Page 6 · Oxidative]    |
|  [✓] Glycolysis location & net ATP         | "The electron transport |
|  [✓] Pyruvate oxidation to Acetyl-CoA      | chain pumps H+ across   |
|  [~] Citric Acid Cycle outputs (check NADH)| the inner mitochondrial |
|  [✗] Chemiosmosis & ATP synthase   [p. 6]  | membrane, driving ATP   |
|  [✗] Oxygen as final e- acceptor   [p. 7]  | synthase..."            |
|                                            |                         |
|  [ + Send 2 Missed Concepts to FSRS Deck ] | [ Close (Esc) ]         |
+--------------------------------------------+-------------------------+
```

### 4. Spaced Repetition & Active Recall Focus View

```text
+----------------------------------------------------------------------+
|  FSRS Deck · Card 4 of 18 · Due Today: 14          [Algorithm: FSRS▾]|
+----------------------------------------------------------------------+
|                                                                      |
|   What is the role of oxygen at the end of the electron transport    |
|   chain?                                                             |
|                                                                      |
|   ----------------------------------------------------------------   |
|   Oxygen acts as the terminal electron acceptor, combining with      |
|   electrons and H+ ions to form H2O.                                 |
|                                                                      |
|   Source: [ Page 7 · Oxidative Phosphorylation ]  [Offline-Extracted]|
+----------------------------------------------------------------------+
|  [1] Again (1m)   [2] Hard (12h)   [3] Good (2d)   [4] Easy (5d)     |
+----------------------------------------------------------------------+
```

---

## Visual Direction, Keyboard Map & Accessibility Checklist

### Visual Tokens (Warm Editorial Minimalism — [[adrs/004-licensing-and-brand]])
- **Light Palette:** Warm bone canvas (`#F7F6F3`), crisp white cards (`#FFFFFF`, `1px solid #EAEAEA`, `8px`–`12px` radius, zero heavy drop shadows), charcoal ink (`#111111` / `#2F3437`), muted secondary ink (`#5E5D5A`, `>= 4.5:1` WCAG AA contrast), primary CTA (`#111111` bg, `#FFFFFF` text, `6px` radius).
- **Dark Palette:** Deep warm charcoal canvas (`#141413`), elevated card (`#1C1B19`, `1px solid #2A2927`), off-white ink (`#F5F4F0`), muted secondary ink (`#A8A6A1`).
- **Spot Pastels (WCAG 2.2 AA `>= 4.5:1`):** Recalled (`#EDF3EC` / `#26532A`), Partial (`#FBF3DB` / `#7A5100`), Missed (`#FDEBEC` / `#9F2F2D`), Citation (`#E1F3FE` / `#185782`)—always paired with icons (`✓`, `~`, `✗`) and text labels.
- **Typography:** `Geist Sans` (UI/body, `1.6` line-height), `Newsreader` (editorial headings & quotes, `-0.02em` tracking), `Geist Mono` (`<kbd>`, timers, due counts, citations with `tabular-nums`), `max-width: 65ch` on study prompts/blurts.
- **Iconography & `<kbd>` Micro-UIs:** `@phosphor-icons/react` (`MIT`, Bold/Regular weights) with zero emojis in UI markup or copy. Physical `<kbd>` key chips use `border: 1px solid #EAEAEA`, `border-radius: 4px`, `background: #F7F6F3`, and `Geist Mono`.

### Keyboard Shortcuts (Study Studio)
- `Space` — Flip flashcard / reveal Active Recall answer.
- `1`, `2`, `3`, `4` — Grade card (`Again`, `Hard`, `Good`, `Easy`).
- `C` — Toggle Citation Drawer.
- `Ctrl/Cmd + Enter` — Submit Blurt or Active Recall response.
- `Esc` — Close Citation Drawer or modal.

### WCAG 2.2 AA & State Matrix
- Contrast ratio `>= 4.5:1` for body text, `>= 3:1` for focus rings and UI borders.
- Focus trap inside modals/drawers; restore focus on `Esc`.
- `prefers-reduced-motion: reduce` disables card flip animations.
- **Required States:** Empty library CTA, parsing progress bar, scanned-PDF warning banner, `localStorage` draft recovery banner on reload, and unverified-item warning badge if any item lacks verified grounding.
