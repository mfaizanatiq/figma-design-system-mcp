import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { filterTokens, parseTokenDocument } from '../src/parser/tokens.js';

const root = join(import.meta.dirname, '..');

describe('token lookup', () => {
  it('parses W3C-style token JSON', () => {
    const doc = JSON.parse(readFileSync(join(root, 'tokens/base.json'), 'utf8'));
    const index = parseTokenDocument(doc);
    expect(index.byPath.get('color.action.primary.background')?.value).toBe('#2563EB');
    expect(index.byPath.get('space.200')?.value).toBe('8px');
    expect(index.byPath.get('radius.md')?.value).toBe('8px');
    expect(index.byPath.get('font.body.md.size')?.value).toBe('16px');
  });

  it('filters by role and category', () => {
    const doc = JSON.parse(readFileSync(join(root, 'tokens/base.json'), 'utf8'));
    const index = parseTokenDocument(doc);
    const action = filterTokens(index, { role: 'action.primary' });
    expect(action.some((t) => t.path.includes('action.primary'))).toBe(true);
    const colours = filterTokens(index, { category: 'color' });
    expect(colours.length).toBeGreaterThan(5);
    const prefix = filterTokens(index, { pathPrefix: 'space.' });
    expect(prefix.every((t) => t.path.startsWith('space.'))).toBe(true);
  });
});
