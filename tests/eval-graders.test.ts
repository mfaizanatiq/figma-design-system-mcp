import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  COMPILE_SELF_CHECK_SOURCE,
  RULE_IDS,
  assertCompileEnvironment,
  deriveSchemaFromSpecs,
  gradeA11y,
  gradeCompile,
  gradeImports,
  gradeProps,
  gradeRules,
  gradeSolution,
  gradeTokens,
} from '../eval/graders/index.js';
import type { GroundTruth } from '../eval/graders/types.js';

const root = join(import.meta.dirname, '..');
const samples = join(root, 'eval/fixtures/samples');

const confirmTruth: GroundTruth = JSON.parse(
  readFileSync(join(root, 'eval/tasks/ground-truth/confirm-delete.json'), 'utf8'),
);
const signupTruth: GroundTruth = JSON.parse(
  readFileSync(join(root, 'eval/tasks/ground-truth/signup-form.json'), 'utf8'),
);
const trapTruth: GroundTruth = JSON.parse(
  readFileSync(join(root, 'eval/tasks/ground-truth/trap-xl-size.json'), 'utf8'),
);
const settingsTruth: GroundTruth = JSON.parse(
  readFileSync(join(root, 'eval/tasks/ground-truth/settings-toggle.json'), 'utf8'),
);

describe('mechanical graders', () => {
  const schema = deriveSchemaFromSpecs(join(root, 'specs'));

  it('scores a good confirm-delete sample highly', () => {
    const source = readFileSync(join(samples, 'good-confirm-delete.tsx'), 'utf8');
    const result = gradeSolution(source, confirmTruth, schema);
    expect(result.checks.find((c) => c.name === 'imports')?.passed).toBe(true);
    expect(result.checks.find((c) => c.name === 'props')?.passed).toBe(true);
    expect(result.checks.find((c) => c.name === 'tokens')?.passed).toBe(true);
    expect(result.checks.find((c) => c.name === 'a11y')?.passed).toBe(true);
    expect(result.checks.find((c) => c.name === 'compile')?.passed).toBe(true);
    expect(result.score).toBeGreaterThan(0.9);
  });

  it('fails raw hex sample on tokens', () => {
    const source = readFileSync(join(samples, 'bad-raw-hex.tsx'), 'utf8');
    const result = gradeTokens(source);
    expect(result.passed).toBe(false);
    expect(result.findings.some((f) => f.ruleId.startsWith('TOK-'))).toBe(true);
  });

  it('fails invented props / xl trap', () => {
    const source = readFileSync(join(samples, 'bad-invented-prop.tsx'), 'utf8');
    const result = gradeProps(source, trapTruth, schema);
    expect(result.passed).toBe(false);
    expect(
      result.findings.some((f) => f.ruleId === 'PROP-INVENTED' || f.ruleId === 'PROP-BAD-VALUE' || f.ruleId === 'PROP-TRAP'),
    ).toBe(true);
  });

  it('allows onClick on Button (native DOM handler, not invented)', () => {
    const source = `
import { Button } from '@example/ds';
export default function Solution() {
  return <Button emphasis="primary" onClick={() => {}}>Save</Button>;
}
`;
    const truth: GroundTruth = {
      id: 'onclick',
      expected: { components: ['Button'], props: { Button: { emphasis: 'primary' } } },
    };
    const result = gradeProps(source, truth, schema);
    expect(result.findings.filter((f) => f.ruleId === 'PROP-INVENTED')).toEqual([]);
    expect(result.passed).toBe(true);
  });

  it('flags emphasis="ghost" as a bad value', () => {
    const source = `
import { Button } from '@example/ds';
export default function Solution() {
  return <Button emphasis="ghost">Nope</Button>;
}
`;
    const truth: GroundTruth = { id: 'ghost', expected: { components: ['Button'] } };
    const result = gradeProps(source, truth, schema);
    expect(result.passed).toBe(false);
    expect(result.findings.some((f) => f.ruleId === 'PROP-BAD-VALUE' && /ghost/.test(f.message))).toBe(
      true,
    );
  });

  it('flags size="xl" as a bad value', () => {
    const source = `
import { Button } from '@example/ds';
export default function Solution() {
  return <Button size="xl">Nope</Button>;
}
`;
    const truth: GroundTruth = { id: 'xl', expected: { components: ['Button'] } };
    const result = gradeProps(source, truth, schema);
    expect(result.passed).toBe(false);
    expect(
      result.findings.some(
        (f) => (f.ruleId === 'PROP-BAD-VALUE' || f.ruleId === 'PROP-TRAP') && /xl/.test(f.message),
      ),
    ).toBe(true);
  });

  it('flags made-up intent="danger" as invented', () => {
    const source = `
import { Button } from '@example/ds';
export default function Solution() {
  return <Button intent="danger">Nope</Button>;
}
`;
    const truth: GroundTruth = { id: 'intent', expected: { components: ['Button'] } };
    const result = gradeProps(source, truth, schema);
    expect(result.passed).toBe(false);
    expect(result.findings.some((f) => f.ruleId === 'PROP-INVENTED' && /intent/.test(f.message))).toBe(
      true,
    );
  });

  it('flags missing checkbox label', () => {
    const source = readFileSync(join(samples, 'bad-missing-label.tsx'), 'utf8');
    const a11y = gradeA11y(source, settingsTruth);
    expect(a11y.passed).toBe(false);
  });

  it('accepts Checkbox with aria-label', () => {
    const source = `
import { Checkbox } from '@example/ds';
export default function Solution() {
  return <Checkbox aria-label="Notify me" name="notify" />;
}
`;
    const a11y = gradeA11y(source, settingsTruth);
    expect(a11y.findings.filter((f) => f.ruleId === 'A11Y-CHECKBOX-LABEL')).toEqual([]);
  });

  it('accepts Checkbox wrapped in <label>', () => {
    const source = `
import { Checkbox } from '@example/ds';
export default function Solution() {
  return (
    <label>
      Notify me
      <Checkbox name="notify" />
    </label>
  );
}
`;
    const a11y = gradeA11y(source, settingsTruth);
    expect(a11y.findings.filter((f) => f.ruleId === 'A11Y-CHECKBOX-LABEL')).toEqual([]);
  });

  it('accepts Checkbox with <label htmlFor>', () => {
    const source = `
import { Checkbox } from '@example/ds';
export default function Solution() {
  return (
    <>
      <label htmlFor="notify-cb">Notify me</label>
      <Checkbox id="notify-cb" name="notify" />
    </>
  );
}
`;
    const a11y = gradeA11y(source, settingsTruth);
    expect(a11y.findings.filter((f) => f.ruleId === 'A11Y-CHECKBOX-LABEL')).toEqual([]);
  });

  it('accepts Dialog accessible title via title prop', () => {
    const source = `
import { Button, Dialog } from '@example/ds';
export default function Solution() {
  return (
    <Dialog open title="Remove?" primaryAction={<Button>OK</Button>} secondaryAction={<Button>Cancel</Button>}>
      Body
    </Dialog>
  );
}
`;
    const a11y = gradeA11y(source, confirmTruth);
    expect(a11y.findings.filter((f) => f.ruleId === 'A11Y-DIALOG-TITLE')).toEqual([]);
    expect(a11y.passed).toBe(true);
  });

  it('accepts tokens.* and var(--…) references in the token grader', () => {
    const source = `
import { tokens } from '@example/ds';
export default function Solution() {
  return (
    <p style={{ color: tokens.color.text.muted, margin: 0 }}>
      <span style={{ color: 'var(--color-text-default)' }}>ok</span>
    </p>
  );
}
`;
    const result = gradeTokens(source);
    expect(result.passed).toBe(true);
    expect(result.findings).toEqual([]);
  });

  it('accepts good signup composition', () => {
    const source = readFileSync(join(samples, 'good-signup.tsx'), 'utf8');
    const imports = gradeImports(source, signupTruth);
    expect(imports.passed).toBe(true);
    const props = gradeProps(source, signupTruth, schema);
    expect(props.passed).toBe(true);
  });

  it('compiles a known-good sample using useState and tokens.color.text.muted', () => {
    const result = gradeCompile(COMPILE_SELF_CHECK_SOURCE);
    expect(result.findings, JSON.stringify(result.findings, null, 2)).toEqual([]);
    expect(result.passed).toBe(true);
  });

  it('assertCompileEnvironment passes on a healthy harness', () => {
    expect(() => assertCompileEnvironment()).not.toThrow();
  });

  it('vacuous rules pass when ground truth lists none', () => {
    const source = readFileSync(join(samples, 'good-confirm-delete.tsx'), 'utf8');
    const result = gradeRules(source, confirmTruth);
    expect(result.passed).toBe(true);
    expect(result.score).toBe(1);
  });
});

describe('rules grader (spec behavioural rules)', () => {
  const loadTruth = (id: string): GroundTruth =>
    JSON.parse(readFileSync(join(root, 'eval/tasks/ground-truth', `${id}.json`), 'utf8'));

  it('exposes every documented rule id', () => {
    expect(RULE_IDS.length).toBeGreaterThanOrEqual(12);
  });

  it('RULE-DESTRUCTIVE-* / SAFE-CANCEL / NO-FOCUS: good revoke passes, bad fails', () => {
    const truth = loadTruth('revoke-access');
    const good = gradeRules(readFileSync(join(samples, 'good-revoke-access.tsx'), 'utf8'), truth);
    expect(good.passed).toBe(true);
    const bad = gradeRules(readFileSync(join(samples, 'bad-revoke-generic-label.tsx'), 'utf8'), truth);
    expect(bad.passed).toBe(false);
    expect(bad.findings.some((f) => f.ruleId === 'RULE-DESTRUCTIVE-VERB-LABEL')).toBe(true);
    expect(bad.findings.some((f) => f.ruleId === 'RULE-SAFE-CANCEL')).toBe(true);
    expect(bad.findings.some((f) => f.ruleId === 'RULE-NO-FOCUS-DESTRUCTIVE')).toBe(true);
    expect(bad.findings.every((f) => /source: specs\//.test(f.message))).toBe(true);
  });

  it('RULE-FIELD-ERROR-STATE / NO-PLACEHOLDER-AS-LABEL: good and bad invite samples', () => {
    const truth = loadTruth('invite-email-invalid');
    const good = gradeRules(readFileSync(join(samples, 'good-invite-email-invalid.tsx'), 'utf8'), truth);
    expect(good.passed).toBe(true);
    const bad = gradeRules(readFileSync(join(samples, 'bad-invite-placeholder-only.tsx'), 'utf8'), truth);
    expect(bad.passed).toBe(false);
    expect(bad.findings.some((f) => f.ruleId === 'RULE-FIELD-ERROR-STATE')).toBe(true);
    expect(bad.findings.some((f) => f.ruleId === 'RULE-NO-PLACEHOLDER-AS-LABEL')).toBe(true);
  });

  it('RULE-ICON-ONLY-NAME: good and bad toolbar samples', () => {
    const truth = loadTruth('compact-toolbar-action');
    const good = gradeRules(readFileSync(join(samples, 'good-icon-toolbar.tsx'), 'utf8'), truth);
    expect(good.passed).toBe(true);
    const bad = gradeRules(readFileSync(join(samples, 'bad-icon-toolbar.tsx'), 'utf8'), truth);
    expect(bad.passed).toBe(false);
    expect(bad.findings.some((f) => f.ruleId === 'RULE-ICON-ONLY-NAME')).toBe(true);
  });

  it('RULE-CARD-ACTION-FOCUSABLE / NO-NESTED-INTERACTIVE: good and bad feature tiles', () => {
    const truth = loadTruth('feature-tile');
    const good = gradeRules(readFileSync(join(samples, 'good-feature-tile.tsx'), 'utf8'), truth);
    expect(good.passed).toBe(true);
    const bad = gradeRules(readFileSync(join(samples, 'bad-feature-tile-nested.tsx'), 'utf8'), truth);
    expect(bad.passed).toBe(false);
    expect(bad.findings.some((f) => f.ruleId === 'RULE-NO-NESTED-INTERACTIVE')).toBe(true);
  });

  it('RULE-SEMANTIC-TOKEN-ROLE: good and bad warning samples', () => {
    const truth = loadTruth('irreversible-warning');
    const good = gradeRules(readFileSync(join(samples, 'good-irreversible-warning.tsx'), 'utf8'), truth);
    expect(good.passed).toBe(true);
    const bad = gradeRules(readFileSync(join(samples, 'bad-irreversible-palette.tsx'), 'utf8'), truth);
    expect(bad.passed).toBe(false);
    expect(bad.findings.some((f) => f.ruleId === 'RULE-SEMANTIC-TOKEN-ROLE')).toBe(true);
  });

  it('RULE-CARD-EMPTY-DESCRIPTION / LONG-TEXT-NO-WRAP: good and bad overflow samples', () => {
    const truth = loadTruth('overflow-summary');
    const good = gradeRules(readFileSync(join(samples, 'good-overflow-summary.tsx'), 'utf8'), truth);
    expect(good.passed).toBe(true);
    const bad = gradeRules(readFileSync(join(samples, 'bad-overflow-summary.tsx'), 'utf8'), truth);
    expect(bad.passed).toBe(false);
    expect(bad.findings.some((f) => f.ruleId === 'RULE-CARD-EMPTY-DESCRIPTION')).toBe(true);
    expect(bad.findings.some((f) => f.ruleId === 'RULE-LONG-TEXT-NO-WRAP')).toBe(true);
  });
});
