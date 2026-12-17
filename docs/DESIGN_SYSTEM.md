# Design System (`DESIGN_SYSTEM.md`)

LeadPulse follows a soft, frosted pastel-and-indigo visual language inspired by modern clinical/SaaS telemetry dashboards.

## Color Tokens

| Token | Hex | Usage |
| --- | --- | --- |
| `indigoPrimary` | `#3B3F9E` | Active sidebar circle, primary buttons, segmented active tab, primary donut slice |
| `accentGreen` | `#8FD18A` | Converted bar fill, positive trend indicators, live SSE pulse, converted badges |
| `lavender` | `#B9BDF7` | Secondary chart accents, subtle highlights, avatar tint |
| `skyBlue` | `#8CC4F8` | Contacted badge, sparkline stroke/fill, channel slice |
| `peach` | `#F7C98B` | Qualified badge, warm channel slice |
| `trackGrey` | `#E8EAF2` | Empty chart pill tracks, subtle dividers, input borders |
| `surface` | `#F3F5FC` | Frosted inner dashboard panel (`rgba(243, 245, 252, 0.88)`) |
| `ink` | `#1E2140` | Primary headings, KPI numbers, high-contrast body copy |
| `muted` | `#8A8FA8` | Captions, axis labels, helper text |

Outer backdrop gradient: `linear-gradient(135deg, #c9ccfa 0%, #dbe4fa 45%, #bfe3e6 100%)`.

## Typography & Radius

- **Font stack:** `Plus Jakarta Sans`, `Inter`, `system-ui`, `sans-serif`.
- **Panel radius:** `rounded-panel` (`30px`) for the outer frosted app frame.
- **Card radius:** `rounded-card` (`22px`) for KPI cards, chart cards, and carousel items.
- **Shadows:** `shadow-soft` for the glass frame, `shadow-card` for floating cards, `shadow-pill` for the floating sidebar and toast stack.

## Core UI Kit (`client/src/components/ui/`)

- `Card` — rounded-card container with optional `hover` lift and `highlight` green ring for live SSE arrivals.
- `Button` — `primary`, `secondary`, `ghost`, `danger` variants with focus rings.
- `StatusBadge` & `Badge` — semantic pipeline pills (`new`, `contacted`, `qualified`, `converted`, `lost`).
- `Segmented` — accessible tablist switcher (`Week | Month | Year`, `Table | Kanban`).
- `Avatar` — circular user/lead portrait with deterministic pastel initials fallback.
- `Skeleton` — pulsing placeholders respecting `prefers-reduced-motion`.
- `ToastProvider` / `useToast` — auto-dismissing bottom-right live notifications.
- `Drawer` — Escape-dismissible slide-over inspector panel.
- `Input`, `Select`, `Textarea` — accessible form controls with `forwardRef`.
- `EmptyState` — consistent zero-data / error view (with optional `HeroOrb3D` accent).
- `Surface3D` — 5-level elevation card (`depth-1..5`) with pointer-tracked tilt & glare automatically disabled on touch devices, `high-contrast` theme, and `prefers-reduced-motion`.
- `ScoreBadge` & `SlaBadge` — semantic lead quality ring (0–100 + Hot/Warm/Cold breakdown popover) and first-response SLA countdown pill.
- `CelebrationEffects` — Web Audio chime (mute toggle in `TopBar`) + particle celebration on deal conversion.
- `CommandPalette` (`Ctrl/Cmd+K`, `?` shortcuts) & `OnboardingTour` / `WhatsNewModal`.

## Motion & High Contrast Guarantees

- Shared Framer Motion springs (`SPRING_SNAPPY`, `SPRING_GENTLE`) in `client/src/styles/motion.js` wrapped in `<MotionConfig reducedMotion="user">`.
- `[data-theme="high-contrast"]` enforces sharp 2px borders, AAA >=7:1 contrast, zero backdrop blur, and static flat shadows across all cards and modals.
