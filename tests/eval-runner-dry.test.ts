import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { expectedAgentFiles } from '../eval/workdir.mjs';

const root = join(import.meta.dirname, '..');

describe('bench dry-run', () => {
  it('prints a plan without calling an agent', () => {
    const result = spawnSync(process.execPath, ['eval/run.mjs', '--dry-run', '--agent', 'cursor-agent'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 120_000,
    });
    expect(result.status, result.stderr || result.stdout).toBe(0);
    expect(result.stdout).toMatch(/Compile environment self-check: ok/);
    expect(result.stdout).toMatch(/Dry run plan/);
    expect(result.stdout).toMatch(/confirm-delete/);
    expect(result.stdout).toMatch(/revoke-access/);
    expect(result.stdout).toMatch(/context=none/);
    expect(result.stdout).toMatch(/context=types/);
    expect(result.stdout).toMatch(/context=specs/);
    expect(result.stdout).toMatch(/"rules":\s*0\.25/);
    expect(result.stdout).toMatch(/cells/);
  });

  it('prints the exact agent file list per context', () => {
    const result = spawnSync(process.execPath, ['eval/run.mjs', '--dry-run', '--agent', 'cursor-agent'], {
      cwd: root,
      encoding: 'utf8',
      timeout: 120_000,
    });
    expect(result.status, result.stderr || result.stdout).toBe(0);
    expect(result.stdout).toMatch(/Agent workdir file lists by context/);
    for (const context of ['none', 'types', 'specs'] as const) {
      expect(result.stdout).toContain(`context=${context}:`);
      for (const file of expectedAgentFiles(context)) {
        expect(result.stdout).toContain(`  ${file}`);
      }
    }
    // none must not advertise ds/ or specs/
    const noneBlock = result.stdout.split('context=none:')[1]?.split('context=')[0] ?? '';
    expect(noneBlock).not.toMatch(/\bds\//);
    expect(noneBlock).not.toMatch(/\bspecs\//);
  });
});
