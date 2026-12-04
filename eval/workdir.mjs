/**
 * Agent vs grading workspace provisioning for the spec benchmark.
 * Agent workdirs must contain ONLY what each context level allows — no grading artefacts.
 */
import {
  cpSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
  mkdtempSync,
  rmSync,
  statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

/** Unique marker embedded in stub public types — must not leak into none/agents-md/specs workdirs. */
export const TYPES_CANARY = 'BENCH_TYPES_CANARY_a1b2c3d4e5f6';
/** Unique marker embedded in bundled specs — must not leak into none/agents-md/types workdirs. */
export const SPECS_CANARY = 'BENCH_SPECS_CANARY_f6e5d4c3b2a1';

export const VALID_CONTEXTS = [
  'none',
  'agents-md',
  'types',
  'specs',
  'specs-inline',
  'types+specs',
  'types+specs-inline',
];

export const CONTEXTS_WITH_TYPES = new Set(['types', 'types+specs', 'types+specs-inline']);
export const CONTEXTS_WITH_AGENTS_MD = new Set(['agents-md']);
/** Spec Markdown files are copied only for inline modes — never for MCP modes. */
export const CONTEXTS_WITH_INLINE_SPECS = new Set(['specs-inline', 'types+specs-inline']);
export const CONTEXTS_WITH_MCP = new Set(['specs', 'types+specs']);

export function resolveContextLevel(context, runnerKind) {
  if (runnerKind === 'http') {
    if (context === 'specs') return 'specs-inline';
    if (context === 'types+specs') return 'types+specs-inline';
  }
  return context;
}

function specRelativePaths() {
  const specsDir = join(root, 'specs');
  return readdirSync(specsDir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => `specs/${f}`)
    .sort();
}

/**
 * Exact relative file list the agent is allowed to see for a context level.
 * Paths use forward slashes. Includes PROMPT.md (written by the runner).
 */
export function expectedAgentFiles(contextLevel) {
  const files = new Set(['PROMPT.md', 'README.md']);
  if (CONTEXTS_WITH_AGENTS_MD.has(contextLevel)) {
    files.add('AGENTS.md');
  }
  if (CONTEXTS_WITH_TYPES.has(contextLevel)) {
    files.add('ds/index.d.ts');
    files.add('ds/package.json');
  }
  if (CONTEXTS_WITH_MCP.has(contextLevel)) {
    files.add('.cursor/mcp.json');
  }
  if (CONTEXTS_WITH_INLINE_SPECS.has(contextLevel)) {
    for (const p of specRelativePaths()) files.add(p);
  }
  return [...files].sort();
}

/** Recursively list relative file paths under dir (forward slashes, sorted). */
export function listFilesRecursive(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  const walk = (current) => {
    for (const name of readdirSync(current).sort()) {
      const full = join(current, name);
      const st = statSync(full);
      if (st.isDirectory()) walk(full);
      else out.push(relative(dir, full).split(sep).join('/'));
    }
  };
  walk(dir);
  return out.sort();
}

/** Read every file under dir and return concatenated text (for canary scans). */
export function readAllFileContents(dir) {
  return listFilesRecursive(dir)
    .map((rel) => readFileSync(join(dir, rel), 'utf8'))
    .join('\n');
}

/**
 * Create a fresh per-run parent under the OS temp dir (never inside the repo).
 * Cell workdirs live at `<parent>/<cellId>/`.
 */
export function createRunParentDir() {
  return mkdtempSync(join(tmpdir(), 'ds-bench-run-'));
}

/**
 * Provision an agent workdir with ONLY context-allowed files (no PROMPT.md yet).
 * @param {string} dir absolute path (created if missing)
 * @param {string} contextLevel resolved context id
 * @param {{ mcpStageDir?: string }} [options] When mcpStageDir is set (sandboxed runs),
 *   `.cursor/mcp.json` points at the staged server + DS_SPEC_ROOT instead of this repo.
 */
export function provisionAgentWorkdir(dir, contextLevel, options = {}) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'README.md'), '');

  if (CONTEXTS_WITH_AGENTS_MD.has(contextLevel)) {
    cpSync(join(__dirname, 'contexts/AGENTS.md'), join(dir, 'AGENTS.md'));
  }

  if (CONTEXTS_WITH_TYPES.has(contextLevel)) {
    const dsDir = join(dir, 'ds');
    mkdirSync(dsDir, { recursive: true });
    cpSync(join(__dirname, 'fixtures/ds/index.d.ts'), join(dsDir, 'index.d.ts'));
    writeFileSync(
      join(dsDir, 'package.json'),
      JSON.stringify(
        {
          name: '@example/ds',
          private: true,
          types: './index.d.ts',
        },
        null,
        2,
      ) + '\n',
    );
  }

  if (CONTEXTS_WITH_INLINE_SPECS.has(contextLevel)) {
    mkdirSync(join(dir, 'specs'), { recursive: true });
    cpSync(join(root, 'specs'), join(dir, 'specs'), { recursive: true });
  }

  if (CONTEXTS_WITH_MCP.has(contextLevel)) {
    mkdirSync(join(dir, '.cursor'), { recursive: true });
    const mcpRoot = options.mcpStageDir ? resolve(options.mcpStageDir) : root;
    const serverEntry = resolve(mcpRoot, 'dist/index.js');
    writeFileSync(
      join(dir, '.cursor/mcp.json'),
      JSON.stringify(
        {
          mcpServers: {
            'figma-design-system-mcp': {
              command: 'node',
              args: [serverEntry],
              env: { DS_SPEC_ROOT: mcpRoot },
            },
          },
        },
        null,
        2,
      ) + '\n',
    );
  }

  return dir;
}

/**
 * Separate grading workspace with stub types + React types via the compile grader helpers.
 * Caller should write Solution.tsx or pass source to gradeCompile / gradeSolution.
 */
export function createGradingWorkdir() {
  return mkdtempSync(join(tmpdir(), 'ds-bench-grade-'));
}

export function removeDir(dir) {
  if (!dir) return;
  try {
    rmSync(dir, { recursive: true, force: true });
  } catch {
    /* ignore */
  }
}

export { root as repoRoot };
