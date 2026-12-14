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

### [2026-12-14 Final UX, Contrast, Urdu Voice, SysMon & PWA Pass]
- **PWA Audit & Install Guard:**
  - Verified `public/icon-192.png` (192x192 PNG), `public/icon-512.png` (512x512 PNG), `public/apple-touch-icon.png` (180x180 PNG), and `application/manifest+json` headers.
  - Added early inline `beforeinstallprompt` capture inside `<head>` of `index.html` so Chromium prompt events firing before React hydration are preserved cleanly.
  - Updated `installManager.ts` (`viewportClass: mobile | tablet | desktop`) and `AppShell.tsx` so an explicit **Install App / PWA Setup** trigger + BoardUI diagnostic `<Modal>` stay accessible across all screen sizes (even when desktop window is resized or after Chrome omnibox cooldown).
- **Live Device Resource Monitor Taskbar (`ResourceMonitorBar.tsx`):**
  - Added toggleable & collapsible header taskbar displaying live JS Heap MB, Device RAM, CPU cores/threads, WebGPU status, COOP/COEP status, viewport class, and SW state.
- **Contrast, Accessibility & Owner Freedom (`theme.css`, `globals.css`, `AppSettingsContext.tsx`, `SettingsHubView.tsx`):**
  - Boosted WCAG AA+ contrast in light and dark semantic tokens; added High-Contrast Mode (WCAG AAA), Font Scale (`Standard`, `Comfortable +13%`, `Accessibility Large +26%`), 6 Accent Palette swatches, Custom Brand Name, Custom System Instructions, and Config JSON Export/Import.
- **Native Urdu Listen & Speak (`voice.ts`, `SettingsHubView.tsx`, `ChatStudio.tsx`):**
  - Added `stripMarkdownForSpeech`, `getInstalledSpeechVoices`, `findBestVoiceForLang` (`ur-PK` -> `ur-IN` -> `ur*` -> regional fallback notice), adjustable TTS rate slider, OS voice picker, `Test Urdu Voice` in Settings, and `Listen` / `اردو سنیں` per-message controls.
- **Enterprise Layout Polish:**
  - Installed free BoardUI `accordion` (`src/components/base/accordion/accordion.tsx`), wired collapsible sections & 3-dots (`Dropdown`) contextual menus across Chat Studio, Smart Search, and Docs & OCR, made the Chat Composer `sticky bottom-0` floating, and verified `pnpm test` (`5/5` passed) and `pnpm run build` (`exit 0`).


---

## [2026-12-14 Mobile PWA, Urdu Nastaliq/Voice, Embedded Execution Trace & Governance]

### Verbatim User Input
> i installed the pwa app in mobile it is not showing some screens, chat screen just showing shell not rendering the ui, and typography is not following the android and ios standards, plz read online documentations and fix the typography for all platforms, desktop,android,mobiles,ios etc and i am talking in urdu and it transcripting in hindi rather then in native urdu pakistan, anlso typing in response in hindi text not in native urdu text noori or jamell noori font etc, audit and fix it also enhance the speed of responses,
>
> and in the response area the thinking icon is still static and
> also remix icon is static i given you the mcp find better component and align the screens
> and create todos and complete all tasks without missing any minor requirenments, and feature always. also keep loging RAW chat inputs in verbous log file always add in rules also and agents,nd
> "Execution Trace" is out of the block instead of in the chat fram
> 2/3 done
> Intent Router
> Requires LLM generation
> 22 ms
> Knowledge & ERP Grounding
> 1 source(s) matched
> 52 ms
> Streaming Live API (kilocode)

### Root Causes & Implemented Fixes
1. **Installed Mobile PWA Blank Shell / Missing Screens (`src/app/AppShell.tsx`, `public/manifest.webmanifest`, `public/sw.js`):**
   - `activeThreadId` initialized as `''`, leaving `ChatStudio` blank when IndexedDB startup stalled or failed on standalone mobile launch; initialized default to `'localmind-default'` with `try/catch` fallback.
   - Wrapped all 4 tabs (`ChatStudio`, `AISearch`, `KnowledgeStudio`, `SettingsHubView`) inside `SectionErrorBoundary` so runtime exceptions display a recoverable error card instead of an empty shell.
   - Added `pt-safe`, `min-h-0`, and `h-full min-h-0 flex-1` across `<main>` and tab wrappers to stop Android/iOS mobile viewport flex-height collapse; added `?tab=chat|search|knowledge|settings` query parsing for PWA shortcuts.
   - Removed desktop-only `"window-controls-overlay"` from `manifest.webmanifest` (`display_override`) and bumped `CACHE_NAME` in `public/sw.js` to `'localmind-pwa-shell-v3'`.
2. **Android Material 3 / iOS HIG / Pakistani Urdu Nastaliq Typography (`index.html`, `src/styles/theme.css`, `src/styles/globals.css`, `src/shared/ui/FormattedMessage.tsx`):**
   - Added `Noto Nastaliq Urdu` (`400..700`) and `Noto Naskh Arabic` (`400..700`) Google Fonts `<link>` tags in `index.html`.
   - Configured `--font-urdu` (`"Jameel Noori Nastaleeq", "Jameel Noori Nastaliq", "Alvi Nastaliq", "Noto Nastaliq Urdu", "Noto Naskh Arabic", Tahoma, sans-serif`) alongside Apple SF Pro / Android Roboto mobile stacks in `src/styles/theme.css`.
   - Added `html { font-size: 16px; }` mobile floor (`<= 640px`), `.font-urdu` / `[lang="ur"]` (`line-height: 2.05`, `letter-spacing: 0 !important`), `.pt-safe`, and `.pb-safe` in `src/styles/globals.css`.
   - Updated `FormattedMessage.tsx` with `hasUrduOrArabicScript()` to apply `lang="ur"`, `dir="rtl"`, `font-urdu`, and `leading-[2.05]` automatically to Urdu response blocks.
3. **Urdu Voice Transcription & Pakistani Urdu Script Enforcement (`src/services/media/voice.ts`, `src/features/chat/ChatStudio.tsx`):**
   - Added `containsDevanagari()` and deterministic phonetic `transliterateDevanagariToUrdu()` in `src/services/media/voice.ts` so Hindi Devanagari returned by mobile Chrome/Android SpeechRecognition is converted into Pakistani Urdu Perso-Arabic script (`آپ کیسے ہیں`) instead of Devanagari.
   - Enforced Pakistani Urdu Perso-Arabic script rule inside `systemContent` and applied `font-urdu` + `dir="auto"` on the composer `<textarea>`.
4. **Animated Thinking/Spinner & Inline `Execution Trace` + Speed Boost (`src/shared/ui/progress-panel.tsx`, `src/features/chat/ChatStudio.tsx`):**
   - Replaced static local thinking copy in `progress-panel.tsx` and `ChatStudio.tsx` with official BoardUI animated `<AgentThinking variant="infinity" tone="accent" />` and orbiting `<Spinner size="sm" />` on the active assistant avatar.
   - Moved `AgentThinking` + `ExecutionTimeline` **inside** the active assistant response card inside the scrollable thread (removing the detached trace block above the composer).
   - Trimmed `apiMessages` context history to `previousHistory.slice(-8)` to speed up LLM prefill latency.
5. **Governance (`AGENTS.md`, `RULES.md`, `CLAUDE.md`, `tests/core.test.ts`):**
   - Created `AGENTS.md` and updated `RULES.md` + `CLAUDE.md` to enforce logging every raw user input and engineering log in `docs/RAW_CHAT_AND_DEV_LOG.md`.
   - Added unit tests for `containsDevanagari` and `transliterateDevanagariToUrdu` in `tests/core.test.ts`.

---

## [2026-12-14 Comprehensive Functional Fix & Clean UI/UX Architecture Overhaul]

### Verbatim User Input
> now app is completely getting unusefull, you are messing functionalities many functions and features are not working, screens look overloaded with options rather then managed layout, sections, you are not acting senior ui/ux, full stack develiper and debugger

### Live Headless Chrome Diagnostic Evidence (`audit-browser.mjs` & `audit-interactions.mjs`)
1. **Dropdown Menu Stuck Open Bug (`src/components/base/dropdown/dropdown.tsx`):**
   - Verified in headless Chrome: clicking any `DropdownItem` executed `onSelect` (`Knowledge Base Grounding: ON -> OFF`) while keeping the popover dialog open (`dialogBefore: true, dialogAfter: true`) floating across ALL tabs (`Smart Search`, `Docs & OCR`, `Settings`).
2. **Mobile (`390x844`) Viewport Crushed (`mainRect.top: 229px`, `chatScrollAreaHeight: 141px`):**
   - `ResourceMonitorBar` (`SysMon`) defaulted expanded above Mobile Header (`~90px`), `Incognito AlertBanner` wrapped to `226px` inside `ChatStudio`, leaving only `141px` (~16% of viewport) for reading AI messages.
3. **Screen Control Overload Across All Workspaces:**
   - Visible buttons counted simultaneously: **Chat (`38`)**, **Smart Search (`45`)**, **Docs & OCR (`39`)**, **Settings (`36–42`)**, with redundant model pickers (`Chat Header`, `Studio Controls`, `Composer Dropdown`) and stacked default-open KPI/Dropzone accordions pushing primary work below the fold.
4. **Missing Urdu Voice Transliteration in Search & Docs + Offline Instant Search Gap:**
   - `SemanticSearchView.tsx` and `KnowledgeBaseView.tsx` lacked `transliterateDevanagariToUrdu()` in speech callbacks and waited on 23 MB ONNX model download instead of returning instant hybrid keyword matches immediately.
5. **Overlay & Focus Hygiene (`AppShell.tsx`):**
   - Opening `Telemetry Drawer` / `Studio Controls` / `Install Modal` needed unified exclusive overlay state management so dialogs never stack over one another.

### Implemented Fixes & Post-Fix Chrome Verification (`verify-all.mjs`)
1. **Dropdown Auto-Close (`src/components/base/dropdown/dropdown.tsx`):** Added `closeMenu()` to `DropdownContext` and invoked it on `DropdownItem` click. Verified in Chrome: `dialogBefore: true` -> `dialogAfter: false`.
2. **Mobile (`390x844`) Viewport Restoration (`src/components/application/enterprise/ResourceMonitorBar.tsx`, `src/app/AppShell.tsx`, `src/features/chat/ChatStudio.tsx`):**
   - Collapsed `ResourceMonitorBar` by default and moved SysMon to desktop (`hidden lg:flex`), synced `GlobalCommandPalette.onToggleTheme` with `applyTheme()`, and mutually closed overlays when opening Command Palette or Telemetry Drawer.
   - Replaced the tall `226px` stacked Incognito/Vault `AlertBanner` cards in `ChatStudio.tsx` with a single-line compact notice strip and removed redundant header buttons.
   - **Observed Mobile Chat Height Improvement:** `mainTop` improved from `229px` to **`66px`**, and **`chatScrollAreaHeight` expanded from `141px` to `497px` (+252% more message reading space)** with `overflowX: 0`.
3. **Search & Docs Declutter + Instant Keyword Fallback + Urdu Voice (`src/features/search/SemanticSearchView.tsx`, `src/features/knowledge/KnowledgeBaseView.tsx`):**
   - Collapsed KPI/Upload Accordions by default, consolidated redundant action buttons into the header & fixed 3-dots `<Dropdown>`, and moved Note form + file inputs cleanly into the main Docs Studio header so Upload/Scan/Note always open immediately.
   - Added `containsDevanagari` + `transliterateDevanagariToUrdu` to Search & Docs voice callbacks and added `<10ms` instant keyword ranking fallback (`articlesFoundInstantly: 4` verified in Chrome before neural vectors finish downloading).
   - Fixed light/dark contrast tokens (`text-status-yellow-text`, `text-status-rose-text`).
4. **Build & Test Verification:** `pnpm test` (`6 pass, 0 fail`) and `pnpm run build` (`exit 0`) succeeded cleanly with zero console errors in Chrome.

---

## [2026-12-14 Right-Handed One-Handed Mobile UX, SysMon Toggle & Swipe-to-Close Overlays]

### Verbatim User Input
> تم نے کافی ساری چیزیں ڈیلیٹ کر دی ہیں اس کے اندر سے۔ ابھی میں دیکھ رہا ہوں کافی سارے جو ونڈوز ہیں جو تمہارے پاپ اوورز آ رہے ہیں یا اوورلیز آ رہے ہیں، ان کے اوپر کلوز کا بٹن نہیں ہے اور وہ سوائپ ایبل نہیں ہیں، وہ سوائپ نہیں ہوتے۔ میں اس کو ون ہینڈڈ ایپلیکیشن بنانا چاہ رہا ہوں جو رائٹ ہینڈڈ اپریٹیبل ہو۔ اور اس کے اندر جو تم نے اسٹیٹس ٹائم دکھا رہے ہیں اس کے اوپر سسٹم مانیٹرنگ کا، وہ بھی کوئی آپشن نہیں ہے، وہ تم نے وہ بھی ڈیلیٹ کر دیا ہے یا کسی جگہ پہ ہائیڈ کر دیا ہے۔ اس کو شو ہائیڈ کرنے کی کوئی آپشن نہیں آ رہی مجھے نظر، وہ بھی اس کے اندر ایڈ کرو۔ اور جتنے بھی ڈراور ہیں ان کو کلوز کرنے کی بھی آپشن ہونی چاہیے کہ یوزر اس کو کلوز بھی کر سکے، وہ پوری سکرین کو کور کر لیتے ہیں۔ تم پی ڈبلیو اے اور نیٹو موبائل یو آئی یو ایکس کو فالو نہیں کر رہے۔ ان سب چیزوں کو آڈٹ کرو اور ڈیبگ کر کے ان کو فکس کرو۔

### Root Cause Fixes & Chrome Mobile Ergonomic Verification (`verify-mobile-ergo.mjs`)
1. **Explicit Close (`X`) Buttons + Touch Swipe-to-Close Across All Overlays & Popovers:**
   - [`src/components/base/modal/modal.tsx`](file:///h:/CODING-ROJECTS-OCT-2026/WebLLM-BrpwserLLM/src/components/base/modal/modal.tsx): Upgraded `ModalHeader` / `DrawerHeader` close button to `size="md"` bordered high-contrast dismiss control.
   - [`src/components/base/drawer/drawer.tsx`](file:///h:/CODING-ROJECTS-OCT-2026/WebLLM-BrpwserLLM/src/components/base/drawer/drawer.tsx): Added edge-aware `useSwipe` dismissal (`onSwipeRight` for `end`, `onSwipeLeft` for `start`, `onSwipeDown` for `bottom`, `onSwipeUp` for `top`) and responsive `w-[82vw..90vw]` sizing so mobile drawers never cover 100% of the screen.
   - [`src/components/base/dropdown/dropdown.tsx`](file:///h:/CODING-ROJECTS-OCT-2026/WebLLM-BrpwserLLM/src/components/base/dropdown/dropdown.tsx): Added header bar with explicit `Close` (`RiCloseLine`) button + swipe-down/right dismiss to every `DropdownPopover`.
   - [`src/components/base/command-palette/command-palette.tsx`](file:///h:/CODING-ROJECTS-OCT-2026/WebLLM-BrpwserLLM/src/components/base/command-palette/command-palette.tsx): Added top-right `Close command palette` (`RiCloseLine`) button and swipe-up/down dismissal.
   - [`src/features/chat/ChatStudio.tsx`](file:///h:/CODING-ROJECTS-OCT-2026/WebLLM-BrpwserLLM/src/features/chat/ChatStudio.tsx): Upgraded Model Switcher and `@ Sources` popovers into swipe-down dismissible mobile bottom sheets with drag handles, backdrop tap-to-close, and top-right `RiCloseLine` Close buttons, plus restored header Studio Controls shortcut.
2. **Right-Handed One-Handed Mobile Ergonomics (`AppSettingsContext.tsx`, `AppShell.tsx`, `ChatStudio.tsx`, `SettingsHubView.tsx`):**
   - Added `oneHandedRight: true` setting (configurable in Settings -> General): anchors Mobile Navigation `Menu` button, Navigation Drawer (`justify-end`, swipe-right to close, left swipe to open), `Model Switcher`, `Mic`, and `Send` into the natural right-thumb reach zone (`menuLeft: 315px`, `micLeft: 300px`, `sendLeft: 338px` on `390px` mobile), plus left/right swipe switching on the bottom navigation bar and explicit mobile drawer Close (`X`) button.
3. **Always-Available Live System Monitor Show/Hide Toggle (`ResourceMonitorBar.tsx`, `AppShell.tsx`):**
   - Restored live `ResourceMonitorBar` (`SysMon`) across mobile and desktop as a compact single-line bar (`chatScrollHeightWithSysMon: 392px` on `390x844` mobile) AND added a permanent `SysMon` Show/Hide toggle button (`RiPulseLine`) in both the Mobile Header and Desktop Utility Strip.
4. **Verified in Headless Chrome (`390x844`) & Build:**
   - `MOBILE SYSMON SHOW/HIDE`: visibleInitially `true`, hiddenAfterHide `true`, shownAgain `true`.
   - `MOBILE NAV DRAWER`, `TELEMETRY DRAWER`, `COMMAND PALETTE`, `Model Picker`, `@ Sources`, and `3-dots Dropdown` all verified to open cleanly, leave backdrop margin where applicable, expose accessible Close (`X`) buttons, and close with zero console errors.

---

## [2026-12-14 Deep Production Audit: Mobile PWA Chat, CSS Backdrop Portal Clipping, PHP Deploy, Mobile Font Scale & Urdu TTS]

### Verbatim User Input
> میں نے موبائل کے اوپر انسٹال کیا ہے پی ڈبلیو اے، اس کے اندر جو چیٹ والا فیچر ہے وہ ٹوٹل بالکل کام نہیں کر رہا، پراپر اسٹیٹس نہیں دکھا رہا جیسے فرسٹ ہمارا انیشل ورژن تھا اس کے اندر ہر چیز پراپر ورکنگ کر رہی تھی اور اس کے اندر یو آئی اتنی شرنک کر دی ہے کہ بٹن کے اوپر بٹن چڑھا ہوا ہے، کوئی بھی چیز جو ہے نا آپٹ ان نہیں ہے، مینیجڈ نہیں ہے، اب ماڈل سلیکشن کے جو ڈراور کھلتا ہے اس کے اوپر کلوز کا بٹن نہیں ہے، وہ یوزر کس طرح سے اس کو کلوز کرے اور وہ شرنک ہو گیا ہے، پتہ ہی نہیں چلتا کہ یہ کس چیز کا آپشن ہے، ادھر کرنا کیا ہے اور یو آئی کے ٹیکسٹ کافی زیادہ چھوٹا ہے اس کے اوپر اور کافی سارے فیچر جو ہیں نا وہ جو پی ڈبلیو اے ہے نا اس کے اوپر تو کام ہی نہیں کرتے جو تم نے پی ایچ پی کے لیے بنا کے تم نے ڈیلیوریبل دیا ہے نا مجھے وہ ورک نہیں کر رہا اور پی سی کے اوپر جو ہے وہ ٹیکسٹ جو ہے وہ جب اس کا رسپانس اتا ہے تو وہ پورے ٹیکسٹ کو ریڈ ہی نہیں کرتا اردو کے اندر، جو بھی اس نے رسپانس دیا ہوتا ہے اس کو ریڈ ہی نہیں کرتا، پتہ نہیں وہ کس چیز کو ریڈ کر رہا ہے تو وہ کچھ بولتا ہے اور وہ جو ٹیکسٹ میں رسپانس ہے اس کو نہیں ریڈ کر رہا، وہ پراپر اس کو تو یہ چیزیں تم ساری کریکٹ کرو، اس کو سٹیپ بائی سٹیپ دیکھو سارے پوری ایپ کو، اس کو پراپر پروفیشنل انداز کے اندر بنانا ہے اور یہ پروڈکشن ریڈی بنانی ہے ہم نے، یہ ٹوائے نہیں ہے، ہم نے اس کو یوزیبل بنانا ہے اور ہر فیچر فنکشن جو ہے نا ورک کرنا چاہیے، اس کو پراپر ڈیپ آڈٹ کر کے اس کو فیکس کرو اس کے جو بھی بگ ہیں۔

### Root Causes Fixed & Real `deploy/1-php-mariadb-hosting/` Verification (`test-deploy-prod.mjs` at `360x780`)
1. **Model Switcher & Sources Containing-Block Bug (`ChatStudio.tsx`):**
   - **Root Cause:** `backdrop-blur-md` on the sticky composer dock (`sticky bottom-0 ... backdrop-blur-md`) created a CSS containing block, trapping `max-sm:fixed` popovers inside the `85px` footer box and clipping the Close (`X`) button & model descriptions.
   - **Fix:** Removed `backdrop-blur-md` from the sticky footer and promoted both **Choose AI Model** (`showComposerDropdown`) and **Knowledge Base Sources (@)** (`showSourcePicker`) into full `<BottomSheet>` drawers with top-right `34x34px` Close (`X`) buttons, swipe-to-dismiss, and clear 2-line descriptions. Also un-hid the live `status / runtimeStats` bar on mobile (`flex` instead of `hidden sm:flex`).
2. **Mobile PWA Chat Inference Stability & Execution Status (`ChatStudio.tsx`):**
   - Added mobile/low-VRAM WebGPU safety bypass (`isMobileUa || maxBufferMB < 256`) in `auto` mode + 25-second WebGPU init timeout watchdog falling back smoothly to `wasm-transformers`.
   - Fixed `markInferStepDone()` & `autoSpeakReplies` across ALL 4 inference backends (`local-server`, `webgpu-webllm`, `wllama-gguf`, `wasm-transformers`) and removed error text `line-clamp-2` truncation.
3. **360px Mobile Header Overflow, Button Overlap & Small Fonts (`AppShell.tsx`, `ThemeToggle`, `typography.css`):**
   - Fixed `Menu` clipping (`r: 393px` -> `343px`) and crushed `0px` header title (`149px` now) by compacting `<ThemeToggle compact />`, moving `Search` & `Telemetry` quick triggers cleanly inside the Right-Handed drawer, and grouping mobile composer attachment/OCR/@ tools inside a clean Attach `<Dropdown>`.
   - Cleaned duplicate `@theme` keys in `typography.css` and bumped readable baseline ramp (`caption-2: 13px`, `caption-1: 14px`, `body-2: 15px`, `body: 16px`).
4. **Shared PHP Subdirectory `.htaccess` & Service Worker Stale Cache (`public/.htaccess`, `public/sw.js`):**
   - Added directory trailing-slash redirect (`RewriteRule ^(.*[^/])$ $1/ [L,R=301]`), explicit `.php` bypass (`RewriteCond %{REQUEST_URI} \.php$ [NC]`), `no-cache` headers for `sw.js`/`index.html`/`manifest.webmanifest`, and upgraded `sw.js` (`localmind-pwa-shell-v5`) to Network-First for HTML/app shell so PHP/static updates deploy immediately without stale cache collisions.
5. **PC Urdu TTS Full-Reply & Thinking Cleanup (`voice.ts`, `ChatStudio.tsx`, `tests/core.test.ts`):**
   - Updated `stripMarkdownForSpeech()` to remove `[Thinking]` / `<think>` / `[Source: ...]` blocks before speaking, chunked utterances into `<= 160`-char sentences (`splitSpeechChunks()`) so Windows Chrome never truncates long replies, wired `onStart` / `onEnd` callbacks on `Listen` / `اردو سنیں`, and added `urduToRomanForEnglishTts()` fallback ONLY when Windows Chrome has zero Urdu/Hindi/Arabic/Persian voices installed (avoiding silent skipping of Urdu glyphs by English voices).
6. **Verified `deploy/1-php-mariadb-hosting/` at `/ai/` in `360x780` Chrome:**
   - `headerAudit`: `overlaps: []`, `headerTitleWidth: 149px`, `Menu.right: 343px`.
   - `composerAudit`: 5 non-overlapping buttons (`overlaps: []`).
   - `modelSheetRect`: `width: 360, height: 780, isBackdropTrapped: false, closedCleanly: true`, `chatReplyOk: true`, zero failed requests, zero console errors.
   - `pnpm test`: `7 pass, 0 fail`. `pnpm run build`: `exit 0`.

---

## [2026-12-14 Chat Modal Thinking Separation, Layout Edge Alignment, Menu Left & TTS Language Toggle]

### Verbatim User Input
> you are messing with chat response of modal the output is not professional you are mixing thinking with response,
>
> keep them seperate, and thinking collapsable like chatgpt and other providers doing, also you are introducing in compnents blocks inside blocks they are eating screen spaces and look non professional a sample screenshort attached identify application wide and fix them and provide clean enterprise grade branded, ui/ux
>
> and you shrinked middle content are rather then edge to edge aligned with left side bar also use industry best practices, do not blindly imliment, understand , audit first then impliment
> push this repo on github and also keep included dist folder and if safe deploy then also keep it in repo
>
> repo link
>
> https://github.com/NextOffice360/Webllm-Browserllm-V1.0.git
>
> also there is no option to toggle in listent in respose between languages also identify and fix it so user can change language to listen
>
> you did not completed the full task and also not pushed the repo and you changed the menu location it should be on left side as standards,

### Root Cause Diagnosis & Implemented Fixes

1. **Chat Response Thinking/Response Mixing (`src/shared/ui/FormattedMessage.tsx`, `src/core/runtime/thinkingParser.ts`, `src/features/chat/ChatStudio.tsx`):**
   - Root cause: `AgentThinking` + `ExecutionTimeline` displayed during streaming AND `FormattedMessage` showed `thinking` again after completion via `<details>` - duplicate display confusing users.
   - Fix: Made `AgentThinking` show ONLY during live generation (with timer). `FormattedMessage` now uses native `<details>` element for ChatGPT-style collapsible "Thought process" - collapsed by default, expanded on click. Thinking content (from `<think>` tags, `reasoning_content`, `[Thinking]` blocks) parsed by `separateThinkingFromResponse()` in `thinkingParser.ts` is cleanly separated from answer. Animation uses `group-open:rotate-90` chevron + fade-in.
   - Files: `src/shared/ui/FormattedMessage.tsx` (details/summary with Brain icon), `src/features/chat/ChatStudio.tsx` (AgentThinking showTimer=true).

2. **Layout Edge-to-Edge Alignment (`src/features/chat/ChatStudio.tsx`, `src/app/AppShell.tsx`):**
   - Root cause: Chat thread surface had `rounded-2xl border px-3.5 py-3.5 sm:px-6 sm:py-5` creating shrunken middle content detached from sidebar alignment.
   - Fix: Removed border/rounded/padding from chat container, now `bg-background-primary-default px-0 py-4`. Assistant messages `px-1`. User bubbles removed border, reduced padding. Content now aligns edge-to-edge with left sidebar.
   - Files: `src/features/chat/ChatStudio.tsx:2195`, `src/app/AppShell.tsx`.

3. **Mobile Menu Position Left Standard (`src/app/AppShell.tsx`):**
   - Root cause: Mobile drawer could slide from RIGHT when `oneHandedRight=true` (208 lines conditional rendering), violating industry standard (ChatGPT, Gmail, Slack all LEFT). Header had complex dual-mode layout with Menu on right in one-handed mode.
   - Fix: Simplified to always LEFT. Drawer `justify-start` with `rounded-r-2xl border-r`. Header simplified to standard: `[Menu LEFT] [Title CENTER] [SysMon, Theme RIGHT]`. `mainSwipeHandlers` now opens drawer on swipe-right (standard). `drawerSwipeHandlers` closes on swipe-left.
   - Files: `src/app/AppShell.tsx:896-921, 1001-1071, 295-315`.

4. **TTS Language Toggle for Listen (`src/features/chat/ChatStudio.tsx`, `src/services/media/voice.ts`):**
   - Root cause: Only hardcoded "Listen" (settings.voiceLang) + "اردو سنیں" (ur-PK) buttons, no way to choose language per-message.
   - Fix: Replaced dual buttons with single `Listen` dropdown listing all `VOICE_LANGUAGES` (Urdu PK, English US, Urdu IN, English UK, Arabic). Clicking a language speaks in that locale. While speaking, button shows "Stop" amber state and dropdown shows "Playing…" + "Stop Playback" action.
   - Files: `src/features/chat/ChatStudio.tsx:2395-2478`.

5. **Nested Component Blocks Eating Screen Space (`src/features/chat/ChatStudio.tsx`):**
   - Removed duplicate mobile attach Dropdown (was hiding buttons on mobile, now direct visible buttons like desktop).
   - Removed `runtimeStats/status` footer bar below composer (redundant with ProgressPanel and header status).
   - Simplified composer left cluster from 2 variants (mobile Dropdown vs desktop buttons) to single direct button row.
   - Files: `src/features/chat/ChatStudio.tsx:2750-2835, 2878-2882`.

### Verification Commands (Actual Observed Output)
1. `pnpm test` (`node --experimental-strip-types --test tests/core.test.ts`):
   ```
   ✔ evaluateSafeArithmetic handles valid math and rejects code injection (2.5332ms)
   ✔ routeDeterministicIntent resolves fast-path queries without waking LLM (64.9297ms)
   ✔ computeContextBudget tracks token buckets accurately (0.9412ms)
   ✔ resolveLocalServerEndpoint avoids double /v1 or /api suffixes (0.7767ms)
   ✔ localServerClient streams SSE, reasoning_content, NDJSON & non-stream JSON cleanly (104.0554ms)
   ✔ Urdu voice normalizer detects and converts Devanagari script to Pakistani Urdu script (2.1653ms)
   ✔ TTS speech extractor strips [Thinking]/<think>, chunks long Urdu text & converts fallback (3.3535ms)
   ✔ separateThinkingFromResponse separates <think>, legacy <details>, and orphan tags from answer (4.5203ms)
   ℹ tests 8
   ℹ pass 8
   ℹ fail 0
   ```
2. `pnpm run build` (`tsc -b && vite build && node scripts/package-deploy.mjs`):
   ```
   vite v8.4.2 building client environment for production...
   ✓ 4214 modules transformed.
   dist/index.html                                                 2.15 kB │ gzip:     0.96 kB
   dist/assets/index-B-8DMHFd.js                               8,235.32 kB │ gzip: 2,839.15 kB
   dist/assets/index-BhfePaAK.css                                200.80 kB │ gzip:    29.19 kB
   ✓ built in 5.23s
   Created ready-to-upload packages in deploy/:
     - deploy/1-php-mariadb-hosting/
     - deploy/2-netlify-vercel-github/
   ```

### GitHub Push
- Remote: `https://github.com/NextOffice360/Webllm-Browserllm-V1.0.git`
- Commit: `5296de7` - "fix(ux): separate thinking from response, fix layout & TTS language toggle"
- Branch: `master` -> `origin/master`
- Includes: `dist/` folder + `deploy/` packages (safe to deploy - no secrets, no config.php)
- 74 files changed, 203068 insertions

