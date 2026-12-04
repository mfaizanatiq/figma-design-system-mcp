---
library: Example Design System
component: Checkbox
componentVersion: 1.0
specRevision: 1
updated: 2026-12-04
status: published
category: inputs
summary: Binary or indeterminate choice control with an adjacent label.
figmaFile: FILE_KEY
figmaNode: "1:4"
variants: 12
sourceOfTruth: figma
---

# Checkbox

## Purpose

Checkbox lets a person select one option independently of others (or mark a parent group as indeterminate). It is not a mutually exclusive control — use Radio for that. The component owns the box, check/indeterminate mark, label association and keyboard toggle.

## Anatomy

1. **Box** — square control at `size.icon.lg` hit target with `radius.sm` corners.
2. **Mark** — check path or indeterminate dash inside the box.
3. **Label** — text to the inline-end of the box, vertically centred.

Gap between box and label: `space.200`.

## Variants and props

Axes: **checked** × **state** = 3 × 4 = 12 (checked includes indeterminate).

| Prop | Values | Default |
| --- | --- | --- |
| checked | true, false, indeterminate | false |
| state | default, hover, focus, disabled | default |
| label | string | — |
| name | string | — |
| value | string | — |
| required | boolean | false |

Indeterminate is a visual/ARIA state for parent groups; clicking an indeterminate box should resolve to checked (product may override).

## States

- **default** — unchecked: empty box with `color.border.strong`; checked: fill `color.action.primary.background` with inverse mark.
- **hover** — border strengthens when unchecked; fill uses `color.action.primary.background-hover` when checked.
- **focus** — focus ring on the box using `color.border.focus`.
- **disabled** — `color.disabled.background` / `color.disabled.foreground`; not toggled.

## Token bindings

| Property | Token | Role |
| --- | --- | --- |
| Unchecked border | `color.border.strong` | border.strong |
| Checked fill | `color.action.primary.background` | action.primary |
| Checked fill hover | `color.action.primary.background-hover` | action.primary |
| Mark colour | `color.action.primary.foreground` | action.primary |
| Label | `color.text.default` | text.default |
| Disabled fill | `color.disabled.background` | disabled |
| Disabled label | `color.disabled.foreground` | disabled |
| Box size | `size.icon.lg` | icon-size |
| Corner radius | `radius.sm` | radius |
| Gap | `space.200` | spacing |
| Focus ring | `size.focus-ring.width` / `color.border.focus` | focus |
| Label type | `font.body.md.size` | typography |

## Content rules

- Label is required for standalone checkboxes. Groups may use a legend plus per-option labels.
- Keep labels actionable and positive ("Send me updates") rather than ambiguous.
- Do not rely on colour alone to show checked vs unchecked.
- Localisation: label string is externalised; mark artwork is not localised.
- Empty: never ship a checkbox without a label (or a group legend plus per-option labels).
- Long text: label wraps to two lines max; keep the box top-aligned with the first line.
- Error: when the choice is required and missing, announce via group-level error text — do not recolour the box alone.
- Loading: prefer disabling the control while a save is in flight rather than a separate loading variant.
- RTL: box and label swap inline sides with writing direction.

## Accessibility

- Role: checkbox; use native input or `role="checkbox"` with `aria-checked` (`true` | `false` | `mixed`).
- Space toggles; focus must be visible on the box.
- Clicking the label toggles the control.
- Disabled: not in tab order when natively disabled; announce as unavailable if kept focusable.
- Group related checkboxes in a `fieldset` with a `legend` when they share a question.
- Contrast: mark against fill and border against surface meet WCAG 2.2 AA / non-text contrast as applicable.

## Code mapping

```ts
type CheckboxProps = {
  checked?: boolean | 'indeterminate';
  defaultChecked?: boolean;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  value?: string;
  label: string;
  onChange?: (checked: boolean | 'indeterminate') => void;
};
```

Map indeterminate to `aria-checked="mixed"` and the indeterminate DOM property on native inputs.

## Acceptance criteria

- [ ] Unchecked, checked and indeterminate visuals match tokens
- [ ] Label click toggles
- [ ] Keyboard Space toggles when focused
- [ ] Disabled blocks interaction
- [ ] Focus ring visible
- [ ] No raw hex values in component styles
