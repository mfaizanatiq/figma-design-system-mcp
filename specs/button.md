---
library: Example Design System
component: Button
componentVersion: 1.0
specRevision: 2
updated: 2026-12-04
status: published
category: actions
summary: Triggers an immediate action. Supports primary, secondary and danger emphasis with three sizes.
figmaFile: FILE_KEY
figmaNode: "1:2"
variants: 36
sourceOfTruth: figma
---

<!-- BENCH_SPECS_CANARY_f6e5d4c3b2a1 -->

# Button

## Purpose

Button is the primary control for committing an action in forms, toolbars and dialogs. It owns its label (and optional leading/trailing icon), press feedback and disabled behaviour. Navigation that only changes route should prefer a link-styled control; Button is for actions with a side effect or explicit confirm/cancel.

## Anatomy

1. **Root** — interactive container; minimum hit target matches size token.
2. **Leading icon** (optional) — `size.icon.md` container; centred glyph.
3. **Label** — single line of text; owns the accessible name when no `aria-label` is passed.
4. **Trailing icon** (optional) — same container rules as leading icon.

Visual order (inline-start → inline-end): leading icon → label → trailing icon. Spacing between parts is `space.200`.

## Variants and props

Axes: **emphasis** × **size** × **state** = 3 × 3 × 4 = 36 authored combinations.

| Prop | Values | Default |
| --- | --- | --- |
| emphasis | primary, secondary, danger | primary |
| size | sm, md, lg | md |
| state | default, hover, focus, disabled | default |
| label | string | — |
| leadingIcon | slot / null | null |
| trailingIcon | slot / null | null |
| type | button, submit, reset | button |

Supported combinations: all emphasis × size × state values. Icons are optional on every combination. When both icons are null, horizontal padding remains symmetric.

## States

- **default** — resting appearance for the chosen emphasis.
- **hover** — darker/lighter fill per emphasis; cursor pointer.
- **focus** — visible focus ring using `color.border.focus`, width `size.focus-ring.width`, offset `size.focus-ring.offset`.
- **disabled** — non-interactive; uses `color.disabled.background` / `color.disabled.foreground`; does not publish hover or press.

Pressed is a transient subset of hover/default and uses `color.action.primary.background-pressed` (or secondary equivalent). Do not author a separate pressed variant unless the source file does.

## Token bindings

Bind colour by semantic role (`action.primary`, `action.secondary`, `action.danger`, `text.*`, `disabled`), never by a raw palette step or hex value when overriding styles.

| Property | Token | Role |
| --- | --- | --- |
| Primary fill | `color.action.primary.background` | action.primary |
| Primary fill hover | `color.action.primary.background-hover` | action.primary |
| Primary fill pressed | `color.action.primary.background-pressed` | action.primary |
| Primary label | `color.action.primary.foreground` | action.primary |
| Secondary fill | `color.action.secondary.background` | action.secondary |
| Secondary border | `color.action.secondary.border` | action.secondary |
| Secondary label | `color.action.secondary.foreground` | action.secondary |
| Danger fill | `color.action.danger.background` | action.danger |
| Danger label | `color.action.danger.foreground` | action.danger |
| Disabled fill | `color.disabled.background` | disabled |
| Disabled label | `color.disabled.foreground` | disabled |
| Corner radius | `radius.md` | radius |
| Height sm/md/lg | `size.control.sm` / `size.control.md` / `size.control.lg` | control-size |
| Inline padding | `space.400` (md); `space.300` (sm); `space.500` (lg) | spacing |
| Label typography | `font.label.md.size` / `font.label.md.weight` | typography |
| Focus ring colour | `color.border.focus` | border.focus |
| Icon box | `size.icon.md` | icon-size |
| Motion | `motion.duration.fast` | motion |

## Content rules

- Label is required for primary actions unless an `aria-label` is provided with an icon-only button.
- Prefer 1–3 words; truncate with an ellipsis after ~24 characters in constrained toolbars — do not wrap.
- Do not put punctuation-only labels (`...`, `→`) without an accessible name.
- Localisation: label is runtime/content-owned; keep string externalised. Do not bake locale into the component API.
- Loading: replace the leading icon with a progress indicator; keep the original label; set `aria-busy="true"`.
- Empty: do not render a button with neither label text nor `aria-label`.
- Long text: truncate with ellipsis; never grow the control height to wrap.
- Error: buttons do not show inline validation; surface form errors on fields, not on the submit control.
- RTL: icon leading/trailing flip with writing direction; keep hit target sizes unchanged.

## Accessibility

- Role: native `button` (or `type="submit"` inside forms).
- Accessible name: visible label, or `aria-label` / `aria-labelledby` for icon-only.
- Keyboard: Space and Enter activate; focus must be visible (never `outline: none` without a replacement ring).
- Disabled: use the disabled attribute (not only `aria-disabled`) unless the control must remain focusable to explain why it is blocked — in that case keep focus and announce the reason.
- Contrast: primary and danger label/fill pairs must meet WCAG 2.2 AA for text; focus ring must be visible against both light and dark adjacent surfaces.
- Touch: minimum hit target 44×44 CSS px even when visual size is `sm`.

## Code mapping

```ts
type ButtonProps = {
  emphasis?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  loading?: boolean;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  children: React.ReactNode;
};
```

Map design `state=disabled` to the `disabled` prop. Hover/focus are CSS/runtime, not props. Prefer semantic tokens via CSS variables, e.g. `--color-action-primary-background`.

## Acceptance criteria

- [ ] All 3×3 emphasis/size combinations render at the specified heights and radii
- [ ] Hover, focus and disabled states match token bindings
- [ ] Icon-only buttons expose an accessible name
- [ ] Keyboard activation works with Space and Enter
- [ ] No raw hex values in component styles
- [ ] Labels do not wrap; long labels truncate as specified
