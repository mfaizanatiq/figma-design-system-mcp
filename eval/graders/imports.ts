import { collectImports, parseTsx, walkJsx } from './ast.js';
import { KNOWN_COMPONENTS } from './schema-from-specs.js';
import type { GraderResult, GroundTruth } from './types.js';

const ALLOWED_MODULES = new Set(['@example/ds', 'react', 'react/jsx-runtime']);

export function gradeImports(source: string, truth: GroundTruth): GraderResult {
  const findings: GraderResult['findings'] = [];
  const sf = parseTsx(source);
  const imports = collectImports(sf);

  for (const imp of imports) {
    const mod = imp.module;
    const allowed =
      ALLOWED_MODULES.has(mod) ||
      mod.startsWith('./') ||
      mod.startsWith('../') ||
      mod === '@example/ds/tokens.css';
    if (!allowed) {
      findings.push({
        ruleId: 'IMP-FOREIGN',
        message: `Foreign import from "${mod}" is not allowed (only @example/ds, react, and relative paths).`,
        severity: 'error',
      });
    }
  }

  const used = new Set<string>();
  walkJsx(sf, (_el, tag) => {
    if (/^[A-Z]/.test(tag)) used.add(tag);
  });

  for (const tag of used) {
    if (!KNOWN_COMPONENTS.includes(tag as (typeof KNOWN_COMPONENTS)[number])) {
      // Allow local wrappers; flag only if imported from nowhere known and looks like UI lib
      if (!isLocallyDefined(source, tag)) {
        findings.push({
          ruleId: 'IMP-UNKNOWN-COMPONENT',
          message: `Component <${tag}> is not part of the stub library.`,
          severity: 'error',
        });
      }
    }
  }

  for (const name of truth.expected.components) {
    if (!used.has(name)) {
      findings.push({
        ruleId: 'IMP-MISSING-EXPECTED',
        message: `Expected component <${name}> was not used.`,
        severity: 'error',
      });
    }
  }

  const dsImport = imports.find((i) => i.module === '@example/ds' || i.module.endsWith('/ds') || i.module.includes('@example/ds'));
  if (!dsImport && truth.expected.components.length > 0) {
    // relative import of stub still ok
    const relativeDs = imports.some(
      (i) =>
        i.module.includes('/ds') ||
        i.names.some((n) => truth.expected.components.includes(n)),
    );
    if (!relativeDs) {
      findings.push({
        ruleId: 'IMP-NO-DS',
        message: 'No import from the stub design-system package was found.',
        severity: 'error',
      });
    }
  }

  const errors = findings.filter((f) => f.severity === 'error').length;
  const score = errors === 0 ? 1 : Math.max(0, 1 - errors * 0.25);
  return { name: 'imports', score, passed: errors === 0, findings };
}

function isLocallyDefined(source: string, name: string): boolean {
  const re = new RegExp(`(function|const|class)\\s+${name}\\b`);
  return re.test(source);
}
