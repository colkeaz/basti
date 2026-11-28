---
title: "Basti — Sources, Pedagogical Citations & Licensing Registry"
type: sources
owner_agent: researcher
status: approved
tags:
  - studyhelp
  - domain/pedagogy
  - domain/licensing
  - method/fsrs
  - method/sm2
  - phase/1-prebuild
updated: 2026-11-28
---

# Sources, Pedagogical Citations & Licensing Registry

> **Navigation:** Back to [[00-MOC]] | Related: [[01-project-context]], [[02-proposed-architecture]], [[03-guardrails]], [[handoffs/01-researcher-handoff]], [[adrs/004-licensing-and-brand]]

---

## Project License Recommendation

- **Locked License:** **MIT License** (drafted in root `LICENSE` for **Basti Contributors**, per [[adrs/004-licensing-and-brand]]).
  - *Rationale:* Permissive, universally understood, and 100% compatible with every selected MIT, ISC, BSD-2-Clause, and Apache-2.0 dependency.
- **Alternative:** **Apache-2.0** (compatible with the same dependency set if an explicit patent-grant clause is preferred).

### License Compatibility Gate Policy
1. **Permitted:** `MIT`, `ISC`, `BSD-2-Clause`, `BSD-3-Clause`, `Apache-2.0`, `0BSD`, `CC0-1.0`.
2. **Blocked Without Explicit User Approval:** `GPL-*`, `AGPL-*`, `SSPL-*`, `BUSL-*`, or non-commercial-only licenses/model weights.
3. Every installed package must be logged in this registry and mirrored in root `THIRD_PARTY_NOTICES.md`.

---

## Verified Third-Party Dependency & Asset Registry

All packages below were verified for permissive SPDX license compatibility prior to Phase 2 installation:

| Package / Asset | Purpose | License (SPDX) | Source URL | Notes |
| :--- | :--- | :--- | :--- | :--- |
| `next` | Full-stack React framework | `MIT` | https://github.com/vercel/next.js | Core web runtime |
| `react` / `react-dom` | UI rendering library | `MIT` | https://github.com/facebook/react | Core UI |
| `tailwindcss` | Utility-first CSS framework | `MIT` | https://github.com/tailwindlabs/tailwindcss | Styling |
| `radix-ui` | Accessible headless UI primitives | `MIT` | https://github.com/radix-ui/primitives | WCAG keyboard/ARIA |
| `@phosphor-icons/react` | Minimalist editorial icon set | `MIT` | https://github.com/phosphor-icons/react | Bold/Regular weights per Minimalist UI |
| `zod` | Runtime schema validation | `MIT` | https://github.com/colinhacks/zod | API & LLM output guards |
| `ts-fsrs` | FSRS spaced-repetition scheduler | `MIT` | https://github.com/open-spaced-repetition/ts-fsrs | Default SRS engine |
| `drizzle-orm` | Type-safe SQL ORM | `Apache-2.0` | https://github.com/drizzle-team/drizzle-orm | Preserve Apache notice |
| `better-sqlite3` | Embedded SQLite Node driver | `MIT` | https://github.com/WiseLibs/better-sqlite3 | Local-first DB |
| `unpdf` | Serverless/Node PDF text extraction | `MIT` | https://github.com/unjs/unpdf | Page-level provenance |
| `pdfjs-dist` | Mozilla PDF.js parser core | `Apache-2.0` | https://github.com/mozilla/pdf.js | Preserve Apache notice |
| `fflate` | Fast ZIP decompression for `.docx` & `.pptx` | `MIT` | https://github.com/101arrowz/fflate | Chosen over `jszip` (`MIT OR GPL-3.0`) and `mammoth` (depends transitively on `jszip`) to avoid GPL ambiguity |
| `fast-xml-parser` | XML parsing for `.docx` & `.pptx` | `MIT` | https://github.com/NaturalIntelligence/fast-xml-parser | Heading-aware DOCX & slide-order PPTX text extraction |
| `dompurify` | HTML XSS sanitizer | `Apache-2.0 OR MPL-2.0` | https://github.com/cure53/DOMPurify | Used under `Apache-2.0` |
| `ai` (Vercel AI SDK) | Optional BYOK / Ollama LLM adapter | `Apache-2.0` | https://github.com/vercel/ai | Optional; zero lock-in |
| `vitest` | Unit & integration test runner | `MIT` | https://github.com/vitest-dev/vitest | Dev/test only |
| `playwright` | End-to-end browser testing | `Apache-2.0` | https://github.com/microsoft/playwright | Dev/test only |

### Transitive Dependency Notices
All direct dependencies are `MIT`, `ISC`, or `Apache-2.0` (and `jszip` / `mammoth` are absent). The lockfile includes two weak-copyleft transitive dependencies bundled by Next.js / Tailwind CSS v4 (unmodified):
- `lightningcss` (`MPL-2.0` file-level weak copyleft, transitive via `@tailwindcss/postcss`)
- `@img/sharp` / `libvips` binaries (`Apache-2.0` JS + `LGPL-3.0-or-later` dynamically linked native libraries, optional transitive via `next` image optimization)
- `caniuse-lite` (`CC-BY-4.0`, attribution preserved, transitive via `next` / `browserslist`)
- `lru-cache` / `graceful-fs` (`BlueOak-1.0.0` / `ISC`, permissive, transitive via `next` / tooling; zero `GPL`/`AGPL`/`SSPL` packages)

---

## Algorithm Citations & Attribution Rules

### 1. FSRS (Free Spaced Repetition Scheduler)
- **Academic Citation:** Ye, J., Su, J., & Cao, Y. (2022). *A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling*. Proceedings of the 28th ACM SIGKDD Conference on Knowledge Discovery and Data Mining (KDD '22).
- **Model & Implementation:** DSR (Difficulty, Stability, Retrievability) memory model implemented via `open-spaced-repetition/ts-fsrs` (`MIT`).

### 2. Classic SM-2 (Optional Toggle)
- **Algorithm Citation:** Woźniak, P. A. (1990). *Optimization of Learning* (Master's Thesis, Poznań University of Technology) & SuperMemo SM-2 specification (1987): https://www.supermemo.com/en/archives1990-2015/english/ol/sm2
- **Attribution & Trademark Rule:** Our codebase implements a **clean-room TypeScript implementation** of the published 1990 classic SM-2 mathematical formula. Documentation and `THIRD_PARTY_NOTICES.md` must credit Dr. Piotr A. Woźniak, clarify that proprietary modern SuperMemo algorithms (SM-15+) are not used, and never imply endorsement by SuperMemo World (registered trademark).

### 3. Leitner System (Historical Reference)
- **Citation:** Leitner, S. (1972). *So lernt man lernen: Der Weg zum Erfolg*. Herder.

---

## Pedagogical Bibliography (Evidence-Based Learning Science)

1. **Dunlosky, J., Rawson, K. A., Marsh, E. J., Nathan, M. J., & Willingham, D. T. (2013).** *Improving Students' Learning With Effective Learning Techniques: Promising Directions From Cognitive and Educational Psychology.* Psychological Science in the Public Interest, 14(1), 4–58. *(Rates Practice Testing and Distributed Practice as High Utility; Highlighting and Rereading as Low Utility.)*
2. **Roediger, H. L., & Karpicke, J. D. (2006).** *Test-Enhanced Learning: Taking Memory Tests Improves Long-Term Retention.* Psychological Science, 17(3), 249–255.
3. **Roediger, H. L., & Karpicke, J. D. (2006).** *The Power of Testing Memory: Basic Research and Implications for Educational Practice.* Perspectives on Psychological Science, 1(3), 181–210.
4. **Cepeda, N. J., Pashler, H., Vul, E., Wixted, J. T., & Rohrer, D. (2006).** *Distributed Practice in Verbal Recall Tasks: A Review and Quantitative Synthesis.* Psychological Bulletin, 132(3), 354–380.
5. **Kornell, N., Hays, M. J., & Bjork, R. A. (2009).** *Unsuccessful Retrieval Attempts Enhance Subsequent Learning.* Journal of Experimental Psychology: Learning, Memory, and Cognition, 35(4), 989–998. *(Supports Blurting & effortful guessing before feedback.)*
6. **Butler, A. C., & Roediger, H. L. (2008).** *Feedback Enhances the Positive Effects and Reduces the Negative Effects of Multiple-Choice Testing.* Memory & Cognition, 36(3), 604–616.
7. **Karpicke, J. D., & Blunt, J. R. (2011).** *Retrieval Practice Produces More Learning than Elaborative Studying with Concept Mapping.* Science, 331(6018), 772–775.
8. **Bjork, E. L., & Bjork, R. A. (2011).** *Making Things Hard on Yourself, But in a Good Way: Creating Desirable Difficulties to Enhance Learning.* Psychology and the Real World, 56–64.
9. **Chi, M. T. H., De Leeuw, N., Chiu, M.-H., & LaVancher, C. (1994).** *Eliciting Self-Explanations Improves Understanding.* Cognitive Science, 18(3), 439–477.
10. **Fiorella, L., & Mayer, R. E. (2013).** *The Relative Benefits of Learning by Teaching and Teaching Expectancy.* Contemporary Educational Psychology, 38(4), 281–288. *(Supports Feynman / explain-to-teach prompts.)*
11. **Rohrer, D., & Taylor, K. (2007).** *The Shuffling of Mathematics Problems Improves Learning.* Instructional Science, 35(6), 481–498. *(Supports Interleaved Practice.)*

---

## Student-Material Citation Contract

Every generated flashcard, active-recall question, and blurting key-concept must retain provenance back to the student's uploaded material:
- **Stored Fields (`ITEM_CITATION`):** `source_chunk_id`, `location_label` (e.g., `Page 12 · Cellular Respiration` or `Slide 7`), and `quote_excerpt` (verbatim substring from the chunk).
- **UI Rendering:** Displayed as a compact clickable pill on answer reveal or gap-check results; clicking opens the Citation Drawer highlighting the exact excerpt inside the source chunk.
