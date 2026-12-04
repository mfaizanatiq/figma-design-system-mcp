import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  TYPES_CANARY,
  SPECS_CANARY,
  VALID_CONTEXTS,
  expectedAgentFiles,
  provisionAgentWorkdir,
  listFilesRecursive,
  readAllFileContents,
  removeDir,
  CONTEXTS_WITH_TYPES,
  CONTEXTS_WITH_INLINE_SPECS,
  CONTEXTS_WITH_MCP,
} from '../eval/workdir.mjs';

const root = join(import.meta.dirname, '..');
const dirs: string[] = [];

afterEach(() => {
  while (dirs.length) {
    removeDir(dirs.pop());
  }
});

function provisionWithPrompt(contextLevel: string) {
  const dir = mkdtempSync(join(tmpdir(), 'ds-bench-leak-'));
  dirs.push(dir);
  provisionAgentWorkdir(dir, contextLevel);
  writeFileSync(join(dir, 'PROMPT.md'), 'test prompt\n');
  return dir;
}

describe('agent workdir context isolation', () => {
  it('embeds canaries in stub types and specs', () => {
    const dts = readFileSync(join(root, 'eval/fixtures/ds/index.d.ts'), 'utf8');
    expect(dts).toContain(TYPES_CANARY);
    const button = readFileSync(join(root, 'specs/button.md'), 'utf8');
    expect(button).toContain(SPECS_CANARY);
  });

  for (const contextLevel of VALID_CONTEXTS) {
    it(`allows only the expected files for ${contextLevel}`, () => {
      const dir = provisionWithPrompt(contextLevel);
      expect(listFilesRecursive(dir)).toEqual(expectedAgentFiles(contextLevel));
    });
  }

  it('keeps canaries out of none and agents-md workdirs', () => {
    for (const contextLevel of ['none', 'agents-md'] as const) {
      const dir = provisionWithPrompt(contextLevel);
      const files = listFilesRecursive(dir);
      const blob = readAllFileContents(dir);
      expect(blob, contextLevel).not.toContain(TYPES_CANARY);
      expect(blob, contextLevel).not.toContain(SPECS_CANARY);
      expect(files.some((f) => f.startsWith('ds/'))).toBe(false);
      expect(files.some((f) => f.startsWith('specs/'))).toBe(false);
      expect(files.some((f) => f.startsWith('node_modules/'))).toBe(false);
      expect(files).not.toContain('tsconfig.json');
      if (contextLevel === 'none') {
        expect(files).not.toContain('AGENTS.md');
      } else {
        expect(files).toContain('AGENTS.md');
      }
    }
  });

  it('keeps the specs canary out of types workdirs', () => {
    const dir = provisionWithPrompt('types');
    const blob = readAllFileContents(dir);
    expect(blob).toContain(TYPES_CANARY);
    expect(blob).not.toContain(SPECS_CANARY);
    expect(listFilesRecursive(dir).some((f) => f.startsWith('specs/'))).toBe(false);
  });

  it('keeps the types canary out of specs (MCP) workdirs', () => {
    const dir = provisionWithPrompt('specs');
    const blob = readAllFileContents(dir);
    expect(blob).not.toContain(TYPES_CANARY);
    expect(blob).not.toContain(SPECS_CANARY);
    expect(listFilesRecursive(dir).some((f) => f.startsWith('ds/'))).toBe(false);
    expect(listFilesRecursive(dir).some((f) => f.startsWith('specs/'))).toBe(false);
    expect(listFilesRecursive(dir)).toContain('.cursor/mcp.json');
  });

  it('does not copy specs into MCP modes; does copy them for inline modes', () => {
    for (const contextLevel of VALID_CONTEXTS) {
      const dir = provisionWithPrompt(contextLevel);
      const hasSpecsDir = listFilesRecursive(dir).some((f) => f.startsWith('specs/'));
      expect(hasSpecsDir).toBe(CONTEXTS_WITH_INLINE_SPECS.has(contextLevel));
      const hasTypes = listFilesRecursive(dir).some((f) => f.startsWith('ds/'));
      expect(hasTypes).toBe(CONTEXTS_WITH_TYPES.has(contextLevel));
      const hasMcp = listFilesRecursive(dir).includes('.cursor/mcp.json');
      expect(hasMcp).toBe(CONTEXTS_WITH_MCP.has(contextLevel));
    }
  });

  it('README.md is empty for every context', () => {
    for (const contextLevel of VALID_CONTEXTS) {
      const dir = provisionWithPrompt(contextLevel);
      expect(readFileSync(join(dir, 'README.md'), 'utf8')).toBe('');
    }
  });
});
