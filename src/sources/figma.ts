import type { DesignContextInput, NormalisedDesignContext } from './types.js';
import {
  parseDesignContextInput,
  type PartialDesignContext,
} from './figma-parsers.js';

/**
 * Optional adapter that normalises Figma MCP / design-context payloads
 * and can fetch a node via the Figma REST API when FIGMA_TOKEN is set.
 *
 * Accepted context shapes (detected automatically):
 * - structured design-context JSON (see examples/design-context-fixture.json)
 * - get_metadata XML (frame/symbol/instance/…)
 * - get_design_context React/Tailwind code or markdown
 * - MCP content arrays/objects with text parts
 * - combinations / concatenations of the above
 */
export class FigmaSource {
  readonly name = 'figma';

  constructor(private readonly token?: string) {}

  hasRestAccess(): boolean {
    return Boolean(this.token);
  }

  /** Normalise agent-supplied design-context into a stable shape. */
  normalise(input: DesignContextInput): NormalisedDesignContext {
    const { partial, warning } = parseDesignContextInput(input.context, {
      fileKey: input.fileKey,
      nodeId: input.nodeId,
      variables: input.variables,
    });

    return toNormalised(partial, input, warning);
  }

  /** Fetch a node via Figma REST when a token is configured. */
  async fetchNode(fileKey: string, nodeId: string): Promise<unknown> {
    if (!this.token) {
      throw new Error('FIGMA_TOKEN is not set. Pass design-context JSON instead, or set the token.');
    }
    if (!fileKey || fileKey === 'FILE_KEY') {
      throw new Error('A real Figma file key is required for REST fetch.');
    }
    const ids = encodeURIComponent(nodeId);
    const url = `https://api.figma.com/v1/files/${encodeURIComponent(fileKey)}/nodes?ids=${ids}`;
    const res = await fetch(url, {
      headers: { 'X-Figma-Token': this.token },
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      throw new Error(`Figma REST request failed with status ${res.status}.`);
    }
    return res.json();
  }
}

function toNormalised(
  partial: PartialDesignContext,
  input: DesignContextInput,
  warning?: string,
): NormalisedDesignContext {
  const missing: string[] = [];
  const name = partial.name;
  const fileKey = input.fileKey || partial.fileKey;
  const nodeId = input.nodeId || partial.nodeId;

  if (!name) missing.push('component name');
  if (!fileKey) missing.push('fileKey');
  if (!nodeId) missing.push('nodeId');
  if (partial.variants.length === 0) missing.push('variants');
  if (partial.props.length === 0) missing.push('props / component properties');
  if (partial.tokens.length === 0) missing.push('token bindings');
  if (partial.anatomy.length === 0) missing.push('anatomy / child layers');
  if (partial.states.length === 0) missing.push('interaction states');

  let finalWarning = warning;
  if (!partial.recognized && missing.length >= 5) {
    finalWarning =
      warning ||
      'No usable design-context facts were extracted; the draft is mostly TODO markers. Pass get_metadata XML, get_design_context code, structured JSON, and/or variables.';
  }

  return {
    name,
    fileKey,
    nodeId,
    variants: partial.variants,
    props: partial.props,
    states: partial.states,
    tokens: partial.tokens,
    anatomy: partial.anatomy,
    textLayers: partial.textLayers,
    rawNotes: partial.rawNotes,
    missing,
    warning: finalWarning,
  };
}
