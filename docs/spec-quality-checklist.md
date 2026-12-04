# Spec quality checklist

Optional scoring used by `validate_spec` when `quality: true`, and by `npm run bench:spec-quality`. This is **not** a formal standard. Each item has an id, a short rationale, and a source reference for inspiration.

Scores are 0–10 per dimension; the composite is scaled to 0–100.

| Id | Dimension | What “good” looks like | Rationale | Source reference |
| --- | --- | --- | --- | --- |
| Q-ANAT-1 | Anatomy | Numbered parts including a Root; enough detail to implement structure | Agents need a stable parts list before props | [WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/) structure patterns |
| Q-PROP-1 | Props | Variants table with Prop / Values / Default and several rows | Prevents invented props | Common design-system API docs practice |
| Q-MATRIX-1 | Variant × state matrix | Every listed state covered; N/A called out; axes/combinations stated | Gaps become hallucinated variants | Component inventory practice; WCAG state clarity |
| Q-TOK-1 | Tokens by semantic role | Role column, no raw hex in bindings, referenced tokens exist | Token discipline for theming | [W3C Design Tokens](https://www.w3.org/community/design-tokens/) format discussions |
| Q-A11Y-1 | Keyboard and ARIA | Keyboard, accessible name/ARIA, focus; contrast mention | Specs must encode operable UI | [WCAG 2.2](https://www.w3.org/TR/WCAG22/), [WAI-ARIA APG](https://www.w3.org/WAI/ARIA/apg/) |
| Q-CNT-1 | Content rules | Several bullets including localisation | Copy and i18n are part of the contract | Content design / plain language guidance |
| Q-EDGE-1 | Edge cases | Empty, long text, error, loading, RTL/localisation where relevant | Agents otherwise invent one-off behaviour | WCAG robust + i18n practices |
| Q-CODE-1 | Code mapping | Fenced Props type and mapping notes | Bridges design → typed implementation | TypeScript API documentation norms |
| Q-AC-1 | Acceptance criteria | Checklist (≥4) covering tokens/a11y/keyboard | Testable done definition | Definition-of-done practice |
| Q-TODO-1 | Open TODO count | No TODO/TBD/FIXME/assumed markers when published | Prefer TODO over invention — but close them before publish | Project component-spec mindset |

## Using the score

- Gate publishing on `validate_spec` **errors**, not on quality alone.
- Use quality to find thin sections; improve the **spec text**, do not weaken the checker.
- `npm run bench:spec-quality` prints a table for `specs/` (or `DS_SPEC_ROOT`).
