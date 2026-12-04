# Using alongside Figma MCP

This server is designed to run **next to** Figma’s own MCP server. Figma MCP reads the canvas; figma-design-system-mcp turns that context into durable component specs and implementation briefs.

## Typical workflow

1. Select a component or component set in Figma.
2. Use Figma MCP tools (for example design context / metadata / variables) to capture structure, properties and tokens.
3. Call `generate_spec_from_figma` with that JSON. Missing facts become TODO markers — the generator does not invent values.
4. Call `validate_spec` on the draft. Resolve errors before changing status to `published`.
5. Optionally `write_spec` into `DS_SPEC_ROOT/specs`.
6. Call `get_implementation_brief` when an agent should start coding.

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

If `FIGMA_TOKEN` is set, `generate_spec_from_figma` can set `fetchRemote: true` with a real `fileKey` and `nodeId` to pull node JSON from the Figma REST API and merge it with the agent-supplied context. Without a token, pass design-context JSON only.

## Prompts

Use the bundled MCP prompts:

- **spec-from-figma** — draft → validate → write loop
- **build-component-from-spec** — brief → implement → test loop

See `examples/` for Cursor and Claude Desktop configs that register both servers.
