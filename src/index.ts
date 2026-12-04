#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createAppContext } from './sources/index.js';
import { createServer } from './server.js';

const ctx = createAppContext();
if (ctx.specRootWarning) {
  // STDERR only — stdout is the MCP JSON-RPC stream.
  process.stderr.write(`${ctx.specRootWarning}\n`);
}
const server = createServer(ctx);
await server.connect(new StdioServerTransport());
