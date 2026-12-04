import { REQUIRED_SECTIONS, type RequiredSection } from '../format.js';
import { parseFrontMatter, type ParsedDocument } from './front-matter.js';

export interface SpecSection {
  title: string;
  content: string;
}

export interface ParsedSpec extends ParsedDocument {
  id: string;
  sections: SpecSection[];
  h1?: string;
}

/** Derive a stable slug id from a component name or filename stem. */
export function toSpecId(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\.md$/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function extractSections(body: string): SpecSection[] {
  const lines = body.split(/\r?\n/);
  const sections: SpecSection[] = [];
  let current: SpecSection | null = null;

  for (const line of lines) {
    const h2 = line.match(/^##\s+(.+)\s*$/);
    if (h2) {
      if (current) sections.push(current);
      current = { title: h2[1].trim(), content: '' };
      continue;
    }
    if (!current) continue;
    current.content += (current.content ? '\n' : '') + line;
  }
  if (current) sections.push(current);

  return sections.map((s) => ({
    title: s.title,
    content: s.content.replace(/^\n+/, '').replace(/\n+$/, ''),
  }));
}

export function extractH1(body: string): string | undefined {
  const match = body.match(/^#\s+(.+)\s*$/m);
  return match?.[1]?.trim();
}

export function parseSpecMarkdown(raw: string, idHint?: string): ParsedSpec {
  const doc = parseFrontMatter(raw);
  const sections = extractSections(doc.body);
  const h1 = extractH1(doc.body);
  const id = toSpecId(idHint || doc.frontMatter.component || 'component');
  return { ...doc, id, sections, h1 };
}

export function getSection(spec: ParsedSpec, title: string): SpecSection | undefined {
  const needle = title.trim().toLowerCase();
  return spec.sections.find((s) => s.title.toLowerCase() === needle);
}

export function listMissingRequiredSections(spec: ParsedSpec): RequiredSection[] {
  const present = new Set(spec.sections.map((s) => s.title.toLowerCase()));
  return REQUIRED_SECTIONS.filter((title) => !present.has(title.toLowerCase()));
}

/** Collect backtick-quoted token paths that look like design tokens. */
export function extractTokenReferences(markdown: string): string[] {
  const refs = new Set<string>();
  const re = /`([a-z][a-z0-9]*(?:\.[a-z0-9-]+)+)`/gi;
  let match: RegExpExecArray | null;
  while ((match = re.exec(markdown)) !== null) {
    const path = match[1];
    if (
      path.startsWith('color.') ||
      path.startsWith('space.') ||
      path.startsWith('radius.') ||
      path.startsWith('font.') ||
      path.startsWith('size.') ||
      path.startsWith('shadow.') ||
      path.startsWith('motion.') ||
      path.startsWith('opacity.') ||
      path.startsWith('border.')
    ) {
      refs.add(path);
    }
  }
  return [...refs].sort();
}
