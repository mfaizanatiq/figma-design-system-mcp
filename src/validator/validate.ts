import { FRONT_MATTER_FIELDS, OPEN_MARKERS, REQUIRED_SECTIONS } from '../format.js';
import {
  extractTokenReferences,
  getSection,
  listMissingRequiredSections,
  type ParsedSpec,
} from '../parser/markdown.js';
import type { TokenIndex } from '../parser/tokens.js';
import { summarise, type ValidationIssue, type ValidationResult } from './rules.js';
import { scoreSpecQuality, type QualityResult } from './quality.js';

const EXPECTED_STATES = ['default', 'hover', 'focus', 'disabled'];

export type ValidateSpecResult = ValidationResult & { quality?: QualityResult };

export function validateSpec(
  spec: ParsedSpec,
  tokens?: TokenIndex,
  options?: { quality?: boolean },
): ValidateSpecResult {
  const issues: ValidationIssue[] = [];

  // FM1: required front matter fields
  for (const field of FRONT_MATTER_FIELDS) {
    const value = spec.frontMatter[field];
    if (value === undefined || value === '' || (typeof value === 'number' && Number.isNaN(value))) {
      issues.push({
        ruleId: 'FM1',
        severity: 'error',
        message: `Front matter is missing required field "${field}".`,
        path: field,
      });
    }
  }

  // FM2: status enum already enforced by parser; double-check
  if (!['draft', 'review', 'published'].includes(spec.frontMatter.status)) {
    issues.push({
      ruleId: 'FM2',
      severity: 'error',
      message: 'Front matter status must be draft, review, or published.',
      path: 'status',
    });
  }

  // SEC1: required sections present
  const missing = listMissingRequiredSections(spec);
  for (const title of missing) {
    issues.push({
      ruleId: 'SEC1',
      severity: 'error',
      message: `Required section "## ${title}" is missing.`,
      path: title,
    });
  }

  // SEC2: section order
  const requiredLower = REQUIRED_SECTIONS.map((s) => s.toLowerCase());
  const presentRequired = spec.sections
    .map((s) => s.title.toLowerCase())
    .filter((t) => requiredLower.includes(t));
  const expectedOrder = requiredLower.filter((t) => presentRequired.includes(t));
  if (presentRequired.join('|') !== expectedOrder.join('|')) {
    // Compare against canonical order among those present
    let lastIdx = -1;
    for (const title of presentRequired) {
      const idx = requiredLower.indexOf(title);
      if (idx < lastIdx) {
        issues.push({
          ruleId: 'SEC2',
          severity: 'warning',
          message: 'Required sections are out of the canonical order.',
        });
        break;
      }
      lastIdx = idx;
    }
  }

  // H1 present
  if (!spec.h1) {
    issues.push({
      ruleId: 'SEC3',
      severity: 'warning',
      message: 'Spec should include a single H1 title.',
    });
  }

  // TOK1: referenced tokens exist
  if (tokens) {
    const refs = extractTokenReferences(spec.raw);
    for (const path of refs) {
      if (!tokens.byPath.has(path)) {
        issues.push({
          ruleId: 'TOK1',
          severity: 'error',
          message: `Referenced token \`${path}\` was not found in the token set.`,
          path,
        });
      }
    }
  }

  // ST1: states coverage
  const statesSection = getSection(spec, 'States');
  if (statesSection) {
    const text = statesSection.content.toLowerCase();
    for (const state of EXPECTED_STATES) {
      if (!text.includes(state)) {
        issues.push({
          ruleId: 'ST1',
          severity: 'warning',
          message: `States section does not mention "${state}".`,
          path: 'States',
        });
      }
    }
  }

  // A11Y1: accessibility section must have substance
  const a11y = getSection(spec, 'Accessibility');
  if (a11y && a11y.content.trim().length < 40) {
    issues.push({
      ruleId: 'A11Y1',
      severity: 'error',
      message: 'Accessibility section is present but too thin to be useful.',
      path: 'Accessibility',
    });
  }

  // CNT1: content rules substance
  const content = getSection(spec, 'Content rules');
  if (content && content.content.trim().length < 20) {
    issues.push({
      ruleId: 'CNT1',
      severity: 'error',
      message: 'Content rules section is present but empty of guidance.',
      path: 'Content rules',
    });
  }

  // DRFT1: open markers in published specs
  const lower = spec.raw.toLowerCase();
  for (const marker of OPEN_MARKERS) {
    if (lower.includes(marker.toLowerCase())) {
      const severity = spec.frontMatter.status === 'published' ? 'error' : 'info';
      issues.push({
        ruleId: 'DRFT1',
        severity,
        message: `Open marker "${marker}" found. Published specs must not contain unfinished markers.`,
      });
    }
  }

  // VAR1: variants front matter vs contract
  const contract = getSection(spec, 'Variants and props');
  if (spec.frontMatter.variants !== undefined && contract) {
    if (!/\d/.test(contract.content) && Number(spec.frontMatter.variants) > 0) {
      issues.push({
        ruleId: 'VAR1',
        severity: 'info',
        message: 'Front matter declares variants but the Variants and props section has no counts.',
        path: 'Variants and props',
      });
    }
  }

  const result: ValidateSpecResult = summarise(issues);
  if (options?.quality) {
    result.quality = scoreSpecQuality(spec, tokens);
  }
  return result;
}

export { scoreSpecQuality } from './quality.js';
export type { QualityResult, QualityDimension } from './quality.js';
