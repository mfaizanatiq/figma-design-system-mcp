# Using alongside Figma MCP

This server is designed to run **next to** Figma’s own MCP server. Figma MCP reads the canvas; figma-design-system-mcp turns that context into durable component specs and implementation briefs.

## Typical workflow

1. Select a component or component set in Figma.
2. Use Figma MCP tools:
   - `get_metadata` — variants and structure (XML)
   - `get_design_context` — styling as React/Tailwind code or markdown
   - `get_variable_defs` — token name → value maps
3. Call `generate_spec_from_figma` with those outputs together (`context` plus optional `variables`). Missing facts become TODO markers — the generator does not invent values.
4. The tool returns JSON with `id`, `missing`, and `markdown` (plus optional `warning`). Pass `markdown` straight to `validate_spec`. Resolve errors before changing status to `published`.
5. Optionally `write_spec` with `id` and `markdown` into `DS_SPEC_ROOT/specs`.
6. Call `get_implementation_brief` when an agent should start coding.

Extraction from Figma MCP output is **heuristic**. Always review the draft before treating it as source of truth.

## Accepted `context` shapes

`generate_spec_from_figma` detects shapes automatically:

| Source | Shape |
| --- | --- |
| Agent-built / fixture | Structured design-context JSON (see `examples/design-context-fixture.json`) |
| `get_metadata` | XML with `frame` / `symbol` / `instance` / `text` / … nodes |
| `get_design_context` | React + Tailwind code or markdown (including `var(--name, fallback)` classes) |
| MCP envelopes | Content arrays/objects with `text` parts |
| Combined | Concatenated XML + code, or JSON wrapping text payloads |

Optional `variables` accepts `get_variable_defs` maps such as `{"color/action/primary":"#3b82f6"}` or line-oriented `path: value` text.

## What each server owns

| Concern | Figma MCP | figma-design-system-mcp |
| --- | --- | --- |
| Live selection / nodes | yes | no |
| Design-context capture | yes | normalises what you pass in |
| Spec Markdown lifecycle | no | yes |
| Token lookup by role | variables in file | semantic token set under `tokens/` |
| Validation gates | no | yes |
| Implementation brief | no | yes |

## Optional REST fetch

If `FIGMA_TOKEN` is set, `generate_spec_from_figma` can set `fetchRemote: true` with a real `fileKey` and `nodeId` to pull node JSON from the Figma REST API and merge it with the agent-supplied context. Without a token, pass metadata / design-context / variables only.

## Prompts

Use the bundled MCP prompts (argument names match `src/server.ts`):

- **spec-from-figma** — args: optional `component`. Draft → validate → write loop.
- **build-component-from-spec** — args: required `id`, optional `framework`. Brief → implement → test loop.

See `examples/` for Cursor and Claude Desktop configs that register both servers.
