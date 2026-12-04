export { gradeSolution, type TaskGrade } from './score.js';
export { gradeImports } from './imports.js';
export { gradeProps } from './props.js';
export { gradeTokens } from './tokens.js';
export { gradeA11y } from './a11y.js';
export { gradeRules, RULE_IDS } from './rules.js';
export { gradeCompile, assertCompileEnvironment, COMPILE_SELF_CHECK_SOURCE } from './compile.js';
export { deriveSchemaFromSpecs, KNOWN_COMPONENTS } from './schema-from-specs.js';
export { GRADER_WEIGHTS, type GraderResult, type GroundTruth, type SchemaMap } from './types.js';
