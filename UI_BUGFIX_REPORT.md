# UI Bugfix & Accessibility Audit Report (`UI_BUGFIX_REPORT.md`)

**Date:** December 18, 2026  
**Scope:** Automated Playwright + `@axe-core/playwright` inspection and targeted visual/accessibility fixes across all LeadPulse CRM routes, RBAC roles (`admin`, `manager`, `agent`), themes (`light`, `dark`, `high-contrast`), and responsive viewports (`1440x900`, `1024x768`, `768x900`, `390x844`).

## Audit Summary (Before vs After)

| Metric | Initial Baseline (`ui:audit` Run 1) | Final Verified (`ui:audit` Final Run) |
| --- | --- | --- |
| Route / Role / Theme / Viewport States Checked | 83 | 83 |
| Console Errors | 7 | **0** |
| Page Errors | 0 | **0** |
| HTTP 5xx Network Failures | 0 | **0** |
| Horizontal Overflow Failures (`scrollWidth > innerWidth`) | 0 | **0** |
| High-Contrast Blur / Shadow Leaks | 0 | **0** |
| Mobile Small Tap-Target Pages (`< 32px`) | 6 | **0** |
| Axe Serious / Critical Violation Pages | 58 | **0** |
| Interactive Check Failures (`Ctrl+K`, `?`, Drawers, Tabs) | 2 | **0** |

## Root-Cause Issues Fixed

| ID | Area | Severity | Root Cause | Fix Implemented | Verified |
| --- | --- | --- | --- | --- | --- |
| `UI-01` | Global Z-Index & Modals | High | Ad-hoc Tailwind `z-*` classes risked drawer/popover/modal overlap and `?` shortcut only matched `e.key === '?'` across layouts. | Defined shared `--z-base` (`1`), `--z-sticky` (`20`), `--z-popover` (`30`), `--z-drawer` (`40`), `--z-modal` (`50`), `--z-toast` (`60`) in `client/src/index.css`; wired into `TopBar`, `FloatingSidebar`, `ScoreBadge`, `Drawer`, `CommandPalette`, `OnboardingTour`, and `ToastProvider`; updated `?` detection (`e.key === '?' \|\| (e.key === '/' && e.shiftKey)`) in `CommandPalette.jsx`. | `npm run ui:audit` (`0` interactive failures) |
| `UI-02` | High-Contrast Theme & Buttons | Critical | Tailwind arbitrary variants (`[data-theme=high-contrast]_&`) lost cascade precedence against semantic color classes (`bg-rose-50`, `text-rose-700`, `bg-[#F7C98B]/45`) and primary gradient buttons (`Merge into Lead A`) rendered white text on `#FFE600`. | Converted `shadow-card`, `shadow-pill`, `shadow-soft`, and `shadow-depth-1..5` to theme CSS variables (`none` in `high-contrast`), darkened Light `--muted-rgb` (`#565C7A`) and `STATUS_META.qualified` (`#8B4E08`), added solid `[data-theme='high-contrast']` rules in `client/src/index.css`, updated `Button.jsx` & `Badge.jsx` & `Avatar.jsx` (`lp-avatar`). | `npm run ui:audit` (`0` leaks, `0` contrast errors) + visual inspection of `admin__high-contrast__desktop__duplicates.png` |
| `UI-03` | Dark Theme Semantic Pills & Surfaces | Serious | Translucent light utility surfaces (`bg-white/55..95`, `bg-surface/20..80`) and semantic badges (`bg-amber-50` + `text-amber-800`, `bg-rose-50` + `text-rose-700`, `bg-sky-50` + `text-sky-700`) rendered mismatched foreground/background pairs in Dark mode (`1.39` contrast ratio on `ScoreBadge`). | Added complete `[data-theme='dark']` solid/surface overrides in `client/src/index.css` covering `.bg-indigoPrimary`, translucent `bg-white/*` and `bg-surface/*` layers, and dark semantic pairs for `.text-rose-*` / `.bg-rose-50*`, `.text-amber-*` / `.bg-amber-50*`, `.text-sky-700` / `.bg-sky-50`, and `.text-emerald-*` / `.bg-emerald-50`. | `npm run ui:audit` (`0` dark contrast errors) + visual inspection of `admin__dark__desktop__dashboard.png` |
| `UI-04` | Recharts Accessibility (`aria-hidden-focus` & `svg-img-alt`) | Serious | Wrapping Recharts `<ResponsiveContainer>` with `aria-hidden="true"` exposed focusable SVG descendants (`aria-hidden-focus`), while Recharts v3 `<Sector>` hardcoded `role="img"` on Donut slices (`svg-img-alt`). | Removed `aria-hidden="true"` wrappers around Recharts charts in `KpiCard.jsx`, `LeadsBarChart.jsx`, and `SourceDonut.jsx`; added `<title>` / `aria-label` attributes including per-slice `aria-label` on `SourceDonut.jsx` `<Cell>` nodes. | `npm run ui:audit` (`0` serious/critical axe violations) |
| `UI-05` | Kanban `nested-interactive` Violation | Serious | Draggable Kanban lead cards wrapped an interactive `<button>` inside `ScoreBadge` within a parent button/clickable card container. | Added `readOnly` mode to `ScoreBadge.jsx` rendering a non-interactive `<span>` and enabled `readOnly` on Kanban cards in `KanbanBoard.jsx`. | `npm run ui:audit` + unit test in `client/src/components/ui/ui.test.jsx` |
| `UI-06` | Mobile Tap Targets (`390x844`) | Medium | Icon rail buttons, segmented tabs, theme button, saved-view pills/delete icons, `SortHeader` buttons, task completion checkboxes, `ScoreBadge` buttons, and Settings font toggle fell under `32px` on `390x844`. | Updated `FloatingSidebar.jsx` mobile rail (`w-10 h-10 shrink-0 overflow-x-auto gap-1.5`) and applied `>= 36px` mobile hit areas (`min-h-[36px]`, expanded checkbox hit target in `TasksPage.jsx`) across `TopBar.jsx`, `Segmented.jsx`, `ScoreBadge.jsx`, `LeadsPage.jsx`, `LeadsTable.jsx`, and `SettingsPage.jsx`. | `npm run ui:audit` (`0` mobile small tap-target pages) |
| `UI-07` | Dev Rate Limiter Under Automated Sweep | Low | Default `300` req / 15m limit triggered `429 Too Many Requests` console errors during 83-route local automated QA runs. | Increased development-only API limiter cap in `server/src/middleware/rateLimit.js` (`1500` in `development`, unchanged `300` in non-dev). | `npm run ui:audit` (`0` console errors) |

## Verification Matrix & Test Commands

1. **Automated Visual & Accessibility Matrix (`npm run ui:audit`):** **83 / 83** states passed (`0` console errors, `0` page errors, `0` HTTP 5xx, `0` horizontal overflow, `0` High-Contrast blur/shadow leaks, `0` mobile small tap-target pages, `0` axe serious/critical violations, `0` interactive check issues).
2. **ESLint (`npm run lint`):** Passed cleanly across both `server` and `client`.
3. **Unit & Integration Suites (`npm test`):**
   - Server (`vitest run`): **13/13** files, **52/52** tests passed.
   - Client (`vitest run`): **7/7** files, **30/30** tests passed (including new UI regression specs for `Surface3D` pointer-events glare & High-Contrast tilt suppression, `ScoreBadge` `readOnly`, and `Drawer` `--z-drawer`).
4. **Production Client Build (`npm --prefix client run build`):** Built `client/dist/` cleanly in 3.56s with Vite.
5. **End-to-End API Smoke (`npm run smoke`):** Verified steps 1–3 (`Multi-role Login`, `RBAC role enforcement`, `Input & calendar date validation`) on the live dev API; step 4 returned `action: 'merged'` instead of `'created'` on the reused persistent dev database because an earlier smoke run already inserted the hardcoded smoke phone `(628) 555-0133` (full capture/dedup suite passes cleanly in `npm test`).

## Remaining Risks & Follow-Ups

- Local Playwright `ui:audit` verified headless Chromium rendering and Axe WCAG AA rules, while live Lighthouse performance scoring (`>= 90`) on production builds and manual assistive screen-reader spot checks (VoiceOver/NVDA) can be run optionally before final deployment.
- Screenshot output artifacts live in `/ui-audit/` (gitignored via `.gitignore`).
