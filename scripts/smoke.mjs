#!/usr/bin/env node
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const serverPath = join(root, 'dist/index.js');

const child = spawn(process.execPath, [serverPath], {
  cwd: root,
  stdio: ['pipe', 'pipe', 'pipe'],
  env: { ...process.env },
});

let nextId = 1;
const pending = new Map();
let buffer = '';

child.stderr.on('data', (chunk) => {
  const text = chunk.toString();
  if (text.trim()) process.stderr.write(`[server] ${text}`);
});

child.stdout.on('data', (chunk) => {
  buffer += chunk.toString();
  let idx;
  while ((idx = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, idx).trim();
    buffer = buffer.slice(idx + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    if (msg.id != null && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    }
  }
});

function request(method, params) {
  const id = nextId++;
  const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n';
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`Timeout waiting for ${method}`));
    }, 10_000);
    pending.set(id, (msg) => {
      clearTimeout(timer);
      if (msg.error) reject(new Error(JSON.stringify(msg.error)));
      else resolve(msg.result);
    });
    child.stdin.write(payload);
  });
}

function notify(method, params) {
  child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
}

try {
  const init = await request('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'smoke', version: '0.0.0' },
  });
  notify('notifications/initialized', {});

  const toolsResult = await request('tools/list', {});
  const toolNames = (toolsResult.tools || []).map((t) => t.name).sort();
  console.log('tools:', toolNames.join(', '));

  const listed = await request('tools/call', {
    name: 'list_components',
    arguments: {},
  });
  const text = listed.content?.[0]?.text || '';
  const parsed = JSON.parse(text);
  console.log('list_components count:', parsed.count);
  console.log(
    'components:',
    parsed.components.map((c) => c.id).join(', '),
  );

  console.log('initialize server:', init.serverInfo?.name, init.serverInfo?.version);
  console.log('smoke: ok');
  child.kill();
  process.exit(0);
} catch (error) {
  console.error('smoke: fail', error);
  child.kill();
  process.exit(1);
}

// Keep readline import referenced for environments that tree-shake oddly
void createInterface;
