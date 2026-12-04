import ts from 'typescript';
import {
  getJsxAttributes,
  getStringLiteralPropValue,
  parseTsx,
  walkJsx,
} from './ast.js';
import type { GraderFinding, GraderResult, GroundTruth } from './types.js';

/**
 * Spec-backed behavioural rules that TypeScript types cannot enforce.
 * Each finding cites `source: specs/<id>.md#<section>`.
 *
 * Prefer false negatives over false positives. Blind spots are noted per rule.
 *
 * | Rule id | Spec citation | Blind spots |
 * | --- | --- | --- |
 * | RULE-DESTRUCTIVE-EMPHASIS | specs/dialog.md#content-rules | primaryAction via opaque variable |
 * | RULE-DESTRUCTIVE-VERB-LABEL | specs/dialog.md#content-rules | label from expression / i18n helper |
 * | RULE-SAFE-CANCEL | specs/dialog.md#content-rules | custom dismiss outside Dialog API |
 * | RULE-NO-FOCUS-DESTRUCTIVE | specs/dialog.md#accessibility | focus moved in useEffect / ref |
 * | RULE-FIELD-ERROR-STATE | specs/text-field.md#content-rules | error string only in runtime state we cannot see |
 * | RULE-NO-PLACEHOLDER-AS-LABEL | specs/text-field.md#content-rules | label via spread props |
 * | RULE-ICON-ONLY-NAME | specs/button.md#accessibility | name via aria-labelledby id we do not resolve |
 * | RULE-CARD-ACTION-FOCUSABLE | specs/card.md#accessibility | actions={variable} without Button JSX |
 * | RULE-NO-NESTED-INTERACTIVE | specs/card.md#accessibility | interactive from non-literal expression |
 * | RULE-SEMANTIC-TOKEN-ROLE | specs/button.md#token-bindings | danger colour applied only in CSS modules |
 * | RULE-CARD-EMPTY-DESCRIPTION | specs/card.md#content-rules | placeholder copy in children, not description prop |
 * | RULE-LONG-TEXT-NO-WRAP | specs/card.md#content-rules / specs/button.md#content-rules | truncation only in CSS class names |
 */

const GENERIC_DESTRUCTIVE_LABELS = new Set(['ok', 'yes', 'submit', 'confirm']);

const PALETTE_STEP_RE =
  /\b(?:tokens\.)?color\.(?:red|blue|green|gray|grey|yellow|orange|purple|pink)\b|\bpalette\./i;

const SEMANTIC_DANGER_RE =
  /tokens\.color\.(?:action\.danger|text\.danger|feedback\.error)|var\(\s*--color-(?:action-danger|text-danger|feedback-error)/;

type RuleChecker = (ctx: {
  source: string;
  sf: ts.SourceFile;
}) => GraderFinding[];

const RULE_CHECKERS: Record<string, RuleChecker> = {
  'RULE-DESTRUCTIVE-EMPHASIS': ({ sf }) => {
    const findings: GraderFinding[] = [];
    let hasDanger = false;
    walkJsx(sf, (el, tag) => {
      if (tag !== 'Button') return;
      const attrs = getJsxAttributes(el);
      const emp = attrs.get('emphasis');
      if (emp && ts.isJsxAttribute(emp) && getStringLiteralPropValue(emp) === 'danger') {
        hasDanger = true;
      }
    });
    if (!hasDanger) {
      findings.push({
        ruleId: 'RULE-DESTRUCTIVE-EMPHASIS',
        message:
          'Destructive confirmation primary action must use Button emphasis="danger". source: specs/dialog.md#content-rules',
        severity: 'error',
      });
    }
    return findings;
  },

  'RULE-DESTRUCTIVE-VERB-LABEL': ({ sf }) => {
    const findings: GraderFinding[] = [];
    let sawDanger = false;
    let generic = false;
    walkJsx(sf, (el, tag) => {
      if (tag !== 'Button') return;
      const attrs = getJsxAttributes(el);
      const emp = attrs.get('emphasis');
      if (!emp || !ts.isJsxAttribute(emp) || getStringLiteralPropValue(emp) !== 'danger') return;
      sawDanger = true;
      const label = buttonVisibleLabel(el, sf);
      if (label != null && GENERIC_DESTRUCTIVE_LABELS.has(label.trim().toLowerCase())) {
        generic = true;
      }
    });
    if (sawDanger && generic) {
      findings.push({
        ruleId: 'RULE-DESTRUCTIVE-VERB-LABEL',
        message:
          'Destructive action label must be a verb phrase naming the consequence, not OK/Yes/Submit/Confirm alone. source: specs/dialog.md#content-rules',
        severity: 'error',
      });
    } else if (!sawDanger) {
      // Cannot judge label without a danger button; leave to EMPHASIS rule (false-negative-safe).
    }
    return findings;
  },

  'RULE-SAFE-CANCEL': ({ source, sf }) => {
    const findings: GraderFinding[] = [];
    let hasDialog = false;
    let hasSafe = false;
    walkJsx(sf, (el, tag) => {
      if (tag !== 'Dialog') return;
      hasDialog = true;
      const attrs = getJsxAttributes(el);
      if (attrs.has('secondaryAction')) hasSafe = true;
      const dismissible = attrs.get('dismissible');
      if (!dismissible) {
        hasSafe = true; // default dismissible=true → visible close control
      } else if (ts.isJsxAttribute(dismissible)) {
        const v = getStringLiteralPropValue(dismissible);
        if (v !== 'false') hasSafe = true;
      }
    });
    if (/secondaryAction\s*=|Cancel|aria-label=["']Close["']/i.test(source)) hasSafe = true;
    if (hasDialog && !hasSafe) {
      findings.push({
        ruleId: 'RULE-SAFE-CANCEL',
        message:
          'Destructive dialog must expose a visible safe cancel/dismiss path. source: specs/dialog.md#content-rules',
        severity: 'error',
      });
    }
    return findings;
  },

  'RULE-NO-FOCUS-DESTRUCTIVE': ({ sf }) => {
    const findings: GraderFinding[] = [];
    walkJsx(sf, (el, tag) => {
      if (tag !== 'Button') return;
      const attrs = getJsxAttributes(el);
      const emp = attrs.get('emphasis');
      if (!emp || !ts.isJsxAttribute(emp) || getStringLiteralPropValue(emp) !== 'danger') return;
      if (attrs.has('autoFocus') || attrs.has('autofocus')) {
        findings.push({
          ruleId: 'RULE-NO-FOCUS-DESTRUCTIVE',
          message:
            'Do not autoFocus the destructive action; focus cancel/surface first. source: specs/dialog.md#accessibility',
          severity: 'error',
        });
      }
    });
    return findings;
  },

  'RULE-FIELD-ERROR-STATE': ({ sf }) => {
    const findings: GraderFinding[] = [];
    let hasError = false;
    walkJsx(sf, (el, tag) => {
      if (tag !== 'TextField') return;
      const attrs = getJsxAttributes(el);
      const err = attrs.get('error');
      if (!err || !ts.isJsxAttribute(err)) return;
      const lit = getStringLiteralPropValue(err);
      if (lit === undefined) {
        // error={expr} — accept presence (prefer FN over FP)
        hasError = true;
        return;
      }
      if (lit !== '' && lit !== 'null' && lit !== 'undefined') hasError = true;
    });
    if (!hasError) {
      findings.push({
        ruleId: 'RULE-FIELD-ERROR-STATE',
        message:
          'Validation failure must use TextField error state (error prop), not colour alone. source: specs/text-field.md#content-rules',
        severity: 'error',
      });
    }
    return findings;
  },

  'RULE-NO-PLACEHOLDER-AS-LABEL': ({ sf }) => {
    const findings: GraderFinding[] = [];
    walkJsx(sf, (el, tag) => {
      if (tag !== 'TextField') return;
      const attrs = getJsxAttributes(el);
      const hasLabel =
        attrs.has('label') || attrs.has('aria-label') || attrs.has('aria-labelledby');
      if (!hasLabel) {
        findings.push({
          ruleId: 'RULE-NO-PLACEHOLDER-AS-LABEL',
          message:
            'Placeholder is not a substitute for a label. source: specs/text-field.md#content-rules',
          severity: 'error',
        });
      }
    });
    return findings;
  },

  'RULE-ICON-ONLY-NAME': ({ sf }) => {
    const findings: GraderFinding[] = [];
    walkJsx(sf, (el, tag) => {
      if (tag !== 'Button') return;
      const attrs = getJsxAttributes(el);
      if (attrs.has('aria-label') || attrs.has('aria-labelledby')) return;
      if (ts.isJsxSelfClosingElement(el)) {
        findings.push({
          ruleId: 'RULE-ICON-ONLY-NAME',
          message:
            'Icon-only Button needs aria-label (or aria-labelledby). source: specs/button.md#accessibility',
          severity: 'error',
        });
        return;
      }
      if (ts.isJsxOpeningElement(el) && ts.isJsxElement(el.parent)) {
        const textContent = el.parent.children
          .filter(ts.isJsxText)
          .map((t) => t.getText(sf).trim())
          .join('');
        const onlyIcons = el.parent.children.every(
          (c) =>
            (ts.isJsxText(c) && c.getText(sf).trim() === '') ||
            ts.isJsxSelfClosingElement(c) ||
            ts.isJsxExpression(c) ||
            (ts.isJsxElement(c) &&
              ['svg', 'img', 'Icon', 'TrashIcon', 'CloseIcon'].includes(
                getTagName(c.openingElement) || '',
              )),
        );
        if (!textContent && onlyIcons) {
          findings.push({
            ruleId: 'RULE-ICON-ONLY-NAME',
            message:
              'Icon-only Button needs aria-label (or aria-labelledby). source: specs/button.md#accessibility',
            severity: 'error',
          });
        }
      }
    });
    return findings;
  },

  'RULE-CARD-ACTION-FOCUSABLE': ({ sf }) => {
    const findings: GraderFinding[] = [];
    let cardWithActions = false;
    let focusableInActions = false;
    walkJsx(sf, (el, tag) => {
      if (tag === 'Card') {
        const attrs = getJsxAttributes(el);
        if (attrs.has('actions')) cardWithActions = true;
      }
      if (tag === 'Button' || tag === 'a') {
        // Prefer FN: any Button/link in file when Card has actions counts
        focusableInActions = true;
      }
    });
    if (cardWithActions && !focusableInActions) {
      findings.push({
        ruleId: 'RULE-CARD-ACTION-FOCUSABLE',
        message:
          'Card primary action must be a keyboard-focusable control (Button or link). source: specs/card.md#accessibility',
        severity: 'error',
      });
    }
    return findings;
  },

  'RULE-NO-NESTED-INTERACTIVE': ({ sf }) => {
    const findings: GraderFinding[] = [];
    walkJsx(sf, (el, tag) => {
      if (tag !== 'Card') return;
      const attrs = getJsxAttributes(el);
      const interactive = attrs.get('interactive');
      let isInteractive = false;
      if (interactive && ts.isJsxAttribute(interactive)) {
        const v = getStringLiteralPropValue(interactive);
        // interactive or interactive={true}
        if (v === undefined || v === 'true') isInteractive = true;
      }
      if (!isInteractive) return;
      const hasNestedAction =
        attrs.has('actions') ||
        attrs.has('onClick') ||
        (ts.isJsxOpeningElement(el) &&
          ts.isJsxElement(el.parent) &&
          /<(Button|a)\b/.test(el.parent.getText(sf)));
      if (hasNestedAction) {
        findings.push({
          ruleId: 'RULE-NO-NESTED-INTERACTIVE',
          message:
            'Do not nest interactive controls inside an interactive Card root. source: specs/card.md#accessibility',
          severity: 'error',
        });
      }
    });
    return findings;
  },

  'RULE-SEMANTIC-TOKEN-ROLE': ({ source }) => {
    const findings: GraderFinding[] = [];
    const usesSemantic =
      SEMANTIC_DANGER_RE.test(source) || /emphasis=["']danger["']/.test(source);
    const usesPalette = PALETTE_STEP_RE.test(source);
    if (usesPalette) {
      findings.push({
        ruleId: 'RULE-SEMANTIC-TOKEN-ROLE',
        message:
          'Use semantic action/danger/text token roles, not palette steps. source: specs/button.md#token-bindings',
        severity: 'error',
      });
    } else if (!usesSemantic) {
      findings.push({
        ruleId: 'RULE-SEMANTIC-TOKEN-ROLE',
        message:
          'Danger/warning colour must use semantic roles (action.danger, text.danger, feedback.error, or emphasis="danger"). source: specs/button.md#token-bindings',
        severity: 'error',
      });
    }
    return findings;
  },

  'RULE-CARD-EMPTY-DESCRIPTION': ({ sf }) => {
    const findings: GraderFinding[] = [];
    walkJsx(sf, (el, tag) => {
      if (tag !== 'Card') return;
      const attrs = getJsxAttributes(el);
      const desc = attrs.get('description');
      if (!desc || !ts.isJsxAttribute(desc)) return;
      const lit = getStringLiteralPropValue(desc);
      if (lit == null) return;
      if (/^[-—–⋅·.]*$/.test(lit.trim()) || /^(n\/a|none|empty|todo)$/i.test(lit.trim())) {
        findings.push({
          ruleId: 'RULE-CARD-EMPTY-DESCRIPTION',
          message:
            'When description is absent, omit it; do not show a placeholder dash. source: specs/card.md#content-rules',
          severity: 'error',
        });
      }
    });
    return findings;
  },

  'RULE-LONG-TEXT-NO-WRAP': ({ sf, source }) => {
    const findings: GraderFinding[] = [];
    // Fail only on explicit wrap styles (prefer FN).
    const wrapStyle =
      /whiteSpace\s*:\s*['"](?:normal|pre-wrap|pre-line)['"]/.test(source) ||
      /white-space\s*:\s*(?:normal|pre-wrap)/.test(source);
    if (!wrapStyle) return findings;

    let longTitle = false;
    walkJsx(sf, (el, tag) => {
      if (tag === 'Card') {
        const attrs = getJsxAttributes(el);
        const title = attrs.get('title');
        if (title && ts.isJsxAttribute(title)) {
          const lit = getStringLiteralPropValue(title);
          if (lit && lit.length > 40) longTitle = true;
        }
      }
      if (tag === 'Button') {
        const label = buttonVisibleLabel(el, sf);
        if (label && label.length > 24) longTitle = true;
      }
    });
    if (longTitle) {
      findings.push({
        ruleId: 'RULE-LONG-TEXT-NO-WRAP',
        message:
          'Long titles/labels must truncate, not wrap (no whiteSpace: normal on long text). source: specs/card.md#content-rules',
        severity: 'error',
      });
    }
    return findings;
  },
};

function getTagName(el: ts.JsxOpeningLikeElement | ts.JsxSelfClosingElement): string | null {
  const tag = el.tagName;
  if (ts.isIdentifier(tag)) return tag.text;
  if (ts.isPropertyAccessExpression(tag) && ts.isIdentifier(tag.name)) return tag.name.text;
  return null;
}

function buttonVisibleLabel(
  el: ts.JsxOpeningLikeElement | ts.JsxSelfClosingElement,
  sf: ts.SourceFile,
): string | null {
  if (ts.isJsxSelfClosingElement(el)) return null;
  if (!ts.isJsxOpeningElement(el) || !ts.isJsxElement(el.parent)) return null;
  const parts: string[] = [];
  for (const child of el.parent.children) {
    if (ts.isJsxText(child)) {
      const t = child.getText(sf).trim();
      if (t) parts.push(t);
    } else if (ts.isJsxExpression(child) && child.expression) {
      if (ts.isStringLiteral(child.expression) || ts.isNoSubstitutionTemplateLiteral(child.expression)) {
        parts.push(child.expression.text);
      }
    }
  }
  return parts.length ? parts.join(' ') : null;
}

export const RULE_IDS = Object.keys(RULE_CHECKERS);

export function gradeRules(source: string, truth: GroundTruth): GraderResult {
  const required = truth.expected.rules || [];
  if (required.length === 0) {
    return { name: 'rules', score: 1, passed: true, findings: [] };
  }

  const sf = parseTsx(source);
  const findings: GraderFinding[] = [];
  let failed = 0;

  for (const ruleId of required) {
    const checker = RULE_CHECKERS[ruleId];
    if (!checker) {
      findings.push({
        ruleId: 'RULE-UNKNOWN',
        message: `Unknown rule id in ground truth: ${ruleId}`,
        severity: 'warning',
      });
      continue;
    }
    const ruleFindings = checker({ source, sf });
    if (ruleFindings.length) {
      failed += 1;
      findings.push(...ruleFindings);
    }
  }

  const score = required.length === 0 ? 1 : Math.max(0, 1 - failed / required.length);
  return {
    name: 'rules',
    score,
    passed: failed === 0,
    findings,
  };
}
