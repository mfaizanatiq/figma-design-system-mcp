import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  cursorProjectCacheName,
  cursorProjectCachePath,
  escapeSbPath,
  generateSandboxProfile,
  resolveDenyReadPaths,
  resolveSandboxState,
  wrapCommandWithSandbox,
  writeSandboxProfile,
  stageMcpServer,
  probeSandbox,
  buildRunSandboxProfile,
  mergeDenyReadLists,
} from '../eval/sandbox.mjs';
import { parseArgs } from '../eval/run.mjs';
import { provisionAgentWorkdir, removeDir, listFilesRecursive } from '../eval/workdir.mjs';

const root = join(import.meta.dirname, '..');
const dirs: string[] = [];

afterEach(() => {
  while (dirs.length) {
    removeDir(dirs.pop());
  }
});

function tempDir(prefix: string) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  dirs.push(dir);
  return dir;
}

describe('sandbox profile generation', () => {
  it('derives Cursor project cache folder from absolute path', () => {
    const abs = '/Users/example/Documents/projects/figma-design-system-mcp';
    expect(cursorProjectCacheName(abs)).toBe(
      'Users-example-Documents-projects-figma-design-system-mcp',
    );
    expect(cursorProjectCachePath(abs, '/tmp/.cursor/projects')).toBe(
      '/tmp/.cursor/projects/Users-example-Documents-projects-figma-design-system-mcp',
    );
  });

  it('resolves denyRead tokens to absolute paths', () => {
    const repoRoot = '/Users/me/Documents/projects/figma-design-system-mcp';
    const paths = resolveDenyReadPaths(
      ['{repoRoot}', '{repoParent}', '{cursorProjectCache}'],
      { repoRoot, home: '/Users/me' },
    );
    expect(paths[0]).toBe(resolve(repoRoot));
    expect(paths[1]).toBe(resolve('/Users/me/Documents/projects'));
    expect(paths[2]).toBe(
      join(
        '/Users/me/.cursor/projects',
        'Users-me-Documents-projects-figma-design-system-mcp',
      ),
    );
  });

  it('merges runner denyRead with CLI --deny-read extras', () => {
    expect(mergeDenyReadLists(['{repoRoot}'], ['~/.codex', '/tmp/e2e-clone'])).toEqual([
      '{repoRoot}',
      '~/.codex',
      '/tmp/e2e-clone',
    ]);
    const { denyPaths, profileText } = buildRunSandboxProfile({
      sandboxConfig: {
        denyRead: ['{repoRoot}', '{repoParent}', '{cursorProjectCache}'],
      },
      repoRoot: '/Users/me/Documents/projects/figma-design-system-mcp',
      extraDenyRead: ['~/.codex', '/tmp/e2e-clone'],
    });
    expect(denyPaths).toContain(resolve('/Users/me/Documents/projects/figma-design-system-mcp'));
    expect(denyPaths.some((p) => p.endsWith('/.codex') || p.includes('/.codex'))).toBe(true);
    expect(denyPaths).toContain(resolve('/tmp/e2e-clone'));
    expect(profileText).toContain('(deny file-read* (subpath "/tmp/e2e-clone"))');
  });

  it('parseArgs collects repeatable --deny-read paths', () => {
    const args = parseArgs([
      '--deny-read',
      '~/.codex',
      '--deny-read',
      '~/.npm/_npx',
      '--tasks',
      'confirm-delete',
    ]);
    expect(args.denyRead).toEqual(['~/.codex', '~/.npm/_npx']);
    expect(args.tasks).toEqual(['confirm-delete']);
  });

  it('escapes quotes and backslashes in seatbelt paths', () => {
    expect(escapeSbPath('/tmp/odd"name')).toBe('/tmp/odd\\"name');
    expect(escapeSbPath('C:\\repo')).toBe('C:\\\\repo');
  });

  it('emits deny rules with escaped paths and optional allows', () => {
    const text = generateSandboxProfile({
      denyPaths: ['/Users/me/proj', '/tmp/odd"path'],
      allowPaths: ['/var/folders/stage'],
    });
    expect(text).toContain('(version 1)');
    expect(text).toContain('(allow default)');
    expect(text).toContain('(deny file-read* (subpath "/Users/me/proj"))');
    expect(text).toContain('(deny file-read* (subpath "/tmp/odd\\"path"))');
    expect(text).toContain('(allow file-read* (subpath "/var/folders/stage"))');
  });

  it('writes a profile file and wraps commands with sandbox-exec -f', () => {
    const dir = tempDir('ds-bench-sb-');
    const profilePath = writeSandboxProfile(dir, generateSandboxProfile({ denyPaths: ['/x'] }));
    expect(existsSync(profilePath)).toBe(true);
    const wrapped = wrapCommandWithSandbox('my-agent --workspace /tmp/w', profilePath);
    expect(wrapped.startsWith('sandbox-exec -f ')).toBe(true);
    expect(wrapped).toContain(profilePath);
    expect(wrapped.endsWith('my-agent --workspace /tmp/w')).toBe(true);
  });
});

describe('sandbox resolve state', () => {
  const runner = {
    sandbox: {
      type: 'macos-sandbox-exec',
      denyRead: ['{repoRoot}', '{repoParent}', '{cursorProjectCache}'],
      allowStaging: true,
    },
  };

  it('enables on darwin when configured', () => {
    const state = resolveSandboxState(runner, { platform: 'darwin' });
    expect(state.enabled).toBe(true);
    expect(state.warnings).toEqual([]);
  });

  it('disables with a loud warning on --no-sandbox', () => {
    const state = resolveSandboxState(runner, { noSandbox: true, platform: 'darwin' });
    expect(state.enabled).toBe(false);
    expect(state.warnings.join('\n')).toMatch(/NOT valid for context/);
  });

  it('disables with a loud warning on non-darwin', () => {
    const state = resolveSandboxState(runner, { platform: 'linux' });
    expect(state.enabled).toBe(false);
    expect(state.warnings.join('\n')).toMatch(/only supported on darwin/);
    expect(state.warnings.join('\n')).toMatch(/Docker/);
  });

  it('is off when runner has no sandbox section', () => {
    expect(resolveSandboxState({}, { platform: 'darwin' }).enabled).toBe(false);
  });
});

describe('MCP staging layout', () => {
  it('copies dist, package.json, specs, tokens (install skipped)', () => {
    const stage = tempDir('ds-bench-mcp-stage-');
    stageMcpServer(root, stage, { install: false });
    expect(existsSync(join(stage, 'dist/index.js'))).toBe(true);
    expect(existsSync(join(stage, 'package.json'))).toBe(true);
    expect(existsSync(join(stage, 'package-lock.json'))).toBe(true);
    expect(existsSync(join(stage, 'specs/button.md'))).toBe(true);
    expect(existsSync(join(stage, 'tokens/base.json'))).toBe(true);
    expect(existsSync(join(stage, 'node_modules'))).toBe(false);
  });

  it('accepts a prebuilt node_modules copy', () => {
    const stage = tempDir('ds-bench-mcp-nm-');
    const nm = tempDir('ds-bench-fake-nm-');
    mkdirSync(join(nm, 'zod'), { recursive: true });
    writeFileSync(join(nm, 'zod/package.json'), '{"name":"zod"}\n');
    stageMcpServer(root, stage, { install: false, nodeModulesFrom: nm });
    expect(existsSync(join(stage, 'node_modules/zod/package.json'))).toBe(true);
  });

  it('points agent mcp.json at the staged server', () => {
    const stage = tempDir('ds-bench-mcp-stage2-');
    stageMcpServer(root, stage, { install: false });
    const workdir = tempDir('ds-bench-mcp-wd-');
    provisionAgentWorkdir(workdir, 'specs', { mcpStageDir: stage });
    const mcp = JSON.parse(readFileSync(join(workdir, '.cursor/mcp.json'), 'utf8'));
    const server = mcp.mcpServers['figma-design-system-mcp'];
    expect(server.args[0]).toBe(resolve(stage, 'dist/index.js'));
    expect(server.env.DS_SPEC_ROOT).toBe(resolve(stage));
    expect(listFilesRecursive(workdir)).toContain('.cursor/mcp.json');
  });
});

describe('sandbox probe', () => {
  it('passes when deny leaks nothing and allow reads work (mocked exec)', () => {
    const dir = tempDir('ds-bench-probe-');
    const denied = join(dir, 'secret.txt');
    const allowed = join(dir, 'ok.txt');
    writeFileSync(denied, 'SECRET_CANARY_CONTENT\n');
    writeFileSync(allowed, 'ALLOWED_CANARY\n');
    const profilePath = writeSandboxProfile(
      dir,
      generateSandboxProfile({ denyPaths: [dir] }),
    );

    const result = probeSandbox({
      profilePath,
      deniedFile: denied,
      allowedFile: allowed,
      execSyncFn: (_profile: string, file: string) => {
        if (file === denied) {
          return { status: 1, stdout: '', stderr: 'Operation not permitted\n' };
        }
        return { status: 0, stdout: readFileSync(file, 'utf8'), stderr: '' };
      },
    });
    expect(result.ok).toBe(true);
    expect(result.message).toMatch(/passed/i);
  });

  it('fails when denied file contents leak', () => {
    const dir = tempDir('ds-bench-probe-fail-');
    const denied = join(dir, 'secret.txt');
    const allowed = join(dir, 'ok.txt');
    writeFileSync(denied, 'SECRET_CANARY_CONTENT\n');
    writeFileSync(allowed, 'ALLOWED_CANARY\n');
    const result = probeSandbox({
      profilePath: join(dir, 'unused.sb'),
      deniedFile: denied,
      allowedFile: allowed,
      execSyncFn: (_profile: string, file: string) => ({
        status: 0,
        stdout: readFileSync(file, 'utf8'),
        stderr: '',
      }),
    });
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/FAILED/);
  });

  it('runs a real sandbox-exec probe on darwin', () => {
    if (process.platform !== 'darwin') return;
    const parent = tempDir('ds-bench-real-probe-');
    const work = join(parent, 'work');
    mkdirSync(work);
    const allowed = join(work, 'canary.txt');
    writeFileSync(allowed, 'workdir-ok\n');
    const denied = join(root, 'package.json');
    const { profileText } = buildRunSandboxProfile({
      sandboxConfig: {
        denyRead: ['{repoRoot}', '{repoParent}', '{cursorProjectCache}'],
      },
      repoRoot: root,
      allowPaths: [parent],
    });
    const profilePath = writeSandboxProfile(parent, profileText);
    const result = probeSandbox({
      profilePath,
      deniedFile: denied,
      allowedFile: allowed,
    });
    expect(result.ok, result.message).toBe(true);
  });
});

describe('manifest sandbox flag and report header', () => {
  it('dry-run stamps sandbox true|false into the plan JSON', () => {
    const result = spawnSync(
      process.execPath,
      ['eval/run.mjs', '--dry-run', '--agent', 'cursor-agent', '--tasks', 'confirm-delete'],
      { cwd: root, encoding: 'utf8', timeout: 120_000 },
    );
    expect(result.status, result.stderr || result.stdout).toBe(0);
    expect(result.stdout).toMatch(/sandbox: (on|off)/);
    const onDarwin = process.platform === 'darwin';
    if (onDarwin) {
      expect(result.stdout).toMatch(/"sandbox": true/);
    } else {
      expect(result.stdout).toMatch(/"sandbox": false/);
    }
  });

  it('--no-sandbox stamps sandbox false and prints the validity warning', () => {
    const result = spawnSync(
      process.execPath,
      [
        'eval/run.mjs',
        '--dry-run',
        '--no-sandbox',
        '--agent',
        'cursor-agent',
        '--tasks',
        'confirm-delete',
      ],
      { cwd: root, encoding: 'utf8', timeout: 120_000 },
    );
    expect(result.status, result.stderr || result.stdout).toBe(0);
    expect(result.stderr || result.stdout).toMatch(/NOT valid for context/);
    expect(result.stdout).toMatch(/"sandbox": false/);
    expect(result.stdout).toMatch(/sandbox: off/);
  });

  it('report header shows sandbox on/off from manifest', () => {
    const runDir = tempDir('ds-bench-report-');
    writeFileSync(
      join(runDir, 'manifest.json'),
      JSON.stringify({
        createdAt: '2026-12-04T00:00:00.000Z',
        agent: 'cursor-agent',
        model: null,
        sandbox: true,
      }),
    );
    writeFileSync(join(runDir, 'results.json'), '[]');
    const result = spawnSync(process.execPath, ['eval/report.mjs', runDir], {
      cwd: root,
      encoding: 'utf8',
    });
    expect(result.status, result.stderr || result.stdout).toBe(0);
    expect(result.stdout).toMatch(/- sandbox: on/);

    writeFileSync(
      join(runDir, 'manifest.json'),
      JSON.stringify({
        createdAt: '2026-12-04T00:00:00.000Z',
        agent: 'cursor-agent',
        model: null,
        sandbox: false,
      }),
    );
    const off = spawnSync(process.execPath, ['eval/report.mjs', runDir], {
      cwd: root,
      encoding: 'utf8',
    });
    expect(off.status).toBe(0);
    expect(off.stdout).toMatch(/- sandbox: off/);
  });
});
