import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generateSpecFromContext } from '../src/generator/from-figma.js';
import { parseSpecMarkdown } from '../src/parser/markdown.js';
import { parseTokenDocument } from '../src/parser/tokens.js';
import {
  SUPPORTED_SHAPES_MESSAGE,
  cssVarToPath,
  dedupeAnatomy,
  mapClassProperty,
  parseDesignContextCode,
  parseXmlMetadata,
} from '../src/sources/figma-parsers.js';
import { FigmaSource } from '../src/sources/figma.js';
import { validateSpec } from '../src/validator/validate.js';

const root = join(import.meta.dirname, '..');
const fixtures = join(import.meta.dirname, 'fixtures');

function tokens() {
  return parseTokenDocument(
    JSON.parse(readFileSync(join(root, 'tokens/base.json'), 'utf8')),
  );
}

describe('figma MCP parsers', () => {
  it('parses XML variants into props with first-seen defaults', () => {
    const xml = readFileSync(join(fixtures, 'button-metadata.xml'), 'utf8');
    const partial = parseXmlMetadata(xml);
    expect(partial.recognized).toBe(true);
    expect(partial.name).toBe('Button');
    expect(partial.nodeId).toBe('12:34');
    expect(partial.variants.length).toBeGreaterThanOrEqual(4);

    const variant = partial.props.find((p) => p.name === 'variant');
    const size = partial.props.find((p) => p.name === 'size');
    const state = partial.props.find((p) => p.name === 'state');
    expect(variant?.values).toEqual(expect.arrayContaining(['primary', 'secondary']));
    expect(variant?.defaultValue).toBe('primary');
    expect(size?.values).toEqual(expect.arrayContaining(['md', 'sm']));
    expect(size?.defaultValue).toBe('md');
    expect(state?.values).toEqual(expect.arrayContaining(['default', 'hover', 'disabled']));
    expect(partial.states).toEqual(expect.arrayContaining(['default', 'hover', 'disabled']));
    expect(partial.anatomy).toEqual(expect.arrayContaining(['Label', 'leading-icon']));
  });

  it('parses React/Tailwind design-context into props and tokens', () => {
    const text = readFileSync(join(fixtures, 'button-design-context.txt'), 'utf8');
    const partial = parseDesignContextCode(text);
    expect(partial.recognized).toBe(true);
    expect(partial.name).toBe('Button');
    expect(partial.props.find((p) => p.name === 'variant')?.values).toEqual(
      expect.arrayContaining(['primary', 'secondary']),
    );
    expect(partial.props.find((p) => p.name === 'variant')?.defaultValue).toBe('primary');
    expect(partial.states).toEqual(expect.arrayContaining(['hover', 'focus', 'disabled']));
    expect(partial.tokens.some((t) => t.path === 'color.action.primary.background')).toBe(true);
    expect(partial.tokens.some((t) => t.path === 'radius.md')).toBe(true);
    expect(partial.anatomy.length).toBeGreaterThan(0);
  });

  it('normalises combined XML + code input', () => {
    const xml = readFileSync(join(fixtures, 'button-metadata.xml'), 'utf8');
    const code = readFileSync(join(fixtures, 'button-design-context.txt'), 'utf8');
    const figma = new FigmaSource();
    const normalised = figma.normalise({
      context: `${xml}\n\n${code}`,
      fileKey: 'FILE_KEY',
      nodeId: '12:34',
    });
    expect(normalised.name).toBe('Button');
    expect(normalised.props.some((p) => p.name === 'variant')).toBe(true);
    expect(normalised.tokens.length).toBeGreaterThan(0);
    expect(normalised.variants.length).toBeGreaterThan(0);
    expect(normalised.warning).toBeTruthy();

    const draft = generateSpecFromContext(normalised);
    expect(draft.id).toBe('button');
    expect(draft.markdown).toContain('sourceOfTruth: figma');
    expect(draft.markdown).toContain('figmaFile: FILE_KEY');
    const result = validateSpec(parseSpecMarkdown(draft.markdown, draft.id), tokens());
    expect(result.valid).toBe(true);
    expect(result.summary.errors).toBe(0);
    expect(result.issues.some((i) => i.ruleId === 'DRFT1' && i.severity === 'info')).toBe(true);
  });

  it('returns a clean error for garbage strings', () => {
    const figma = new FigmaSource();
    expect(() => figma.normalise({ context: 'this is not figma metadata or code at all' })).toThrow(
      SUPPORTED_SHAPES_MESSAGE,
    );
  });

  it('still accepts the structured JSON fixture', () => {
    const fixture = JSON.parse(
      readFileSync(join(root, 'examples/design-context-fixture.json'), 'utf8'),
    );
    const figma = new FigmaSource();
    const normalised = figma.normalise({ context: fixture });
    expect(normalised.name).toBe('Button');
    expect(normalised.props.length).toBeGreaterThan(0);
    const draft = generateSpecFromContext(normalised);
    const result = validateSpec(parseSpecMarkdown(draft.markdown, draft.id), tokens());
    expect(result.valid).toBe(true);
  });

  it('accepts variables maps for token bindings', () => {
    const xml = readFileSync(join(fixtures, 'switch-metadata.xml'), 'utf8');
    const figma = new FigmaSource();
    const normalised = figma.normalise({
      context: xml,
      fileKey: 'FILE_KEY',
      variables: {
        'color/action/primary/background': '#3b82f6',
        'radius/full': '9999px',
      },
    });
    expect(normalised.name).toBe('Switch');
    expect(normalised.props.some((p) => p.name === 'checked')).toBe(true);
    expect(normalised.tokens.some((t) => t.path === 'color.action.primary.background')).toBe(true);
    expect(normalised.tokens.some((t) => t.path === 'radius.full')).toBe(true);
  });

  it('unwraps MCP content arrays', () => {
    const code = readFileSync(join(fixtures, 'switch-design-context.txt'), 'utf8');
    const figma = new FigmaSource();
    const normalised = figma.normalise({
      context: [{ type: 'text', text: code }],
      fileKey: 'FILE_KEY',
    });
    expect(normalised.name).toBe('Switch');
    expect(normalised.states).toContain('disabled');
  });

  it('maps css variable names to dotted paths', () => {
    expect(cssVarToPath('color-action-primary-background')).toBe('color.action.primary.background');
    expect(cssVarToPath('color/action/primary')).toBe('color.action.primary');
    expect(cssVarToPath('radius_md')).toBe('radius.md');
  });

  it('never uses a size hint as summary; places hints under Hints', () => {
    const xml = readFileSync(join(fixtures, 'button-metadata.xml'), 'utf8');
    const code = readFileSync(join(fixtures, 'button-design-context.txt'), 'utf8');
    const figma = new FigmaSource();
    const normalised = figma.normalise({
      context: `${xml}\n\n${code}`,
      fileKey: 'FILE_KEY',
      nodeId: '12:34',
    });
    const draft = generateSpecFromContext(normalised);
    const spec = parseSpecMarkdown(draft.markdown, draft.id);
    expect(spec.frontMatter.summary).toBe('TODO: one-line summary');
    expect(spec.frontMatter.summary).not.toMatch(/Size hint/i);
    expect(draft.markdown).toMatch(/### Hints/);
    expect(draft.markdown).toMatch(/Size hint: 120×40/);
    expect(draft.markdown).not.toMatch(/## Purpose\n\nSize hint:/);
    const result = validateSpec(spec, tokens());
    expect(result.valid).toBe(true);
    expect(result.summary.errors).toBe(0);
  });

  it('maps ambiguous Tailwind prefixes by value (text/border/font/shadow/opacity)', () => {
    expect(mapClassProperty('text', '14px')).toBe('font-size');
    expect(mapClassProperty('text', '#0f172a')).toBe('color');
    expect(mapClassProperty('text', 'var(--color-fg,#111)')).toBe('color');
    expect(mapClassProperty('leading', '20px')).toBe('line-height');
    expect(mapClassProperty('font', '600')).toBe('font-weight');
    expect(mapClassProperty('border', '1px')).toBe('border-width');
    expect(mapClassProperty('border', '#e2e8f0')).toBe('border-color');
    expect(mapClassProperty('shadow', '0_1px_2px_#000')).toBe('shadow');
    expect(mapClassProperty('opacity', '90')).toBe('opacity');

    const text = readFileSync(join(fixtures, 'button-design-context.txt'), 'utf8');
    const partial = parseDesignContextCode(text);
    expect(partial.tokens.some((t) => t.property === 'font-size' && t.value === '14px')).toBe(true);
    expect(partial.tokens.some((t) => t.property === 'color' && t.value === '#0f172a')).toBe(true);
    expect(partial.tokens.some((t) => t.property === 'line-height' && t.value === '20px')).toBe(true);
    expect(partial.tokens.some((t) => t.property === 'font-weight' && t.value === '600')).toBe(true);
    expect(partial.tokens.some((t) => t.property === 'border-width' && t.value === '1px')).toBe(true);
    expect(partial.tokens.some((t) => t.property === 'border-color' && t.value === '#e2e8f0')).toBe(
      true,
    );
    expect(partial.tokens.some((t) => t.property === 'shadow')).toBe(true);
    expect(partial.tokens.some((t) => t.property === 'opacity')).toBe(true);
    // text-[14px] must not be mis-labelled as color
    expect(
      partial.tokens.some((t) => t.property === 'color' && t.value === '14px'),
    ).toBe(false);
  });

  it('de-duplicates anatomy case-insensitively and drops root/HTML tags', () => {
    // Root name and its case twin drop; Label wins over label; span kept only
    // when no data-name path produced it (parser omits tags when data-names exist).
    expect(dedupeAnatomy(['Button', 'button', 'span', 'Label', 'label'], 'Button')).toEqual([
      'span',
      'Label',
    ]);
    expect(dedupeAnatomy(['Button root', 'label', 'button', 'span'], 'Button')).toEqual([
      'Button root',
      'label',
      'span',
    ]);
    // Prefer data-names: once layers exist, callers should not pass raw tags.
    expect(dedupeAnatomy(['Button root', 'label'], 'Button')).toEqual(['Button root', 'label']);

    const xml = readFileSync(join(fixtures, 'button-metadata.xml'), 'utf8');
    const code = readFileSync(join(fixtures, 'button-design-context.txt'), 'utf8');
    const figma = new FigmaSource();
    const normalised = figma.normalise({
      context: `${xml}\n\n${code}`,
      fileKey: 'FILE_KEY',
      nodeId: '12:34',
    });
    const lower = normalised.anatomy.map((a) => a.toLowerCase());
    expect(new Set(lower).size).toBe(lower.length);
    expect(normalised.anatomy.some((a) => a.toLowerCase() === 'button')).toBe(false);
    expect(normalised.anatomy.some((a) => a.toLowerCase() === 'span')).toBe(false);
    expect(normalised.anatomy).toEqual(expect.arrayContaining(['Label', 'leading-icon', 'Button root']));
    // "label" data-name collapses into XML "Label"
    expect(normalised.anatomy.filter((a) => a.toLowerCase() === 'label')).toHaveLength(1);
  });

  it('merges variable defs with code token rows onto one property binding', () => {
    const code = readFileSync(join(fixtures, 'button-design-context.txt'), 'utf8');
    const figma = new FigmaSource();
    const normalised = figma.normalise({
      context: code,
      fileKey: 'FILE_KEY',
      nodeId: '12:34',
      variables: {
        'color/action/primary/background': '#3b82f6',
        'radius/md': '8px',
        'space/400': '16px',
      },
    });

    const byPath = new Map<string, number>();
    for (const t of normalised.tokens) {
      if (!t.path) continue;
      byPath.set(t.path, (byPath.get(t.path) || 0) + 1);
    }
    expect(byPath.get('color.action.primary.background')).toBe(1);
    expect(byPath.get('radius.md')).toBe(1);

    const bg = normalised.tokens.find((t) => t.path === 'color.action.primary.background');
    expect(bg?.property).toBe('background');
    expect(bg?.value).toBe('#3b82f6');

    const radius = normalised.tokens.find((t) => t.path === 'radius.md');
    expect(radius?.property).toBe('radius');

    // Unmatched variable listed once, without inventing a property
    const space = normalised.tokens.filter((t) => t.path === 'space.400');
    expect(space).toHaveLength(1);

    const draft = generateSpecFromContext(normalised);
    const tokenSection = draft.markdown.match(/## Token bindings[\s\S]*?(?=\n## )/)?.[0] || '';
    const bgRows = [...tokenSection.matchAll(/color\.action\.primary\.background/g)];
    expect(bgRows.length).toBe(1);
    expect(tokenSection).not.toMatch(/\|\s*—\s*\|\s*`color\.action\.primary\.background`/);
  });
});
