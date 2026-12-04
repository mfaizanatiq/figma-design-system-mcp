# Architecture

## Overview

```
AI client (Cursor / Claude Desktop / …)
        │  stdio MCP
        ▼
figma-design-system-mcp
        │
        ├── LocalSource  → specs/*.md + tokens/*.json
        └── FigmaSource  → normalise Figma MCP payloads
                           (JSON / get_metadata XML / get_design_context code /
                            MCP text envelopes / variables)
                           (+ optional REST when FIGMA_TOKEN is set)
```

Configuration:

- `DS_SPEC_ROOT` — folder containing `specs/` and `tokens/` (defaults to the package root / bundled examples)
- `FIGMA_TOKEN` — optional Figma personal access token

## Source interface

`src/sources/types.ts` defines a small `Source` interface:

- `listComponents()`
- `getSpec(id)`
- `getTokens()`
- optional `writeSpec(id, markdown)`

`LocalSource` is the default. `FigmaSource` is an adapter for inbound design-context (and REST), not a full second catalogue — specs still live on disk as Markdown. Shape detection and parsing live in `src/sources/figma-parsers.ts` (tolerant regex/tokenisers; no heavy XML/HTML dependencies).

## Adding an adapter

1. Implement `Source` (or a specialised helper like `FigmaSource`).
2. Parse into `ParsedSpec` / `TokenIndex`, or normalise to `NormalisedDesignContext` for generation.
3. Wire the adapter in `createAppContext()` or behind an env flag.
4. Keep path-traversal guards on any write path.

Suggested future adapters: Storybook (CSF), Tokens Studio exports, code-first prop tables.

## Tool surface

| Tool | Read-only | Role |
| --- | --- | --- |
| `list_components` | yes | Catalogue |
| `get_component_spec` | yes | Read Markdown / section |
| `get_tokens_by_role` | yes | Token query |
| `scaffold_spec` | yes | Empty standard draft |
| `generate_spec_from_figma` | yes | Figma MCP outputs → draft Markdown (`id`, `missing`, `markdown`) |
| `validate_spec` | yes | Rule gates |
| `get_implementation_brief` | yes | Spec → build plan |
| `write_spec` | **no** | Persist under `specs/` |

`generate_spec_from_figma` accepts structured JSON, `get_metadata` XML, `get_design_context` code/markdown, MCP content envelopes, optional `variables` from `get_variable_defs`, or combinations. Extraction is heuristic; the response markdown is ready for `validate_spec` / `write_spec`.

## Resources and prompts

- Resources: `spec://format`, `spec://tokens`, `spec://{id}`
- Prompts: `spec-from-figma` (optional arg `component`), `build-component-from-spec` (required `id`, optional `framework`)

## Build

TypeScript ESM → `tsc` → `dist/`. The bin entry `figma-design-system-mcp` runs `dist/index.js` over stdio.
