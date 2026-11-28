# Basti

**Basti** is a local-first, evidence-based Study Helper web application built around **Blurting**, **Active Recall**, **Spaced Repetition (FSRS & SM-2)**, **Feynman Self-Explanation**, and **Interleaved Practice**, with verbatim source citations for every generated study item.

## Core Workflows

- **Dashboard (`/`):** Overview of due spaced-repetition cards, recent study materials, and quick navigation.
- **Study Method Discovery (`/discover`):** Five-question diagnostic recommending a ranked evidence-based study stack with cognitive-science citations.
- **Course Spaces & Materials Library (`/library`):** Organize lectures into dedicated Subject/Course Spaces (with an **Unfiled / Quick Notes** fallback and `Move to Space` support), batch-upload multiple `.pdf`, `.docx`, `.pptx`, `.md`, or `.txt` files at once with partial-failure resilience, synthesize a single grounded reviewer across all or a checked subset of lectures in a Space, and hard-delete lectures or Spaces with full SQLite cascade and browser draft cleanup.
- **Interactive Study Studio (`/study/[sessionId]`):**
  - **Blurting:** Two-phase free-recall writing and concept-gap diff with missed-concept export to FSRS.
  - **Active Recall:** Retrieval quiz with keyboard shortcuts (`Ctrl+Enter` to reveal, `C` citation gate locked until reveal).
  - **Flashcards:** FSRS and clean-room SM-2 spaced-repetition deck with a `CitationDrawer` showing verbatim source excerpts, plus JSON and Anki CSV export.

## Tech Stack

- **Framework & UI:** Next.js 16 (App Router), TypeScript (`strict: true`), Tailwind CSS v4, Radix UI, `@phosphor-icons/react`, Zod v4
- **Persistence:** SQLite (`better-sqlite3` + Drizzle ORM)
- **Spaced Repetition:** `ts-fsrs` + clean-room Classic 1990 Woźniak SM-2
- **Reviewer Generation:** Deterministic offline extractor by default + optional loopback Ollama or external AI Gateway LLM with strict verbatim quotation grounding
- **License:** MIT ([LICENSE](LICENSE), [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md))

## Local Quick Start

Requires Node.js `>=24.0.0`.

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:3000`.

### Scripts

```bash
npm run typecheck   # tsc --noEmit
npm test            # Vitest unit & integration suite
npm run test:e2e    # Playwright end-to-end suite
npm run build       # Production Next.js build
```

## Deploying to Vercel

1. Import the `colkeaz/basti` repository in Vercel.
2. Ensure the project uses **Node.js 24.x** (matching `engines.node >= 24.0.0`).
3. **Environment variables (optional):**
   - Offline reviewer generation works out of the box with zero API keys.
   - To enable external LLM generation, configure `AI_GATEWAY_API_KEY` and `BASTI_LLM_MODEL` (see [.env.example](.env.example)).
4. **Vercel Serverless Notes:**
   - When `VERCEL` is set and `BASTI_DB_PATH` is unset, Basti automatically stores its SQLite database at `/tmp/basti.db` to avoid read-only filesystem (`EROFS`) errors. Because `/tmp` on Vercel is ephemeral across cold starts and function instances, treat a Vercel deployment without an external database as a demo/ephemeral instance.
   - Vercel serverless functions enforce a `4.5 MB` request body limit on uploads.

## Documentation

- [Knowledge Vault Map of Content](docs/00-MOC.md)
- [Architecture](docs/02-proposed-architecture.md)
- [Guardrails](docs/03-guardrails.md)
- [Sources & Licensing](docs/05-sources-and-licensing.md)
