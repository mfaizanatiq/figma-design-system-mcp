import { OPEN_MARKERS } from '../format.js';
import {
  extractTokenReferences,
  getSection,
  type ParsedSpec,
} from '../parser/markdown.js';
import type { TokenIndex } from '../parser/tokens.js';

export interface QualityDimension {
  id: string;
  name: string;
  score: number;
  max: number;
  passed: boolean;
  notes: string[];
}

export interface QualityResult {
  score: number;
  dimensions: QualityDimension[];
}

/**
 * Optional quality score (0–100) for validate_spec when quality=true.
 * Checklist ids are documented in docs/spec-quality-checklist.md.
 */
export function scoreSpecQuality(spec: ParsedSpec, tokens?: TokenIndex): QualityResult {
  const dimensions: QualityDimension[] = [
    scoreAnatomy(spec),
    scoreProps(spec),
    scoreVariantStateMatrix(spec),
    scoreTokens(spec, tokens),
    scoreKeyboardAria(spec),
    scoreContentRules(spec),
    scoreEdgeCases(spec),
    scoreCodeMapping(spec),
    scoreAcceptance(spec),
    scoreOpenTodos(spec),
  ];

  const earned = dimensions.reduce((s, d) => s + d.score, 0);
  const max = dimensions.reduce((s, d) => s + d.max, 0);
  const score = max === 0 ? 0 : Math.round((earned / max) * 100);
  return { score, dimensions };
}

function dim(
  id: string,
  name: string,
  score: number,
  max: number,
  notes: string[],
): QualityDimension {
  return { id, name, score, max, passed: score >= max * 0.7, notes };
}

function scoreAnatomy(spec: ParsedSpec): QualityDimension {
  const section = getSection(spec, 'Anatomy');
  const notes: string[] = [];
  if (!section) return dim('Q-ANAT-1', 'Anatomy', 0, 10, ['Missing Anatomy section']);
  const items = section.content.match(/^\d+\.\s+\*\*/gm) || [];
  let score = 0;
  if (items.length >= 2) score += 6;
  else notes.push('Fewer than two numbered anatomy parts');
  if (/root/i.test(section.content)) score += 2;
  else notes.push('No Root part called out');
  if (section.content.length > 80) score += 2;
  else notes.push('Anatomy section is thin');
  return dim('Q-ANAT-1', 'Anatomy', Math.min(score, 10), 10, notes);
}

function scoreProps(spec: ParsedSpec): QualityDimension {
  const section = getSection(spec, 'Variants and props');
  const notes: string[] = [];
  if (!section) return dim('Q-PROP-1', 'Props', 0, 10, ['Missing Variants and props']);
  const rows = section.content.split('\n').filter((l) => /^\|/.test(l) && !/Prop|---/.test(l));
  let score = 0;
  if (rows.length >= 3) score += 6;
  else notes.push('Props table has fewer than three rows');
  if (/Default/i.test(section.content)) score += 2;
  else notes.push('No Default column');
  if (/Values/i.test(section.content)) score += 2;
  else notes.push('No Values column');
  return dim('Q-PROP-1', 'Props', Math.min(score, 10), 10, notes);
}

function scoreVariantStateMatrix(spec: ParsedSpec): QualityDimension {
  const variants = getSection(spec, 'Variants and props');
  const states = getSection(spec, 'States');
  const notes: string[] = [];
  let score = 0;
  if (!variants || !states) {
    return dim('Q-MATRIX-1', 'Variant × state matrix', 0, 10, ['Missing Variants or States']);
  }
  const expected = ['default', 'hover', 'focus', 'disabled'];
  const present = expected.filter((s) => states.content.toLowerCase().includes(s));
  score += Math.round((present.length / expected.length) * 6);
  if (present.length < expected.length) {
    notes.push(`States missing: ${expected.filter((s) => !present.includes(s)).join(', ')}`);
  }
  if (/not (used|applicable)|n\/a|orthogonal/i.test(states.content)) score += 2;
  if (/×|x |\ball\b.*\bcombination/i.test(variants.content) || /Axes:/i.test(variants.content)) {
    score += 2;
  } else {
    notes.push('No explicit axes / combination coverage statement');
  }
  return dim('Q-MATRIX-1', 'Variant × state matrix', Math.min(score, 10), 10, notes);
}

function scoreTokens(spec: ParsedSpec, tokens?: TokenIndex): QualityDimension {
  const section = getSection(spec, 'Token bindings');
  const notes: string[] = [];
  if (!section) return dim('Q-TOK-1', 'Tokens by role', 0, 10, ['Missing Token bindings']);
  let score = 0;
  const refs = extractTokenReferences(spec.raw);
  if (refs.length >= 5) score += 4;
  else notes.push('Fewer than five token references');
  if (/role/i.test(section.content)) score += 2;
  else notes.push('No Role column');
  const hexInBindings = /#[0-9a-fA-F]{3,8}/.test(section.content);
  if (!hexInBindings) score += 2;
  else notes.push('Raw hex in Token bindings');
  if (tokens) {
    const missing = refs.filter((p) => !tokens.byPath.has(p));
    if (missing.length === 0) score += 2;
    else notes.push(`Unknown tokens: ${missing.slice(0, 5).join(', ')}`);
  } else {
    score += 1;
    notes.push('Token index not provided; existence check skipped');
  }
  return dim('Q-TOK-1', 'Tokens by role', Math.min(score, 10), 10, notes);
}

function scoreKeyboardAria(spec: ParsedSpec): QualityDimension {
  const section = getSection(spec, 'Accessibility');
  const notes: string[] = [];
  if (!section) return dim('Q-A11Y-1', 'Keyboard and ARIA', 0, 10, ['Missing Accessibility']);
  let score = 0;
  const text = section.content.toLowerCase();
  if (/keyboard|space|enter|tab|escape/.test(text)) score += 3;
  else notes.push('No keyboard guidance');
  if (/aria-|role:|accessible name|labelledby|label/.test(text)) score += 4;
  else notes.push('No ARIA / accessible name guidance');
  if (/focus/.test(text)) score += 2;
  else notes.push('No focus guidance');
  if (/wcag|contrast/.test(text)) score += 1;
  return dim('Q-A11Y-1', 'Keyboard and ARIA', Math.min(score, 10), 10, notes);
}

function scoreContentRules(spec: ParsedSpec): QualityDimension {
  const section = getSection(spec, 'Content rules');
  const notes: string[] = [];
  if (!section) return dim('Q-CNT-1', 'Content rules', 0, 10, ['Missing Content rules']);
  let score = 0;
  const bullets = section.content.match(/^[-*]/gm) || [];
  if (bullets.length >= 3) score += 6;
  else notes.push('Fewer than three content bullets');
  if (/locali[sz]ation|externali[sz]ed/.test(section.content)) score += 2;
  else notes.push('No localisation note');
  if (section.content.length > 100) score += 2;
  return dim('Q-CNT-1', 'Content rules', Math.min(score, 10), 10, notes);
}

function scoreEdgeCases(spec: ParsedSpec): QualityDimension {
  const notes: string[] = [];
  const blob = spec.raw.toLowerCase();
  let score = 0;
  const checks: Array<[RegExp, string]> = [
    [/empty|no content|missing/i, 'empty'],
    [/long (text|label)|truncat|ellipsis|wrap/i, 'long text'],
    [/error|invalid|validation/i, 'error'],
    [/loading|busy|async|progress/i, 'loading'],
    [/rtl|locali[sz]ation|externali[sz]ed|locale/i, 'RTL/localisation'],
  ];
  for (const [re, label] of checks) {
    if (re.test(blob)) score += 2;
    else notes.push(`No guidance for ${label}`);
  }
  return dim('Q-EDGE-1', 'Edge cases', Math.min(score, 10), 10, notes);
}

function scoreCodeMapping(spec: ParsedSpec): QualityDimension {
  const section = getSection(spec, 'Code mapping');
  const notes: string[] = [];
  if (!section) return dim('Q-CODE-1', 'Code mapping', 0, 10, ['Missing Code mapping']);
  let score = 0;
  if (/```/.test(section.content)) score += 5;
  else notes.push('No fenced type block');
  if (/Props/.test(section.content)) score += 3;
  else notes.push('No Props type');
  if (/disabled|map/i.test(section.content)) score += 2;
  return dim('Q-CODE-1', 'Code mapping', Math.min(score, 10), 10, notes);
}

function scoreAcceptance(spec: ParsedSpec): QualityDimension {
  const section = getSection(spec, 'Acceptance criteria');
  const notes: string[] = [];
  if (!section) return dim('Q-AC-1', 'Acceptance criteria', 0, 10, ['Missing Acceptance criteria']);
  const items = section.content.match(/^- \[[ x]\]/gim) || [];
  let score = 0;
  if (items.length >= 4) score += 8;
  else if (items.length >= 2) score += 5;
  else notes.push('Fewer than four checklist items');
  if (/token|accessib|keyboard|hex/i.test(section.content)) score += 2;
  return dim('Q-AC-1', 'Acceptance criteria', Math.min(score, 10), 10, notes);
}

function scoreOpenTodos(spec: ParsedSpec): QualityDimension {
  const notes: string[] = [];
  const lower = spec.raw.toLowerCase();
  let count = 0;
  for (const marker of OPEN_MARKERS) {
    const re = new RegExp(marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    const matches = lower.match(re);
    if (matches) count += matches.length;
  }
  // Inverse: 0 todos = full marks
  let score = 10;
  if (count > 0) {
    score = Math.max(0, 10 - count * 2);
    notes.push(`${count} open marker(s) (TODO/TBD/…)`);
  }
  return dim('Q-TODO-1', 'Open TODO count', score, 10, notes);
}
