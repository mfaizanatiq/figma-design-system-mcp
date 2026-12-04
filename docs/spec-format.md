# Component spec format

One Markdown file per component. Designers, developers, content writers and AI tools all read the same document. Specs are the source of truth; Figma is an input; code is an output.

## Front matter

Every spec begins with YAML front matter:

```yaml
---
library: Example Design System
component: Button
componentVersion: 1.0
specRevision: 1
updated: 2026-12-04
status: draft
category: actions
summary: One-line description of the component's job.
figmaFile: FILE_KEY
figmaNode: "1:2"
variants: 0
sourceOfTruth: figma
---
```

| Field | Required | Notes |
| --- | --- | --- |
| `library` | yes | Design system / library name |
| `component` | yes | Display name |
| `componentVersion` | yes | Bumps when the contract changes |
| `specRevision` | yes | Bumps when the document improves without a contract change |
| `updated` | yes | ISO date `YYYY-MM-DD` |
| `status` | yes | `draft` \| `review` \| `published` |
| `category` | yes | e.g. actions, inputs, layout, feedback |
| `summary` | yes | One sentence |
| `figmaFile` | no | Use `FILE_KEY` until known |
| `figmaNode` | no | Use `"1:2"` until known |
| `variants` | no | Authored variant count |
| `sourceOfTruth` | no | Typically `figma` or `code` |

## Document shape

- Exactly one H1 (usually the component name).
- Required H2 sections **in this order**:

1. **Purpose** — job to be done and ownership boundaries.
2. **Anatomy** — parts in visual / logical order.
3. **Variants and props** — every public axis, exact enum values, defaults, combinations.
4. **States** — at least default, hover, focus, disabled (plus error where relevant).
5. **Token bindings** — property → semantic token path (prefer tables).
6. **Content rules** — length, truncation, localisation, empty/error copy ownership.
7. **Accessibility** — name, role, keyboard, focus, contrast, announcements.
8. **Code mapping** — suggested props API and axis → code mapping.
9. **Acceptance criteria** — checklist before shipping.

Optional extra H2 sections may follow the required block (e.g. Motion, Migration) but must not replace required ones.

## Token references

Reference tokens in backticks using dotted paths that exist in `tokens/*.json`, for example `` `color.action.primary.background` `` or `` `space.200` ``. The validator resolves these against the loaded token set.

In prose, British English prefers “colour”; token names keep the `color` prefix for compatibility with common design-token conventions.

## Draft vs published

- `TODO`, `TBD`, `not read`, `assumed`, `probably` and `FIXME` are allowed in `draft` and `review`.
- `published` specs must not contain those open markers.
- Prefer a missing fact marked TODO over an invented value.

## Validation rule IDs

| ID | Severity | Checks |
| --- | --- | --- |
| FM1 | error | Required front matter fields present |
| FM2 | error | Status enum valid |
| SEC1 | error | Required sections present |
| SEC2 | warning | Required sections in canonical order |
| SEC3 | warning | H1 present |
| TOK1 | error | Referenced tokens exist |
| ST1 | warning | States mentions default/hover/focus/disabled |
| A11Y1 | error | Accessibility section has substance |
| CNT1 | error | Content rules section has substance |
| DRFT1 | error/info | Open markers vs published status |
| VAR1 | info | Variants count vs contract prose |
