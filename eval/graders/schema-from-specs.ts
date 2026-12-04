import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { ComponentSchema, SchemaMap } from './types.js';

const CODE_PROP_RE =
  /^\s*([A-Za-z0-9_-]+|"[^"]+"|'[^']+')\??:\s*(.+?);?\s*$/;

/**
 * Derive a grader schema from bundled specs' Code mapping blocks + Variants tables.
 * Stub componentSchema must stay aligned with this (see stub-sync test).
 */
export function deriveSchemaFromSpecs(specsDir: string): SchemaMap {
  const map: SchemaMap = {};
  for (const file of readdirSync(specsDir).filter((f) => f.endsWith('.md'))) {
    const raw = readFileSync(join(specsDir, file), 'utf8');
    const name = componentNameFromSpec(raw, file);
    const fromCode = parseCodeMappingProps(raw);
    const fromTable = parseVariantsTable(raw);
    const props: ComponentSchema['props'] = { ...fromTable, ...fromCode };
    map[name] = { props };
  }
  return map;
}

function componentNameFromSpec(raw: string, file: string): string {
  const fm = raw.match(/^component:\s*(.+)$/m);
  if (fm) {
    const display = fm[1].trim().replace(/^["']|["']$/g, '');
    return display
      .split(/\s+/)
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join('')
      .replace(/Field$/, 'Field') // TextField
      .replace(/^Textfield$/i, 'TextField');
  }
  const stem = file.replace(/\.md$/, '');
  if (stem === 'text-field') return 'TextField';
  return stem.charAt(0).toUpperCase() + stem.slice(1);
}

function parseCodeMappingProps(raw: string): ComponentSchema['props'] {
  const props: ComponentSchema['props'] = {};
  const block = raw.match(/```(?:ts|tsx|typescript)?\s*\n([\s\S]*?)```/);
  if (!block) return props;
  const body = block[1];
  const typeBody = body.match(/type\s+\w+Props\s*=\s*\{([\s\S]*?)\};?/);
  if (!typeBody) return props;
  for (const line of typeBody[1].split('\n')) {
    const m = line.match(CODE_PROP_RE);
    if (!m) continue;
    let name = m[1].replace(/^["']|["']$/g, '');
    const typeExpr = m[2].trim().replace(/;$/, '');
    const required = !line.includes('?:');
    const union = [...typeExpr.matchAll(/'([^']+)'/g)].map((x) => x[1]);
    if (union.length > 0) {
      props[name] = { values: union, required: name === 'children' || required && !typeExpr.includes('?') };
      // Fix required: look at ?:
      const optional = /^\s*[A-Za-z0-9_"'-]+\?:/.test(line);
      props[name].required = !optional && (name === 'children' || name === 'label' || name === 'title' || name === 'open' || name === 'primaryAction');
    } else if (/boolean/.test(typeExpr)) {
      const optional = /^\s*[A-Za-z0-9_"'-]+\?:/.test(line);
      props[name] = { type: 'boolean', required: !optional };
    } else if (/React\.ReactNode|ReactNode/.test(typeExpr)) {
      const optional = /^\s*[A-Za-z0-9_"'-]+\?:/.test(line);
      props[name] = { type: 'node', required: !optional };
    } else if (/string/.test(typeExpr)) {
      const optional = /^\s*[A-Za-z0-9_"'-]+\?:/.test(line);
      props[name] = { type: 'string', required: !optional };
    } else if (/\(\)/.test(typeExpr) || /=>/.test(typeExpr)) {
      props[name] = { type: 'function' };
    } else {
      const optional = /^\s*[A-Za-z0-9_"'-]+\?:/.test(line);
      props[name] = { type: 'unknown', required: !optional };
    }
  }
  return props;
}

function parseVariantsTable(raw: string): ComponentSchema['props'] {
  const props: ComponentSchema['props'] = {};
  const section = raw.split(/##\s+Variants and props/i)[1]?.split(/^##\s+/m)[0] || '';
  for (const line of section.split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.split('|').map((c) => c.trim()).filter(Boolean);
    if (cells.length < 2) continue;
    if (/^prop$/i.test(cells[0]) || /^---/.test(cells[0])) continue;
    const name = cells[0];
    // Design-time "state" axis maps to CSS/runtime, not a code prop (see Button code mapping).
    if (/^(state)$/i.test(name)) continue;
    const valuesCell = cells[1] || '';
    if (/slot|string|boolean|null/i.test(valuesCell) && !valuesCell.includes(',')) {
      continue;
    }
    const values = valuesCell
      .split(',')
      .map((v) => v.trim())
      .filter((v) => v && !/^null$/i.test(v) && !/slot/i.test(v) && !/^string$/i.test(v) && !/^boolean$/i.test(v));
    if (values.length >= 2) {
      props[name] = { values };
    }
  }
  return props;
}

/** Spec-facing names that agents must not invent beyond the stub. */
export const KNOWN_COMPONENTS = ['Button', 'Card', 'Checkbox', 'Dialog', 'TextField'] as const;
