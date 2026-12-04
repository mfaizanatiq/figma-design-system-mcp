import type { SpecFrontMatter, SpecStatus } from '../format.js';

const STATUS_VALUES = new Set<SpecStatus>(['draft', 'review', 'published']);

export interface ParsedDocument {
  frontMatter: SpecFrontMatter;
  body: string;
  raw: string;
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function coerce(value: string): string | number {
  const raw = unquote(value);
  if (/^-?\d+(\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

/** Parse YAML-like front matter (simple key: value lines, no nested objects). */
export function parseFrontMatter(raw: string): ParsedDocument {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) {
    throw new Error('Spec must begin with YAML front matter delimited by ---.');
  }

  const yaml = match[1];
  const body = match[2].replace(/^\r?\n/, '');
  const data: Record<string, string | number> = {};

  for (const line of yaml.split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const idx = line.indexOf(':');
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    data[key] = coerce(value);
  }

  const statusRaw = String(data.status ?? 'draft');
  if (!STATUS_VALUES.has(statusRaw as SpecStatus)) {
    throw new Error(`Invalid status "${statusRaw}". Expected draft | review | published.`);
  }

  const frontMatter: SpecFrontMatter = {
    library: String(data.library ?? ''),
    component: String(data.component ?? ''),
    componentVersion: String(data.componentVersion ?? '0.0'),
    specRevision: Number(data.specRevision ?? 0),
    updated: String(data.updated ?? ''),
    status: statusRaw as SpecStatus,
    category: String(data.category ?? ''),
    summary: String(data.summary ?? ''),
    ...data,
  };

  return { frontMatter, body, raw };
}

export function serializeFrontMatter(fm: SpecFrontMatter): string {
  const keys = [
    'library',
    'component',
    'componentVersion',
    'specRevision',
    'updated',
    'status',
    'category',
    'summary',
    'figmaFile',
    'figmaNode',
    'variants',
    'sourceOfTruth',
  ];
  const seen = new Set<string>();
  const lines: string[] = ['---'];
  for (const key of keys) {
    const value = fm[key];
    if (value === undefined || value === '') continue;
    seen.add(key);
    lines.push(`${key}: ${formatYamlValue(value)}`);
  }
  for (const [key, value] of Object.entries(fm)) {
    if (seen.has(key) || value === undefined || value === '') continue;
    lines.push(`${key}: ${formatYamlValue(value)}`);
  }
  lines.push('---');
  return lines.join('\n');
}

function formatYamlValue(value: string | number): string {
  if (typeof value === 'number') return String(value);
  if (/[:#\n"']/.test(value) || value.includes(' ')) return JSON.stringify(value);
  return value;
}
