import type { DesignContextInput, NormalisedDesignContext } from './types.js';

/**
 * Optional adapter that normalises Figma MCP / design-context JSON
 * and can fetch a node via the Figma REST API when FIGMA_TOKEN is set.
 */
export class FigmaSource {
  readonly name = 'figma';

  constructor(private readonly token?: string) {}

  hasRestAccess(): boolean {
    return Boolean(this.token);
  }

  /** Normalise agent-supplied design-context JSON into a stable shape. */
  normalise(input: DesignContextInput): NormalisedDesignContext {
    const ctx = typeof input.context === 'string' ? safeJsonParse(input.context) : input.context;
    const root = asRecord(ctx) ?? {};
    const missing: string[] = [];
    const rawNotes: string[] = [];

    const name =
      asString(root.name) ||
      asString(root.componentName) ||
      asString(root.component) ||
      undefined;

    const fileKey =
      input.fileKey ||
      asString(root.fileKey) ||
      asString(root.file_key) ||
      undefined;

    const nodeId =
      input.nodeId ||
      asString(root.nodeId) ||
      asString(root.node_id) ||
      asString(root.id) ||
      undefined;

    if (!name) missing.push('component name');
    if (!fileKey) missing.push('fileKey');
    if (!nodeId) missing.push('nodeId');

    const variants = collectVariants(root);
    const props = collectProps(root, variants);
    const states = collectStates(root, variants, props);
    const tokens = collectTokens(root);
    const anatomy = collectAnatomy(root);
    const textLayers = collectText(root);

    if (variants.length === 0) missing.push('variants');
    if (props.length === 0) missing.push('props / component properties');
    if (tokens.length === 0) missing.push('token bindings');
    if (anatomy.length === 0) missing.push('anatomy / child layers');
    if (states.length === 0) missing.push('interaction states');

    if (asString(root.notes)) rawNotes.push(asString(root.notes)!);
    if (asString(root.summary)) rawNotes.push(asString(root.summary)!);

    return {
      name,
      fileKey,
      nodeId,
      variants,
      props,
      states,
      tokens,
      anatomy,
      textLayers,
      rawNotes,
      missing,
    };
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

function safeJsonParse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { rawText: text };
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function collectVariants(root: Record<string, unknown>) {
  const from =
    asArray(root.variants).length > 0
      ? asArray(root.variants)
      : asArray(root.componentSetVariants).length > 0
        ? asArray(root.componentSetVariants)
        : asArray(root.children);

  return from.map((item) => {
    const rec = asRecord(item) ?? {};
    const propsRec = asRecord(rec.properties) || asRecord(rec.variantProperties) || asRecord(rec.props);
    const props: Record<string, string> = {};
    if (propsRec) {
      for (const [k, v] of Object.entries(propsRec)) {
        if (v !== undefined && v !== null) props[k] = String(v);
      }
    }
    return {
      name: asString(rec.name),
      props: Object.keys(props).length ? props : undefined,
      nodeId: asString(rec.nodeId) || asString(rec.id),
    };
  });
}

function collectProps(
  root: Record<string, unknown>,
  variants: Array<{ props?: Record<string, string> }>,
) {
  const explicit = asArray(root.componentPropertyDefinitions).length
    ? asArray(root.componentPropertyDefinitions)
    : asArray(root.props);

  if (explicit.length) {
    return explicit.map((item) => {
      const rec = asRecord(item) ?? {};
      const name = asString(rec.name) || asString(rec.key) || 'unnamed';
      const values = asArray(rec.values || rec.variantOptions)
        .map((v) => String(v))
        .filter(Boolean);
      return {
        name,
        values: values.length ? values : undefined,
        defaultValue: asString(rec.defaultValue),
      };
    });
  }

  // Infer axes from variant property maps
  const axes = new Map<string, Set<string>>();
  for (const v of variants) {
    if (!v.props) continue;
    for (const [k, val] of Object.entries(v.props)) {
      if (!axes.has(k)) axes.set(k, new Set());
      axes.get(k)!.add(val);
    }
  }
  return [...axes.entries()].map(([name, values]) => ({
    name,
    values: [...values].sort(),
  }));
}

function collectStates(
  root: Record<string, unknown>,
  variants: Array<{ props?: Record<string, string>; name?: string }>,
  props: Array<{ name: string; values?: string[] }>,
): string[] {
  const fromRoot = asArray(root.states).map((s) => String(s)).filter(Boolean);
  if (fromRoot.length) return [...new Set(fromRoot)];

  const stateProp = props.find((p) => /state|status/i.test(p.name));
  if (stateProp?.values?.length) return stateProp.values;

  const fromVariants = new Set<string>();
  for (const v of variants) {
    if (v.props) {
      for (const [k, val] of Object.entries(v.props)) {
        if (/state|status/i.test(k)) fromVariants.add(val);
      }
    }
    if (v.name && /hover|focus|disabled|pressed|active|error/i.test(v.name)) {
      fromVariants.add(v.name);
    }
  }
  return [...fromVariants];
}

function collectTokens(root: Record<string, unknown>) {
  const from = asArray(root.tokens).length
    ? asArray(root.tokens)
    : asArray(root.boundVariables).length
      ? asArray(root.boundVariables)
      : asArray(root.fills);

  return from.map((item) => {
    if (typeof item === 'string') return { path: item };
    const rec = asRecord(item) ?? {};
    return {
      path: asString(rec.path) || asString(rec.name) || asString(rec.token),
      value: asString(rec.value) || (typeof rec.$value === 'string' ? rec.$value : undefined),
      property: asString(rec.property) || asString(rec.role),
    };
  });
}

function collectAnatomy(root: Record<string, unknown>): string[] {
  const from = asArray(root.anatomy).length
    ? asArray(root.anatomy)
    : asArray(root.layers).length
      ? asArray(root.layers)
      : asArray(root.children);

  return from
    .map((item) => {
      if (typeof item === 'string') return item;
      const rec = asRecord(item) ?? {};
      return asString(rec.name) || asString(rec.role) || undefined;
    })
    .filter((x): x is string => Boolean(x));
}

function collectText(root: Record<string, unknown>): string[] {
  const from = asArray(root.textLayers).length
    ? asArray(root.textLayers)
    : asArray(root.strings).length
      ? asArray(root.strings)
      : asArray(root.copy);

  return from
    .map((item) => {
      if (typeof item === 'string') return item;
      const rec = asRecord(item) ?? {};
      return asString(rec.characters) || asString(rec.text) || asString(rec.value);
    })
    .filter((x): x is string => Boolean(x));
}
