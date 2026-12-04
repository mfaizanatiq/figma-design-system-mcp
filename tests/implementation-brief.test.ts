import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildImplementationBrief } from '../src/generator/implementation-brief.js';
import { parseSpecMarkdown } from '../src/parser/markdown.js';

const root = join(import.meta.dirname, '..');

describe('get_implementation_brief', () => {
  it('builds a React brief from the button spec', () => {
    const raw = readFileSync(join(root, 'specs/button.md'), 'utf8');
    const spec = parseSpecMarkdown(raw, 'button');
    const brief = buildImplementationBrief(spec, { framework: 'react' });
    expect(brief.component).toBe('Button');
    expect(brief.framework).toBe('react');
    expect(brief.propsApi).toContain('ButtonProps');
    expect(brief.tokens).toContain('color.action.primary.background');
    expect(brief.states.map((s) => s.toLowerCase())).toEqual(
      expect.arrayContaining(['default', 'hover', 'focus', 'disabled']),
    );
    expect(brief.testsToWrite.length).toBeGreaterThan(3);
    expect(brief.markdown).toContain('Implementation brief: Button');
    expect(brief.markdown).toContain('Acceptance checklist');
  });
});
