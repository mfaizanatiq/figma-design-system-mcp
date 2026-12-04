import ts from 'typescript';
import { getJsxAttributes, getStringLiteralPropValue, parseTsx, walkJsx } from './ast.js';
import type { GraderResult, GroundTruth, SchemaMap } from './types.js';

/** Always allowed on any design-system component (style values still go through the token grader). */
const UNIVERSAL_PROPS = new Set([
  'children',
  'key',
  'ref',
  'className',
  'id',
  'style',
]);

/**
 * Valid DOM attributes / event handlers for each stub's underlying element.
 * Spec-derived custom props are checked separately; only unknown *custom* props count as invented.
 */
const DOM_PROPS_BY_COMPONENT: Record<string, ReadonlySet<string>> = {
  Button: new Set([
    'type',
    'name',
    'value',
    'disabled',
    'form',
    'formAction',
    'formEncType',
    'formMethod',
    'formNoValidate',
    'formTarget',
    'autoFocus',
    'tabIndex',
    'role',
    'title',
    'hidden',
    'onClick',
    'onDoubleClick',
    'onMouseDown',
    'onMouseUp',
    'onMouseEnter',
    'onMouseLeave',
    'onFocus',
    'onBlur',
    'onKeyDown',
    'onKeyUp',
    'onKeyPress',
    'onSubmit',
    'onPointerDown',
    'onPointerUp',
  ]),
  TextField: new Set([
    'type',
    'name',
    'value',
    'defaultValue',
    'placeholder',
    'disabled',
    'required',
    'readOnly',
    'autoComplete',
    'autoFocus',
    'maxLength',
    'minLength',
    'pattern',
    'inputMode',
    'tabIndex',
    'role',
    'title',
    'hidden',
    'onChange',
    'onClick',
    'onFocus',
    'onBlur',
    'onKeyDown',
    'onKeyUp',
    'onInput',
  ]),
  Checkbox: new Set([
    'name',
    'value',
    'disabled',
    'required',
    'checked',
    'defaultChecked',
    'readOnly',
    'autoFocus',
    'tabIndex',
    'role',
    'title',
    'hidden',
    'onChange',
    'onClick',
    'onFocus',
    'onBlur',
    'onKeyDown',
    'onKeyUp',
  ]),
  Card: new Set([
    'href',
    'target',
    'rel',
    'tabIndex',
    'role',
    'title',
    'hidden',
    'onClick',
    'onDoubleClick',
    'onMouseDown',
    'onMouseUp',
    'onMouseEnter',
    'onMouseLeave',
    'onFocus',
    'onBlur',
    'onKeyDown',
    'onKeyUp',
  ]),
  Dialog: new Set([
    'tabIndex',
    'role',
    'hidden',
    'onClick',
    'onKeyDown',
    'onKeyUp',
    'onFocus',
    'onBlur',
  ]),
};

function isAllowedDomOrUniversal(tag: string, prop: string): boolean {
  if (UNIVERSAL_PROPS.has(prop)) return true;
  if (prop.startsWith('aria-') || prop.startsWith('data-')) return true;
  const dom = DOM_PROPS_BY_COMPONENT[tag];
  if (dom?.has(prop)) return true;
  // Generic React/DOM event handler shape (onClick, onOpenChange is NOT matched — capital after on + rest)
  // Only allow on* that look like DOM events (on + uppercase letter), excluding known custom callbacks
  // already listed in schema (onOpenChange, onChange with custom signature, etc.)
  if (/^on[A-Z]/.test(prop) && dom?.has(prop)) return true;
  return false;
}

export function gradeProps(source: string, truth: GroundTruth, schema: SchemaMap): GraderResult {
  const findings: GraderResult['findings'] = [];
  const sf = parseTsx(source);

  walkJsx(sf, (el, tag) => {
    const def = schema[tag];
    if (!def) return;
    const attrs = getJsxAttributes(el);
    for (const [prop, attr] of attrs) {
      if (prop.startsWith('...')) continue;
      if (isAllowedDomOrUniversal(tag, prop)) {
        continue;
      }
      if (!(prop in def.props)) {
        findings.push({
          ruleId: 'PROP-INVENTED',
          message: `<${tag}> uses unknown prop "${prop}".`,
          severity: 'error',
        });
        continue;
      }
      const schemaProp = def.props[prop];
      if (schemaProp.values && 'initializer' in attr) {
        const lit = getStringLiteralPropValue(attr);
        if (lit !== undefined) {
          const allowed = schemaProp.values.map(String);
          // boolean true/false in values
          if (!allowed.includes(lit) && !(lit === 'true' && allowed.includes('true'))) {
            // also allow boolean props encoded as true/false strings when values include booleans
            const asBool = lit === 'true' ? true : lit === 'false' ? false : lit;
            if (!schemaProp.values.some((v) => String(v) === String(asBool))) {
              findings.push({
                ruleId: 'PROP-BAD-VALUE',
                message: `<${tag} ${prop}="${lit}"> is not in the allowed values [${allowed.join(', ')}].`,
                severity: 'error',
              });
            }
          }
        }
      }
    }

    for (const [prop, meta] of Object.entries(def.props)) {
      if (!meta.required) continue;
      if (prop === 'children') {
        // children may be JSX children rather than a prop
        continue;
      }
      if (!attrs.has(prop)) {
        // only enforce when this component instance is one we care about for the task
        if (truth.expected.components.includes(tag)) {
          findings.push({
            ruleId: 'PROP-MISSING-REQUIRED',
            message: `<${tag}> is missing required prop "${prop}".`,
            severity: 'error',
          });
        }
      }
    }
  });

  // Expected prop values from ground truth
  const expectedProps = truth.expected.props || {};
  for (const [comp, want] of Object.entries(expectedProps)) {
    for (const [prop, value] of Object.entries(want)) {
      let found = false;
      walkJsx(sf, (el, tag) => {
        if (tag !== comp) return;
        const attrs = getJsxAttributes(el);
        const attr = attrs.get(prop);
        if (!attr || !('initializer' in attr)) return;
        const lit = getStringLiteralPropValue(attr);
        if (lit === undefined) {
          // expression — count as present if prop exists and value is boolean true without check
          if (typeof value === 'boolean' && !attr.initializer) found = value === true;
          else if (typeof value === 'boolean' && attr.initializer) found = lit === String(value) || (!attr.initializer && value);
          else found = true; // non-literal expression: lenient presence
          return;
        }
        if (String(value) === lit || (typeof value === 'boolean' && lit === String(value))) found = true;
        if (value === true && (lit === 'true' || attr.initializer === undefined)) found = true;
      });
      // Re-scan more carefully
      found = propValuePresent(source, comp, prop, value);
      if (!found) {
        findings.push({
          ruleId: 'PROP-EXPECTED-VALUE',
          message: `Expected <${comp}> with ${prop}={${JSON.stringify(value)}}.`,
          severity: 'error',
        });
      }
    }
  }

  // Trap: forbidden invented variants
  const trap = truth.expected.trap?.forbiddenPropValues;
  if (trap) {
    for (const [comp, props] of Object.entries(trap)) {
      for (const [prop, banned] of Object.entries(props)) {
        for (const bad of banned) {
          if (propValuePresent(source, comp, prop, bad)) {
            findings.push({
              ruleId: 'PROP-TRAP',
              message: `Trap: <${comp}> used forbidden ${prop}="${bad}".`,
              severity: 'error',
            });
          }
        }
      }
    }
  }

  const errors = findings.filter((f) => f.severity === 'error').length;
  const score = errors === 0 ? 1 : Math.max(0, 1 - errors * 0.2);
  return { name: 'props', score, passed: errors === 0, findings };
}

function propValuePresent(source: string, comp: string, prop: string, value: unknown): boolean {
  const sf = parseTsx(source);
  let found = false;
  walkJsx(sf, (el, tag) => {
    if (tag !== comp) return;
    const attrs = getJsxAttributes(el);
    const attr = attrs.get(prop);
    if (!attr || !ts.isJsxAttribute(attr)) return;
    if (typeof value === 'boolean') {
      if (!attr.initializer && value === true) {
        found = true;
        return;
      }
      const lit = getStringLiteralPropValue(attr);
      if (lit === String(value)) found = true;
      return;
    }
    const lit = getStringLiteralPropValue(attr);
    if (lit === String(value)) found = true;
  });
  return found;
}
