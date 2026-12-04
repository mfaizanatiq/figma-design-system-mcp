import { gradeA11y } from './a11y.js';
import { gradeCompile } from './compile.js';
import { gradeImports } from './imports.js';
import { gradeProps } from './props.js';
import { gradeRules } from './rules.js';
import { gradeTokens } from './tokens.js';
import { GRADER_WEIGHTS, type GraderResult, type GroundTruth, type SchemaMap } from './types.js';

export interface TaskGrade {
  score: number;
  passed: boolean;
  checks: GraderResult[];
  weights: Record<string, number>;
}

export function gradeSolution(
  source: string,
  truth: GroundTruth,
  schema: SchemaMap,
  options?: { workdir?: string; skipCompile?: boolean },
): TaskGrade {
  const checks: GraderResult[] = [
    gradeImports(source, truth),
    gradeProps(source, truth, schema),
    gradeTokens(source),
    gradeA11y(source, truth),
    gradeRules(source, truth),
  ];
  if (!options?.skipCompile) {
    checks.push(gradeCompile(source, options?.workdir));
  } else {
    checks.push({ name: 'compile', score: 1, passed: true, findings: [] });
  }

  let weighted = 0;
  let weightSum = 0;
  for (const check of checks) {
    const w = GRADER_WEIGHTS[check.name] ?? 0;
    weighted += check.score * w;
    weightSum += w;
  }
  const score = weightSum > 0 ? weighted / weightSum : 0;
  return {
    score,
    passed: checks.every((c) => c.passed),
    checks,
    weights: { ...GRADER_WEIGHTS },
  };
}
