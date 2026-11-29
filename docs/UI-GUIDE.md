# ConsentGuard UI & Brand Guide

## Brand Identity
- **Name:** ConsentGuard
- **Tagline:** Understand it. Protect it. Claim it.
- **Master Logo:** `public/icons/logo.svg` (PNG exports at 16, 32, 48, 128 px; 16 px omits the green dot).
- **Tone:** Calm, plain, specific, honest. No legal jargon without a one-line explanation.

## Design Tokens (`src/sidepanel/styles.css` & `tailwind.config.js`)

| Token | Light | Dark | Purpose |
|---|---|---|---|
| `--bg` | `#F8FAFC` | `#0B1220` | App background |
| `--surface` | `#FFFFFF` | `#111827` | Cards & panels |
| `--border` | `#E2E8F0` | `#1F2937` | Dividers & borders |
| `--text` | `#0F172A` | `#E5E7EB` | Primary text |
| `--muted` | `#64748B` | `#9CA3AF` | Secondary text |
| `--accent` | `#4F46E5` | `#818CF8` | Primary buttons & active tab |
| `--accent-soft` | `#EEF2FF` | `#1E1B4B` | Selected chips |
| `--ondevice` | `#16A34A` | `#4ADE80` | On-device badge & success |
| `--cloud` | `#0284C7` | `#38BDF8` | Cloud badge |
| `--risk-low` | `#16A34A` | `#4ADE80` | Low risk (0–33) |
| `--risk-med` | `#D97706` | `#FBBF24` | Medium risk (34–66) |
| `--risk-high` | `#DC2626` | `#F87171` | High risk (67–100), destructive actions |

## Components (`src/sidepanel/components/`)
- `Header` — Logo, wordmark, `StatusChip` (model readiness popover), Settings button.
- `TabBar` — 4 tabs (`Summary`, `Shield`, `Request`, `History`) with PII badge counter on `Shield`.
- `HybridBadge` — Shows `On-device` (green dot) or `Cloud` (blue cloud icon), reason, duration, and honest data-flow line.
- `RiskMeter` — Accessible SVG semicircle gauge (`role="meter"`) 0–100 with Low/Medium/High level.
- `FactAccordion` — Collapsible fact sections; `Red flags` expands by default on High risk.
- `PiiList` — Detected PII findings with masked preview, AI tag if contextual, per-item `Redact`, and `Redact all`.
- `Dialog` — Focus-managed modal with Escape dismissal for cloud consent and delete confirmations.
- `Toast`, `EmptyState`, `ErrorState`, `Loading` (`StepProgress`, `Skeleton`), `OnboardingFlow`.

## Accessibility & Responsiveness
- Responsive from 320 px to 480 px side panel width without horizontal scroll.
- `prefers-reduced-motion: reduce` disables gauge transitions, spinner animations, and skeleton pulse.
- Keyboard accessible controls with visible 2 px `--accent` focus rings.
- Copy deck centralized in `src/sidepanel/copy.ts`.

