import {
  mkdtempSync,
  writeFileSync,
  rmSync,
  existsSync,
  mkdirSync,
  readFileSync,
  symlinkSync,
  lstatSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import type { GraderResult } from './types.js';

const here = dirname(fileURLToPath(import.meta.url));
/** Works for both `eval/graders/*.ts` (vitest) and `eval/dist/graders/*.js` (compiled). */
function findRepoRoot(start: string): string {
  let dir = start;
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(dir, 'package.json')) && existsSync(join(dir, 'eval/fixtures/ds'))) {
      return dir;
    }
    dir = join(dir, '..');
  }
  return join(start, '../..');
}
const repoRoot = findRepoRoot(here);
const stubDir = join(repoRoot, 'eval/fixtures/ds');
const repoNodeModules = join(repoRoot, 'node_modules');

/** Known-good sample used by the environment self-check and unit tests. */
export const COMPILE_SELF_CHECK_SOURCE = `import { useState } from 'react';
import { Button, tokens } from '@example/ds';

export default function Solution() {
  const [n, setN] = useState(0);
  return (
    <Button
      emphasis="primary"
      onClick={() => setN(n + 1)}
      style={{ color: tokens.color.text.muted }}
    >
      Count {n}
    </Button>
  );
}
`;

function ensureDsDeclarations(dir: string): void {
  const dsTarget = join(dir, 'ds');
  if (!existsSync(dsTarget)) {
    mkdirSync(dsTarget, { recursive: true });
  }
  // Always refresh public declarations so token literal types stay current
  writeFileSync(join(dsTarget, 'index.d.ts'), readFileSync(join(stubDir, 'index.d.ts'), 'utf8'));
  writeFileSync(
    join(dsTarget, 'package.json'),
    JSON.stringify({ name: '@example/ds', types: './index.d.ts' }),
  );
  writeFileSync(join(dsTarget, 'index.js'), 'export {};\n');
}

function ensureReactTypes(dir: string): void {
  const typesReact = join(repoNodeModules, '@types/react');
  if (!existsSync(typesReact)) {
    throw new Error(
      `Missing @types/react in ${typesReact}. Install with: npm install -D @types/react`,
    );
  }
  const nm = join(dir, 'node_modules');
  mkdirSync(nm, { recursive: true });

  const link = (name: string, target: string) => {
    const dest = join(nm, name);
    if (existsSync(dest)) {
      try {
        const st = lstatSync(dest);
        if (st.isSymbolicLink() || st.isDirectory()) return;
      } catch {
        /* recreate */
      }
    }
    mkdirSync(dirname(dest), { recursive: true });
    try {
      symlinkSync(target, dest, 'dir');
    } catch (err) {
      // If link exists from a parallel call, ignore EEXIST
      if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    }
  };

  link('@types/react', typesReact);
  // Some TS resolutions look for the `react` package; point types via package.json if absent
  const reactPkg = join(nm, 'react');
  if (!existsSync(reactPkg)) {
    mkdirSync(reactPkg, { recursive: true });
    writeFileSync(
      join(reactPkg, 'package.json'),
      JSON.stringify({ name: 'react', types: '../@types/react/index.d.ts' }),
    );
    writeFileSync(join(reactPkg, 'index.js'), 'module.exports = {};\n');
  }
  const jsxRuntime = join(reactPkg, 'jsx-runtime');
  if (!existsSync(jsxRuntime)) {
    mkdirSync(jsxRuntime, { recursive: true });
    writeFileSync(
      join(jsxRuntime, 'package.json'),
      JSON.stringify({ name: 'react/jsx-runtime', types: '../../@types/react/jsx-runtime.d.ts' }),
    );
    writeFileSync(join(jsxRuntime, 'index.js'), 'module.exports = {};\n');
  }
}

/**
 * Type-check Solution.tsx against the stub with tsc --noEmit (JSX, strict).
 * Resolves React types from the repo's `@types/react` (never a silent missing-types failure).
 */
export function gradeCompile(source: string, workdir?: string): GraderResult {
  const findings: GraderResult['findings'] = [];
  const dir = workdir || mkdtempSync(join(tmpdir(), 'ds-bench-compile-'));
  const cleanup = !workdir;

  try {
    ensureDsDeclarations(dir);
    ensureReactTypes(dir);
    writeFileSync(join(dir, 'Solution.tsx'), source, 'utf8');

    const tsconfig = {
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        moduleResolution: 'bundler',
        jsx: 'react-jsx',
        strict: true,
        skipLibCheck: true,
        noEmit: true,
        esModuleInterop: true,
        baseUrl: '.',
        paths: {
          '@example/ds': ['./ds/index.d.ts'],
          react: ['./node_modules/@types/react/index.d.ts'],
          'react/jsx-runtime': ['./node_modules/@types/react/jsx-runtime.d.ts'],
        },
        typeRoots: [join(dir, 'node_modules/@types')],
        types: ['react'],
      },
      include: ['Solution.tsx'],
    };
    writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify(tsconfig, null, 2));

    const tsc = join(repoRoot, 'node_modules/typescript/bin/tsc');
    const result = spawnSync(process.execPath, [tsc, '-p', 'tsconfig.json', '--pretty', 'false'], {
      cwd: dir,
      encoding: 'utf8',
    });

    if (result.status !== 0) {
      const out = `${result.stdout || ''}\n${result.stderr || ''}`.trim();
      const lines = out
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l.includes('Solution.tsx'));
      for (const line of lines.slice(0, 12)) {
        findings.push({ ruleId: 'COMPILE', message: line, severity: 'error' });
      }
      if (findings.length === 0 && /error TS/.test(out)) {
        // Errors only in harness setup — surface them so they cannot fail silently as agent scores
        findings.push({
          ruleId: 'COMPILE-HARNESS',
          message: `Compile harness error (not in Solution.tsx): ${out.slice(0, 500)}`,
          severity: 'error',
        });
      } else if (findings.length === 0 && result.status !== 0) {
        findings.push({
          ruleId: 'COMPILE',
          message: out.slice(0, 500) || `tsc exited ${result.status}`,
          severity: 'error',
        });
      }
    }

    const errors = findings.length;
    return {
      name: 'compile',
      score: errors === 0 ? 1 : 0,
      passed: errors === 0,
      findings,
    };
  } finally {
    if (cleanup) {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        /* ignore */
      }
    }
  }
}

/**
 * Compile a tiny known-good sample. Call at the start of `bench` / dry-run.
 * Aborts the harness when React types or token declarations are misconfigured.
 */
export function assertCompileEnvironment(): void {
  const result = gradeCompile(COMPILE_SELF_CHECK_SOURCE);
  if (!result.passed) {
    const detail = result.findings.map((f) => f.message).join('\n') || 'unknown error';
    throw new Error(
      `Compile environment self-check failed — refusing to run the benchmark with a broken harness.\n` +
        `Install @types/react (npm install -D @types/react) and ensure eval/fixtures/ds/index.d.ts types tokens literally.\n` +
        detail,
    );
  }
}
