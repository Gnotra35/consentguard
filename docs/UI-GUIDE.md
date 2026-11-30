# ConsentGuard UI & Brand Guide

## Brand Identity
- **Name:** ConsentGuard
- **Tagline:** Understand it. Protect it. Claim it.
- **Master Logo:** `public/icons/logo.svg` (PNG exports at 16, 32, 48, 128 px; 16 px omits the green dot).
- **Tone:** Calm, plain, specific, honest. No legal jargon without a one-line explanation.

## Design Tokens (`src/sidepanel/styles.css` & `tailwind.config.js`)

| Token | Light | Dark | Purpose |
|---|---|---|---|
| `--bg` | `#F4F1E9` | `#151F1D` | App background |
| `--surface` | `#FFFDF8` | `#1D2A27` | Cards & panels |
| `--border` | `#DED9CC` | `#394A42` | Dividers & borders |
| `--text` | `#202B28` | `#F3F1E8` | Primary text |
| `--muted` | `#555F57` | `#BCBFB1` | Secondary text |
| `--accent` | `#215C51` | `#9AD1C0` | Links & active tab |
| `--accent-soft` | `#E8EFE8` | `#2A4038` | Selected chips |
| `--brass` | `#886235` | `#E0BA87` | Analysis card accent |
| `--ondevice` | `#20634A` | `#88D5AE` | On-device badge & success |
| `--cloud` | `#265F79` | `#92C8DA` | Cloud badge |
| `--risk-low` | `#20634A` | `#88D5AE` | Low risk (0–33) |
| `--risk-med` | `#8A531F` | `#EBC08C` | Medium risk (34–66) |
| `--risk-high` | `#A13A42` | `#F3A5AA` | High risk (67–100), destructive actions |

## Components (`src/sidepanel/components/`)
- `Header` — Logo, wordmark, `StatusChip` (model readiness popover), Settings button.
- `TabBar` — 4 tabs (`Summary`, `Shield`, `Request`, `History`) with PII badge counter on `Shield`.
- `HybridBadge` — Shows `On-device` (green dot) or `Cloud` (blue cloud icon), reason, duration, and honest data-flow line.
- `RiskMeter` — Circular 0–100 gauge (`role="meter"`) with a visible number and risk level.
- `SecurityArt` — Small CSS 3D shield with a tilt on entry and a scan sweep within the icon during analysis. Decorative artwork is hidden from assistive technology.
- `FactAccordion` — Collapsible fact sections; `Red flags` expands by default on High risk.
- `PiiList` — Detected PII findings with masked preview, AI tag if contextual, per-item `Redact`, and `Redact all`.
- `Dialog` — Focus-managed modal with Escape dismissal for cloud consent and delete confirmations.
- `Toast`, `EmptyState`, `ErrorState`, `Loading` (`StepProgress`, `Skeleton`), `OnboardingFlow`.

## Accessibility & Responsiveness
- Responsive from 320 px to 480 px side panel width without horizontal scroll.
- `prefers-reduced-motion: reduce` keeps the shield static and stops the scan sweep, spinner, and skeleton motion.
- Keyboard accessible controls with visible 2 px `--accent` focus rings.
- Copy deck centralized in `src/sidepanel/copy.ts`.

