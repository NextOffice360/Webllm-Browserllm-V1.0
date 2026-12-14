# LocalMind AI Studio — System Design Guide

## 1. Visual Language & Core Rules
- **Design System:** Tailwind CSS v4 + React Aria Components + BoardUI semantic CSS tokens (`src/styles/theme.css`, `src/styles/typography.css`).
- **Dark / Light Mode:** Controlled via `.dark` class on `<html>` (`ThemeToggle`). **Never** hardcode `dark:` classes or raw hex colors inside components; always use semantic tokens (`text-text-primary`, `bg-background-primary-default`, `border-border-button-default`, `border-separator-border`).
- **Typography Scale:** Always use BoardUI composite utilities (`text-title-2-semibold`, `text-headline-medium`, `text-body-regular`, `text-caption-1-medium`, etc.) so font size, line height, and weight stay balanced across desktop and mobile.
- **Icons:** `@remixicon/react` (`Ri*`) for BoardUI-native controls and `lucide-react` consistently sized (`size-3.5`, `size-4`, `size-5`).
- **RTL & Multilingual Support:** Wrapped with `<DirectionProvider>` (`src/shared/ui/boardui/direction.tsx`). Use logical Tailwind spacing (`ps-*`, `pe-*`, `ms-*`, `me-*`, `start-*`, `end-*`), keep code/URLs/numbers LTR, and apply `dir="auto"` to Urdu/Arabic/mixed user input and Markdown blocks.

---

## 2. Responsive & Native-Mobile PWA UX
- **Viewport Architecture:** Full-height `100dvh` (`--visual-viewport-height`) flex workspace shell so the primary Chat viewport stays anchored while toolbars and navigation remain thumb-accessible.
- **Desktop (`>= 1024px`):**
  - Left floating collapsible Sidebar (threads, quick search, engine health pill, session controls).
  - Top Studio Utility Bar: `⌘K / Ctrl+K` Command Palette trigger, Notification Center bell + unread badge, Context Budget trigger, Active Runtime chip.
  - Slide-over Drawers (`Drawer placement="end" | "start"`) for Model Studio Controls, Knowledge Sources, and Execution Telemetry without losing chat focus.
- **Mobile & Tablet (`< 1024px`, Android & iOS PWA):**
  - Top bar with drawer trigger + `⌘K` search + notification bell.
  - Horizontal edge swipe (`useSwipe` hook with `data-no-swipe="true"` opt-outs on scrollable strips/sliders) opens navigation drawer cleanly.
  - Persistent bottom 4-tab App Bar (`Chat`, `Search`, `Docs & OCR`, `Settings`) with safe-area bottom inset padding (`pb-safe`).
  - Bottom Sheets (`BottomSheet` / `Drawer placement="bottom"`) for model catalog, studio controls, and mobile filters.

---

## 3. Contextual Color Semantics
- **Lime / Emerald (`lime`):** Ready, Cached Offline, Live API Active, High Vector Match (`>= 65%`), In Stock.
- **Blue / Accent (`blue`):** Active interactive controls, Downloading / Syncing, Medium Vector Match (`40%–64%`).
- **Yellow / Amber (`yellow`):** Warning (Incognito Temp Storage, Low Stock `<= 10`, Uncensored model notice, CPU WASM fallback).
- **Rose / Red (`rose`):** Error, Out of Stock, Stop/Unload destructive action.
- **Purple (`purple`):** Knowledge / Category tags, `@` Pinned Document Citations.
