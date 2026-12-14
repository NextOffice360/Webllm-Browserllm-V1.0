# LocalMind AI Studio — Comprehensive Technical Audit & Architecture Blueprint

**Audit Date:** 2026-12-14  
**Scope:** Full repository (`src/`, `php-api/`, `public/`, `scripts/`, `vite.config.ts`, dependencies, BoardUI MCP catalog, storage/PWA layers).  
**Constraint:** Evidence-based findings from inspected source files, type definitions, and live command/HTTP outputs. Proprietary BoardUI Pro components are NOT copied; free MIT/React-Aria BoardUI primitives are used alongside original open implementations for enterprise visualizations.

---

## 1. Evidence-Based Audit Findings

### 1.1 Monolithic Chat UI & State Coupling
- **Observed File:** `src/features/chat/ChatStudio.tsx` (~3,148 lines).
- **Issue:** Combines UI rendering, 4 distinct inference backends (`@mlc-ai/web-llm`, `@huggingface/transformers`, `@wllama/wllama`, remote Ollama/OpenAI HTTP), voice recognition/TTS, OCR file attachment extraction, RAG retrieval, `@` source picking, and settings/bottom-sheet controls in one React file.
- **Risk:** High regression risk, difficult unit testing, repeated closure staleness bugs (such as omitted dependencies in `ensureModelLoaded` fixed during hotfix), and unnecessary re-renders during rapid token streaming.

### 1.2 Absence of Deterministic Intent Routing & Hardware-Aware Execution
- **Observed File:** `src/features/chat/ChatStudio.tsx` (`handleSend`), `src/services/ai/models.ts`.
- **Issue:** Every prompt enters the full LLM pipeline even when the user asks deterministic queries (e.g., math expressions, current date/time, quick inventory count/SKU lookups, or KB document listing). On 16 GB RAM / legacy GPUs (e.g., GT 210 without WebGPU), invoking a 0.5B–3B local WASM model for simple deterministic tasks wastes 3–15 seconds of CPU time.
- **Solution:** Introduce an **Intelligent Execution & Intent Router** (`src/core/runtime/intentRouter.ts`) that resolves deterministic local commands, structured math/time queries, and direct IndexedDB catalog/KB lookups in `<15 ms`, falling back cleanly to the selected local/remote LLM runtime for open-ended reasoning.

### 1.3 Live Ollama / LM Studio / Cloud Streaming & React Render Bottlenecks
- **Observed Issues (Verified & Fixed in Baseline, Ready for Provider Extraction):**
  1. `settings.localServer.enabled` previously stayed `false` after testing in Settings, leaving Chat running local WASM silently.
  2. Cloud/LM Studio URLs ending in `/v1` or `/openai` caused `/v1/v1/...` mismatches; non-stream JSON responses and trailing chunks without `\n` dropped tokens.
  3. Reasoning/thinking models (`Qwen3`, `DeepSeek-R1`, Ollama `thinking`, OpenAI `reasoning_content`) silently stalled UI for 10–40s.
  4. `onToken` triggered unthrottled React state updates + continuous `scrollIntoView({ behavior: 'smooth' })` + CSS `filter: blur(...)` transitions per frame.
- **Architectural Next Step:** Extract a unified `AIProviderRegistry` & `ProviderAdapter` contract (`src/core/runtime/`) covering `WebLLMAdapter`, `TransformersWasmAdapter`, `WllamaGgufAdapter`, and `OpenAiOllamaAdapter` with cancellation, TTFB/TPS telemetry, and structured streaming events (`content`, `thinking`, `tool_call`, `stats`).

### 1.4 WebLLM Persistence, OPFS & Cache Scanning
- **Observed File:** `node_modules/@mlc-ai/web-llm/lib/config.d.ts` (lines 182–205) & `src/workers/llmWorker.ts` & `src/services/ai/modelVault.ts`.
- **Evidence:** WebLLM v0.2.89 `AppConfig` exposes `cacheBackend?: "cache" | "indexeddb" | "cross-origin" | "opfs"` and `opfsAccessMode?: "async" | "sync" | "auto"`.
- **Gap:** `llmWorker.ts` does not pass `cacheBackend` preference (`cache` vs `opfs`), and `modelVault.ts` does not inspect OPFS directories (`navigator.storage.getDirectory()`), only `CacheStorage` + `IndexedDB` + `FileSystemDirectoryHandle`.
- **Browser Boundary (Incognito):** Incognito mode intentionally isolates and clears origin storage (`CacheStorage`, `IndexedDB`, `OPFS`) when closed. No browser API permits silent cross-profile cache sharing from Incognito into a Normal profile; our hybrid solution is automatic detection + clear warning + optional OS Disk Vault (`showDirectoryPicker`) for `.gguf` files + cross-storage inventory across Cache API, IndexedDB, and OPFS.

### 1.5 OCR & Document Pipeline Bottlenecks
- **Observed File:** `src/services/media/documentParser.ts` (lines 49–148).
- **Issues Found:**
  1. `.tif` / `.tiff` extensions were missing from `IMAGE_EXTENSIONS` and `ALL_SUPPORTED_DOCUMENT_ACCEPT`.
  2. Multi-page scanned PDFs created and terminated a fresh Tesseract WASM worker on **every single page** (`runTesseractOcr`), re-initializing WASM and `eng+urd` traineddata N times per PDF instead of reusing one worker instance across the document.
  3. Extracted document records lack per-page boundary metadata (`pageCount`, `wordCount`, `ocrUsed`, `detectedLanguages`) needed for notebook-grade clickable page citations (`[Page 3]`).
  4. Main-thread execution: heavy XLSX/Word/PDF loops run inside the UI promise chain instead of structured progress yielding and batched chunk indexing.

### 1.6 PWA & Service Worker Hardening
- **Observed File:** `public/sw.js` (line 60–72), `manifest.webmanifest`.
- **Issue:** In `public/sw.js`, `cached || networkFetch` returns `undefined` if both cache lookup and `fetch` fail while offline, triggering an SW `respondWith` TypeError in Chromium. Also `manifest.webmanifest` can declare explicit app shortcuts (`New Chat`, `Scan Doc / OCR`, `Semantic Search`) and clean icon `purpose` metadata (`any` and `maskable` separated per Web App Manifest best practices).

### 1.7 UI Component Completeness & Design System Governance
- **Observed Components (`src/shared/ui/boardui/`):** Only 14 primitives installed (`avatar`, `button`, `chip`, `close-button`, `direction`, `meter`, `notification`, `pill-tab`, `progress`, `segmented-control`, `spinner`, `switch`, `tabs`, `toast`).
- **Missing Free BoardUI Primitives Requested:** `command-palette` (`⌘K / Ctrl+K`), `drawer` (multi-edge responsive left/right/bottom drawers), `modal`, `popover`, `dropdown`, `tooltip`, `kbd`, `search-field`, `select`, `slider`, `number-field`, `tag-group`, `textarea`, `tree-view`, `social-button`, `file-upload`, `notification-center`, `stat-cards`, `agent-log`.
- **Pro-Tier Functional Equivalents (Clean-Room Open Implementation Needed):** Context Window & Memory Budget Card, Stage Benchmark Horizontal Bars, Agent Execution Task Timeline, and Multi-Attachment Progress Tiles — built strictly with BoardUI semantic CSS tokens (`theme.css`, `typography.css`) without copying any proprietary BoardUI Pro source.
- **Missing Governance Files:** No `.git/` history, `DESIGN.md`, `tokens.md`, `RULES.md`, `CLAUDE.md`, `SKILLS.md`, `docs/RAW_CHAT_AND_DEV_LOG.md`, or core schema exports (`src/core/schemas/`).

---

## 2. Independent Dependency & License Matrix

| Capability | Chosen Stack | License | Maintenance / Rationale |
| :--- | :--- | :--- | :--- |
| WebGPU LLM | `@mlc-ai/web-llm` (`^0.2.89`) | Apache-2.0 | Official MLC AI runtime; OpenAI-compatible worker API + OPFS/Cache support |
| CPU / Embedding ONNX | `@huggingface/transformers` (`^4.3.2`) | Apache-2.0 | Active v4 series; quantized INT8/Q4 + WASM SIMD multi-thread fallback |
| Local GGUF | `@wllama/wllama` (`^4.0.0`) | MIT | Actively maintained llama.cpp WASM wrapper; supports arbitrary disk `.gguf` files |
| Live Remote / Local Server | Fetch SSE + NDJSON Adapter | Native Web | Zero vendor lock-in; works with Ollama, LM Studio, Groq, OpenRouter, OpenAI, vLLM |
| OCR | `tesseract.js` (`^7.0.0`) | Apache-2.0 | Offline WASM OCR supporting English, Urdu (`urd`), Arabic (`ara`) |
| Document Parsing | `pdfjs-dist` + `mammoth` + `xlsx` | Apache-2.0 / BSD / Apache-2.0 | Native PDF, `.docx`, `.xlsx/.xls/.ods/.csv` offline extraction |
| Storage | `dexie` (`^4.4.7`) + OPFS + Cache API | Apache-2.0 / Web API | Structured reactive IndexedDB + OPFS/disk persistence |
| UI Primitives | React Aria (`^1.17.0`) + BoardUI Free + RemixIcon + Lucide | Apache-2.0 / MIT | Accessible WAI-ARIA dialogs, drawers, command palette, keyboard & RTL support |

---

## 3. Target Modular Architecture

```text
src/
├── app/                     # AppShell, AppSettingsContext, AppProviders
├── core/
│   ├── api/                 # Standardized ERP & Host Integration API + REST client
│   ├── schemas/             # Typed domain contracts (Runtime, Document, Citation, Search, Telemetry)
│   └── runtime/             # Provider adapters, Intent Router, Memory & Resource Manager, Benchmarks
├── components/              # Free BoardUI components + Clean-Room Enterprise UI Blocks
│   ├── base/                # CommandPalette, Drawer, Modal, Popover, Tooltip, Kbd, Select, Slider, ...
│   ├── foundations/         # Direction, Theme
│   └── application/         # ExecutionTimeline, ContextBudgetCard, StageBenchmarkBars, NotificationCenter, ...
├── features/                # Domain workspaces (auth, chat, knowledge, search, settings)
├── services/                # Persistence (IndexedDB), Media/OCR, Voice, PWA, Plugin Bridge
├── shared/                  # Hooks (useSwipe, useCommandActions), Legacy UI wrappers, Formatters
├── styles/                  # globals.css, theme.css, typography.css
├── utils/                   # cx.ts, directional-icon.ts
└── workers/                 # llmWorker.ts, wasmChatWorker.ts, aiWorker.ts
```

---

## 4. Phased Implementation & Git Checkpoint Plan

1. **Phase 1 (Current):** Initialize Git checkpoint #1 (`baseline`), write Audit Report, `DESIGN.md`, `tokens.md`, `RULES.md`, `CLAUDE.md`, `SKILLS.md`, and `docs/RAW_CHAT_AND_DEV_LOG.md`.
2. **Phase 2 (Core Schemas, Runtime Router & Document/SW Hardening):** Create `src/core/schemas/`, `src/core/runtime/` (Intent Fast-Path Router, Runtime Telemetry & Memory Manager, WebLLM OPFS/Cache config), upgrade `documentParser.ts` (TIFF + reusable OCR worker + page metadata), harden `public/sw.js` + `manifest.webmanifest`, add automated unit/integration tests (`node:test`). Commit Checkpoint #2.
3. **Phase 3 (BoardUI Free Catalog + Open Enterprise Widgets):** Configure `boardui.json`, install requested free BoardUI components (`command-palette`, `drawer`, `modal`, `popover`, `dropdown`, `tooltip`, `kbd`, `search-field`, `select`, `slider`, `number-field`, `tag-group`, `textarea`, `tree-view`, `notification`, `notification-center`, `stat-cards`, `file-upload`), and build clean-room open equivalents for Task Timeline, Context Window Budget Card, Stage Benchmark Bars, and Attachment Composer Tiles. Commit Checkpoint #3.
4. **Phase 4 (Enterprise Workspace Redesign & Mobile PWA UX):** Wire global `⌘K / Ctrl+K` Command Palette, Left/Right adaptive Drawers + Notification Center + Context Budget popovers, integrate Intent Router & Runtime telemetry cleanly into ChatStudio, refine Docs/Search/Settings dashboards, ensure smooth touch/swipe + mobile bottom sheets. Commit Checkpoint #4.
5. **Phase 5 (Verification, Benchmarking & Delivery):** Run TypeScript (`tsc -b`), automated unit/integration test suite, production build + `deploy/` packaging, Vite log audit, and live HTTP/browser checks. Commit Checkpoint #5.
