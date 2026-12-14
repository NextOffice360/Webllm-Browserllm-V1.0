# Project Engineering Rules (`RULES.md`)

1. **No Main-Thread Inference or Heavy Parsing Loops:** Heavy ML pipelines (`WebLLM`, `Transformers.js`, `Wllama`) MUST execute inside dedicated Web Workers or asynchronous WASM runtimes, never blocking React input/paint (`INP`).
2. **Deterministic First, LLM Second:** Simple deterministic tasks (clock/date, math evaluation, SKU lookup, KB document list/search) should be resolved via `intentRouter` before waking a heavy model.
3. **Zero Proprietary Copying:** Only install **free** BoardUI components (`command-palette`, `drawer`, `modal`, `popover`, `dropdown`, `tooltip`, `kbd`, `search-field`, `select`, `slider`, `number-field`, `tag-group`, `textarea`, `tree-view`, `notification`, `notification-center`, `stat-cards`, `file-upload`, etc.). Recreate Pro-style functionality natively without copying proprietary source or assets.
4. **Semantic Design Tokens Only:** Style with BoardUI semantic utilities (`bg-background-*`, `text-text-*`, `border-separator-border`, `text-body-*`). Never sprinkle raw `dark:` overrides or hardcoded light/dark palette hexes.
5. **Memory & Worker Hygiene:** Always expose an explicit Unload action (`dispose()`, `engine.unload()`, `wl.exit()`, `worker.terminate()`, clear File/Blob refs) and report realistic memory estimates.
6. **Honest Storage Persistence:** Explain browser Incognito isolation clearly; detect cached models across Cache API, IndexedDB, OPFS, and Linked Local Disk Folders (`showDirectoryPicker`).
7. **Strict Verification Before Claiming Done:** After every phase edit:
   - Run `pnpm exec tsc --noEmit` / `pnpm run build` cleanly.
   - Run automated tests (`node --test`).
   - Audit Vite dev logs for errors or watcher loops.
   - Create a clean Git checkpoint commit.
   - Never fabricate test results or claim unrun browser checks.
8. **Mandatory Raw Chat & Verbose Debug Logging:** Append EVERY raw user prompt, bug report, root-cause diagnosis, modified file list, and verified command/test output into [`docs/RAW_CHAT_AND_DEV_LOG.md`](file:///h:/CODING-ROJECTS-OCT-2026/WebLLM-BrpwserLLM/docs/RAW_CHAT_AND_DEV_LOG.md) before closing any task. Also maintain parity across `RULES.md`, `CLAUDE.md`, and `AGENTS.md`.
9. **Feature Preservation Is Mandatory:** Treat the existing application as an evolving product, not a blank-slate redesign. Audit before modifying, preserve working functionality, fix regressions, and verify every user-facing interaction after implementation. Never remove, disable, replace, or silently discard existing features; no placeholder/decorative/non-functional controls.
