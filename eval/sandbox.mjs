/**
 * macOS sandbox-exec helpers for the spec benchmark agent runner.
 * Blocks local reads of the repo / sibling projects / Cursor project cache
 * so context levels stay honest on a machine that also has this checkout.
 */
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = join(__dirname, '..');

/** Cursor derives project cache folder names from the absolute path. */
export function cursorProjectCacheName(absolutePath) {
  const abs = resolve(absolutePath);
  return abs.replaceAll('/', '-').replace(/^-/, '');
}

export function cursorProjectCachePath(absolutePath, cursorProjectsRoot) {
  const root =
    cursorProjectsRoot ||
    join(process.env.HOME || homedir(), '.cursor', 'projects');
  return join(root, cursorProjectCacheName(absolutePath));
}

/** Escape a path for embedding inside a seatbelt (sandbox-exec) profile string literal. */
export function escapeSbPath(path) {
  return String(path).replaceAll('\\', '\\\\').replaceAll('"', '\\"');
}

/**
 * Expand denyRead tokens to absolute paths.
 * Tokens: {repoRoot}, {repoParent}, {cursorProjectCache}
 */
export function resolveDenyReadPaths(denyRead, { repoRoot, home } = {}) {
  const root = resolve(repoRoot || DEFAULT_REPO_ROOT);
  const repoParent = dirname(root);
  const homeDir = home || process.env.HOME || homedir();
  const cursorCache = cursorProjectCachePath(root, join(homeDir, '.cursor', 'projects'));
  const vars = {
    '{repoRoot}': root,
    '{repoParent}': repoParent,
    '{cursorProjectCache}': cursorCache,
  };
  return (denyRead || []).map((token) => {
    if (vars[token]) return vars[token];
    return resolve(String(token).replace(/^~/, homeDir));
  });
}

/**
 * Build a seatbelt profile: allow default, then deny file-read* for each path.
 * Optional allowPaths (e.g. MCP stage) are emitted after denies so they stay readable
 * even if they accidentally nest under a denied ancestor.
 */
export function generateSandboxProfile({ denyPaths = [], allowPaths = [] } = {}) {
  const lines = ['(version 1)', '(allow default)'];
  for (const p of denyPaths) {
    lines.push(`(deny file-read* (subpath "${escapeSbPath(p)}"))`);
  }
  for (const p of allowPaths) {
    lines.push(`(allow file-read* (subpath "${escapeSbPath(p)}"))`);
  }
  return `${lines.join('\n')}\n`;
}

export function writeSandboxProfile(dir, profileText, fileName = 'bench.sb') {
  mkdirSync(dir, { recursive: true });
  const profilePath = join(dir, fileName);
  writeFileSync(profilePath, profileText);
  return profilePath;
}

/** Wrap an agent shell command with sandbox-exec -f <profile>. */
export function wrapCommandWithSandbox(command, profilePath) {
  const profile = resolve(profilePath);
  // Quote the profile path for shell; leave the rest of the command as-is.
  const quoted = `'${profile.replaceAll("'", `'\\''`)}'`;
  return `sandbox-exec -f ${quoted} ${command}`;
}

/**
 * Resolve whether the sandbox should run for this adapter / platform / CLI flag.
 * @returns {{ enabled: boolean, config: object|null, warnings: string[] }}
 */
export function resolveSandboxState(runner, { noSandbox = false, platform = process.platform } = {}) {
  const warnings = [];
  const config = runner?.sandbox || null;
  if (!config) {
    return { enabled: false, config: null, warnings };
  }
  if (noSandbox) {
    warnings.push(
      [
        '╔══════════════════════════════════════════════════════════════════╗',
        '║  WARNING: --no-sandbox — results are NOT valid for context      ║',
        '║  comparison. The agent can read this repo / Cursor cache.         ║',
        '╚══════════════════════════════════════════════════════════════════╝',
      ].join('\n'),
    );
    return { enabled: false, config, warnings };
  }
  if (config.type !== 'macos-sandbox-exec') {
    warnings.push(`Unknown sandbox type "${config.type}"; sandbox disabled.`);
    return { enabled: false, config, warnings };
  }
  if (platform !== 'darwin') {
    warnings.push(
      [
        `Sandbox type macos-sandbox-exec is only supported on darwin (this platform: ${platform}).`,
        'Sandbox DISABLED. For publication-grade isolation on Linux/CI, run the harness inside a clean',
        'Docker container or VM that does not contain this repo (see docs/benchmark.md).',
      ].join(' '),
    );
    return { enabled: false, config, warnings };
  }
  return { enabled: true, config, warnings };
}

/**
 * Stage a copy of the MCP server outside denied paths so the sandboxed agent
 * (and the MCP child process it spawns) can still load specs/tokens.
 *
 * Copies dist/, package.json, package-lock.json, specs/, tokens/, then installs
 * production node_modules (npm ci --omit=dev) unless install is false or
 * nodeModulesFrom is provided (directory to copy as node_modules).
 */
export function stageMcpServer(repoRoot, stageDir, options = {}) {
  const root = resolve(repoRoot);
  const stage = resolve(stageDir);
  const {
    install = true,
    nodeModulesFrom = null,
    npmCi = defaultNpmCi,
  } = options;

  mkdirSync(stage, { recursive: true });
  for (const name of ['dist', 'specs', 'tokens']) {
    const src = join(root, name);
    if (!existsSync(src)) {
      throw new Error(`Cannot stage MCP server: missing ${src}`);
    }
    cpSync(src, join(stage, name), { recursive: true });
  }
  for (const name of ['package.json', 'package-lock.json']) {
    const src = join(root, name);
    if (!existsSync(src)) {
      throw new Error(`Cannot stage MCP server: missing ${src}`);
    }
    cpSync(src, join(stage, name));
  }

  const nmDest = join(stage, 'node_modules');
  if (nodeModulesFrom) {
    cpSync(resolve(nodeModulesFrom), nmDest, { recursive: true });
  } else if (install) {
    npmCi(stage);
  }

  const entry = join(stage, 'dist', 'index.js');
  if (!existsSync(entry)) {
    throw new Error(`Staged MCP server missing entry: ${entry}`);
  }
  return stage;
}

function defaultNpmCi(stageDir) {
  const result = spawnSync('npm', ['ci', '--omit=dev', '--ignore-scripts'], {
    cwd: stageDir,
    encoding: 'utf8',
    env: { ...process.env },
  });
  if (result.status !== 0) {
    throw new Error(
      `npm ci --omit=dev failed while staging MCP server:\n${result.stdout || ''}${result.stderr || ''}`,
    );
  }
}

export function createMcpStageDir(parentDir) {
  const base = parentDir || tmpdir();
  return mkdtempSync(join(base, 'ds-bench-mcp-'));
}

/**
 * Non-agent self-test: sandboxed process must NOT read deniedFile, MUST read allowedFile.
 * @param {{ profilePath: string, deniedFile: string, allowedFile: string, execSyncFn?: Function }} opts
 */
export function probeSandbox({
  profilePath,
  deniedFile,
  allowedFile,
  execSyncFn = defaultSandboxCat,
}) {
  const denied = execSyncFn(profilePath, deniedFile);
  const allowed = execSyncFn(profilePath, allowedFile);

  let deniedContents = '';
  try {
    deniedContents = readFileSync(deniedFile, 'utf8');
  } catch {
    /* ignore */
  }
  const allowedContents = readFileSync(allowedFile, 'utf8');
  const deniedSample = deniedContents.slice(0, Math.min(64, deniedContents.length));
  const allowedSample = allowedContents.slice(0, Math.min(32, allowedContents.length));

  // If stdout still contains the real file bytes, the deny failed.
  const leakedDenied = deniedSample.length > 0 && (denied.stdout || '').includes(deniedSample);
  const denySignal =
    denied.status !== 0 ||
    /operation not permitted|permission denied|sandbox/i.test(
      `${denied.stderr || ''}${denied.stdout || ''}${denied.error || ''}`,
    );
  const deniedBlocked = !leakedDenied && denySignal;

  const allowedOk =
    allowed.status === 0 &&
    allowedSample.length > 0 &&
    (allowed.stdout || '').includes(allowedSample);

  const ok = deniedBlocked && allowedOk;
  return {
    ok,
    deniedBlocked,
    allowedOk,
    denied,
    allowed,
    message: ok
      ? 'Sandbox probe passed: repo canary denied, workdir readable.'
      : [
          'Sandbox probe FAILED.',
          leakedDenied
            ? `  - Still able to read denied file: ${deniedFile}`
            : !deniedBlocked
              ? `  - Expected deny for ${deniedFile} (status=${denied.status})`
              : null,
          !allowedOk ? `  - Expected allow for ${allowedFile} (status=${allowed.status})` : null,
          'Aborting because sandbox is enabled. Fix the seatbelt profile or pass --no-sandbox',
          '(results with --no-sandbox are NOT valid for context comparison).',
        ]
          .filter(Boolean)
          .join('\n'),
  };
}

function defaultSandboxCat(profilePath, filePath) {
  return spawnSync(
    'sandbox-exec',
    ['-f', profilePath, '/bin/cat', filePath],
    { encoding: 'utf8' },
  );
}

/**
 * Merge runner `sandbox.denyRead` with extra CLI `--deny-read` paths.
 * Runner tokens/paths come first; CLI extras are appended (deduped after resolve).
 */
export function mergeDenyReadLists(runnerDenyRead = [], extraDenyRead = []) {
  return [...(runnerDenyRead || []), ...(extraDenyRead || [])];
}

/** Prepare profile + optional allow path for the MCP stage / workdir parent. */
export function buildRunSandboxProfile({
  sandboxConfig,
  repoRoot,
  allowPaths = [],
  extraDenyRead = [],
}) {
  const denyRead = mergeDenyReadLists(sandboxConfig.denyRead || [], extraDenyRead);
  const denyPaths = resolveDenyReadPaths(denyRead, { repoRoot });
  // Dedupe resolved paths while preserving order.
  const seen = new Set();
  const uniqueDenyPaths = denyPaths.filter((p) => {
    if (seen.has(p)) return false;
    seen.add(p);
    return true;
  });
  const profileText = generateSandboxProfile({ denyPaths: uniqueDenyPaths, allowPaths });
  return { denyPaths: uniqueDenyPaths, profileText };
}
