#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createAppContext } from './sources/index.js';
import { createServer } from './server.js';

const ctx = createAppContext();
const server = createServer(ctx);
await server.connect(new StdioServerTransport());
