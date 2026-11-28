---
title: "Handoff 04: Basti Tester"
type: handoff
owner_agent: tester
status: approved
tags:
  - studyhelp
  - agent/tester
  - phase/3-qa
updated: 2026-11-28
---

# Handoff 04: Basti Tester

> **Navigation:** Back to [[00-MOC]] | Related: [[04-agent-workflow]], [[03-guardrails]], [[handoffs/03-builder-handoff]]

## Metadata

- **From Agent:** Dwight, Tester
- **To Agent(s):** Orchestrator and Builder
- **Phase / Gate:** Phase 3. DCM-3 passed. The full production Playwright rerun passed 12 of 12 cases.

## Outputs Produced

- `tests/e2e/study-flows.spec.ts` defines 12 Playwright cases. `tests/e2e/fixtures/study-materials.ts` supplies deterministic synthetic uploads.
- Final run reported by god: `12 passed (6.7s)` with exit code 0. The workspace Playwright result `test-results/.last-run.json` records `"status": "passed"` and no failed tests.
- The run used `CI=1`, a fresh `BASTI_DB_PATH`, app port 3100, installed Chrome, and the model fixture on loopback port 11435. The suite passed all four malformed uploads, all three valid note formats, the scanned-PDF warning and paste fallback, live grounding, blurt reload recovery, the full keyboard run, and cascading delete.
- The worker-capable runner also reported zero TypeScript errors, 27 of 27 Vitest tests across five suites, and a successful production build for 11 routes.

## Decisions Made

- The upload tests assert the status and error code locked in [[02-proposed-architecture]].

| Fixture | Expected and observed live |
| --- | --- |
| Spoofed PDF | `415 INVALID_FILE_TYPE` |
| Truncated PDF | `422 UNREADABLE_DOCUMENT` |
| Oversized Office archive metadata | `413 ARCHIVE_TOO_LARGE` |
| Empty unsafe archive directory marker | `400 UNSAFE_ARCHIVE` |

- Each malformed upload also checks that the library contains no matching material. The Office fixtures use a small stored archive member with oversized declared metadata and an empty directory marker.

## Open Questions / Blockers

- The first full run failed at a citation locator that excluded typographic quotation marks. The test now checks the excerpt inside the visible blockquote, and the final full run passed.
- The six-section guardrail review is tracked in [[handoffs/05-polisher-handoff]].

## Explicit Handoff Notes

- Use the worker-capable Windows shell, a fresh database, and available application and fixture ports. With CI set, Playwright starts the production build.

```powershell
$env:CI = '1'
$env:BASTI_DB_PATH = Join-Path (Get-Location) ('data/e2e-' + [guid]::NewGuid() + '/basti.db')
$env:BASTI_E2E_BROWSER_CHANNEL = 'chrome'
$env:BASTI_OLLAMA_MODEL = 'basti-e2e-grounding'
$env:BASTI_OLLAMA_BASE_URL = 'http://127.0.0.1:11435'
$env:BASTI_E2E_PORT = '3100'
$env:NODE_ENV = 'production'
npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw 'Basti production build failed.' }
npm.cmd run test:e2e
```

## Review Gate Checklist

- [x] Handoff linked in [[00-MOC]]
- [x] All guardrails exercised by the 12-case suite passed
- [x] Wave 1 dependency notices present in [[05-sources-and-licensing]] and `THIRD_PARTY_NOTICES.md`
