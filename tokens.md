# Design Tokens Reference

All design tokens live in `src/styles/theme.css` and `src/styles/typography.css` and are exposed via Tailwind v4 `@theme`.

## 1. Surface & Background Tokens
- `bg-background-primary-default` / `hover:bg-background-primary-hover` — Card and main panel surfaces
- `bg-background-secondary-default` / `hover:bg-background-secondary-hover` — Inset panels, inputs, bubbles
- `bg-background-tertiary-default` — Recessed chip/pill surfaces
- `bg-background-full` — App canvas backdrop

## 2. Text Tokens
- `text-text-primary` — Headings, chat copy, primary labels (high contrast in Light & Dark)
- `text-text-secondary` — Descriptions, subtitles, secondary labels
- `text-text-tertiary` — Timestamps, metadata captions, helper text
- `text-text-placeholder` — Input placeholders
- `text-text-white` — High-contrast text over accent gradients

## 3. Borders & Dividers
- `border-border-button-default` — Inputs, cards, interactive buttons
- `border-separator-border` — Hairline card dividers and section rules
- `ring-border-focus-ring` — Keyboard / React Aria focus rings

## 4. Accent & Status Ramp
- **Accent:** `accent-50` .. `accent-950` (bound to primary blue; gradient CTAs use `from-accent-500 to-accent-600`)
- **Status Backgrounds & Text:**
  - `bg-status-lime-background` / `text-status-lime-text`
  - `bg-status-blue-background` / `text-status-blue-text`
  - `bg-status-cyan-background` / `text-status-cyan-text`
  - `bg-status-yellow-background` / `text-status-yellow-text`
  - `bg-status-orange-background` / `text-status-orange-text`
  - `bg-status-rose-background` / `text-status-rose-text`
  - `bg-status-purple-background` / `text-status-purple-text`

## 5. Typography Scale Utilities (`typography.css`)
- Titles: `text-large-title-*`, `text-display-1-*` .. `text-display-3-*`, `text-title-1-*`, `text-title-2-*`, `text-title-3-*`
- UI Copy: `text-headline-*` (medium/semibold), `text-body-*`, `text-body-2-*`
- Metadata: `text-caption-1-*`, `text-caption-2-*`
- Weights: `regular` (400), `medium` (500), `semibold` (600), `bold` (700)

## 6. Shadows & Radii
- `radius-2lg` (`10px`), `rounded-2xl` (`16px`), `radius-2-5xl` (`20px`), `rounded-3xl` (`24px`)
- `shadow-card`, `shadow-nav-selected`, `shadow-sidebar`
