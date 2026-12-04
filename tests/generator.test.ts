import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateSpecFromContext } from '../src/generator/from-figma.js';
import { scaffoldSpec } from '../src/generator/scaffold.js';
import { FigmaSource } from '../src/sources/figma.js';
import { parseSpecMarkdown } from '../src/parser/markdown.js';
import { REQUIRED_SECTIONS } from '../src/format.js';

const root = join(import.meta.dirname, '..');

describe('scaffold + generate_spec_from_figma', () => {
  it('scaffolds all required sections', () => {
    const { id, markdown } = scaffoldSpec({ name: 'Tooltip', category: 'feedback' });
    expect(id).toBe('tooltip');
    const spec = parseSpecMarkdown(markdown, id);
    for (const title of REQUIRED_SECTIONS) {
      expect(spec.sections.some((s) => s.title === title)).toBe(true);
    }
    expect(markdown).toContain('TODO');
  });

  it('generates a draft from the fixture without inventing tokens', () => {
    const fixture = JSON.parse(
      readFileSync(join(root, 'examples/design-context-fixture.json'), 'utf8'),
    );
    const figma = new FigmaSource();
    const normalised = figma.normalise({ context: fixture });
    const draft = generateSpecFromContext(normalised);
    expect(draft.id).toBe('button');
    expect(draft.markdown).toContain('color.action.primary.background');
    expect(draft.markdown).toContain('<!-- TODO:');
    const spec = parseSpecMarkdown(draft.markdown, draft.id);
    expect(spec.frontMatter.status).toBe('draft');
    expect(spec.frontMatter.component).toBe('Button');
  });

  it('marks missing facts when context is empty', () => {
    const figma = new FigmaSource();
    const normalised = figma.normalise({ context: {} });
    const draft = generateSpecFromContext(normalised);
    expect(draft.missing.length).toBeGreaterThan(0);
    expect(draft.markdown).toContain('TODO');
  });
});
