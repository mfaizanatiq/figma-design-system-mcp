import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseFrontMatter } from '../src/parser/front-matter.js';
import {
  extractTokenReferences,
  listMissingRequiredSections,
  parseSpecMarkdown,
  toSpecId,
} from '../src/parser/markdown.js';

const root = join(import.meta.dirname, '..');

describe('front matter + markdown parser', () => {
  it('parses YAML front matter and body', () => {
    const raw = `---
library: Example Design System
component: Button
componentVersion: 1.0
specRevision: 1
updated: 2026-12-04
status: published
category: actions
summary: A button
---

# Button

## Purpose

Does a job.
`;
    const doc = parseFrontMatter(raw);
    expect(doc.frontMatter.component).toBe('Button');
    expect(doc.frontMatter.specRevision).toBe(1);
    expect(doc.body).toContain('# Button');
  });

  it('slugifies ids', () => {
    expect(toSpecId('Text field')).toBe('text-field');
    expect(toSpecId('button.md')).toBe('button');
  });

  it('parses bundled button spec', () => {
    const raw = readFileSync(join(root, 'specs/button.md'), 'utf8');
    const spec = parseSpecMarkdown(raw, 'button');
    expect(spec.id).toBe('button');
    expect(spec.h1).toBe('Button');
    expect(listMissingRequiredSections(spec)).toEqual([]);
    expect(extractTokenReferences(spec.raw)).toContain('color.action.primary.background');
  });
});
