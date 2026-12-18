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

## Z-Index Layer Scale & Depth Shadow Tokens

Defined as CSS custom properties in `client/src/index.css` and mapped into Tailwind (`client/tailwind.config.js`):

| Token | Value | Usage |
| --- | --- | --- |
| `--z-base` | `1` | Normal card and section flow (`Surface3D`, `Card`) |
| `--z-sticky` | `20` | Sticky `TopBar` header & sticky sub-headers |
| `--z-popover` | `30` | `FloatingSidebar` rail, `TopBar` account dropdown, `ScoreBadge` factor popovers |
| `--z-drawer` | `40` | Slide-over `Drawer` backdrops & panels (`LeadDrawer`) |
| `--z-modal` | `50` | `CommandPalette` (`Ctrl+K` / `?`), `OnboardingTour`, `WhatsNewModal` |
| `--z-toast` | `60` | `ToastProvider` notification stack |

- **Depth Elevations (`shadow-depth-1`..`shadow-depth-5`):** Bound to `--shadow-depth-1..5` (soft indigo-tinted rim-lit shadows in `light`, deep dark shadows in `dark`, and `none` in `high-contrast`).
- **Effect-Disable Rules (`Surface3D` & CSS):** Pointer-tracked 3D perspective tilt and spotlight glare automatically disable when `theme === 'high-contrast'`, `prefers-reduced-motion` is active, or on coarse-pointer touch devices (`isTouchDevice()`). Glare overlays are always `pointer-events-none` and `aria-hidden="true"` so inner buttons stay unobstructed.
- **Mobile Tap Targets:** Interactive controls inside `FloatingSidebar`, `TopBar`, `Segmented`, `ScoreBadge`, saved-view pills, sortable headers, task toggles, and switches enforce >= 36px touch areas on small viewports (`sm:` and below).
