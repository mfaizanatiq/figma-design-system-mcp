import type { ParsedSpec } from '../parser/markdown.js';
import type { TokenIndex } from '../parser/tokens.js';

export interface ComponentSummary {
  id: string;
  name: string;
  status: string;
  category: string;
  summary: string;
  path: string;
}

export interface Source {
  readonly name: string;
  listComponents(): Promise<ComponentSummary[]>;
  getSpec(id: string): Promise<ParsedSpec>;
  getTokens(): Promise<TokenIndex>;
  writeSpec?(id: string, markdown: string): Promise<string>;
}

export interface DesignContextInput {
  /**
   * Design context from Figma MCP or an agent:
   * structured JSON, get_metadata XML, get_design_context code/markdown,
   * MCP content arrays/objects, or a combination.
   */
  context: unknown;
  /** Optional file key when fetching via REST. Use FILE_KEY when unknown. */
  fileKey?: string;
  /** Optional node id when fetching via REST. */
  nodeId?: string;
  /**
   * Optional get_variable_defs output: JSON object/string map like
   * `{"color/action/primary":"#3b82f6"}` or line-oriented `path: value` text.
   */
  variables?: unknown;
}

export interface NormalisedDesignContext {
  name?: string;
  fileKey?: string;
  nodeId?: string;
  variants: Array<{
    name?: string;
    props?: Record<string, string>;
    nodeId?: string;
  }>;
  props: Array<{ name: string; values?: string[]; defaultValue?: string }>;
  states: string[];
  tokens: Array<{ path?: string; value?: string; property?: string }>;
  anatomy: string[];
  textLayers: string[];
  rawNotes: string[];
  missing: string[];
  /** Non-fatal note about heuristic extraction or sparse input. */
  warning?: string;
}
