import { extractTokenReferences, getSection, type ParsedSpec } from '../parser/markdown.js';
import type { TokenIndex } from '../parser/tokens.js';

export type Framework = 'react' | 'web-components' | 'swiftui' | 'compose' | 'generic';

export interface ImplementationBrief {
  component: string;
  framework: Framework;
  summary: string;
  propsApi: string;
  states: string[];
  tokens: string[];
  accessibility: string[];
  contentRules: string[];
  testsToWrite: string[];
  acceptanceChecklist: string[];
  markdown: string;
}

export function buildImplementationBrief(
  spec: ParsedSpec,
  options: { framework?: Framework; tokens?: TokenIndex } = {},
): ImplementationBrief {
  const framework = options.framework || 'generic';
  const component = spec.frontMatter.component || spec.h1 || spec.id;
  const summary = spec.frontMatter.summary || '';

  const codeSection = getSection(spec, 'Code mapping')?.content || '';
  const statesSection = getSection(spec, 'States')?.content || '';
  const a11ySection = getSection(spec, 'Accessibility')?.content || '';
  const contentSection = getSection(spec, 'Content rules')?.content || '';
  const acceptanceSection = getSection(spec, 'Acceptance criteria')?.content || '';
  const variantsSection = getSection(spec, 'Variants and props')?.content || '';

  const states = extractBulletLabels(statesSection);
  const accessibility = extractBulletLabels(a11ySection);
  const contentRules = extractBulletLabels(contentSection);
  const acceptanceChecklist = extractChecklist(acceptanceSection);
  const tokens = extractTokenReferences(spec.raw);

  const propsApi =
    extractCodeFence(codeSection) ||
    synthesisePropsStub(component, variantsSection, framework);

  const testsToWrite = [
    'Renders default variant with required props',
    ...states.slice(0, 4).map((s) => `Applies ${s} state styles and behaviour`),
    'Forwards accessible name / aria attributes',
    'Respects content truncation / empty rules',
    'Uses design tokens (no hard-coded colour values)',
    framework === 'react' ? 'Supports ref forwarding and native button/input attrs where relevant' : 'Matches public API surface from Code mapping',
  ];

  const brief: ImplementationBrief = {
    component,
    framework,
    summary,
    propsApi,
    states,
    tokens,
    accessibility,
    contentRules,
    testsToWrite,
    acceptanceChecklist:
      acceptanceChecklist.length > 0
        ? acceptanceChecklist
        : [
            'Matches anatomy and spacing from the spec',
            'All documented states implemented',
            'Tokens bound correctly',
            'Accessibility requirements met',
            'Content rules enforced',
          ],
    markdown: '',
  };

  brief.markdown = renderBriefMarkdown(brief, spec);
  return brief;
}

function renderBriefMarkdown(brief: ImplementationBrief, spec: ParsedSpec): string {
  return `# Implementation brief: ${brief.component}

Framework: **${brief.framework}**
Spec status: ${spec.frontMatter.status} · version ${spec.frontMatter.componentVersion} (rev ${spec.frontMatter.specRevision})

${brief.summary}

## Props API

\`\`\`ts
${brief.propsApi}
\`\`\`

## States to implement

${brief.states.map((s) => `- ${s}`).join('\n') || '_None extracted — read the States section._'}

## Tokens to bind

${brief.tokens.map((t) => `- \`${t}\``).join('\n') || '_None referenced in the spec._'}

## Accessibility requirements

${brief.accessibility.map((s) => `- ${s}`).join('\n') || '_Read the Accessibility section in full._'}

## Content rules

${brief.contentRules.map((s) => `- ${s}`).join('\n') || '_Read the Content rules section in full._'}

## Tests to write

${brief.testsToWrite.map((s) => `- [ ] ${s}`).join('\n')}

## Acceptance checklist

${brief.acceptanceChecklist.map((s) => `- [ ] ${s}`).join('\n')}
`;
}

function extractBulletLabels(text: string): string[] {
  const lines = text.split(/\r?\n/);
  const out: string[] = [];
  for (const line of lines) {
    const m = line.match(/^\s*[-*]\s+\*?\*?([^—*:\n]+)\*?\*?/);
    if (m) out.push(m[1].trim());
  }
  return out;
}

function extractChecklist(text: string): string[] {
  const out: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*[-*]\s+\[[ xX]?\]\s+(.+)$/);
    if (m) out.push(m[1].trim());
    else {
      const bullet = line.match(/^\s*[-*]\s+(.+)$/);
      if (bullet) out.push(bullet[1].trim());
    }
  }
  return out;
}

function extractCodeFence(text: string): string | undefined {
  const m = text.match(/```(?:ts|tsx|typescript|js)?\n([\s\S]*?)```/);
  return m?.[1]?.trim();
}

function synthesisePropsStub(component: string, variants: string, framework: Framework): string {
  const name = component.replace(/[^a-zA-Z0-9]+/g, '');
  const hint = variants.trim() ? ' // derive unions from Variants and props' : '';
  if (framework === 'web-components') {
    return `// <${toKebab(component)}> custom element${hint}\ninterface ${name}Props {\n  // fill from Variants and props\n}`;
  }
  return `type ${name}Props = {\n  // fill from Variants and props${hint}\n};`;
}

function toKebab(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
