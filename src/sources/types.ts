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
  /** Raw JSON string or object from Figma MCP / design-context tools. */
  context: unknown;
  /** Optional file key when fetching via REST. */
  fileKey?: string;
  /** Optional node id when fetching via REST. */
  nodeId?: string;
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
}
