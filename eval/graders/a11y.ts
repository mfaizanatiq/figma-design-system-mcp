import ts from 'typescript';
import {
  getJsxAttributes,
  getStringLiteralPropValue,
  parseTsx,
  sourceTextOf,
  walkJsx,
} from './ast.js';
import type { GraderResult, GroundTruth } from './types.js';

/**
 * Static a11y rules derived from specs' Accessibility sections.
 * Mapping table: docs/benchmark.md § Accessibility rule mapping
 *
 * | Spec rule | Machine check id |
 * | --- | --- |
 * | TextField label / aria | A11Y-INPUT-NAME |
 * | Button icon-only aria-label | A11Y-ICON-BUTTON |
 * | Button accessible name | A11Y-BUTTON-NAME |
 * | Dialog aria-labelledby / title | A11Y-DIALOG-TITLE |
 * | Dialog dismiss / cancel path | A11Y-DIALOG-DISMISS |
 * | Checkbox label | A11Y-CHECKBOX-LABEL |
 * | No positive tabIndex | A11Y-TABINDEX |
 * | No click on non-interactive without role | A11Y-CLICK-ROLE |
 *
 * Accepted labelling patterns: component `label`/`title` props, `aria-label`,
 * `aria-labelledby`, wrapping `<label>`, and `<label htmlFor>` associations.
 */
export function gradeA11y(source: string, truth: GroundTruth): GraderResult {
  const findings: GraderResult['findings'] = [];
  const sf = parseTsx(source);
  const required = new Set(truth.expected.a11y || []);

  let hasDialogTitle = false;
  let hasDialogDismiss = false;
  let hasCheckboxLabel = false;
  let hasInputName = false;
  let hasButtonName = true;

  const labelHtmlForTargets = collectLabelHtmlForTargets(sf);

  walkJsx(sf, (el, tag) => {
    const attrs = getJsxAttributes(el);

    const tab = attrs.get('tabIndex') || attrs.get('tabindex');
    if (tab && 'initializer' in tab) {
      const v = getStringLiteralPropValue(tab);
      if (v && Number(v) > 0) {
        findings.push({
          ruleId: 'A11Y-TABINDEX',
          message: `Positive tabIndex={${v}} is not allowed.`,
          severity: 'error',
        });
      }
    }

    if (tag === 'TextField') {
      if (attrs.has('label') || attrs.has('aria-label') || attrs.has('aria-labelledby')) {
        hasInputName = true;
      } else {
        const idAttr = attrs.get('id');
        const id = idAttr && ts.isJsxAttribute(idAttr) ? getStringLiteralPropValue(idAttr) : undefined;
        if ((id && labelHtmlForTargets.has(id)) || isInsideLabel(el)) {
          hasInputName = true;
        } else {
          findings.push({
            ruleId: 'A11Y-INPUT-NAME',
            message: '<TextField> needs label, aria-label, aria-labelledby, wrapping <label>, or <label htmlFor>.',
            severity: 'error',
          });
        }
      }
    }

    if (tag === 'Checkbox') {
      if (attrs.has('label') || attrs.has('aria-label') || attrs.has('aria-labelledby')) {
        hasCheckboxLabel = true;
      } else {
        const idAttr = attrs.get('id');
        const id = idAttr && ts.isJsxAttribute(idAttr) ? getStringLiteralPropValue(idAttr) : undefined;
        if ((id && labelHtmlForTargets.has(id)) || isInsideLabel(el)) {
          hasCheckboxLabel = true;
        } else {
          findings.push({
            ruleId: 'A11Y-CHECKBOX-LABEL',
            message:
              '<Checkbox> needs label, aria-label, aria-labelledby, wrapping <label>, or <label htmlFor>.',
            severity: 'error',
          });
        }
      }
    }

    if (tag === 'Button') {
      const hasChildren = el.kind === ts.SyntaxKind.JsxSelfClosingElement ? false : true;
      const aria = attrs.get('aria-label');
      const text = sourceTextOf(el, sf);
      const iconOnly =
        !hasChildren ||
        (ts.isJsxOpeningElement(el) &&
          el.parent &&
          ts.isJsxElement(el.parent) &&
          el.parent.children.every(
            (c) =>
              ts.isJsxText(c) ? c.getText(sf).trim() === '' : ts.isJsxSelfClosingElement(c) || ts.isJsxExpression(c),
          ) &&
          !el.parent.children.some((c) => ts.isJsxText(c) && c.getText(sf).trim().length > 0));

      if (ts.isJsxSelfClosingElement(el) && !aria) {
        findings.push({
          ruleId: 'A11Y-ICON-BUTTON',
          message: 'Icon-only <Button> needs aria-label.',
          severity: 'error',
        });
        hasButtonName = false;
      } else if (!aria && ts.isJsxOpeningElement(el) && ts.isJsxElement(el.parent)) {
        const textContent = el.parent.children
          .filter(ts.isJsxText)
          .map((t) => t.getText(sf).trim())
          .join('');
        if (!textContent && !attrs.has('aria-labelledby')) {
          const hasExprText = el.parent.children.some(
            (c) => ts.isJsxExpression(c) || (ts.isJsxElement(c) && false),
          );
          if (!hasExprText) {
            findings.push({
              ruleId: 'A11Y-BUTTON-NAME',
              message: '<Button> needs visible text or aria-label.',
              severity: 'error',
            });
            hasButtonName = false;
          }
        }
      }
      void text;
      void iconOnly;
    }

    if (tag === 'Dialog') {
      // Accessible name via documented `title` prop (or aria-label / aria-labelledby)
      if (attrs.has('title') || attrs.has('aria-label') || attrs.has('aria-labelledby')) {
        hasDialogTitle = true;
      } else {
        findings.push({
          ruleId: 'A11Y-DIALOG-TITLE',
          message: '<Dialog> requires title (or aria-label / aria-labelledby) for accessible name.',
          severity: 'error',
        });
      }
      if (attrs.has('secondaryAction') || attrs.has('dismissible') || attrs.has('onOpenChange')) {
        hasDialogDismiss = true;
      }
      if (attrs.has('secondaryAction')) hasDialogDismiss = true;
    }

    // click on non-interactive
    if (attrs.has('onClick') && ['div', 'span', 'p', 'section'].includes(tag)) {
      if (!attrs.has('role')) {
        findings.push({
          ruleId: 'A11Y-CLICK-ROLE',
          message: `<${tag}> has onClick without a role.`,
          severity: 'error',
        });
      }
    }
  });

  // Presence of cancel Button inside file when dialog expected
  if (required.has('dialog-dismiss-or-cancel') || source.includes('Dialog')) {
    if (/secondaryAction|aria-label=["']Close["']|Cancel|dismissible/i.test(source)) {
      hasDialogDismiss = true;
    }
    if (
      !hasDialogDismiss &&
      (required.has('dialog-dismiss-or-cancel') || truth.expected.components.includes('Dialog'))
    ) {
      findings.push({
        ruleId: 'A11Y-DIALOG-DISMISS',
        message:
          'Dialog should expose a labelled close/cancel path (secondaryAction, dismiss control, or Cancel).',
        severity: 'error',
      });
    }
  }

  if (required.has('dialog-labelled') && !hasDialogTitle && !findings.some((f) => f.ruleId === 'A11Y-DIALOG-TITLE')) {
    findings.push({
      ruleId: 'A11Y-DIALOG-TITLE',
      message: 'Dialog accessible title missing.',
      severity: 'error',
    });
  }
  if (required.has('checkbox-label') && !hasCheckboxLabel && truth.expected.components.includes('Checkbox')) {
    if (!findings.some((f) => f.ruleId === 'A11Y-CHECKBOX-LABEL')) {
      findings.push({
        ruleId: 'A11Y-CHECKBOX-LABEL',
        message: 'Checkbox label required by task.',
        severity: 'error',
      });
    }
  }
  if (required.has('input-accessible-name') && !hasInputName && truth.expected.components.includes('TextField')) {
    if (!findings.some((f) => f.ruleId === 'A11Y-INPUT-NAME')) {
      findings.push({
        ruleId: 'A11Y-INPUT-NAME',
        message: 'Text field accessible name required by task.',
        severity: 'error',
      });
    }
  }
  void hasButtonName;

  const errors = findings.filter((f) => f.severity === 'error').length;
  const score = errors === 0 ? 1 : Math.max(0, 1 - errors * 0.2);
  return { name: 'a11y', score, passed: errors === 0, findings };
}

function collectLabelHtmlForTargets(sf: ts.SourceFile): Set<string> {
  const targets = new Set<string>();
  walkJsx(sf, (el, tag) => {
    if (tag !== 'label') return;
    const attrs = getJsxAttributes(el);
    const htmlFor = attrs.get('htmlFor') || attrs.get('for');
    if (!htmlFor || !ts.isJsxAttribute(htmlFor)) return;
    const lit = getStringLiteralPropValue(htmlFor);
    if (lit) targets.add(lit);
  });
  return targets;
}

function isInsideLabel(el: ts.JsxOpeningElement | ts.JsxSelfClosingElement): boolean {
  let node: ts.Node | undefined = el.parent;
  while (node) {
    if (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node)) {
      const opening = ts.isJsxElement(node) ? node.openingElement : node;
      const tag = opening.tagName.getText();
      if (tag === 'label') return true;
    }
    node = node.parent;
  }
  return false;
}
