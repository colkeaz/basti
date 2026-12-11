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

## Offline app and public demo

The public demo in [demo/](demo/) uses sample material. The full Next.js app keeps real notes and progress in a local SQLite database. Start in Library with **Study next**, set an exam date and preferred activity, then choose notes and an optional focus topic. Available activities are Blurting, Active Recall, Self-Explanation, and Flashcards. Quiz and explanation ratings help suggest topics to revisit. Only saved flashcards appear in the due queue.

### Windows pilot

Extract **Basti-windows-x64-ai.zip** and double-click **Start Basti.cmd**. Keep the launcher window open and use **Courses → Ask** to generate a study guide or quiz from course notes. The Windows bundle includes Node, Ollama, and Qwen3 4B. Generation works with the network disconnected. On startup failure, use **Retry AI** to recheck availability, or use **Notes → Study next**.

Keep `%LOCALAPPDATA%\Basti\data` when replacing the app folder. Basti makes a SQLite backup there on the first launch of a different app version. To restore, stop Basti, set aside the current database and its WAL/SHM files, then copy a backup to `basti.db`.

### Build and distribute

On Windows x64, use the same Node 24 version as the verified Windows Node distribution.

```powershell
npm ci
npm run build
$ai = ./scripts/prepare-bundled-ai.ps1
./scripts/package-windows.ps1 -NodeDirectory C:/path/to/node-win-x64 -AiDirectory $ai
```

Run the real-model benchmark with `node scripts/eval-ask.cjs` while Basti is running. It uses synthetic notes and removes its evaluation course at the end.

The preparation script verifies the pinned Ollama archive, manifest, and model blobs. It reuses verified Ollama blobs already on the build machine. The packaging workflow produces the ZIP and checksum. For tagged builds, configure `BASTI_R2_BUCKET`, `BASTI_R2_ENDPOINT`, and the `BASTI_R2_ACCESS_KEY` / `BASTI_R2_SECRET_KEY` secrets to publish a versioned copy to R2. Put the bucket's public download URLs in the GitHub release notes. The sample demo links to those release notes.

The full app is designed for loopback access. Hosted use with real student files requires durable storage, user isolation, and an upload path sized for course material.

## Documentation

- [Knowledge Vault Map of Content](docs/00-MOC.md)
- [Architecture](docs/02-proposed-architecture.md)
- [Guardrails](docs/03-guardrails.md)
- [Sources & Licensing](docs/05-sources-and-licensing.md)
