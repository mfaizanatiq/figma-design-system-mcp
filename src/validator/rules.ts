export type Severity = 'error' | 'warning' | 'info';

export interface ValidationIssue {
  ruleId: string;
  severity: Severity;
  message: string;
  path?: string;
}

export interface ValidationResult {
  valid: boolean;
  issues: ValidationIssue[];
  summary: {
    errors: number;
    warnings: number;
    infos: number;
  };
}

export function summarise(issues: ValidationIssue[]): ValidationResult {
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const infos = issues.filter((i) => i.severity === 'info').length;
  return {
    valid: errors === 0,
    issues,
    summary: { errors, warnings, infos },
  };
}
