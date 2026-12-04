import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseSpecMarkdown } from '../src/parser/markdown.js';
import { parseTokenDocument } from '../src/parser/tokens.js';
import { validateSpec, scoreSpecQuality } from '../src/validator/validate.js';

const root = join(import.meta.dirname, '..');

describe('spec quality', () => {
  const tokens = parseTokenDocument(
    JSON.parse(readFileSync(join(root, 'tokens/base.json'), 'utf8')),
  );

  it('returns quality object when requested', () => {
    const raw = readFileSync(join(root, 'specs/button.md'), 'utf8');
    const result = validateSpec(parseSpecMarkdown(raw, 'button'), tokens, { quality: true });
    expect(result.quality).toBeTruthy();
    expect(result.quality!.score).toBeGreaterThanOrEqual(70);
    expect(result.quality!.dimensions.length).toBe(10);
  });

  it('bundled specs score sensibly on each dimension', () => {
    for (const file of readdirSync(join(root, 'specs')).filter((f) => f.endsWith('.md'))) {
      const raw = readFileSync(join(root, 'specs', file), 'utf8');
      const id = file.replace(/\.md$/, '');
      const q = scoreSpecQuality(parseSpecMarkdown(raw, id), tokens);
      expect(q.score, id).toBeGreaterThanOrEqual(75);
      const edge = q.dimensions.find((d) => d.id === 'Q-EDGE-1');
      expect(edge?.score, `${id} edge cases`).toBeGreaterThanOrEqual(8);
    }
  });

  it('thin draft scores lower on anatomy and todos', () => {
    const raw = `---
library: Example
component: Thin
componentVersion: 1.0
specRevision: 1
updated: 2026-12-04
status: draft
category: actions
summary: Thin
---

# Thin

## Purpose
Short.

## Anatomy
TODO root.

## Variants and props
None.

## States
- default

## Token bindings
None.

## Content rules
x

## Accessibility
Need keyboard notes here for substance.

## Code mapping
none

## Acceptance criteria
- [ ] ok
`;
    const q = scoreSpecQuality(parseSpecMarkdown(raw, 'thin'), tokens);
    expect(q.score).toBeLessThan(50);
  });
});
