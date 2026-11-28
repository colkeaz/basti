---
title: "ADR-001: Local-First Next.js, Drizzle ORM & SQLite Tech Stack"
type: adr
owner_agent: builder
status: approved
tags:
  - studyhelp
  - domain/architecture
  - phase/1-prebuild
updated: 2026-11-28
---

# ADR-001: Local-First Next.js, Drizzle ORM & SQLite Tech Stack

> **Navigation:** Back to [[00-MOC]] | Related: [[02-proposed-architecture]], [[03-guardrails]]

## Status
Accepted (2026-11-28)

## Context
Basti requires a local-first, single-workspace web application with server-side document parsing (`.pdf`, `.docx`, `.pptx`, `.md`, `.txt`), zero external database setup, strict TypeScript + Zod boundary safety, and a clean migration path to PostgreSQL if multi-user cloud sync is added in Phase 3+. Under Node.js 24 on Windows, native SQLite drivers must either ship prebuilt binaries or avoid C++ compilation issues.

## Decision
Lock **Option A**:
- **Framework:** Next.js `16.x` (App Router) + React + TypeScript (`"strict": true`).
- **Styling & UI:** Tailwind CSS `4.x` + Radix UI primitives + `@phosphor-icons/react` (`MIT`).
- **Validation:** Zod `4.x` at all API, ingestion, and LLM boundaries.
- **Database:** Drizzle ORM (`0.45.x`) with `better-sqlite3` (`13.x`, which provides Node 24 Windows prebuilt binaries; `drizzle-orm@0.45.4` does not yet export `./node-sqlite`) writing to local `./data/basti.db` (gitignored) with `WAL` mode and `PRAGMA foreign_keys = ON`.
- **Next.js Bundling:** Configure `serverExternalPackages: ['better-sqlite3', 'unpdf', 'pdfjs-dist']` in `next.config.ts`.

## Alternatives Considered
- **Option B (Vite + React + Hono + SQLite):** Lighter SPA boundary, but requires managing two build/dev processes.
- **Option C (Next.js + Supabase Postgres):** Adds cloud account, auth, and privacy surface overhead on day one; deferred to Phase 3+.

## Consequences
- Zero external DB or login friction for local users; cascading hard deletes (`onDelete: 'cascade'`) run inside atomic SQLite transactions.
- Requires Node.js runtime (not edge-runtime compatible while using `better-sqlite3`), which aligns with local-first self-hosting.

## Links
- [[00-MOC]]
- [[02-proposed-architecture]]
- [[03-guardrails]]
