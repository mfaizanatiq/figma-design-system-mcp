---
library: Example Design System
component: Text field
componentVersion: 1.0
specRevision: 1
updated: 2026-12-04
status: published
category: inputs
summary: Single-line text input with label, optional hint and error text.
figmaFile: FILE_KEY
figmaNode: "1:3"
variants: 16
sourceOfTruth: figma
---

# Text field

## Purpose

Text field captures a single line of user text. It owns the label association, value editing, optional leading/trailing adornments, helper text and validation message. Multi-line entry belongs to a separate Text area component.

## Anatomy

1. **Label** — visible text associated with the control.
2. **Field root** — bordered container holding adornments and the input.
3. **Leading adornment** (optional) — icon or prefix text.
4. **Input** — editable value.
5. **Trailing adornment** (optional) — icon button (clear, reveal) or suffix.
6. **Hint / error** — helper text below the field; error replaces hint when invalid.

## Variants and props

Axes: **size** × **state** = 2 × 4 = 8 visual combinations; content slots expand authored examples to 16 fixtures.

| Prop | Values | Default |
| --- | --- | --- |
| size | md, lg | md |
| state | default, hover, focus, disabled | default |
| label | string | — |
| placeholder | string | — |
| hint | string | — |
| error | string / null | null |
| leading | slot / null | null |
| trailing | slot / null | null |
| type | text, email, password, search, tel, url | text |
| required | boolean | false |

When `error` is non-null, surface the error state regardless of hover. Disabled suppresses hover and focus rings.

## States

- **default** — resting border `color.border.default`, surface `color.surface.default`.
- **hover** — border strengthens to `color.border.strong` when enabled and not errored.
- **focus** — border and ring use `color.border.focus`; caret visible.
- **disabled** — `color.disabled.background` fill, `color.disabled.foreground` text; not editable.
- **error** (orthogonal) — border and message use `color.feedback.error` / `color.text.danger`; announced as invalid.

## Token bindings

| Property | Token | Role |
| --- | --- | --- |
| Label colour | `color.text.default` | text.default |
| Value colour | `color.text.default` | text.default |
| Placeholder | `color.text.muted` | text.muted |
| Hint colour | `color.text.muted` | text.muted |
| Error text | `color.text.danger` | text.danger |
| Field fill | `color.surface.default` | surface.default |
| Border | `color.border.default` | border.default |
| Border hover | `color.border.strong` | border.strong |
| Border focus | `color.border.focus` | border.focus |
| Error border | `color.feedback.error` | feedback.error |
| Radius | `radius.md` | radius |
| Height md/lg | `size.control.md` / `size.control.lg` | control-size |
| Inline padding | `space.300` | spacing |
| Stack gap (label → field → hint) | `space.200` | spacing |
| Label type | `font.label.md.size` | typography |
| Value type | `font.body.md.size` | typography |
| Focus ring | `size.focus-ring.width` / `size.focus-ring.offset` | focus |

## Content rules

- Label is required in the default pattern. Placeholder is not a substitute for a label.
- Hint describes expected format; error describes how to fix the value — never duplicate the label.
- Placeholder vanishes on input; do not store essential instructions only in the placeholder.
- Max length, pattern and input mode are content/product rules passed as props; the field does not invent validation copy.
- Localisation: label, hint, error and placeholder are externalised strings.
- Empty: show the resting field with label; placeholder is optional and never required for understanding.
- Long text: value scrolls horizontally inside the field; label and hint/error wrap as needed without shifting the control alignment.
- Error: when `error` is set, replace hint, set `aria-invalid`, and keep the message as text (not colour alone).
- Loading: disable the field or show a trailing progress adornment; do not invent a separate size for loading.
- RTL: adornments mirror; label/hint/error stack order stays block-start to block-end.

## Accessibility

- Associate label via `htmlFor` / `aria-labelledby`.
- Hint and error referenced with `aria-describedby`; when errored, set `aria-invalid="true"`.
- Keyboard: standard text editing; Tab moves focus; do not trap focus.
- Disabled fields are skipped in tab order when using native `disabled`.
- Error messages must be text (not colour alone); announce on submit or on blur after edit, depending on form policy.
- Contrast: value and label text meet WCAG 2.2 AA against the field and page surfaces.

## Code mapping

```ts
type TextFieldProps = {
  size?: 'md' | 'lg';
  label: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
  required?: boolean;
  type?: 'text' | 'email' | 'password' | 'search' | 'tel' | 'url';
  leading?: React.ReactNode;
  trailing?: React.ReactNode;
  onChange?: (value: string) => void;
};
```

## Acceptance criteria

- [ ] Label click focuses the input
- [ ] Focus ring and border tokens apply correctly
- [ ] Error replaces hint and sets aria-invalid
- [ ] Disabled prevents editing and hover styles
- [ ] Adornments do not steal the accessible name from the input
- [ ] No raw hex values in component styles
