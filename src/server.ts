import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { fail, jsonOk, ok } from './helpers.js';
import { createAppContext, type AppContext } from './sources/index.js';
import { getSection, parseSpecMarkdown, toSpecId } from './parser/markdown.js';
import { filterTokens } from './parser/tokens.js';
import { scaffoldSpec } from './generator/scaffold.js';
import { generateSpecFromContext } from './generator/from-figma.js';
import { buildImplementationBrief, type Framework } from './generator/implementation-brief.js';
import { validateSpec } from './validator/validate.js';
import { REQUIRED_SECTIONS } from './format.js';

export const SERVER_NAME = 'figma-design-system-mcp';
export const SERVER_VERSION = '0.1.0';

export function createServer(ctx: AppContext = createAppContext()): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

  server.registerTool(
    'list_components',
    {
      title: 'List components',
      description:
        'List component specs available under DS_SPEC_ROOT/specs. Returns id, name, status, category and summary.',
      annotations: { readOnlyHint: true },
    },
    async () => {
      try {
        const items = await ctx.source.listComponents();
        return jsonOk({
          count: items.length,
          components: items,
          ...(ctx.specRootWarning ? { warning: ctx.specRootWarning } : {}),
        });
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    'get_component_spec',
    {
      title: 'Get component spec',
      description:
        'Return the full Markdown for a component spec, or a single named section (e.g. Accessibility).',
      inputSchema: {
        id: z.string().describe('Component id or name, e.g. button or text-field.'),
        section: z
          .string()
          .optional()
          .describe(`Optional H2 section title. One of: ${REQUIRED_SECTIONS.join(', ')}.`),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id, section }) => {
      try {
        const spec = await ctx.source.getSpec(id);
        if (section) {
          const found = getSection(spec, section);
          if (!found) {
            throw new Error(
              `Section "${section}" not found on ${spec.id}. Available: ${spec.sections.map((s) => s.title).join(', ')}`,
            );
          }
          return ok(`## ${found.title}\n\n${found.content}`);
        }
        return ok(spec.raw);
      } catch (error) {
        if (ctx.specRootWarning) {
          const base =
            error instanceof Error ? error.message : typeof error === 'string' ? error : 'The request failed.';
          return fail(`${base} ${ctx.specRootWarning}`);
        }
        return fail(error);
      }
    },
  );

  server.registerTool(
    'get_tokens_by_role',
    {
      title: 'Get tokens by role',
      description:
        'Filter the design token set by semantic role, component, category or path prefix.',
      inputSchema: {
        role: z.string().optional().describe('Semantic role fragment, e.g. action.primary or spacing.'),
        component: z.string().optional().describe('Component-scoped tokens, if annotated.'),
        category: z.string().optional().describe('Top-level category, e.g. color, space, radius.'),
        pathPrefix: z.string().optional().describe('Path prefix, e.g. color.text.'),
      },
      annotations: { readOnlyHint: true },
    },
    async (query) => {
      try {
        const index = await ctx.source.getTokens();
        const tokens = filterTokens(index, query);
        return jsonOk({
          count: tokens.length,
          tokens: tokens.map((t) => ({
            path: t.path,
            value: t.value,
            type: t.type,
            role: t.role,
            category: t.category,
            component: t.component,
            description: t.description,
          })),
          ...(ctx.specRootWarning ? { warning: ctx.specRootWarning } : {}),
        });
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    'scaffold_spec',
    {
      title: 'Scaffold spec',
      description:
        'Return an empty component spec in the standard format for a new component name. Does not write to disk.',
      inputSchema: {
        name: z.string().describe('Component display name, e.g. Search field.'),
        category: z.string().optional().describe('Category such as actions, inputs, feedback.'),
        summary: z.string().optional().describe('One-line summary for front matter.'),
        library: z.string().optional().describe('Library name for front matter.'),
      },
      annotations: { readOnlyHint: true },
    },
    async (args) => {
      try {
        const result = scaffoldSpec(args);
        return ok(result.markdown);
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    'generate_spec_from_figma',
    {
      title: 'Generate spec from Figma',
      description:
        'Produce a draft component spec from Figma MCP output. Accepts: (1) structured design-context JSON, (2) get_metadata XML, (3) get_design_context React/Tailwind code or markdown, (4) MCP content arrays/objects with text parts, or a combination. Optional variables from get_variable_defs. Recommended workflow: call get_metadata for variants/structure, get_design_context for styling, get_variable_defs for tokens, then pass them together. Extraction is heuristic — review the draft. Missing facts become TODO markers; values are never invented. Returns JSON with id, missing, markdown (pass markdown to validate_spec / write_spec), and optional warning. Optionally fetch a node via Figma REST when FIGMA_TOKEN is set.',
      inputSchema: {
        context: z
          .union([z.string(), z.record(z.unknown()), z.array(z.unknown())])
          .describe(
            'Design context: structured JSON, get_metadata XML string, get_design_context code/markdown, MCP content array/object, or concatenated text.',
          ),
        fileKey: z.string().optional().describe('Figma file key. Use FILE_KEY as a placeholder when unknown.'),
        nodeId: z.string().optional().describe('Figma node id, e.g. 1:2.'),
        variables: z
          .union([z.string(), z.record(z.unknown())])
          .optional()
          .describe(
            'Optional get_variable_defs output: JSON map like {"color/action/primary":"#3b82f6"} or line-oriented path: value text.',
          ),
        fetchRemote: z
          .boolean()
          .optional()
          .describe('When true and FIGMA_TOKEN is set, fetch the node via Figma REST and merge into context.'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ context, fileKey, nodeId, variables, fetchRemote }) => {
      try {
        let mergedContext: unknown = context;
        if (fetchRemote) {
          const key = fileKey || 'FILE_KEY';
          const node = nodeId || '1:2';
          const remote = await ctx.figma.fetchNode(key, node);
          mergedContext = { local: typeof context === 'string' ? safeParse(context) : context, remote };
        }
        const normalised = ctx.figma.normalise({
          context: mergedContext,
          fileKey,
          nodeId,
          variables,
        });
        const draft = generateSpecFromContext(normalised);
        return ok(
          JSON.stringify(
            {
              id: draft.id,
              missing: draft.missing,
              markdown: draft.markdown,
              ...(normalised.warning ? { warning: normalised.warning } : {}),
            },
            null,
            2,
          ),
        );
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    'validate_spec',
    {
      title: 'Validate spec',
      description:
        'Validate a component spec (by id or raw Markdown) against required sections, front matter, token references, states, accessibility and content rules. Returns rule IDs and severities. Optional quality=true adds a 0–100 quality object (see docs/spec-quality-checklist.md).',
      inputSchema: {
        id: z.string().optional().describe('Existing component id to load and validate.'),
        markdown: z.string().optional().describe('Raw Markdown to validate instead of loading by id.'),
        quality: z
          .boolean()
          .optional()
          .describe('When true, also return a quality score (0–100) and per-dimension results.'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id, markdown, quality }) => {
      try {
        if (!id && !markdown) throw new Error('Provide id or markdown.');
        const tokens = await ctx.source.getTokens();
        const spec = markdown
          ? parseSpecMarkdown(markdown, id ? toSpecId(id) : undefined)
          : await ctx.source.getSpec(id!);
        const result = validateSpec(spec, tokens, { quality: Boolean(quality) });
        return jsonOk({ id: spec.id, ...result });
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    'get_implementation_brief',
    {
      title: 'Get implementation brief',
      description:
        'Turn a component spec into an agent-ready build plan: props API, states, tokens, accessibility, tests and acceptance checklist.',
      inputSchema: {
        id: z.string().describe('Component id, e.g. button.'),
        framework: z
          .enum(['react', 'web-components', 'swiftui', 'compose', 'generic'])
          .optional()
          .describe('Target framework for the brief. Defaults to generic.'),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ id, framework }) => {
      try {
        const spec = await ctx.source.getSpec(id);
        const tokens = await ctx.source.getTokens();
        const brief = buildImplementationBrief(spec, {
          framework: (framework as Framework | undefined) || 'generic',
          tokens,
        });
        return ok(brief.markdown);
      } catch (error) {
        return fail(error);
      }
    },
  );

  server.registerTool(
    'write_spec',
    {
      title: 'Write spec',
      description:
        'Write a component spec Markdown file into DS_SPEC_ROOT/specs. Path traversal is blocked. This mutates the filesystem.',
      inputSchema: {
        id: z.string().describe('Component id / filename stem, e.g. button.'),
        markdown: z.string().describe('Full Markdown including YAML front matter.'),
      },
      annotations: { readOnlyHint: false },
    },
    async ({ id, markdown }) => {
      try {
        if (!ctx.local.writeSpec) throw new Error('Active source does not support write_spec.');
        const path = await ctx.local.writeSpec(id, markdown);
        return jsonOk({ written: true, path, id: toSpecId(id) });
      } catch (error) {
        return fail(error);
      }
    },
  );

  // Resources
  server.registerResource(
    'spec-format',
    'spec://format',
    {
      description: 'Component spec format documentation (sections, front matter, rules).',
      mimeType: 'text/markdown',
    },
    async (uri) => {
      const text = await readDoc(ctx, 'spec-format.md');
      return { contents: [{ uri: uri.href, mimeType: 'text/markdown', text }] };
    },
  );

  server.registerResource(
    'tokens',
    'spec://tokens',
    {
      description: 'Bundled design token set as JSON.',
      mimeType: 'application/json',
    },
    async (uri) => {
      const index = await ctx.source.getTokens();
      const text = JSON.stringify(
        Object.fromEntries([...index.byPath.entries()].map(([path, t]) => [path, { $value: t.value, $type: t.type, role: t.role }])),
        null,
        2,
      );
      return { contents: [{ uri: uri.href, mimeType: 'application/json', text }] };
    },
  );

  server.registerResource(
    'component-spec',
    new ResourceTemplate('spec://{id}', {
      list: async () => {
        const items = await ctx.source.listComponents();
        return {
          resources: items.map((c) => ({
            uri: `spec://${c.id}`,
            name: c.name,
            description: c.summary,
            mimeType: 'text/markdown',
          })),
        };
      },
      complete: {
        id: async (value) => {
          const items = await ctx.source.listComponents();
          return items.map((c) => c.id).filter((id) => id.startsWith(value));
        },
      },
    }),
    {
      description: 'A single component spec as Markdown. Example: spec://button',
      mimeType: 'text/markdown',
    },
    async (uri, variables) => {
      const id = String(variables.id || '');
      const spec = await ctx.source.getSpec(id);
      return { contents: [{ uri: uri.href, mimeType: 'text/markdown', text: spec.raw }] };
    },
  );

  // Prompts
  server.registerPrompt(
    'spec-from-figma',
    {
      title: 'Spec from Figma',
      description:
        'Guide for drafting a component spec from Figma MCP design context, then validating it.',
      argsSchema: {
        component: z.string().optional().describe('Component name if already known.'),
      },
    },
    async ({ component }) => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: [
              'You have figma-design-system-mcp and Figma MCP available together.',
              component ? `Target component: ${component}.` : 'Identify the component from the Figma selection.',
              '',
              '1. Use Figma MCP: get_metadata for variants/structure, get_design_context for styling, get_variable_defs for tokens.',
              '2. Call generate_spec_from_figma with those outputs together (context + optional variables). Argument: context (required), optional fileKey, nodeId, variables. Do not invent missing values. Extraction is heuristic — review the draft.',
              '3. The tool returns JSON with id, missing, markdown (and optional warning). Pass markdown to validate_spec; resolve every error.',
              '4. Optionally write_spec with id and markdown when the draft is ready for review.',
              '5. Keep one Markdown file per component; treat the spec as source of truth for implementation.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'build-component-from-spec',
    {
      title: 'Build component from spec',
      description: 'Guide for implementing a component from its Markdown spec.',
      argsSchema: {
        id: z.string().describe('Component id, e.g. button.'),
        framework: z.string().optional().describe('Target framework, e.g. react.'),
      },
    },
    async ({ id, framework }) => ({
      messages: [
        {
          role: 'user' as const,
          content: {
            type: 'text' as const,
            text: [
              `Implement the "${id}" component from its design-system spec.`,
              '',
              `1. Call get_component_spec with id "${id}".`,
              `2. Call get_implementation_brief with id "${id}"${framework ? ` and framework "${framework}"` : ''}.`,
              '3. Call get_tokens_by_role for tokens referenced in the spec.',
              '4. Call validate_spec first if the status is draft; do not build from a failing published gate.',
              '5. Implement against the brief: props API, states, tokens, accessibility, content rules.',
              '6. Write the tests listed in the brief and tick the acceptance checklist.',
            ].join('\n'),
          },
        },
      ],
    }),
  );

  return server;
}

async function readDoc(ctx: AppContext, name: string): Promise<string> {
  try {
    return await readFile(join(ctx.docsPath, name), 'utf8');
  } catch {
    return `# ${name}\n\nDocumentation file not found in package docs/.`;
  }
}

function safeParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { rawText: text };
  }
}
