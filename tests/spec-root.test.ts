import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { loadConfig, specRootWarning } from '../src/config.js';
import { createAppContext } from '../src/sources/index.js';
import { LocalSource } from '../src/sources/local.js';
import { createServer } from '../src/server.js';

const temps: string[] = [];

afterEach(() => {
  while (temps.length) {
    const dir = temps.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  temps.push(dir);
  return dir;
}

const SAMPLE_SPEC = `---
library: Example Design System
component: Probe
componentVersion: 1.0
specRevision: 1
updated: 2026-12-04
status: draft
category: actions
summary: Probe component
---

# Probe

## Purpose

Probe.

## Anatomy

- Root

## Variants and props

| Prop | Type | Default | Notes |
| --- | --- | --- | --- |
| label | string | — | Required |

## States

- default

## Token bindings

| Property | Token |
| --- | --- |
| colour | color.text.primary |

## Content rules

- Keep it short.

## Accessibility

- Role: button

## Code mapping

| Platform | Name |
| --- | --- |
| React | Probe |

## Acceptance criteria

- [ ] Renders
`;

async function callTool(ctxEnv: NodeJS.ProcessEnv, name: string, args: Record<string, unknown> = {}) {
  const ctx = createAppContext({ ...process.env, ...ctxEnv });
  const server = createServer(ctx);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0.0.0' });
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  const result = await client.callTool({ name, arguments: args });
  await client.close();
  await server.close();
  return result;
}

function toolText(result: { content?: Array<{ type: string; text?: string }> }): string {
  const part = result.content?.find((c) => c.type === 'text');
  return part?.text || '';
}

describe('DS_SPEC_ROOT configuration', () => {
  it('treats whitespace-only DS_SPEC_ROOT as unset', () => {
    const config = loadConfig({ DS_SPEC_ROOT: '   \t  ' });
    expect(config.specRootFromEnv).toBe(false);
    expect(specRootWarning(config)).toBeUndefined();
  });

  it('warns when DS_SPEC_ROOT does not exist', () => {
    const missing = resolve('/absolute/path/to/your/design-system');
    const config = loadConfig({ DS_SPEC_ROOT: missing });
    expect(config.specRootFromEnv).toBe(true);
    expect(config.specRoot).toBe(missing);
    const warning = specRootWarning(config);
    expect(warning).toContain(`DS_SPEC_ROOT "${missing}" does not exist`);
    expect(warning).toMatch(/Create specs\/ and tokens\//);
    expect(warning).toMatch(/unset DS_SPEC_ROOT/);
  });

  it('warns when specs/ or tokens/ is missing under an existing root', () => {
    const root = tempDir('ds-spec-root-partial-');
    mkdirSync(join(root, 'specs'));
    // tokens/ intentionally missing
    const config = loadConfig({ DS_SPEC_ROOT: root });
    const warning = specRootWarning(config);
    expect(warning).toContain(`DS_SPEC_ROOT "${resolve(root)}" is missing specs/ and/or tokens/`);
  });

  it('returns no warning for a complete root', () => {
    const root = tempDir('ds-spec-root-ok-');
    mkdirSync(join(root, 'specs'));
    mkdirSync(join(root, 'tokens'));
    const config = loadConfig({ DS_SPEC_ROOT: root });
    expect(specRootWarning(config)).toBeUndefined();
  });

  it('createAppContext surfaces the warning', () => {
    const missing = join(tempDir('ds-spec-ctx-'), 'nope');
    const ctx = createAppContext({ DS_SPEC_ROOT: missing });
    expect(ctx.specRootWarning).toBeDefined();
    expect(ctx.specRootWarning).toContain('does not exist');
  });
});

describe('LocalSource writeSpec with missing root', () => {
  it('refuses to create DS_SPEC_ROOT when it does not exist', async () => {
    const missing = join(tempDir('ds-write-missing-'), 'does-not-exist');
    const source = new LocalSource(join(missing, 'specs'), join(missing, 'tokens'));
    await expect(source.writeSpec('probe', SAMPLE_SPEC)).rejects.toThrow(/does not exist/);
  });

  it('creates specs/ inside an existing DS_SPEC_ROOT', async () => {
    const root = tempDir('ds-write-ok-');
    mkdirSync(join(root, 'tokens'));
    // specs/ intentionally missing
    const source = new LocalSource(join(root, 'specs'), join(root, 'tokens'));
    const path = await source.writeSpec('probe', SAMPLE_SPEC);
    expect(path).toBe(join(root, 'specs', 'probe.md'));
    expect(readFileSync(path, 'utf8')).toContain('# Probe');
  });
});

describe('tools when DS_SPEC_ROOT is missing', () => {
  it('list_components returns count 0 with warning', async () => {
    const missing = join(tempDir('ds-tool-list-'), 'gone');
    const result = await callTool({ DS_SPEC_ROOT: missing }, 'list_components');
    const parsed = JSON.parse(toolText(result));
    expect(parsed.count).toBe(0);
    expect(parsed.components).toEqual([]);
    expect(parsed.warning).toContain('does not exist');
  });

  it('get_component_spec includes the hint in the error', async () => {
    const missing = join(tempDir('ds-tool-get-'), 'gone');
    const result = await callTool({ DS_SPEC_ROOT: missing }, 'get_component_spec', { id: 'button' });
    expect(result.isError).toBe(true);
    const text = toolText(result);
    expect(text).toMatch(/No spec found/);
    expect(text).toContain('does not exist');
  });

  it('get_tokens_by_role returns empty with warning', async () => {
    const missing = join(tempDir('ds-tool-tokens-'), 'gone');
    const result = await callTool({ DS_SPEC_ROOT: missing }, 'get_tokens_by_role', {});
    const parsed = JSON.parse(toolText(result));
    expect(parsed.count).toBe(0);
    expect(parsed.tokens).toEqual([]);
    expect(parsed.warning).toContain('does not exist');
  });

  it('write_spec fails clearly when the root is missing', async () => {
    const missing = join(tempDir('ds-tool-write-'), 'gone');
    const result = await callTool(
      { DS_SPEC_ROOT: missing },
      'write_spec',
      { id: 'probe', markdown: SAMPLE_SPEC },
    );
    expect(result.isError).toBe(true);
    expect(toolText(result)).toContain('does not exist');
  });
});
