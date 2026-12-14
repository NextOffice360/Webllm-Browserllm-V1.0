# SKILLS.md — LocalMind AI Studio Technical Playbook

## 1. Multi-Runtime AI Orchestration (`@mlc-ai/web-llm`, `@huggingface/transformers`, `@wllama/wllama`, Live API)
- **Capability Ladder:** Probe WebGPU (`shader-f16`, `maxStorageBufferBindingSize`), `navigator.deviceMemory`, `self.crossOriginIsolated` (enables 4–6 thread CPU WASM), and configured `localServer`.
- **WebLLM Storage:** Supports Cache API (default battle-tested) or OPFS (`appConfig.cacheBackend = 'opfs'`, `opfsAccessMode = 'auto'`). Always run `engine.unload()` before worker termination.
- **Transformers.js WASM:** Force `env.allowLocalModels = false` with IndexedDB range-resumable `fetch` wrapper so 401/offline issues never silently stall. Always run `generator.dispose()` + `self.close()` on unload.
- **Wllama (.gguf):** Support local OS files (`File`), Dolphin uncensored auto-downloads cached via Cache API + mirrored to linked OS disk folders (`showDirectoryPicker`), and CPU context scaling (`1024` / `2048`) with WebGPU fallback retry.
- **Ollama / LM Studio / Cloud API:** Normalize `/v1`, `/openai`, `/api` bases; auto-probe protocol on 404; handle SSE (`data: ...`, CRLF), NDJSON, direct JSON fallbacks, trailing EOF flush, `reasoning_content`/`thinking` streams, and `requestAnimationFrame` UI batching.

## 2. Deterministic Intent Routing (`intentRouter`)
- Intercept simple non-generative intents (`math calculation`, `current time/date`, `KB stats / document list`, `instant SKU / inventory filter`) in `<15 ms` before spinning up heavy 135M–3B inference loops.

## 3. Multilingual Document Intelligence & OCR
- Formats: `.pdf` (native text + automatic canvas OCR fallback for scanned pages), `.docx`, `.xlsx/.xls/.ods`, `.png/.jpg/.jpeg/.webp/.bmp/.tif/.tiff`, code/CSV/Markdown/SQL.
- Languages: `eng+urd`, `eng`, `urd` (Urdu/Arabic RTL `dir="auto"` rendering).
- Efficiency: Reuse a single initialized Tesseract worker across all scanned pages of a PDF; track per-page boundaries (`[Page N]`), word counts, and OCR flag for verifiable citations.

## 4. Enterprise UI & PWA Standards
- BoardUI Free Components (`command-palette`, `drawer`, `modal`, `popover`, `dropdown`, `tooltip`, `kbd`, `search-field`, `select`, `slider`, `number-field`, `tag-group`, `textarea`, `tree-view`, `notification`, `notification-center`, `stat-cards`, `file-upload`).
- Clean-room open enterprise widgets: `ExecutionTimeline`, `ContextBudgetCard`, `StageBenchmarkBars`, `AttachmentTileList`.
- Installable PWA: `public/sw.js` with safe fallback (`Response.error()` guard), `manifest.webmanifest` shortcuts + crisp `any`/`maskable` icons, Android `beforeinstallprompt` + iOS Safari installation guidance, COOP/COEP headers via `vite.config.ts`, `public/.htaccess`, `_headers`, and `vercel.json`.
