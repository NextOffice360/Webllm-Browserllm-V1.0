# AGENTS.md — AI Engineering & Development Rules

Repository-level contract for any coding agent operating in `LocalMind AI Studio` (`h:\CODING-ROJECTS-OCT-2026\WebLLM-BrpwserLLM`).

## 1. Mandatory Raw Chat & Engineering Logging
- **Every user prompt and engineering turn MUST be appended verbatim** to [`docs/RAW_CHAT_AND_DEV_LOG.md`](file:///h:/CODING-ROJECTS-OCT-2026/WebLLM-BrpwserLLM/docs/RAW_CHAT_AND_DEV_LOG.md) before finalizing a milestone or checkpoint.
- Record:
  1. Verbatim user input / bug reports.
  2. Root cause diagnosis with exact file paths and symbols.
  3. Implemented fixes, migrations, and verification commands run (`pnpm test`, `pnpm run build`).

## 2. Design System & Typography Standards
- Use official **BoardUI** semantic tokens and primitives from `src/styles/theme.css`, `src/styles/globals.css`, and `src/components/application/` (including `@/components/application/agent-thinking/agent-thinking`, `spinner`, `drawer`, `modal`, `command-palette`, `popover`, `dropdown`, `select`, `tabs`, `badge`, `tag-group`, `tooltip`, `stat-cards`, `progress`).
- Keep **mobile HIG & Material Design 3 baselines**: `16px` base font on screens `<= 640px`, interactive touch targets `>= 44px`, safe-area padding (`.pt-safe`, `.pb-safe`), and responsive `h-dvh` + `min-h-0` containers so installed PWAs render cleanly.
- **Urdu / RTL Standard**: Render Urdu text with `lang="ur"`, `dir="rtl"`, `.font-urdu` (`"Jameel Noori Nastaleeq", "Noto Nastaliq Urdu", "Noto Naskh Arabic"`), `line-height: 2.05`, and zero negative letter-spacing. Normalize Devanagari STT leakage via `transliterateDevanagariToUrdu()` when Urdu mode is selected.

## 3. Execution & Performance Standards
- Keep `ExecutionTimeline` and `AgentThinking` inside the active assistant response frame (never detached above the composer).
- Trim inference history context (`previousHistory.slice(-8)`) and enforce explicit local/API timeouts, abort signals, and explicit resource cleanup (`unloadEngine()`, `revokeObjectURL()`, worker termination).
- Wrap top-level routes in `SectionErrorBoundary` and guarantee immediate mount defaults (`activeThreadId = 'localmind-default'`).

## 4. Mandatory Verification Commands
After any code change, run and report actual observed output of:
1. `pnpm test` (`node --experimental-strip-types --test tests/core.test.ts`)
2. `pnpm run build` (`tsc -b && vite build && node scripts/package-deploy.mjs`)
3. Never claim unverified UI renders, test outputs, or performance numbers.

## 5. Feature Preservation (Non-Negotiable)
- Feature preservation is mandatory. Treat the existing application as an evolving product, not a blank-slate redesign.
- Audit before modifying: inventory every user-facing control and its handler/state path before changing behaviour.
- Do NOT remove, disable, replace, or silently discard existing features. Preserve working functionality; fix broken implementations in place and extend capabilities without regressions.
- Every existing and newly implemented feature must have a working interaction, validated state management, appropriate error handling, and verified end-to-end behaviour. No placeholder buttons, decorative controls, fake progress, or visually implemented but non-functional features.
- After implementation, exercise each affected interaction (inputs, menus, dropdowns, tabs, buttons, model load/switch/unload, PWA install) and report actual observed results.
