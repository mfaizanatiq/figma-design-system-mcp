export interface GraderFinding {
  ruleId: string;
  message: string;
  severity?: 'error' | 'warning' | 'info';
}

export interface GraderResult {
  name: string;
  score: number;
  passed: boolean;
  findings: GraderFinding[];
}

export interface GroundTruth {
  id: string;
  expected: {
    components: string[];
    props?: Record<string, Record<string, unknown>>;
    a11y?: string[];
    /** Spec-backed behavioural rule ids checked by the `rules` grader. */
    rules?: string[];
    trap?: {
      description?: string;
      forbiddenPropValues?: Record<string, Record<string, string[]>>;
    };
  };
  forbidden?: {
    rawColors?: boolean;
    inventedComponents?: boolean;
    inventedProps?: boolean;
    inventedVariants?: string[];
  };
}

export interface ComponentPropSchema {
  values?: unknown[];
  type?: string;
  required?: boolean;
  default?: unknown;
}

export interface ComponentSchema {
  props: Record<string, ComponentPropSchema>;
}

export type SchemaMap = Record<string, ComponentSchema>;

/** Documented weights for the mechanical composite (sum = 1). */
export const GRADER_WEIGHTS: Record<string, number> = {
  imports: 0.15,
  props: 0.2,
  tokens: 0.1,
  a11y: 0.15,
  compile: 0.15,
  rules: 0.25,
};
