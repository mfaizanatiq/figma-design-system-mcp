import { serializeFrontMatter } from '../parser/front-matter.js';
import { toSpecId } from '../parser/markdown.js';
import type { NormalisedDesignContext } from '../sources/types.js';
import type { SpecFrontMatter } from '../format.js';

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function todo(reason: string): string {
  return `<!-- TODO: ${reason} -->`;
}

/**
 * Build a draft spec from normalised design-context.
 * Never invents values: missing facts become TODO markers.
 */
export function generateSpecFromContext(ctx: NormalisedDesignContext): {
  id: string;
  markdown: string;
  missing: string[];
} {
  const name = ctx.name || 'Unnamed component';
  const id = toSpecId(name);

  const sizeHints = ctx.rawNotes.filter((n) => isSizeHint(n));
  const narrativeNotes = ctx.rawNotes.filter((n) => !isSizeHint(n));
  // Size hints must never become the summary — use a draft placeholder instead.
  const summary = narrativeNotes[0] || 'TODO: one-line summary';

  const fm: SpecFrontMatter = {
    library: 'Example Design System',
    component: name,
    componentVersion: '0.1',
    specRevision: 1,
    updated: today(),
    status: 'draft',
    category: 'uncategorised',
    summary,
    figmaFile: ctx.fileKey || 'FILE_KEY',
    figmaNode: ctx.nodeId || '1:2',
    variants: ctx.variants.length || 0,
    sourceOfTruth: 'figma',
  };

  const missing = [...ctx.missing];

  const purposeParts: string[] = [];
  if (narrativeNotes.length) {
    purposeParts.push(narrativeNotes.join('\n\n'));
  } else {
    purposeParts.push(todo('purpose and usage context not present in design-context'));
  }
  if (sizeHints.length) {
    purposeParts.push(['### Hints', ...unique(sizeHints).map((h) => `- ${h}`)].join('\n'));
  }
  const purpose = purposeParts.join('\n\n');

  const anatomy =
    ctx.anatomy.length > 0
      ? ctx.anatomy.map((part, i) => `${i + 1}. ${part}`).join('\n')
      : todo('anatomy / child layers not present in design-context');

  const propsBlock =
    ctx.props.length > 0
      ? [
          '| Prop | Values | Default |',
          '| --- | --- | --- |',
          ...ctx.props.map(
            (p) =>
              `| ${p.name} | ${p.values?.join(', ') || todo('values not read')} | ${p.defaultValue || '—'} |`,
          ),
        ].join('\n')
      : todo('component properties not present in design-context');

  const variantsBlock =
    ctx.variants.length > 0
      ? [
          `Authored variants observed: **${ctx.variants.length}**.`,
          '',
          '| Name | Props | Node |',
          '| --- | --- | --- |',
          ...ctx.variants.map((v) => {
            const props = v.props
              ? Object.entries(v.props)
                  .map(([k, val]) => `${k}=${val}`)
                  .join(', ')
              : '—';
            return `| ${v.name || '—'} | ${props} | ${v.nodeId || '—'} |`;
          }),
        ].join('\n')
      : todo('variants not present in design-context');

  const statesBlock =
    ctx.states.length > 0
      ? ctx.states.map((s) => `- **${s}** — ${todo('describe appearance and behaviour')}`).join('\n')
      : [
          '- **default** — ' + todo('not read'),
          '- **hover** — ' + todo('not read'),
          '- **focus** — ' + todo('not read'),
          '- **disabled** — ' + todo('not read'),
        ].join('\n');

  const tokensBlock =
    ctx.tokens.length > 0
      ? [
          '| Property | Token | Value |',
          '| --- | --- | --- |',
          ...ctx.tokens.map(
            (t) =>
              `| ${t.property || '—'} | ${t.path ? `\`${t.path}\`` : todo('token path not read')} | ${t.value || '—'} |`,
          ),
        ].join('\n')
      : todo('token bindings not present in design-context');

  const contentBlock =
    ctx.textLayers.length > 0
      ? [
          'Observed text layers (verbatim from context — do not paraphrase):',
          '',
          ...ctx.textLayers.map((t) => `- \`${t.replace(/`/g, "'")}\``),
          '',
          todo('add truncation, localisation, and empty-state rules'),
        ].join('\n')
      : todo('content / text layers not present in design-context');

  const a11yBlock = [
    todo('accessible name ownership not read'),
    todo('keyboard interaction not read'),
    todo('focus ring geometry / token not read'),
    todo('contrast requirements not verified'),
  ].join('\n');

  const codeBlock = [
    'Suggested props API (draft — confirm against Variants and props):',
    '',
    '```ts',
    ctx.props.length
      ? `type ${toPascal(name)}Props = {\n${ctx.props
          .map((p) => {
            const union = p.values?.map((v) => `'${v}'`).join(' | ');
            return `  ${toCamel(p.name)}?: ${union || 'string'};`;
          })
          .join('\n')}\n};`
      : `type ${toPascal(name)}Props = {\n  // ${todo('props not read')}\n};`,
    '```',
  ].join('\n');

  const acceptance = [
    '- [ ] All enumerated variants render',
    '- [ ] Documented states behave as specified',
    '- [ ] Tokens match bindings (no raw hex in code)',
    '- [ ] Accessibility checklist passes',
    '- [ ] Content rules respected (truncation, empty, localisation)',
    ctx.missing.length
      ? `- [ ] Resolve TODOs for: ${ctx.missing.join(', ')}`
      : '- [ ] Remove remaining TODO markers before publish',
  ].join('\n');

  const markdown = `${serializeFrontMatter(fm)}

# ${name}

## Purpose

${purpose}

## Anatomy

${anatomy}

## Variants and props

${propsBlock}

${variantsBlock}

## States

${statesBlock}

## Token bindings

${tokensBlock}

## Content rules

${contentBlock}

## Accessibility

${a11yBlock}

## Code mapping

${codeBlock}

## Acceptance criteria

${acceptance}
`;

  return { id, markdown: markdown.trim() + '\n', missing };
}

function isSizeHint(note: string): boolean {
  return /^size hint:/i.test(note.trim());
}

function unique(items: string[]): string[] {
  return [...new Set(items)];
}

function toPascal(name: string): string {
  return name
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join('');
}

function toCamel(name: string): string {
  const p = toPascal(name);
  return p.charAt(0).toLowerCase() + p.slice(1);
}
