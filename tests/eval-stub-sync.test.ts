import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deriveSchemaFromSpecs } from '../eval/graders/schema-from-specs.js';
import { componentSchema } from '../eval/fixtures/ds/schema.js';

const root = join(import.meta.dirname, '..');

describe('stub ↔ spec schema sync', () => {
  it('stub componentSchema covers every code-mapping prop from specs', () => {
    const fromSpecs = deriveSchemaFromSpecs(join(root, 'specs'));
    for (const [comp, def] of Object.entries(fromSpecs)) {
      expect(componentSchema[comp as keyof typeof componentSchema], `missing stub component ${comp}`).toBeTruthy();
      const stubProps = componentSchema[comp as keyof typeof componentSchema].props;
      for (const [prop, meta] of Object.entries(def.props)) {
        // label appears in design tables but code mapping uses children for Button
        if (comp === 'Button' && prop === 'label') continue;
        expect(stubProps[prop as keyof typeof stubProps], `${comp}.${prop} missing on stub`).toBeTruthy();
        if (meta.values?.length) {
          const stubValues = (stubProps[prop as keyof typeof stubProps] as { values?: unknown[] }).values;
          if (stubValues) {
            for (const v of meta.values) {
              expect(
                stubValues.map(String),
                `${comp}.${prop} missing value ${String(v)}`,
              ).toContain(String(v));
            }
          }
        }
      }
    }
  });

  it('code mapping types in specs mention the same variant enums as the stub', () => {
    const button = readFileSync(join(root, 'specs/button.md'), 'utf8');
    expect(button).toMatch(/'primary' \| 'secondary' \| 'danger'/);
    expect(button).toMatch(/'sm' \| 'md' \| 'lg'/);
    const field = readFileSync(join(root, 'specs/text-field.md'), 'utf8');
    expect(field).toMatch(/'md' \| 'lg'/);
    expect(field).not.toMatch(/'xl'/);
  });
});
