import { REQUIRED_SECTIONS, type SpecFrontMatter } from '../format.js';
import { serializeFrontMatter } from '../parser/front-matter.js';
import { toSpecId } from '../parser/markdown.js';

export interface ScaffoldOptions {
  name: string;
  category?: string;
  summary?: string;
  library?: string;
  status?: SpecFrontMatter['status'];
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

const SECTION_HINTS: Record<string, string> = {
  Purpose: '_What job does this component do, and where is it used?_',
  Anatomy: '_List parts in visual order (e.g. root, icon, label)._',
  'Variants and props':
    '_Enumerate every public axis with exact values, defaults, and supported combinations._',
  States: '_Document default, hover, focus, pressed, disabled, and error (as applicable)._',
  'Token bindings':
    '_Table of property → token path → resolved role. Prefer semantic tokens over raw values._',
  'Content rules':
    '_Label length, truncation, localisation, empty states, and forbidden content._',
  Accessibility:
    '_Accessible name, role, keyboard behaviour, focus order, contrast, and announcements._',
  'Code mapping':
    '_Suggested props API, slots, and how design axes map to code (framework-agnostic)._',
  'Acceptance criteria':
    '_Checklist for visual, behavioural, and accessibility acceptance before shipping._',
};

export function scaffoldSpec(options: ScaffoldOptions): { id: string; markdown: string } {
  const name = options.name.trim();
  if (!name) throw new Error('Component name is required.');
  const id = toSpecId(name);

  const fm: SpecFrontMatter = {
    library: options.library || 'Example Design System',
    component: name,
    componentVersion: '0.1',
    specRevision: 1,
    updated: today(),
    status: options.status || 'draft',
    category: options.category || 'uncategorised',
    summary: options.summary || `${name} component specification (draft).`,
    figmaFile: 'FILE_KEY',
    figmaNode: '1:2',
    variants: 0,
    sourceOfTruth: 'figma',
  };

  const sections = REQUIRED_SECTIONS.map((title) => {
    const hint = SECTION_HINTS[title] || '';
    return `## ${title}\n\n${hint}\n\n<!-- TODO: fill in from design source -->`;
  }).join('\n\n');

  const markdown = `${serializeFrontMatter(fm)}\n\n# ${name}\n\n${sections}\n`;
  return { id, markdown };
}
