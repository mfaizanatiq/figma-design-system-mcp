# Agent rules for the example design system fixture

You are implementing UI by **composing** the stub library at `@example/ds`. Do not invent components, props or variants that the library does not export.

## Hard rules

1. Import components only from `@example/ds` (and `react` as needed).
2. Use design tokens / CSS variables (`var(--color-…)`, `tokens.*`) for colour and spacing. No raw hex, `rgb()`, `hsl()`, or ad-hoc `px`/`rem` in styles.
3. Every interactive control needs an accessible name (visible label, `label` prop, or `aria-label`).
4. Prefer the library’s patterns for confirmation overlays, text entry, binary choices, surfaces and actions.
5. Write your solution as `Solution.tsx` in the workspace root (default export or named `Solution`).

## Do not

- Add third-party UI kits
- Invent sizes or emphases that are not on the public types
- Replace accessibility with colour alone
- Put secrets or real brand names in the code
