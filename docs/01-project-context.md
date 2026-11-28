---
title: "Basti — Project Context & Pedagogical Vision"
type: context
owner_agent: researcher
status: approved
tags:
  - studyhelp
  - domain/pedagogy
  - method/blurting
  - method/active-recall
  - method/spaced-repetition
  - phase/1-prebuild
updated: 2026-11-28
---

# Project Context & Pedagogical Vision

> **Navigation:** Back to [[00-MOC]] | Related: [[02-proposed-architecture]], [[05-sources-and-licensing]], [[design/user-flows-and-wireframes]], [[adrs/003-spaced-repetition-and-grounding]], [[adrs/004-licensing-and-brand]]

## Problem Statement

Students overwhelmingly rely on low-utility passive study habits—such as rereading notes, highlighting textbooks, and massed cramming—because those activities produce a short-term *illusion of competence* (Dunlosky et al., 2013; Roediger & Karpicke, 2006). Meanwhile, high-utility cognitive-science techniques (**Active Recall**, **Spaced Repetition**, and **Blurting**) require upfront friction: students do not know which method fits their subject or timeline, and manually converting dense lecture PDFs or slide decks into structured flashcards and recall prompts takes hours.

**Basti** solves both problems in one unified, local-first workflow:
1. **Study Method Discovery:** Guides students to the right evidence-based study methods for their subject matter, material structure, and exam timeline.
2. **Curated Reviewer Generation:** Transforms uploaded study materials (`.pdf`, `.docx`, `.pptx`, `.md`, `.txt`, or pasted raw text) into interactive, source-cited reviewers tailored to the chosen study techniques.

---

## Target Users & Personas

1. **The Exam-Crunched University Student**
   - *Context:* Juggles 4–5 courses with 60-slide PowerPoint decks and 30-page PDF readings; exams are 3–14 days away.
   - *Need:* Fast upload-to-reviewer conversion, blurting sessions to expose weak chapters immediately, and clear page/slide citations to verify answers against lecture notes.
2. **The Concept-Heavy STEM / Medical Learner**
   - *Context:* Needs durable long-term retention of terminology, mechanisms, formulas, and diagnostic distinctions across weeks or months.
   - *Need:* Optimal spaced-repetition scheduling (**FSRS** or **SM-2**), interleaved practice across topics, and Feynman-style self-explanation prompts.
3. **The Privacy-Conscious Self-Directed Learner**
   - *Context:* Studies personal markdown notes, proprietary workplace training docs, or sensitive research drafts.
   - *Need:* Local-first persistence with zero mandatory cloud uploads, deterministic offline reviewer extraction, and one-click data deletion.

---

## Core User Journeys

Detailed wireframes and interaction states for these journeys live in [[design/user-flows-and-wireframes]].

### Journey A: Study Method Discovery (< 60 Seconds)
1. Student opens **Discover** (`/discover`) and answers 5 structured questions: subject domain, material structure (facts/definitions vs. conceptual processes vs. problem-solving), days until assessment, current familiarity, and daily study budget.
2. The Diagnostic Engine outputs a **ranked study method stack** (primary + complementary method), a recommended session cadence, and plain-language cognitive-science rationale citing [[05-sources-and-licensing]].
3. Student clicks **"Apply to Material"** to carry the recommended method mix directly into reviewer generation.

### Journey B: Material Upload & Curated Reviewer Generation
1. Student uploads a file (`.pdf`, `.docx`, `.pptx`, `.md`, `.txt`) or pastes raw text in **Library** (`/library`).
2. The ingestion pipeline validates the file ([[03-guardrails#Privacy & Student-Uploaded File Security]]), extracts text into citation-aware chunks (`Page N`, `Slide N`, `Section Heading`), and displays a provenance preview.
3. Student selects target study methods (pre-filled from Discovery or manually chosen) and generation mode (**Offline Deterministic** or optional **LLM-Assisted**), then generates a grounded reviewer set.

### Journey C: Interactive Study Session & Gap-to-Deck Loop
1. **Blurting Session:** Student sees only the topic heading and a timer. They write everything they remember on a blank canvas (source hidden to prevent premature peeking). On submit, the **Concept Gap Checker** highlights *Recalled*, *Partial*, and *Missed* concepts with clickable citations back to the uploaded source. One click converts *Missed* concepts into scheduled flashcards.
2. **Active Recall Quiz:** Student attempts short-answer or cloze prompts before revealing the grounded answer and source excerpt.
3. **Spaced Repetition Deck:** Student reviews due flashcards via keyboard (`Space` to flip, `1`–`4` for Again/Hard/Good/Easy), scheduled by **FSRS** (default) or **SM-2**.

---

## MVP Scope vs. Post-MVP Roadmap

To avoid overbuilding (Ponytail YAGNI principle), Phase 2 targets a lean, complete, offline-capable MVP:

| Capability | Phase 2 (MVP) | Phase 3+ (Post-MVP Roadmap) |
| :--- | :--- | :--- |
| **Method Discovery** | 5-question weighted diagnostic + pedagogical rationale | Adaptive re-weighting from actual retention telemetry |
| **Material Ingestion** | `.pdf`, `.docx`, `.pptx`, `.md`, `.txt`, raw text; page/slide/heading chunks | OCR for scanned image-only PDFs; audio/lecture transcript import |
| **Reviewer Generation** | Deterministic offline extractor + optional BYOK/Ollama LLM adapter; strict grounding check | Multi-document synthesis; diagram/image occlusion cards |
| **Blurting Engine** | 2-phase blank canvas + concept-gap diff + missed-to-flashcard export | Semantic rubric grading with follow-up Socratic hints |
| **Active Recall** | Cloze & short-answer prompts with self-rating & source citations | Interleaved cross-document mixed exam simulator |
| **Spaced Repetition** | **FSRS** (`ts-fsrs`, default) + **SM-2** toggle; due queue & basic retention stats | Custom FSRS parameter optimizer trained on user's review logs |
| **Storage & Export** | Local-first SQLite; JSON & Anki-compatible CSV export | Optional multi-user auth, encrypted cloud sync, LMS/Canvas import |
| **Accessibility** | WCAG 2.2 AA contrast, full keyboard shortcuts, `localStorage` draft recovery | Screen-reader math/LaTeX speech tuning |

---

## Supported Study Methods (Evidence-Based Definitions)

All supported methods map directly to peer-reviewed cognitive-science literature cataloged in [[05-sources-and-licensing]] and engine specifications in [[02-proposed-architecture]].

| Method | Cognitive Mechanism | Evidence Utility | Best Subject Fit | Interactive App Implementation |
| :--- | :--- | :--- | :--- | :--- |
| **Spaced Repetition (Flashcards)** | Distributed practice + retrieval effort resets forgetting curve; spacing scales with target retention interval (Cepeda et al., 2006; Ye et al., 2022). | **High** | Vocabulary, anatomy, formulas, dates, definitions, exams >= 3 days away | **FSRS** (`ts-fsrs`) default scheduler + **SM-2** toggle; 4-grade rating (`Again`, `Hard`, `Good`, `Easy`) with interval previews. |
| **Active Recall (Practice Testing)** | Testing effect strengthens memory traces and exposes the illusion of competence (Roediger & Karpicke, 2006; Dunlosky et al., 2013). | **High** | Universal across all subjects and familiarity levels | Prompt-first short-answer & cloze items; answer concealed until retrieval attempt; clickable source citation on reveal. |
| **Blurting (Free Recall + Gap Check)** | Uncued free recall forces schema reconstruction; corrective feedback on failed retrieval boosts subsequent encoding (Kornell, Hays, & Bjork, 2009; Karpicke & Blunt, 2011). | **High** | Prose chapters, biology processes, history timelines, essay prep | 2-phase timed blank canvas -> automated concept-gap diff (*Recalled / Partial / Missed*) -> one-click flashcard creation for gaps. |
| **Feynman / Self-Explanation** | Generative processing and teaching expectancy expose shallow understanding (Chi et al., 1994; Fiorella & Mayer, 2013). | **Moderate–High** | Complex mechanisms, cause-and-effect systems, proofs | Guided "explain in plain language" prompt paired with key-term checklist from source chunks. |
| **Interleaved Practice** | Mixing problem types builds discrimination and transfer over blocked drilling (Rohrer & Taylor, 2007; Bjork & Bjork, 2011). | **Moderate–High** | Math, physics, clinical diagnosis, multi-topic review | Shuffled multi-section quiz mode mixing items across sections of a material. |
