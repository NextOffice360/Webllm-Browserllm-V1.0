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


## BOTTOM TO TOPAND TOP TO DOWN ICON MISSING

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


---

## [2026-12-14 Right-Handed Toggle Binding, Expanded Execution Trace, Ollama/LM Studio 502 Fix & Enter-to-Send]

### Verbatim User Input
> sorry i told you to fix the menu icon location to left, though we already has this option to choose location through settings to change its location just reverse it and bind with the toggle in setting "
> Right-Handed One-Handed Mobile Mode
> Anchors Menu drawer, primary thumb controls & swipe gestures for one-hand right-thumb reach."
>
>
> and keep expanded by default this "Execution Trace · Streaming Live API (kilocode)
> 2/3" with collapse feature as it has also there is todo missing if task needs todos
> and another issue i found "AI Engine & Speed"
>
>  the ollama, lm studio etc models stoped working "API HTTP 502: {"type":"https://developers.cloudflare.com/support/troubleshooting/http-status-codes/cloudflare-5xx-errors/error-502/","title":"Error 502: Bad gateway","status":502,"detail":"The origin web server returned an invalid or incomplete response to Cloudflare. This typically indicates the origin is overloaded or misconfigured.","instance":"a69ca7a92d1ede43","error_code":502,"error_name":"origin_bad_gateway","error_category":"origin","ray_id":"a69ca7a92d1ede43","timestamp":"2026-12-14T10:51:46Z","zone":"discusses-tennis-observed-throws.trycloudflare.com","cloudflare_error":true,"retryable":true,"retry_after":60,"owner_action_required":true,"what_you_should_do":"**Wait and retry.** Back off for at least 60 seconds. If the error persists, the website operator should check their origin server health and configuration.","footer":"This error was generated by Cloudflare on behalf of the website owner."}"
>
>
> and also you removed enter to send message feature

### Root Cause Diagnosis & Implemented Fixes

1. **Menu Side Bound to Right-Handed Toggle (`src/app/AppShell.tsx`, `src/app/AppSettingsContext.tsx`, `src/features/settings/SettingsHubView.tsx`):**
   - Root cause: Previous change hardcoded `justify-start` (left) in the drawer and header, detaching them from `settings.oneHandedRight` — the Settings toggle (`SettingsHubView.tsx:565`) did nothing.
   - Fix (reversed + bound): `oneHandedRight === false` → standard LEFT (Menu button left, drawer `justify-start`/`rounded-r-2xl border-r`, swipe-right opens, swipe-left closes). `oneHandedRight === true` → RIGHT thumb zone (Menu button right, drawer `justify-end`/`rounded-l-2xl border-l`, swipe-left opens, swipe-right closes). Header renders menu/actions clusters swapped via the same setting. Default remains `true` from `AppSettingsContext.tsx:162` (existing user preference preserved).
   - Files: `src/app/AppShell.tsx:295-313, 894-911, 991-1040`.

2. **Execution Trace Expanded by Default (`src/components/application/enterprise/ExecutionTimeline.tsx`, `src/features/chat/ChatStudio.tsx`):**
   - Root cause: `defaultExpanded = false` in component and no override at call site → header shown (`Execution Trace · Streaming Live API (kilocode) · 2/3`) but steps hidden.
   - Fix: `defaultExpanded = true` in `ExecutionTimeline.tsx:28` and explicit `defaultExpanded` at `ChatStudio.tsx:2374`. Collapse button retained (chevron toggles `expanded` state).

3. **Ollama / LM Studio 502 Bad Gateway (`src/services/ai/localServerClient.ts`):**
   - Root cause: `streamLocalServerChat` threw `` `API HTTP ${res.status}: ${await res.text()}` `` — the raw Cloudflare tunnel JSON was dumped into the chat error banner. The configured host `discusses-tennis-observed-throws.trycloudflare.com` is a dead/overloaded Cloudflare quick tunnel (origin down), which the browser cannot fix, but the client must explain it actionably instead of showing raw JSON. The probe (`testLocalServerConnection`) also failed immediately on transient 5xx.
   - Fix: Added `describeLocalServerHttpError()` parsing status/title/detail and returning actionable guidance per class: 401/403 (API key + `OLLAMA_ORIGINS="*"`), 404 (wrong base URL with Ollama/LM Studio examples), 502/503/504 (tunnel origin down — restart Ollama/LM Studio, restart tunnel get new URL, wait ~60s, prefer `127.0.0.1:11434`/`1234/v1` same-PC), 429 (rate limited). Both probe and chat stream now use it. Probe retries once after 3.5s on 502/503/504 (tunnel warm-up).
   - Files: `src/services/ai/localServerClient.ts:30-82, 125-140, 252-255`.
   - User action needed: the trycloudflare URL is stale (quick tunnels rotate per run). Restart the tunnel on the PC and paste the new URL in Settings → AI Engine & Speed, or use the localhost URLs for same-machine use.

4. **Enter-to-Send Restored & Hardened (`src/features/chat/ChatStudio.tsx`):**
   - Audit: handler existed at `ChatStudio.tsx:2729` (`Enter && !shiftKey → handleSend`) — verified present in source and live dev bundle.
   - Fix: added IME composition guard `!e.nativeEvent.isComposing` so Urdu/English mobile keyboards firing Enter mid-composition no longer submit prematurely. Shift+Enter still inserts newline; Escape still dismisses @-picker.

### Verification Commands (Actual Observed Output)
1. `pnpm test`:
   ```
   ✔ evaluateSafeArithmetic handles valid math and rejects code injection (2.042ms)
   ✔ routeDeterministicIntent resolves fast-path queries without waking LLM (35.3817ms)
   ✔ computeContextBudget tracks token buckets accurately (0.5897ms)
   ✔ resolveLocalServerEndpoint avoids double /v1 or /api suffixes (0.4658ms)
   ✔ localServerClient streams SSE, reasoning_content, NDJSON & non-stream JSON cleanly (79.4079ms)
   ✔ Urdu voice normalizer detects and converts Devanagari script to Pakistani Urdu script (1.4201ms)
   ✔ TTS speech extractor strips [Thinking]/<think>, chunks long Urdu text & converts fallback (2.1041ms)
   ✔ separateThinkingFromResponse separates <think>, legacy <details>, and orphan tags from answer (5.5851ms)
   ℹ tests 8 | pass 8 | fail 0
   ```
2. `pnpm run build`:
   ```
   ✓ 4214 modules transformed.
   dist/index.html 2.15 kB | dist/assets/index-CBQi_yE1.js 8,237.45 kB | dist/assets/index-LIG2hsUC.css 211.09 kB
   ✓ built in 5.95s
   Created ready-to-upload packages in deploy/1-php-mariadb-hosting/ and deploy/2-netlify-vercel-github/
   ```
3. Dev server live: `http://127.0.0.1:5173/` HTTP 200, Vite HMR applied all edits cleanly.


---

## [2026-12-14 Context Window Overflow Fix — "request (2119 tokens) exceeds the available context size (2048 tokens)"]

### Verbatim User Input
> request (2119 tokens) exceeds the available context size (2048 tokens), try increasing it

### Root Cause Diagnosis & Implemented Fixes
1. **Ollama server-side default enforced (`src/services/ai/localServerClient.ts`):**
   - Root cause: The Ollama chat payload never sent `num_ctx`, so Ollama enforced its 2048-token default regardless of the UI's 16384 budget estimate (`ChatStudio.tsx` `maxContextTokens: modelMode === 'local-server' ? 16384 : ...`). Our prompt (system + RAG + attachments + 8-turn history) reached 2119 tokens and was rejected server-side.
   - Fix: `streamLocalServerChat` now accepts `contextSize` and always sends `options.num_ctx` (Ollama) / `context_length` (OpenAI-compatible), floored at 2048 and by the user setting.
2. **Context setting capped at 2048 (`src/app/AppSettingsContext.tsx`, `src/features/settings/SettingsHubView.tsx`):**
   - Root cause: `cpuContextSize: 1024 | 2048` with only two `<option>`s — users could not raise the window even when told to.
   - Fix: widened to `1024 | 2048 | 4096 | 8192 | 16384` with labelled options (4096 documents+history, 8192 local-server/RAG, 16384 PC Ollama/LM Studio). Applies to wllama .gguf load, Ollama `num_ctx`, and the budget meter.
3. **No pre-send token budget (`src/core/runtime/contextBudget.ts`, `src/features/chat/ChatStudio.tsx`):**
   - Root cause: `apiMessages` was built unconditionally (system + last 8 turns + prompt); a 3500-char attachment plus KB chunks alone can exceed 2048.
   - Fix: new `trimMessagesToContext(messages, maxCtx, reservedOutput)` — drops oldest non-system turns first, then truncates the system/RAG tail, always keeping system + latest user turn. Applied to **all** backends (local-server, WebLLM, wllama, WASM) in `handleSend`. Local-server window = `max(cpuContextSize, 4096)`; budget meter aligned to the same value.
4. **Actionable error text (`src/services/ai/localServerClient.ts`):**
   - `describeLocalServerHttpError` now keyword-detects context rejections (`exceeds`, `context size/length/window`, `too many tokens`) on HTTP 400 and returns: increase Model Context Window to 8192/16384, remove attachments/@ sources, or start a new chat — instead of raw server JSON.

### Verification (actual observed output)
- `pnpm test`: **10/10 pass** (2 new: `trimMessagesToContext` fits a 4736-token prompt into 2048 keeping latest Urdu turn; `describeLocalServerHttpError` explains context overflow / 502 tunnel / 401).
- `pnpm run build`: exit 0, built in 5.76s, deploy packages regenerated.
- Dev server: HTTP 200 at http://127.0.0.1:5173/ with HMR applied.

### User action
For Ollama/LM Studio on PC: Settings → Model Context Window = **8192 or 16384**. The app now also auto-trims, so normal chats will no longer hit the 2048 wall even at the default.

---

## [2026-12-14 §§10–13 Regression Audit, Intelligent Model Registry, Proper PWA Installation & Settings Preservation]

### Verbatim User Input (condensed headings + mandatory rule)
> 10. Critical Functional Regressions & Feature Preservation — audit chat input/menus/dropdowns/tabs/buttons/bottom-toolbar, model selection/download/load/switch/unload, model selector/configuration controls, and PWA installation button. Do not remove/disable/replace/silently discard existing features.
>
> 11. Intelligent Model Catalog & Hardware Detection — verified models for low-end/CPU, GPU/VRAM, chat/reasoning/coding/math/research/vision/multimodal and uncensored/open-weight where appropriate; detect RAM/GPU/VRAM/WebGPU; recommend compatible models/quants; Fast/Balanced/High-Quality tiers; prevent resource-exhausting downloads; manual override; show capabilities/size/context/license/source; extensible registry.
>
> 12. Proper PWA Installation — native prompt first via beforeinstallprompt; iOS/unsupported contextual guide only as fallback; distinguish installed/installable/unsupported; verify install/launch/offline/updates.
>
> 13. Professional Feature & Settings Management — preserve features, keep essential actions accessible, advanced config in settings/progressive disclosure, consistent responsive/accessible behaviour, no placeholder/decorative controls.
>
> Add rule: "Feature preservation is mandatory. Treat the existing application as an evolving product, not a blank-slate redesign. Audit before modifying, preserve working functionality, fix regressions, and verify every user-facing interaction after implementation."

### Governance
- Added **Feature Preservation (Non-Negotiable)** §5 to `AGENTS.md`, rule 9 to `RULES.md`, and matching bullet to `CLAUDE.md`.
- No existing feature/mode removed: built-in WebLLM/WASM, Dolphin GGUF resumable downloads, local .gguf/Wllama, vault folder, live Ollama/LM Studio server, voice/TTS languages, @ sources, command palette, telemetry/SysMon, themes, ERP plugin, deploy panels all retained.

### Live Browser Audit (dev server http://127.0.0.1:5173/, demo sign-in)
- WORKING before fixes: sidebar tabs switch (Chat/Search/Docs/Settings), header model sheet opens, model switching updates header/composer/engine chip, chat-actions dropdown opens with working items, outside-pointer dismissal closes it (capture handler `useDismissOnOutsidePress`), Docs tab renders, mobile 390px menu button + bottom tabs + composer present, drawer opens/closes via its close button.
- DEFECTS confirmed: (a) PWA button showed generic "PWA Setup" guide whenever no prompt was captured, with no explicit install state and no retry action inside the guide; (b) install modal had two identical accessible "Close" buttons (header + footer) making automation/screen-readers ambiguous; (c) catalog metadata absent (no tier/license/context/source/hardware guidance); (d) recommendation logic ignored RAM≥8GB+WebGPU high-quality path.
- Note: Playwright flagged React Aria's invisible Dismiss button as covered; coordinate outside-click verification proved real dismissal works (dialog count 1 → 0), so the shared dropdown primitive was intentionally NOT destabilised.

### Implemented Fixes
1. **Intelligent verified registry (`src/services/ai/models.ts`):**
   - Added `tier` (fast/balanced/high-quality), `capabilities`, `contextTokens`, `approximateMemoryMB`, `minimumRamGB`, `preferredRamGB`, WebGPU preference, `license`, `sourceLabel`, `sourceUrl` (built-ins) and `verifiedRuntime` to every existing `CHAT_MODELS` + `DOLPHIN_MODELS` entry; added unified `MODEL_CATALOG`.
   - Added `assessModelForDevice()` — conservative RAM/WebGPU/GPU-buffer/core-aware assessment (`recommended/compatible/tight/not-recommended` + performance estimate). Unknown RAM never fabricates VRAM.
   - `detectDeviceCapabilities()` recommendation upgraded: low RAM/no WebGPU → 135M Fast; ≥8GB + WebGPU + ≥256MB buffer → Qwen2.5-0.5B High-Quality; otherwise 360M Balanced. Manual selection always remains available.
   - Honest capability boundary: only models with verified WebLLM ONNX/MLC IDs, Transformers.js ONNX repos, or existing bartowski GGUF URLs were registered. No invented model IDs. Vision/multimodal is handled via attached-image OCR/camera and local vision GGUF/server models; UI copy states text models do not inspect images directly.
2. **Model sheet UI (`src/features/chat/ChatStudio.tsx`):**
   - Both existing sheets (composer "Choose AI Model" sections were left intact; Studio Controls accordion upgraded) now show tier + Recommended badge, context/RAM/license, capabilities/source, and per-model hardware assessment ("Recommended for this device", "CPU fallback only", etc.) with `aria-describedby`.
   - Header hardware profile line shows WebGPU/GPU description, reported RAM, cores, GPU buffer, and the recommended model.
3. **Proper PWA installation (`src/services/pwa/installManager.ts`, `src/app/AppShell.tsx`, `src/features/settings/SettingsHubView.tsx`, `index.html`, `public/sw.js`, `public/manifest.webmanifest`):**
   - New explicit `PwaInstallState`: `installed | installable | guide-required | insecure-origin | unsupported` + human label, derived in one place (`deriveInstallState`).
   - `initPwaLifecycle()` is idempotent, adopts the early `window.__localmindDeferredInstallPrompt` captured in `index.html`, listens for `beforeinstallprompt`/`appinstalled`, registers `./sw.js`, and tracks waiting updates (`updatefound`).
   - `triggerNativePwaInstall()` consumes the single-use deferred prompt exactly once (clears before awaiting `userChoice`); callers: accepted → success toast, dismissed → explanatory toast, unavailable → contextual guide ONLY (iOS Safari steps / insecure-origin HTTPS guidance / Chrome-Edge troubleshooting).
   - Header button label reflects state (Install App / PWA Setup / PWA Needs HTTPS); Settings panel shows install state + platform/SW status + native action; install guide has unique "Close guide", conditional "Install now" (when a prompt becomes available), "Apply waiting update", and Settings shortcut.
   - Offline/update: existing `sw.js` (localmind-pwa-shell-v5) network-first navigation with cached-shell fallback + cache-first hashed assets retained; waiting-worker activation via `applyWaitingServiceWorkerUpdate()` + reload.
   - Manifest verified: standalone display, relative scope/start_url, 192/512 (+maskable) icons, shortcuts; secure localhost + active SW confirmed live.
4. **Settings organization (preserved, no deletions):** existing segmented tabs (General & Voice / AI Engine & Speed / ERP Plugin Mode / Deploy & Hardware) retained; PWA panel upgraded in place; advanced owner/accessibility controls remain progressively disclosed in their existing accordion.

### Verification (actual observed output)
- `pnpm test`: **10/10 pass**.
- `pnpm run build`: exit 0 (4214 modules, ~5.5s), `dist/` + both `deploy/` packages regenerated.
- Browser E2E (in-app browser, demo login): model sheet shows tiers/licenses/hardware assessments; switching 135M→360M updates header/composer; chat-actions menu opens and outside-click closes; tabs switch; 390×844 mobile menu/bottom-tabs/composer present, drawer opens and closes; PWA Setup opens guide with state chip + "Close guide"; Settings shows `Install state: unsupported` + "Try native install / show browser steps" in the in-app browser (which exposes no install prompt — expected; Chrome/Edge over HTTPS will show `installable` and fire the native prompt).

### Remaining honest limitations
- Larger/vision models beyond the verified browser catalog run via the preserved local `.gguf` (Wllama) or Ollama/LM Studio server paths — they are not claimed as one-click browser downloads until a verified runtime ID exists.
- Native install prompt cannot be demonstrated inside the ZCode in-app browser (no `beforeinstallprompt`); verified instead via the state machine, prompt-consumption code path, SW-active + secure-origin checks, and documented Chrome/Edge behaviour.

---

## [2026-12-14 UI Restoration: Rich Card Chrome, Composer Drawer Dismissal Bug, Model Label Sync, Restored Mobile Menu + Status Line]

### Verbatim User Input (summary)
> what the hack is this you changed ui styling, many blocks/cards/sections get plain, styling changed, mismanaged UI, CSS broken. Also still not able to select/load items by clicking bottom menu and right side panel — top bar updates ("SmolLM2-135M-Instruct-IQ4_XS.gguf / GGUF Ready") but bottom input model selection does not. Browsing PHP deploy + main dev app. Still removing features instead of enhancing. Input textarea switch modal/drawer missing (present in previous versions) — get it back. Side panel CSS broken; follow PWA/responsive/native mobile/UX standards; BoardUI reference attached.

### Root Causes Found & Fixes
1. **Composer drawer selections killed by outside-press handler (`ChatStudio.tsx` + `bottom-sheet.tsx`):**
   - Root cause: `useEffect` document `mousedown` handler closed `showComposerDropdown/showSourcePicker` for any press outside `composerMenuRef`. The `BottomSheet` overlay renders outside that ref, so the mousedown on a model row closed the sheet BEFORE the row's click fired — bottom/right-panel picks appeared ignored while top-bar picks (outside the handler) worked.
   - Fix: handler now ignores presses inside `[data-composer-sheet="true"]` (attribute added to `BottomSheet` root in `src/shared/ui/bottom-sheet.tsx`); backdrop button + Escape + swipe still close correctly. Drawer body already scrolls (`flex-1 min-h-0 overflow-y-auto`, mobile `max-h-[86dvh]`, desktop full-height right panel) — restored behaviour verified in source.
2. **Top-bar vs composer label desync (`ChatStudio.tsx` `compactModelName`):**
   - Root cause: label derived from selected `modelMode` preset; after a GGUF Dolphin/local file loaded, the badge used backend state ("GGUF Ready") while the composer kept showing the previously selected preset (e.g. "Balanced").
   - Fix: single source of truth — when `activeBackend === 'wllama-gguf'`, the loaded file name (`ggufLoadedName`, extension stripped) wins for header, composer, placeholder, and sheets.
3. **Flattened/plain surfaces restored (pre-flatten BoardUI chrome from `d966bc5`):**
   - Chat thread surface: restored `rounded-2xl border shadow-card p-3.5 sm:p-5` card (was borderless edge-to-edge plain).
   - Message bubbles: user `border-accent-500/35 bg-accent-500/12`; assistant `border-separator-border bg-background-secondary-default` cards with padding; live-trace divider restored.
4. **Removed features restored (inventory vs `5296de7^`):**
   - Mobile unified attach `Dropdown` (sm:hidden) with Attach/Camera/Pin Sources/Knowledge toggle; desktop direct buttons + @ Sources button back to `hidden sm:inline-flex`.
   - Runtime status line under composer (`runtimeStats || status`) restored.

### Verification (actual observed output)
- `pnpm test`: 10/10 pass.
- `pnpm run build`: exit 0; `dist/` and `deploy/1-php-mariadb-hosting/` regenerated (index-CmC9DXlV.js / index-DaE8p_-I.css in both).
- Dev server HTTP 200 at http://127.0.0.1:5173/.
- LIMITATION: the in-app browser view is currently behind the account PIN pad; PIN was not guessed/bypassed, so final visual confirmation against user screenshots must be done after unlocking. Source-level handlers/classes above are exact.


---

## [2026-12-14 Evidence-Based Engineering Pass: 6-State GPU Detection, Perf, Live Endpoint, Real-Time SysMon, Enter/Ctrl+Enter, Docs Links]

### Verbatim User Input (summary, secrets redacted)
> Critical Engineering Instructions — evidence-based workflow; no guessing/hallucination/unverified claims. (§2) WebLLM perf audit. (§3) Windows 11 PC: 16GB RAM, NVIDIA GeForce 210 (0x0A65), Chrome 158, WebGPU/WebGL hardware-accelerated per chrome://gpu, yet app reports WebGPU unavailable → audit adapter/device/feature detection; distinguish GPU detected / WebGPU available / adapter+device OK / runtime compatible / GPU inference active / CPU fallback. (§4) UI hierarchy: subtle Win11-style tinted surfaces, contrast/spacing/borders/elevation, preserve features. (§5) Mandatory verification incl. console/network. (§6) Delivery standard + always use todos and verify them.
>
> Addendum: temporary OpenAI-compatible endpoint + API key provided for live cloud/Ollama testing [REDACTED — key never written to repo/log]. SysMon/stats must be live real-time with no latency. Enter-to-send not working — debug/fix + add small Ctrl+Enter toggle. Docs & OCR needs a direct online link per record + professional readable results layout.

### Measured Hardware Evidence (live probe, this machine)
- `navigator.gpu` PRESENT, secure context, deviceMemory=16, cores=12, crossOriginIsolated=true.
- `requestAdapter()` (default / high-performance / low-power) → **null in all three** in this Chromium (ZCode/Electron Chrome 152).
- WebGL unmasked renderer → `ANGLE (NVIDIA GeForce 210 (0x00000A65) Direct3D11...)`.
- Conclusion: GPU detected + WebGL rendering works; WebGPU adapter absent in THIS browser. In user's Chrome 158 an adapter may exist — detector now reports each state independently instead of collapsing to one bool.

### Root Causes & Fixes (file:line)
1. **GPU detection conflation (`src/services/ai/models.ts`):** old `detectDeviceCapabilities` called bare `requestAdapter()`, no device creation, no timeout, swallowed errors → single `webgpuAvailable` bool + "WebGPU unavailable" text. FIX: new `GpuCapabilityReport` (detected via WebGL renderer / webgpuApi / adapter incl. high-performance retry + 4s timeouts / device via `requestDevice()` + destroy / runtimeReady = adapter+device+limits≥128MB / inferenceGpu set only after real WebLLM load via `gpuInferenceActive` in `ChatStudio.tsx` engine-status callback). `webgpuAvailable` alias now = runtimeReady. UI: `DeviceDiagnosticsPanel` shows all states; `ResourceMonitorBar` shows "GPU Render · CPU Inference" vs "GPU Inference" honestly; `AppShell` badge type extended.
2. **Streaming re-render bottleneck (`ChatStudio.tsx`):** WebLLM + Wllama loops called `setMessages` per token (local-server already rAF-batched). FIX: both loops now rAF-batch via `streamRafRef` + cancel on finish. No perf numbers claimed beyond this structural fix.
3. **SysMon polling lag (`AppShell.tsx`):** 4s `setInterval` heap poll → rAF sampler (≤250ms throttle, paused when hidden, refresh on visibilitychange). Live-verified: RAM readouts moved 301→325 MB across seconds.
4. **Enter-to-send perceived dead (`ChatStudio.tsx` onKeyDown + `AppSettingsContext.tsx` + `SettingsHubView.tsx`):** handler existed but `handleSend` silently restored the prompt when unconfigured. FIX: visible error hint in that case; persisted `ctrlEnterToSend` setting (default OFF = Enter sends); IME guard kept. LIVE-VERIFIED: Enter on `= 1500 * 0.12` → reply "180", composer cleared.
5. **Docs links/layout (`database.ts`, `KnowledgeBaseView.tsx`):** `KnowledgeDoc` gains optional `sourceUrl` (additive, backward-compatible; export/import unchanged). Result cards: full passage text (no clamp), "Open record" (selects doc + chunks tab), "Open online" only when a URL exists, "Copy passage". Source rows: "Online record" chip + menu item when URL present. Local files honestly show no fake link. Docs header tinted + card shadow added (§4 hierarchy, BoardUI tokens only).
6. **Live endpoint test (measured, key in-process only):** `GET /v1/models` 200 in 1937ms, 72 models (first `VP-46-62-COMBO`, vision+reasoning, 24k ctx). `POST /v1/chat/completions` stream 200, TTFB 3773ms, first token 3774ms, `LIVE_OK` at 3875ms. Endpoint/client path verified working; TTFB is tunnel/upstream latency (reported as measured).

### Verification (actual observed output)
- Baseline before changes: `pnpm test` 10/10, `tsc -b` exit 0. No ESLint config exists in repo (strict tsc is the gate; none invented).
- After: `pnpm exec tsc -b` exit 0; `pnpm test` 10/10 pass; `pnpm run build` exit 0 (~5s), dist + both deploy packages regenerated; dev HTTP 200.
- Browser E2E: GPU line "GPU Render · CPU Inference"; Enter-send reply 180 + composer cleared; SysMon RAM live-updating; Docs header/Source Library render (0 online links correctly shown — no URL-bearing records exist yet in this profile).
- Limitations: WebGPU adapter absent in ZCode Chromium (Chrome 152/Electron) so GPU inference could not be exercised here — runtimeReady path will engage in Chrome 158 if its adapter+device init succeed; local-model tok/s on this PC remains CPU-bound (GeForce 210 has no compute support for WebLLM shaders); endpoint TTFB ~3.8s is upstream latency.


---

## [2026-12-14 Crashed Model Cards + Enter Silent-Download Fix (User-Picked Element Evidence)]

### Verbatim User Input (summary)
> these blocks are still crashed css, you did not fixed them, also default ENTER send function not working, screens still not updated UI/features/alignments; find RAW log; Smart Search + Docs & OCR; you did not switch related content into relevant components nor create new components using BoardUI MCP (boardui.com/template, /components); still hallucinating, incomplete tasks/todos, missing requirements. [Element evidence: model button 175x284px inside 357px radiogroup in 440px sheet; composer button "Balanced".]

### Root Causes (proven live, not guessed)
1. **Crashed model cards:** Studio Controls sheet rendered `grid-cols-1 sm:grid-cols-2` inside the 440px `BottomSheet` → at desktop ≥640px breakpoint each card was ~175px wide and 284px tall (user-picked rect 874,295,175x284). FIX (`ChatStudio.tsx` builtin accordion): single-column full-width list rows (357px), metadata compacted to 2 lines with truncate + title tooltips. Verified live: rows now 357px wide, 104–138px tall. Settings-sheet 2-col grid (wider panel) intentionally untouched; composer "Choose AI Model" sheet already used single-column rows.
2. **ENTER "not working" (normal messages):** live repro showed Enter DID submit (user bubble + Execution Trace 2/3) but silently started downloading the 368MB Q4 model at 0.1 MB/s (~103 min ETA), disabling the composer — indistinguishable from "Enter does nothing". Only the math fast-path had been verified before. FIX (`ChatStudio.tsx` handleSend): uncached built-in models no longer auto-download on send; Enter now keeps the text and shows an explicit "not downloaded yet — tap Download & Load" error. Cached/Live-API/Dolphin/GGUF paths unchanged. LIVE-VERIFIED: text kept, prompt shown, no download, composer enabled.
3. **Smart Search / Docs alignment:** RAW log requirements re-read (instant hybrid search, Urdu transliteration, collapsed KPIs, 3-dots, mobile height). Live audit: Search runs (chip search returns matches), Docs renders, zero horizontal-overflow elements at 1280px and 390px. Applied matching card chrome: Search section `shadow-card sm:rounded-3xl` + tinted header band (same pattern as Docs header fix in previous commit). No features removed.
4. **BoardUI reference:** boardui.com fetch failed in this environment; worked from the installed BoardUI primitives/tokens already in-repo (actual design system) instead of inventing patterns.

### Verification (actual observed output)
- `pnpm exec tsc -b` exit 0; `pnpm test` pass (tail: fail 0); `pnpm run build` exit 0, dist + PHP deploy regenerated.
- Browser: sheet rows 357x104–138; Enter repro before (silent 368MB download @0.1MB/s) vs after (prompt shown, text kept, no download); mobile 390px + desktop 1280px overflowEls=0, docScrollW == viewport.
- Limitation: full visual pixel comparison vs user's BoardUI screenshots still needs user-side review after unlock; geometry numbers above are measured, not estimated.


---

## [2026-12-14 Visible-Features Audit: Ping Failure Root Cause, Download Retries, Storage Locations, Active States]

### Verbatim User Input (summary)
> many requirements not visible in UI, still old UI/features buggy; live cloud API ping test fails; model downloads fail after some time; tell me in which system folder downloaded files are stored. [Addendum] active state of buttons/rows/blocks not implemented — user cannot identify which feature is active/selected (no identification/color coding).

### Root Causes & Fixes
1. **Ping/connect false failures (`localServerClient.ts`, `SettingsHubView.tsx`):**
   - Probe timeout was 7s; ping timeout 15s with zero retries and the *configured* model name (default `qwen2.5:1.5b` does not exist on cloud catalogs). Tunnel endpoints measured: models 1.9s warm, chat TTFB 3.8s — cold starts exceed both budgets.
   - Fix: probe timeout 25s; ping discovers kind+models via probe first (respecting an explicitly configured model — regression caught by unit test and corrected), 60s chat timeout, one retry on transient 5xx/network errors. Connect handler already persisted detected kind/model/availableModels + activated chat (verified in source).
2. **Mid-download failures (`resumableFetch.ts`):** chunks persisted to IndexedDB every 2MiB (resume+pause already worked), but ONE failed range request aborted the whole download. Fix: per-chunk retry ×3 with 600ms×attempt backoff; AbortError remains fatal (Pause still works instantly). TS definite-assignment caught + fixed.
3. **Storage locations now visible (Settings → AI Engine & Speed → Storage Health):** new "Where downloaded files are stored" panel names per-origin locations: WebLLM Cache+IndexedDB (`webllm/model-cache`), ONNX Cache API (`transformers-cache`), GGUF Cache Storage (`lowend-ai-gguf-v1`) + IndexedDB `downloadChunks` (partials), app DB IndexedDB, settings localStorage, linked OS folder (real disk files). Verified live in UI. Browser-managed stores are per-origin (DevTools → Application shows them); only the vault folder is a user-chosen disk path.
4. **Active/selected states (`AppShell.tsx`, `ChatStudio.tsx`, `KnowledgeBaseView.tsx`):** sidebar nav + bottom tabs: accent border/tint + indicator bar/dot + `aria-current`/`aria-pressed`; thread rows: border+tint+OPEN badge+bar; Docs rows: border+bar+OPEN badge+`aria-pressed`; all model rows: `role=radio`+`aria-checked`+stronger selected tint (checks already present). Verified live: desktop nav `aria-current="AI Chat Studio"`, 5 pressed controls, mobile bottom-tab current=1.

### Verification (actual observed output)
- `tsc -b` clean (after fixing chunkData definite-assignment); `pnpm test` 10/10 (one ping-model regression found by test → fixed to respect explicit model); `pnpm run build` exit 0, dist+deploy regenerated.
- Browser: storage panel + quota + vault visible on AI Engine tab; active states present desktop+mobile; no overflow at 390/1280 (previous pass).

### Remaining limitations
- Downloads still depend on the CDN honoring HTTP Range + CORS; servers ignoring Range fall back to plain fetch (documented behaviour, unchanged).
- Browser-managed caches cannot be shown as a single OS folder path — the panel now explains exactly where each store lives in DevTools terms instead of inventing a path.


---

## [2026-12-14 Search/Docs Visibility, Enter IME Robustness, Build-Warning Fixes]

### Verbatim User Input (summary)
> still missing features as described in raw chat, to include in smart search, docs & ocr. In chat input ENTER send not working, user needs to press send button, debug and fix. Build log issues (chunk >500kB warning + INEFFECTIVE_DYNAMIC_IMPORT modelVault). [Prior turn] many requirements not visible in UI; live cloud ping fails; downloads fail midway; where are downloaded files stored? Active states missing.

### Live Audit Evidence (this pass)
- Smart Search desktop: heading/input/quick chips/voice/Add Product present, but Import CSV/Excel/JSON + Export Catalog CSV existed ONLY inside the 3-dots menu (invisible in snapshot until opened).
- Docs desktop: Upload/Scan OCR/Note visible; Import/Export KB only in 3-dots menu; search input disabled at 0 docs (correct guard); NO way to create an online-linked record (sourceUrl existed but no UI path set it).
- Enter repro (normal message): trusted Enter produced NO submit/no alert/no download in several attempts; synthetic Enter DID trigger handler → fault isolated to trusted-event guard path. Root cause: guard trusted `e.nativeEvent.isComposing` which some IME stacks leave stuck true. FIX (`ChatStudio.tsx`): explicit onCompositionStart/End tracking (`isComposingRef`) is now authoritative; busy state explains itself instead of fake "Loading…" status. Clean-room verified: alerts=0 before, prompt appears after one Enter, text kept, no silent download.
- Build log: INEFFECTIVE_DYNAMIC_IMPORT from cycle modelVault→resumableFetch (static) + resumableFetch→modelVault (dynamic ×2). FIX: new leaf `src/services/ai/folderVault.ts` (folder helpers, depends only on database); modelVault re-exports for compatibility + restored getStorageHealthInfo (caught by tsc); resumableFetch uses static leaf imports. Chunk warning: lazy() split SemanticSearchView (26KB), KnowledgeBaseView (39KB), SettingsHubView (76KB) in AppShell Suspense+SectionErrorBoundary; main bundle remains large due to WebLLM/Transformers runtime (workers/wasm separate) — warning-limit NOT bumped to hide it.

### Implemented
- Search: visible Import CSV/Excel/JSON + Export Catalog CSV buttons beside Add Product (3-dots duplicates kept); Add Product shows pressed+tinted active state.
- Docs: visible Import KB / Export KB buttons (lg+), Add URL button+form (fetch→readable text→chunkText→addKnowledgeDocument with real sourceUrl; CORS failures explain Upload fallback), Note/Add URL mutually exclusive with active tints. Existing Upload/Scan/Note/search/inspector/cite flows untouched.
- Enter: composition-ref guard + honest busy feedback; Ctrl+Enter toggle from previous pass retained (default OFF).

### Verification (actual observed output)
- `pnpm exec tsc -b` exit 0; `pnpm test` 10/10 pass; `pnpm run build` exit 0 with NO INEFFECTIVE_DYNAMIC_IMPORT line and split section chunks listed; deploy packages regenerated.
- Browser E2E: Enter final check → promptShown=true, noSilentDownload=true, text kept; Search actions [Add Product, Import CSV/Excel/JSON, Export Catalog CSV] visible; Docs actions [Upload, Scan OCR, Note, Add URL, Import KB, Export KB] visible.
- Limitations: Add-from-URL depends on target CORS (explained in UI); main bundle size warning persists because ML runtimes ship in workers/wasm assets by design.


---

## [2026-12-14 Critical Bug Fixes & UX Refinements — §§1–6 + Smart Search features]

### Verbatim User Input
> add in raw chat log first then proceed
>
> Critical Bug Fixes & UX Refinements
>
> Audit, fix, implement, and test the following issues. Do not apply superficial UI fixes or claim success without verification.
>
> 1. PWA Installation — Critical
> Production deployment over HTTPS still reports: Install state: unsupported / Try native install / show browser steps. Fix PWA manifest, service worker, scope, icons, start URL, and installability criteria. Implement native installation using beforeinstallprompt where supported. Make the Install button trigger the actual installation prompt, not just display instructions. Support desktop Chrome/Edge and compatible Android browsers. For iOS and browsers without native install APIs, retain contextual installation instructions. Detect installed, installable, unsupported, and standalone states correctly. Verify on the actual HTTPS production deployment, desktop, Android, and iOS. Implement and test genuine offline-first functionality, not merely an active service worker. Do not falsely report unsupported when the application is installable.
>
> 2. Knowledge Base & @ Sources — Functional Bug
> Disabling Knowledge Base Sources and Automatic Knowledge Grounding does not stop document retrieval. Enforce settings at the retrieval and prompt-construction layers, not just the UI. Disabled sources must never enter chat context or citations. Fix the @ Sources button and convert its interface into a responsive bottom sheet/drawer instead of permanently occupying the right sidebar. Add clear active, disabled, and selected states. Show contextual alerts and visual indicators when sources are enabled or disabled. Verify uploaded PDFs, OCR documents, notes, and automatic retrieval independently.
>
> 3. UI Colors & Active States
> Correct inconsistent semantic colors and visual hierarchy throughout the application. Green: active, connected, enabled, successful. Amber: warning, pending, attention required. Red: errors, disconnected, failed. Blue: informational and neutral actions. Replace incorrect blue active-model indicators with green status indicators. Fix missing button/text colors, contrast mismatches, and oversized active-state borders. Prefer subtle dots, thin indicators, restrained backgrounds, and consistent design tokens. Apply these rules consistently across themes and components.
>
> 4. Urdu Language & Localization — Critical
> Implement proper application-wide Urdu (ur-PK) support. Add native Urdu (Pakistan) to every language selector. Fix Urdu translation across navigation, menus, settings, alerts, chat, and application content. Support Urdu input, RTL layout, mixed Urdu/English text, OCR, and AI responses where supported. Fix language selection persistence and ensure selected languages actually control their respective features. Verify Urdu voice input and speech output using compatible installed or available speech engines. Do not display Urdu as supported where the underlying engine does not support it.
>
> 5. Listen Button & Voice Selection
> Improve the Listen control: Clicking Listen immediately plays the response using the last selected voice language. Add a separate chevron to select/change the speech language and available voice. Persist the selection across sessions. Changing the language must affect actual speech output, not just the displayed label. Handle unsupported voices and unavailable speech engines gracefully.
>
> 6. Mandatory Testing & Delivery
> For every fix: Identify the root cause. Modify the actual implementation. Run lint, type checks, tests, and production build. Test real browser interactions and production HTTPS behavior. Verify desktop, Android, and iOS compatibility where applicable. Inspect console errors, network requests, service-worker behavior, and application logs. Preserve all existing features. Do not introduce placeholders, mock functionality, regressions, or unverified success claims.
>
> Acceptance criteria: Every reported issue must be reproduced, fixed at its root cause, and independently verified before being marked complete.
>
> and why you did not followed my direction i told you to introduce more features in Smart Search screen module, you can find in raw chat log what i had told
>
> Important: The PWA requirement needs one distinction: iOS Safari generally uses its own Share → Add to Home Screen workflow rather than Chrome/Android's native install prompt. Your agent should implement both pathways, not treat the absence of beforeinstallprompt as a universal installation failure.



---

## [2026-12-15 Menu Left Standard, Split Listen Language Selector, Flat Assistant Stream & GitHub Sync]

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

### Root Cause Diagnosis
1. **Menu button & mobile drawer defaulted to right side:** `src/app/AppSettingsContext.tsx` (`getDefaultSettings`) defaulted `oneHandedRight: true`, which placed `<button aria-label="Open navigation & chats drawer">` and `<aside aria-label="Workspace navigation drawer">` on the right edge in `src/app/AppShell.tsx` instead of standard left navigation placement, and existing persisted profiles carried `oneHandedRight: true`.
2. **Response Listen language switching bugs:** In `src/features/chat/ChatStudio.tsx`, clicking the Listen dropdown only triggered a menu without a direct Play/Stop action, checking `if (speakingIdx === idx)` stopped audio instead of switching language mid-playback when selecting another language, and `!speakingIdx` only worked for message index `0`.
3. **Nested card clutter on assistant messages:** `src/features/chat/ChatStudio.tsx` wrapped every assistant reply inside a secondary bordered box (`border border-separator-border bg-background-secondary-default`) inside the bordered thread surface, while `ExecutionTimeline` (`src/components/application/enterprise/ExecutionTimeline.tsx`) expanded inline by default with a `border-b` separator.

### Implemented Fixes
- **`src/app/AppSettingsContext.tsx`**: Switched default `oneHandedRight` to `false` (Menu + drawer on LEFT by standard) and added a one-time `menuSideNormalizedV1` migration in `loadSettings()` so stale local profiles restore left-side Menu while still letting users explicitly opt in via Settings.
- **`src/features/chat/ChatStudio.tsx`**:
  - Replaced the single Listen dropdown with a unified Split Listen Control: primary 1-click **Listen / Stop** button (`speakText(msg.content, settings.voiceLang, ...)`) + adjacent language switcher dropdown (`EN ⌄` / `UR ⌄` / `AR ⌄`) across `VOICE_LANGUAGES` with active checkmark indicator, `updateSettings({ voiceLang })` persistence, and immediate stop-and-switch playback on selection.
  - Flattened assistant message layout (`min-w-0 flex-1 pt-0.5` directly on the primary thread surface without nested inner bordered boxes) and kept `ExecutionTimeline` collapsed by default (`defaultExpanded = false`).
- **`src/components/application/enterprise/ExecutionTimeline.tsx`**: Changed `defaultExpanded` default prop to `false` so live/completed trace steps appear as a slim expandable chip row.
- **Retained verified improvements on `public/sw.js` (`localmind-pwa-shell-v6` + `SKIP_WAITING`) & `src/services/pwa/installManager.ts`**: Kept updated SW cache bump and accurate installability state label.

### Verification (actual observed output)
- `pnpm test`: **10/10 tests pass** (`0 fail`, `0 skipped`).
- `pnpm run build`: exited **0** (`tsc -b`, `vite build`, `node scripts/package-deploy.mjs` generating `dist/` and `deploy/1-php-mariadb-hosting/` + `deploy/2-netlify-vercel-github/`).
- Security & file size audit on `dist/` and `deploy/`: largest file `25.62 MB` (`ort-wasm-simd-threaded.asyncify-CxOG5pUO.wasm`, well below GitHub 100 MB limit); `0` secret files or API keys matched.
- Headless Chrome CDP verification (`vite preview` on `http://127.0.0.1:4177/`):
  - Desktop `1280x820`: left sidebar `x=12..300`, main workspace `x=312` (`width=956px`, `horizontalOverflowPx=0`), `= 45 * 12` evaluated `540`, `rawDetailsLeaked=false`, Listen language selector listed all 5 `VOICE_LANGUAGES` and switched `EN` -> `UR` on selection, `0` runtime errors.
  - Mobile `360x780`: Menu button `x=17..55` (`isMenuOnLeftSide=true`), Drawer `x=0..295` (`isDrawerOnLeftSide=true`), `mobileOverflowPx=0`, `0` runtime errors.
