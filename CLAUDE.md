# CLAUDE.md — Repository Instructions for Coding Agents

## Project Overview
**LocalMind AI Studio** (`WebLLM-BrpwserLLM`) — standalone offline-capable Browser AI, Multilingual OCR + RAG Knowledge Base, Semantic ERP Search, Ollama/OpenAI Cloud Bridge, and installable PWA deployable cleanly to Static Hosting (`deploy/2-netlify-vercel-github/`) or Shared PHP + MariaDB Hosting (`deploy/1-php-mariadb-hosting/`).

## Build, Test & Dev Commands
- **Dev server (with COOP/COEP `SharedArrayBuffer` headers):** `pnpm run dev`
- **Automated Core/API Tests:** `pnpm test` (`node --experimental-strip-types --test tests/*.test.ts`)
- **Typecheck + Production Build + Deploy Packaging:** `pnpm run build` (`tsc -b && vite build && node scripts/package-deploy.mjs`)

## Folder Conventions
- `src/core/schemas/` — Pure TypeScript data contracts (runtimes, telemetry, documents, citations, intents)
- `src/core/runtime/` — Capability probe, Intent Router, AI Runtime Engine & telemetry registry
- `src/core/api/` — ERP bridge SDK & REST sync client
- `src/components/` — Free BoardUI primitives (`base/`, `foundations/`, `application/`) & clean-room enterprise widgets
- `src/features/` — Vertical product tabs (`auth/`, `chat/`, `knowledge/`, `search/`, `settings/`)
- `src/services/` — IndexedDB (`dexie`), Model Vault persistence, Media/OCR (`pdfjs-dist`, `tesseract.js`, `mammoth`, `xlsx`), Voice, PWA
- `src/workers/` — Off-thread Web Workers (`llmWorker.ts`, `wasmChatWorker.ts`, `aiWorker.ts`)

## Key Constraints
- Follow `RULES.md`, `AGENTS.md`, `DESIGN.md`, and `tokens.md`.
- Preserve `base: './'` in `vite.config.ts` so relative builds work inside `/ai/` subdirectories on Apache/PHP or static CDNs.
- Keep `tsconfig.app.json` strict flags clean (`noUnusedLocals: true`, `noUnusedParameters: true`).
- **Mandatory Logging Rule:** Log EVERY raw user input / bug report plus verbose engineering fixes, decisions, and verified test/benchmark results in `docs/RAW_CHAT_AND_DEV_LOG.md` before finishing a task.
- **Feature Preservation (Mandatory):** Treat the existing application as an evolving product, not a blank-slate redesign. Audit before modifying, preserve working functionality, fix regressions, and verify every user-facing interaction after implementation. Never remove, disable, replace, or silently discard existing features; no placeholder/decorative/non-functional controls.
