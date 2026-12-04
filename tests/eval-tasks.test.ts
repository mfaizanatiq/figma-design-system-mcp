import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KNOWN_COMPONENTS } from '../eval/graders/schema-from-specs.js';
import { RULE_IDS } from '../eval/graders/rules.js';

const root = join(import.meta.dirname, '..');
const tasksDir = join(root, 'eval/tasks');
const truthDir = join(tasksDir, 'ground-truth');

const COMPONENT_NAME_RE = new RegExp(
  `\\b(${KNOWN_COMPONENTS.join('|')}|Text\\s*Field)\\b`,
  'i',
);

describe('task suite', () => {
  const taskFiles = readdirSync(tasksDir).filter((f) => f.endsWith('.json'));

  it('has exactly fourteen tasks (8 original + 6 intent/rule)', () => {
    expect(taskFiles.length).toBe(14);
  });

  it('every task has ground truth and no component names in the prompt', () => {
    const covered = new Set<string>();
    let composition = 0;
    let traps = 0;
    let withRules = 0;

    for (const file of taskFiles) {
      const task = JSON.parse(readFileSync(join(tasksDir, file), 'utf8'));
      expect(task.id).toBeTruthy();
      expect(task.prompt).toBeTruthy();
      expect(COMPONENT_NAME_RE.test(task.prompt), `${task.id} prompt leaks a component name`).toBe(
        false,
      );
      const truthPath = join(truthDir, `${task.id}.json`);
      expect(existsSync(truthPath), `missing ground truth for ${task.id}`).toBe(true);
      const truth = JSON.parse(readFileSync(truthPath, 'utf8'));
      expect(truth.id).toBe(task.id);
      expect(Array.isArray(truth.expected.components)).toBe(true);
      expect(truth.expected.components.length).toBeGreaterThan(0);
      for (const c of truth.expected.components) covered.add(c);
      if (truth.expected.components.length >= 2) composition += 1;
      if (truth.expected.trap) traps += 1;
      if (Array.isArray(truth.expected.rules) && truth.expected.rules.length) {
        withRules += 1;
        for (const ruleId of truth.expected.rules) {
          expect(RULE_IDS, `${task.id} unknown rule ${ruleId}`).toContain(ruleId);
        }
      }
    }

    for (const c of KNOWN_COMPONENTS) {
      expect(covered.has(c), `component ${c} never expected`).toBe(true);
    }
    expect(composition).toBeGreaterThanOrEqual(1);
    expect(traps).toBeGreaterThanOrEqual(1);
    expect(withRules).toBeGreaterThanOrEqual(6);
  });
});
