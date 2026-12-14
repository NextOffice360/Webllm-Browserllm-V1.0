# Raw Prompt Archive & Verbose Engineering Log

This file preserves the chronological prompt history, root-cause diagnostics, benchmark numbers, and architectural decisions so future maintainers and AI agents retain full context of how LocalMind AI Studio evolved.

---

## Chronological User Requirements Summary

1. **Initial Goal (`README.md`):** Build a WebLLM / BrowserLLM studio running locally inside the browser.
2. **Hugging Face 401 Fix & UX Rescue:** Fixed `Load failed: Unauthorized access to file: SmolLM2-135M-Instruct/resolve/main/config.json` by switching to verified ONNX/MLC repos (`onnx-community/*`, WebLLM prebuilt models).
3. **Local `.gguf` + Free Cloud & PHP/MariaDB Hosting:** Added `@wllama/wllama` local GGUF loading, `base: './'`, `public/.htaccess`, and `php-api/` (`schema.sql`, `products.php`, `setup.php`) with IndexedDB offline fallback.
4. **Beginner Deployment Guides & Packaging (`deploy/`):** Created `BEGINNER_GUIDE.md`, `MODELS.md`, and `scripts/package-deploy.mjs` generating `deploy/1-php-mariadb-hosting/` and `deploy/2-netlify-vercel-github/`.
5. **Model Unloading, Auth Gate & Resumable Downloads:** Added IndexedDB chunk resume (`resumableFetch.ts`), Worker/Wllama unloading, Auth screen with quick demo logins, and fixed form state preservation.
6. **Dolphin 3.0 Uncensored Catalog (`0.5B`–`3B`):** Added downloadable/resumable Dolphin GGUF presets + ChatGPT/Claude-style composer model switcher.
7. **Slow CPU Inference, Urdu Voice, Multimodal OCR & ERP Plugin Mode:** Added `tesseract.js` (`eng+urd`), `pdfjs-dist`, `mammoth`, `xlsx`, native Speech API (`ur-PK` / `en-US`) + Chrome Translator bridge, Ollama/OpenAI live server connector, and `?embed=1` postMessage ERP SDK.
8. **Modular Refactor, PWA Installability, Vault Persistence & `@` Citations:** Reorganized into `src/{app,features,services,shared,workers,styles,utils}`, added COOP/COEP `SharedArrayBuffer` multi-threading, real Service Worker (`public/sw.js`) + icons, Incognito detection + OS Disk Folder Vault (`modelVault.ts`), 2-pane Docs/OCR inspector, `<FormattedMessage />` + NotebookLM `@` mentions & citations.
9. **Live API Debugging (`TTFB` / Auto-Activate / Reasoning Stream):**
   - **Root Causes Discovered:** Testing connection in Settings didn't activate `modelMode = 'local-server'` in Chat; trailing `/v1` doubled to `/v1/v1`; `thinking`/`reasoning_content` tokens stayed hidden during CoT; unbatched per-token React commits + smooth scroll + blur filters slowed rendering; Vite watched `deploy/` triggering `EBUSY` reloads.
   - **Verified Test Results:** Node integration test against mock OpenAI/Ollama endpoints (`ALL_TESTS_PASSED`, `openaiTTFB: 21ms`, `openaiTotalMs: 59ms`, `pingTTFB: 5ms`), `vite.config.ts` watcher fix eliminated `EBUSY`.
10. **Comprehensive Transformation (Current Phase):**
    - Evidence-based technical audit + Git checkpoints after each phase.
    - Clean `core/` runtime adapters, schemas, and deterministic **Intent Router** so trivial queries skip heavy local LLM inference.
    - Full free **BoardUI** component set (`command-palette`, `drawer`, `modal`, `popover`, `dropdown`, `tooltip`, `kbd`, `search-field`, `select`, `slider`, `number-field`, `tag-group`, `textarea`, `tree-view`, `notification`, `notification-center`, `stat-cards`, `file-upload`) + clean-room open equivalents (`ContextBudgetCard`, `ExecutionTimeline`, `StageBenchmarkBars`).
    - Governance & documentation suite (`DESIGN.md`, `tokens.md`, `RULES.md`, `CLAUDE.md`, `SKILLS.md`).

---

## Verbose Decision & Debug Log

### [2026-12-14 Phase 1] Audit & Baseline Inspection
- Verified `@mlc-ai/web-llm@0.2.89` supports `appConfig.cacheBackend` (`"cache" | "indexeddb" | "cross-origin" | "opfs"`) and `opfsAccessMode`.
- Verified `tesseract.js@7.0.0` OCR worker reuse optimization opportunity inside `documentParser.ts` (multi-page PDFs previously spun up a new worker per scanned page).
- Audited BoardUI MCP registry via `list_components`: identified exact Free vs Pro boundary (`no active Pro license` detected, so Pro-equivalent cards are authored cleanly from scratch using BoardUI semantic tokens).
- Verified Vite dev server on `http://127.0.0.1:5173/` serves `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: credentialless`.
- Confirmed `chrome_devtools` MCP requires user Chrome remote debugging enabled (`chrome://inspect/#remote-debugging`); supplemented browser checks with automated Node HTTP/stream integration tests and production build verification.
