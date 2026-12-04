---
library: Example Design System
component: Dialog
componentVersion: 1.0
specRevision: 2
updated: 2026-12-04
status: published
category: feedback
summary: Modal overlay for focused tasks, confirmations and blocking messages.
figmaFile: FILE_KEY
figmaNode: "1:6"
variants: 6
sourceOfTruth: figma
---

# Dialog

## Purpose

Dialog presents a modal surface over the page for a focused task or confirmation. It owns the overlay, focus trap, title, body slot, action row and dismiss behaviour. Non-modal popovers and dropdowns are separate components.

## Anatomy

1. **Overlay** — full-viewport scrim (`color.surface.overlay`).
2. **Surface** — centred panel with radius and elevation.
3. **Header** — title and optional dismiss (close) button.
4. **Body** — main content slot.
5. **Footer** — action buttons (secondary inline-start / primary inline-end in LTR).

Surface max-width: 480px for confirmations, 640px for forms. Padding: `space.600`.

## Variants and props

| Prop | Values | Default |
| --- | --- | --- |
| size | sm, md | md |
| open | true, false | false |
| title | string | — |
| dismissible | true, false | true |
| primaryAction | slot | — |
| secondaryAction | slot / null | null |
| children | slot | — |

Fixtures: size × dismissible × secondary present/absent (representative 6).

## States

- **default** — open and interactive; focus trapped inside.
- **hover** — applies to nested controls only (dismiss, actions).
- **focus** — initial focus moves to the first meaningful control (usually primary action or the surface); focus ring visible on focused child.
- **disabled** — not applicable to the dialog root; actions may be disabled while async work runs.

When `dismissible` is false, hide the close button and ignore Escape / overlay click.

## Token bindings

| Property | Token | Role |
| --- | --- | --- |
| Overlay | `color.surface.overlay` | surface.overlay |
| Surface | `color.surface.default` | surface.default |
| Title | `color.text.default` | text.default |
| Body text | `color.text.default` | text.default |
| Border | `color.border.default` | border.default |
| Shadow | `shadow.md` | elevation |
| Radius | `radius.lg` | radius |
| Padding | `space.600` | spacing |
| Header/footer gap | `space.400` | spacing |
| Title type | `font.heading.md.size` | typography |
| Body type | `font.body.md.size` | typography |
| Focus ring | `color.border.focus` | border.focus |
| Open/close motion | `motion.duration.normal` | motion |

Actions use Button tokens (`color.action.primary.background`, `color.action.secondary.background`, etc.).

## Content rules

- Title is required and should state the task or consequence ("Discard draft?").
- Body explains the impact; keep confirmation copy short.
- Destructive confirmations use danger emphasis on the primary action and clear consequence language.
- Destructive action labels must use a specific verb phrase that names the consequence (for example "Delete project" or "Remove access"). Do not use generic labels alone such as OK, Yes, Submit, or Confirm.
- Always provide a visible safe path to dismiss or cancel (secondary action and/or dismiss control).
- Do not nest dialogs. Prefer inline validation inside the open dialog for form errors.
- Localisation: title, body and action labels are externalised.
- Empty: do not open a dialog with an empty title; body may be omitted only when the title alone is enough.
- Long text: body scrolls inside the surface; title truncates to two lines; actions stay pinned in the footer.
- Error: form errors stay inline inside the body; do not nest a second dialog.
- Loading: disable primary action and set `aria-busy` on the surface while async work runs.
- RTL: secondary/primary action order mirrors; overlay and focus trap behaviour unchanged.

## Accessibility

- Role: `dialog` (modal) with `aria-modal="true"` and `aria-labelledby` pointing at the title.
- Focus trap while open; restore focus to the trigger on close.
- Escape dismisses when `dismissible`; overlay click follows the same rule.
- Initial focus: first focusable control, or the surface if the product marks the title as the start.
- For destructive confirmations, do not move initial focus to the destructive action; focus the safe cancel/dismiss control or the dialog surface first so Enter does not immediately confirm destruction. Avoid `autoFocus` on the destructive control.
- Announce the dialog on open via the accessibility tree (native dialog element or equivalent).
- Ensure overlay + surface contrast keeps title/body at WCAG 2.2 AA.

## Code mapping

```ts
type DialogProps = {
  open: boolean;
  size?: 'sm' | 'md';
  title: string;
  dismissible?: boolean;
  primaryAction: React.ReactNode;
  secondaryAction?: React.ReactNode;
  children?: React.ReactNode;
  onOpenChange?: (open: boolean) => void;
};
```

Prefer the native `<dialog>` element or an accessible modal primitive that provides focus trap and labelling.

## Acceptance criteria

- [ ] Focus moves into the dialog on open and restores on close
- [ ] Escape and overlay click honour dismissible
- [ ] Title is referenced via aria-labelledby
- [ ] Actions use Button spec tokens and emphasis
- [ ] Overlay and surface tokens applied
- [ ] No raw hex values in component styles
