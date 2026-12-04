import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSpecMarkdown } from '../src/parser/markdown.js';
import { parseTokenDocument } from '../src/parser/tokens.js';
import { scaffoldSpec } from '../src/generator/scaffold.js';
import { validateSpec } from '../src/validator/validate.js';

const root = join(import.meta.dirname, '..');

describe('validate_spec', () => {
  it('passes bundled published button', () => {
    const raw = readFileSync(join(root, 'specs/button.md'), 'utf8');
    const tokens = parseTokenDocument(
      JSON.parse(readFileSync(join(root, 'tokens/base.json'), 'utf8')),
    );
    const result = validateSpec(parseSpecMarkdown(raw, 'button'), tokens);
    expect(result.valid).toBe(true);
    expect(result.summary.errors).toBe(0);
  });

  it('flags open markers on scaffolds', () => {
    const { markdown } = scaffoldSpec({ name: 'Search field' });
    const tokens = parseTokenDocument(
      JSON.parse(readFileSync(join(root, 'tokens/base.json'), 'utf8')),
    );
    const result = validateSpec(parseSpecMarkdown(markdown, 'search-field'), tokens);
    expect(result.issues.some((i) => i.ruleId === 'DRFT1')).toBe(true);
    expect(result.issues.filter((i) => i.ruleId === 'DRFT1').every((i) => i.severity === 'info')).toBe(
      true,
    );
  });

  it('errors on unknown token references', () => {
    const raw = `---
library: Example
component: X
componentVersion: 1.0
specRevision: 1
updated: 2026-12-04
status: draft
category: actions
summary: Test
---

# X

## Purpose
Enough purpose text for the section.

## Anatomy
Root only.

## Variants and props
None.

## States
- default
- hover
- focus
- disabled

## Token bindings
Uses \`color.does.not.exist\`.

## Content rules
Labels must be short enough for the control.

## Accessibility
Native button role, visible focus ring, Space and Enter activate, name from label.

## Code mapping
\`\`\`ts
type XProps = {};
\`\`\`

## Acceptance criteria
- [ ] Builds
`;
    const tokens = parseTokenDocument(
      JSON.parse(readFileSync(join(root, 'tokens/base.json'), 'utf8')),
    );
    const result = validateSpec(parseSpecMarkdown(raw, 'x'), tokens);
    expect(result.issues.some((i) => i.ruleId === 'TOK1')).toBe(true);
    expect(result.valid).toBe(false);
  });
});
