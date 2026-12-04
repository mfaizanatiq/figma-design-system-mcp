---
library: Example Design System
component: Card
componentVersion: 1.0
specRevision: 2
updated: 2026-12-04
status: published
category: layout
summary: Contained surface for grouping related content, with optional media, header and actions.
figmaFile: FILE_KEY
figmaNode: "1:5"
variants: 8
sourceOfTruth: figma
---

# Card

## Purpose

Card groups related content on a raised or bordered surface. It is a layout container, not a button — when the entire card is clickable, the interactive behaviour must still expose a single clear accessible name and keyboard target. Prefer nesting Button for explicit actions.

## Anatomy

1. **Root** — surface with radius, border or shadow.
2. **Media** (optional) — image/video region at the block-start edge.
3. **Header** — title and optional description.
4. **Body** — free content slot.
5. **Actions** (optional) — trailing button row aligned to the inline-end.

Padding inside the content block: `space.400`. Gap between header, body and actions: `space.300`.

## Variants and props

| Prop | Values | Default |
| --- | --- | --- |
| elevation | flat, raised | flat |
| interactive | true, false | false |
| media | slot / null | null |
| title | string | — |
| description | string / null | null |
| actions | slot / null | null |
| children | slot | — |

Authored fixtures cover elevation × interactive × media present/absent = 8.

## States

- **default** — resting surface.
- **hover** — only when `interactive`; border strengthens or shadow steps up; cursor pointer.
- **focus** — visible focus ring on the interactive root when the card itself is the control.
- **disabled** — not used on Card; disable nested controls instead.

When not interactive, hover/focus apply only to nested controls.

## Token bindings

| Property | Token | Role |
| --- | --- | --- |
| Surface | `color.surface.default` | surface.default |
| Subtle variant fill | `color.surface.subtle` | surface.subtle |
| Border (flat) | `color.border.default` | border.default |
| Title | `color.text.default` | text.default |
| Description | `color.text.muted` | text.muted |
| Radius | `radius.lg` | radius |
| Padding | `space.400` | spacing |
| Section gap | `space.300` | spacing |
| Raised shadow | `shadow.md` | elevation |
| Flat shadow | `shadow.sm` | elevation |
| Title type | `font.heading.md.size` / `font.heading.md.weight` | typography |
| Body type | `font.body.md.size` | typography |
| Focus ring | `color.border.focus` | border.focus |

## Content rules

- Title should be concise (one line preferred). Description wraps up to three lines then truncates with ellipsis if the product requires a fixed height.
- Media must include alternative text when informative; decorative media uses empty alt.
- Do not place more than two primary-emphasis buttons in Actions; prefer one primary and secondary/tertiary companions.
- Localisation: title, description and action labels are externalised.
- Empty: if description is absent, collapse its space; never show a placeholder dash unless product copy requires it.
- Long text: title stays one line with ellipsis; description wraps to three lines then truncates.
- Error / loading: status belongs in nested content (badge, skeleton), not as Card API variants.
- RTL: media and actions mirror; elevation and radius stay direction-agnostic.

## Accessibility

- Non-interactive cards are ordinary landmarks/regions; use a heading for the title (`h2`–`h4` as appropriate to the page outline).
- Interactive cards: prefer a link or button wrapping the title rather than making the whole card a single ambiguous control. If the whole card is activatable, use a single focus stop and ensure nested buttons are excluded or carefully composed.
- When Actions include a primary action, that action must be a keyboard-focusable control (Button or link) so it is reachable without a pointer.
- Do not nest interactive controls inside an interactive Card root (`interactive` with nested Buttons or links that compete as separate targets). Prefer a non-interactive Card with an Actions slot, or a single interactive target without nested buttons.
- Keyboard: interactive card activates with Enter; focus ring required.
- Colour alone must not convey status; pair with text or icons that have accessible names.
- Maintain text contrast AA on title and description.

## Code mapping

```ts
type CardProps = {
  elevation?: 'flat' | 'raised';
  interactive?: boolean;
  href?: string;
  media?: React.ReactNode;
  title: string;
  description?: string;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  onClick?: () => void;
};
```

## Acceptance criteria

- [ ] Flat and raised elevations match border/shadow tokens
- [ ] Padding and gaps match spacing tokens
- [ ] Interactive hover/focus only when enabled
- [ ] Title semantics use an appropriate heading level
- [ ] Media alt text supported
- [ ] No raw hex values in component styles
