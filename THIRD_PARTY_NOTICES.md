# Third-Party Notices and Attributions

This file records third-party open-source dependencies, algorithms, and academic references planned for or used by **Basti** (Study Helper Web Application). See `docs/05-sources-and-licensing.md` for the full pedagogical bibliography and compatibility policy.

---

## Algorithm Attributions

### FSRS (Free Spaced Repetition Scheduler)
- **Implementation:** `ts-fsrs` (`MIT` License) — https://github.com/open-spaced-repetition/ts-fsrs
- **Academic Reference:** Ye, J., Su, J., & Cao, Y. (2022). *A Stochastic Shortest Path Algorithm for Optimizing Spaced Repetition Scheduling*. Proceedings of the 28th ACM SIGKDD Conference on Knowledge Discovery and Data Mining (KDD '22).

### Classic SM-2 Spaced Repetition Algorithm
- **Algorithm Creator:** Dr. Piotr A. Woźniak (1987 / 1990)
- **Reference:** *Optimization of Learning* (Master's Thesis, Poznań University of Technology, 1990); https://www.supermemo.com/en/archives1990-2015/english/ol/sm2
- **Notice:** This project contains an independent, clean-room TypeScript implementation of the published classic 1990 SM-2 mathematical formula. It does not use any proprietary source code or modern proprietary SuperMemo algorithms (such as SM-15 or later). "SuperMemo" is a registered trademark of SuperMemo World; no official endorsement is implied.

---

## Planned Open-Source Dependencies (SPDX Registry)

| Package | License (SPDX) | Source URL |
| :--- | :--- | :--- |
| `next` | `MIT` | https://github.com/vercel/next.js |
| `react` / `react-dom` | `MIT` | https://github.com/facebook/react |
| `tailwindcss` | `MIT` | https://github.com/tailwindlabs/tailwindcss |
| `radix-ui` | `MIT` | https://github.com/radix-ui/primitives |
| `@phosphor-icons/react` | `MIT` | https://github.com/phosphor-icons/react |
| `zod` | `MIT` | https://github.com/colinhacks/zod |
| `ts-fsrs` | `MIT` | https://github.com/open-spaced-repetition/ts-fsrs |
| `drizzle-orm` | `Apache-2.0` | https://github.com/drizzle-team/drizzle-orm |
| `better-sqlite3` | `MIT` | https://github.com/WiseLibs/better-sqlite3 |
| `unpdf` | `MIT` | https://github.com/unjs/unpdf |
| `pdfjs-dist` | `Apache-2.0` | https://github.com/mozilla/pdf.js |
| `fflate` | `MIT` | https://github.com/101arrowz/fflate |
| `fast-xml-parser` | `MIT` | https://github.com/NaturalIntelligence/fast-xml-parser |
| `dompurify` | `Apache-2.0` (dual `Apache-2.0 OR MPL-2.0`) | https://github.com/cure53/DOMPurify |
| `ai` (Vercel AI SDK, optional) | `Apache-2.0` | https://github.com/vercel/ai |
| `vitest` (dev) | `MIT` | https://github.com/vitest-dev/vitest |
| `playwright` (dev) | `Apache-2.0` | https://github.com/microsoft/playwright |

Note: Packages licensed under `Apache-2.0` and `BSD-2-Clause` require preservation of their copyright notices and license texts in redistributions. Full license texts from `node_modules` will be bundled on dependency installation in Phase 2.

### Transitive Dependency Notices
- `lightningcss` (`MPL-2.0` file-level weak copyleft, transitive via `@tailwindcss/postcss`, unmodified)
- `@img/sharp` / `libvips` (`Apache-2.0` JS + `LGPL-3.0-or-later` dynamically linked native libraries, optional transitive via `next` image optimization, unmodified)
- `caniuse-lite` (`CC-BY-4.0`, attribution preserved, transitive via `next` / `browserslist`)
- `lru-cache` / `graceful-fs` (`BlueOak-1.0.0` / `ISC`, permissive, transitive via `next` / tooling; zero `GPL`/`AGPL`/`SSPL` packages)
