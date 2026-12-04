/**
 * Best-effort parsers for Figma MCP outputs:
 * structured JSON, get_metadata XML, get_design_context code/markdown,
 * MCP content arrays, and get_variable_defs maps.
 * Never invents values — only extracts what is present.
 */

export interface ParsedVariant {
  name?: string;
  props?: Record<string, string>;
  nodeId?: string;
}

export interface ParsedProp {
  name: string;
  values?: string[];
  defaultValue?: string;
}

export interface ParsedToken {
  path?: string;
  value?: string;
  property?: string;
}

export interface PartialDesignContext {
  name?: string;
  fileKey?: string;
  nodeId?: string;
  variants: ParsedVariant[];
  props: ParsedProp[];
  states: string[];
  tokens: ParsedToken[];
  anatomy: string[];
  textLayers: string[];
  rawNotes: string[];
  /** True when this parser recognised and extracted something useful. */
  recognized: boolean;
  kind?: 'json' | 'xml' | 'code' | 'variables' | 'mcp';
}

export const SUPPORTED_SHAPES_MESSAGE =
  'Unsupported design-context shape. Accepted inputs: structured design-context JSON; get_metadata XML (frame/symbol/instance/…); get_design_context React/Tailwind code or markdown; MCP content arrays/objects with text parts; or a combination of the above. Optionally pass get_variable_defs via the variables argument.';

const XML_TAG_HINT =
  /<(frame|symbol|instance|text|rectangle|vector|group|component|ellipse|line)\b/i;
const CODE_HINT =
  /\b(const|function|export)\s+\w+|className\s*=|data-node-id\s*=|data-name\s*=/i;
const VARIANT_NAME_RE = /^[a-zA-Z][\w-]*\s*=\s*[^,]+(\s*,\s*[a-zA-Z][\w-]*\s*=\s*[^,]+)*$/;

export function emptyPartial(kind?: PartialDesignContext['kind']): PartialDesignContext {
  return {
    variants: [],
    props: [],
    states: [],
    tokens: [],
    anatomy: [],
    textLayers: [],
    rawNotes: [],
    recognized: false,
    kind,
  };
}

export function looksLikeXml(text: string): boolean {
  return XML_TAG_HINT.test(text);
}

export function looksLikeCode(text: string): boolean {
  return CODE_HINT.test(text);
}

/** Unwrap MCP-style content arrays/objects into plain text chunks. */
export function extractTextPayloads(input: unknown): string[] {
  const out: string[] = [];
  collectTexts(input, out, 0);
  return out.map((t) => t.trim()).filter(Boolean);
}

function collectTexts(value: unknown, out: string[], depth: number): void {
  if (depth > 8 || value == null) return;
  if (typeof value === 'string') {
    out.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectTexts(item, out, depth + 1);
    return;
  }
  if (typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    if (typeof rec.text === 'string') out.push(rec.text);
    if (typeof rec.content === 'string') out.push(rec.content);
    if (rec.content !== undefined) collectTexts(rec.content, out, depth + 1);
    if (rec.parts !== undefined) collectTexts(rec.parts, out, depth + 1);
    // Avoid dumping every field; prefer known MCP envelopes then fall through for nested local/remote merges.
    if (rec.local !== undefined) collectTexts(rec.local, out, depth + 1);
    if (rec.remote !== undefined) collectTexts(rec.remote, out, depth + 1);
    if (typeof rec.rawText === 'string') out.push(rec.rawText);
  }
}

/** Parse get_metadata-style XML into variants, props, anatomy and size hints. */
export function parseXmlMetadata(xml: string): PartialDesignContext {
  const partial = emptyPartial('xml');
  if (!looksLikeXml(xml)) return partial;

  const tagRe =
    /<(frame|symbol|instance|text|rectangle|vector|group|component|ellipse|line)\b([^>]*?)(\/?)>/gi;
  type Node = {
    tag: string;
    attrs: Record<string, string>;
    depth: number;
  };
  const nodes: Node[] = [];
  const depthStack: string[] = [];
  let match: RegExpExecArray | null;

  // Also track closing tags roughly for depth
  const tokenRe =
    /<\/?(frame|symbol|instance|text|rectangle|vector|group|component|ellipse|line)\b([^>]*?)>/gi;
  while ((match = tokenRe.exec(xml)) !== null) {
    const full = match[0];
    const tag = match[1].toLowerCase();
    const attrBlob = match[2] || '';
    if (full.startsWith('</')) {
      depthStack.pop();
      continue;
    }
    const attrs = parseAttrs(attrBlob);
    const depth = depthStack.length;
    nodes.push({ tag, attrs, depth });
    const selfClosing = /\/>$/.test(full.trim()) || attrBlob.trim().endsWith('/');
    if (!selfClosing) depthStack.push(tag);
  }

  // Fallback simpler pass if tokenizer found nothing useful
  if (nodes.length === 0) {
    while ((match = tagRe.exec(xml)) !== null) {
      nodes.push({ tag: match[1].toLowerCase(), attrs: parseAttrs(match[2] || ''), depth: 0 });
    }
  }

  if (nodes.length === 0) return partial;
  partial.recognized = true;

  const root = nodes[0];
  partial.name = cleanName(root.attrs.name) || undefined;
  partial.nodeId = root.attrs.id || undefined;

  if (root.attrs.width || root.attrs.height) {
    partial.rawNotes.push(
      `Size hint: ${root.attrs.width || '?'}×${root.attrs.height || '?'}${root.attrs.id ? ` (${root.attrs.id})` : ''}`,
    );
  }

  const axes = new Map<string, string[]>();
  const anatomy: string[] = [];
  const textLayers: string[] = [];

  for (const node of nodes.slice(1)) {
    const name = cleanName(node.attrs.name);
    const id = node.attrs.id;

    if (node.attrs.width || node.attrs.height) {
      partial.rawNotes.push(
        `Size hint: ${node.attrs.width || '?'}×${node.attrs.height || '?'}${id ? ` (${id})` : ''}`,
      );
    }

    if (name && VARIANT_NAME_RE.test(name)) {
      const props = parseVariantName(name);
      partial.variants.push({ name, props, nodeId: id });
      for (const [k, v] of Object.entries(props)) {
        if (!axes.has(k)) axes.set(k, []);
        const list = axes.get(k)!;
        if (!list.includes(v)) list.push(v);
      }
      continue;
    }

    if (node.tag === 'text' && name) {
      textLayers.push(name);
    }

    if (name && !anatomy.includes(name) && node.tag !== 'symbol') {
      anatomy.push(name);
    } else if (!name && node.tag !== 'symbol' && node.tag !== 'frame') {
      const label = node.tag;
      if (!anatomy.includes(label)) anatomy.push(label);
    }
  }

  // If root itself is a variant-style name, still record axes from children only.
  partial.props = [...axes.entries()].map(([propName, values]) => ({
    name: propName,
    values: [...values],
    defaultValue: values[0],
  }));

  // States from a state/status axis only — never invent.
  const stateProp = partial.props.find((p) => /^(state|status)$/i.test(p.name));
  if (stateProp?.values?.length) {
    partial.states = [...stateProp.values];
  }

  partial.anatomy = dedupeAnatomy(anatomy, partial.name);
  partial.textLayers = textLayers;

  if (!partial.name) partial.rawNotes.push('XML metadata lacked a root name attribute.');
  return partial;
}

function parseAttrs(blob: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  const re = /([a-zA-Z_:][\w:.-]*)\s*=\s*"([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(blob)) !== null) {
    attrs[m[1]] = m[2];
  }
  return attrs;
}

function cleanName(name?: string): string | undefined {
  if (!name) return undefined;
  const t = name.trim();
  return t || undefined;
}

export function parseVariantName(name: string): Record<string, string> {
  const props: Record<string, string> = {};
  for (const part of name.split(',')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key && value) props[key] = value;
  }
  return props;
}

/** Parse get_design_context React/Tailwind code or markdown containing it. */
export function parseDesignContextCode(text: string): PartialDesignContext {
  const partial = emptyPartial('code');
  if (!looksLikeCode(text) && !hasCssTokenHints(text)) return partial;

  const name =
    matchFirst(text, /(?:export\s+default\s+)?function\s+([A-Z][A-Za-z0-9_]*)/) ||
    matchFirst(text, /(?:export\s+)?const\s+([A-Z][A-Za-z0-9_]*)\s*=/) ||
    matchFirst(text, /export\s+default\s+([A-Z][A-Za-z0-9_]*)/);

  if (name || looksLikeCode(text) || hasCssTokenHints(text)) {
    partial.recognized = true;
  }
  if (name) partial.name = name;

  // Destructured props with defaults: ({ variant = "primary", size = "md", disabled }) =>
  // or function Switch({ checked = false, disabled })
  const destructure =
    text.match(/function\s+[A-Za-z0-9_]+\s*\(\s*\{\s*([^}]*)\}\s*\)/) ||
    text.match(/=\s*\(\s*\{\s*([^}]*)\}\s*\)\s*=>/) ||
    text.match(/\(\s*\{\s*([^}]*)\}\s*\)\s*=>/) ||
    text.match(/\(\s*\{\s*([^}]*)\}\s*:\s*\w+/);
  const destructureBody = destructure?.[1];
  const propsFromDestructure: ParsedProp[] = [];
  const states = new Set<string>();

  if (destructureBody) {
    for (const part of splitDestructure(destructureBody)) {
      const dm = part.match(/^(\w+)\s*(?:=\s*(?:["']([^"']*)["']|([^,\s]+)))?/);
      if (!dm) continue;
      const propName = dm[1];
      const defaultValue = dm[2] ?? dm[3];
      if (propName === 'disabled' || propName === 'isDisabled') {
        states.add('disabled');
        propsFromDestructure.push({
          name: propName,
          values: defaultValue !== undefined ? ['true', 'false'] : undefined,
          defaultValue: defaultValue,
        });
        continue;
      }
      propsFromDestructure.push({
        name: propName,
        defaultValue: defaultValue,
      });
    }
  }

  // type Props / interface Props with string literal unions
  const typeBlocks = [
    ...text.matchAll(/(?:type|interface)\s+(\w*Props\w*)\s*(?:=\s*)?\{([^}]*)\}/g),
  ];
  const propsFromTypes: ParsedProp[] = [];
  for (const block of typeBlocks) {
    const body = block[2];
    for (const line of body.split(/[;\n]/)) {
      const lm = line.match(/(\w+)\??\s*:\s*([^;]+)/);
      if (!lm) continue;
      const propName = lm[1];
      const typeExpr = lm[2];
      const literals = [...typeExpr.matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
      if (literals.length) {
        propsFromTypes.push({ name: propName, values: unique(literals), defaultValue: literals[0] });
      } else if (/\bbolean\b|\bboolean\b/i.test(typeExpr) && /disabled/i.test(propName)) {
        states.add('disabled');
        propsFromTypes.push({ name: propName, values: ['true', 'false'] });
      }
    }
  }

  // Merge props: prefer unions from types, fill defaults from destructure
  const propMap = new Map<string, ParsedProp>();
  for (const p of [...propsFromTypes, ...propsFromDestructure]) {
    const existing = propMap.get(p.name);
    if (!existing) {
      propMap.set(p.name, { ...p });
      continue;
    }
    propMap.set(p.name, {
      name: p.name,
      values: unique([...(existing.values || []), ...(p.values || [])]),
      defaultValue: existing.defaultValue ?? p.defaultValue,
    });
  }

  // Defaults from destructure onto typed props
  for (const p of propsFromDestructure) {
    const existing = propMap.get(p.name);
    if (existing && p.defaultValue && !existing.defaultValue) {
      existing.defaultValue = p.defaultValue;
    }
    if (existing?.values?.length && p.defaultValue && !existing.values.includes(p.defaultValue)) {
      // keep observed default even if not in union — do not invent union members beyond what's typed
    }
  }

  partial.props = [...propMap.values()];

  // Pseudo-class / aria states — only when explicit in class strings or attributes
  if (/\bhover:/.test(text)) states.add('hover');
  if (/\bfocus(?:-visible)?:/.test(text)) states.add('focus');
  if (/\bdisabled:/.test(text) || /\baria-disabled\b/.test(text)) states.add('disabled');
  if (/\bactive:/.test(text)) states.add('active');
  partial.states = [...states];

  // Tokens from Tailwind arbitrary values and CSS vars
  partial.tokens = extractTokensFromCode(text);

  // Inline variable definition lists often accompany design-context markdown
  const fromDefs = parseVariableDefinitionLines(text);
  if (fromDefs.length) {
    partial.tokens = dedupeTokens([...partial.tokens, ...fromDefs]);
  }

  // Anatomy from JSX: prefer data-name / layer names over raw HTML tags
  const anatomy: string[] = [];
  for (const m of text.matchAll(/\bdata-name=["']([^"']+)["']/g)) {
    if (!anatomy.includes(m[1])) anatomy.push(m[1]);
  }
  // Only fall back to HTML tags when no data-name / layer names were found
  if (anatomy.length === 0) {
    for (const m of text.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/gi)) {
      const tag = m[1].toLowerCase();
      if (HTML_TAGS.has(tag) && !anatomy.includes(tag)) {
        anatomy.push(tag);
      }
    }
  }
  partial.anatomy = dedupeAnatomy(anatomy, partial.name);

  // Text content between tags (short literals only)
  for (const m of text.matchAll(/>([^<>{}\n]+)</g)) {
    const t = m[1].trim();
    if (t && t.length < 80 && !/^[0-9.]+$/.test(t) && !t.startsWith('{')) {
      if (!partial.textLayers.includes(t)) partial.textLayers.push(t);
    }
  }

  // data-node-id on root-ish element
  const nodeId = matchFirst(text, /data-node-id=["']([^"']+)["']/);
  if (nodeId) partial.nodeId = nodeId;

  return partial;
}

function hasCssTokenHints(text: string): boolean {
  return (
    /#[0-9a-fA-F]{3,8}\b/.test(text) ||
    /\brgba?\(/.test(text) ||
    /var\(--[\w-]+/.test(text) ||
    /\b[\w.-]+\/[\w.-]+\s*:\s*#/.test(text)
  );
}

function splitDestructure(body: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  for (const ch of body) {
    if (ch === '(' || ch === '{' || ch === '[') depth++;
    if (ch === ')' || ch === '}' || ch === ']') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      if (current.trim()) parts.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

const HTML_TAGS = new Set([
  'div',
  'span',
  'button',
  'input',
  'label',
  'svg',
  'path',
  'img',
  'a',
  'p',
  'ul',
  'li',
  'section',
  'header',
  'footer',
  'nav',
  'main',
  'form',
]);

function extractTokensFromCode(text: string): ParsedToken[] {
  const tokens: ParsedToken[] = [];

  // className="..." or className={`...`}
  const classChunks: string[] = [];
  for (const m of text.matchAll(/className\s*=\s*["'`]([^"'`]*)["'`]/g)) {
    classChunks.push(m[1]);
  }
  for (const m of text.matchAll(/className\s*=\s*\{`([^`]*)`\}/g)) {
    classChunks.push(m[1]);
  }
  const classText = classChunks.join(' ') || text;

  // bg-[var(--name,fallback)] / rounded-[var(--radius-md,8px)] / text-[var(--x,#hex)]
  for (const m of classText.matchAll(
    /\b([a-z]+(?:-[a-z]+)?)-\[var\(--([\w-]+)(?:,\s*([^\]]+))?\)\]/gi,
  )) {
    const fallback = m[3]?.trim();
    tokens.push({
      property: mapClassProperty(m[1], fallback || `var(--${m[2]})`),
      path: cssVarToPath(m[2]),
      value: fallback,
    });
  }

  // Arbitrary hex: bg-[#3b82f6], text-[#111], border-[#ccc]
  for (const m of classText.matchAll(/\b([a-z]+(?:-[a-z]+)?)-\[(#[0-9a-fA-F]{3,8})\]/gi)) {
    tokens.push({ property: mapClassProperty(m[1], m[2]), value: m[2] });
  }

  // rgb/rgba arbitrary
  for (const m of classText.matchAll(/\b([a-z]+(?:-[a-z]+)?)-\[(rgba?\([^)]+\))\]/gi)) {
    tokens.push({ property: mapClassProperty(m[1], m[2]), value: m[2] });
  }

  // Arbitrary lengths: p-[16px], gap-[8px], text-[14px], border-[1px], rounded-[8px], leading-[20px]
  for (const m of classText.matchAll(
    /\b([a-z]+(?:-[a-z]+)?)-\[(\d+(?:\.\d+)?(?:px|rem|em|%))\]/gi,
  )) {
    tokens.push({ property: mapClassProperty(m[1], m[2]), value: m[2] });
  }

  // font-[700] / font-[600] → font-weight
  for (const m of classText.matchAll(/\bfont-\[(\d{1,4})\]/gi)) {
    tokens.push({ property: 'font-weight', value: m[1] });
  }

  // shadow-[...]
  for (const m of classText.matchAll(/\bshadow-\[([^\]]+)\]/gi)) {
    tokens.push({ property: 'shadow', value: m[1] });
  }

  // opacity-NN (Tailwind scale) and opacity-[...]
  for (const m of classText.matchAll(/\b(?:hover:|focus:|focus-visible:|active:|disabled:)*opacity-(\d{1,3})\b/gi)) {
    tokens.push({ property: 'opacity', value: m[1] });
  }
  for (const m of classText.matchAll(/\b(?:hover:|focus:|focus-visible:|active:|disabled:)*opacity-\[([^\]]+)\]/gi)) {
    tokens.push({ property: 'opacity', value: m[1] });
  }

  // Standalone var(--name, fallback) outside class map
  for (const m of text.matchAll(/var\(--([\w-]+)(?:,\s*([^)]+))?\)/g)) {
    const path = cssVarToPath(m[1]);
    if (!tokens.some((t) => t.path === path && t.value === m[2]?.trim())) {
      tokens.push({ path, value: m[2]?.trim() });
    }
  }

  return dedupeTokens(tokens);
}

/**
 * Map a Tailwind-ish class prefix to a CSS property, using the value when the
 * prefix is ambiguous (e.g. text-[14px] → font-size, text-[#hex] → color).
 */
export function mapClassProperty(prefix: string, value?: string): string {
  const p = prefix.toLowerCase();
  const v = value?.trim() ?? '';

  if (p === 'text') {
    if (isLengthValue(v)) return 'font-size';
    return 'color';
  }

  if (p === 'border') {
    if (isColorValue(v)) return 'border-color';
    if (isLengthValue(v)) return 'border-width';
    // var(--…) with no clear signal — prefer width for bare border-[…]
    return 'border-width';
  }

  if (p === 'font') {
    if (/^\d+$/.test(v)) return 'font-weight';
    return 'font-weight';
  }

  if (p === 'shadow') return 'shadow';
  if (p === 'leading') return 'line-height';
  if (p === 'opacity') return 'opacity';

  const map: Record<string, string> = {
    bg: 'background',
    rounded: 'radius',
    p: 'padding',
    px: 'padding-inline',
    py: 'padding-block',
    pt: 'padding-top',
    pr: 'padding-right',
    pb: 'padding-bottom',
    pl: 'padding-left',
    m: 'margin',
    mx: 'margin-inline',
    my: 'margin-block',
    gap: 'gap',
    w: 'width',
    h: 'height',
    tracking: 'letter-spacing',
  };
  return map[p] || p;
}

function isLengthValue(value: string): boolean {
  return /^\d+(\.\d+)?(px|rem|em|%)$/i.test(value);
}

function isColorValue(value: string): boolean {
  return (
    /^#[0-9a-fA-F]{3,8}$/i.test(value) ||
    /^rgba?\(/i.test(value) ||
    /^var\(--[^)]*color/i.test(value)
  );
}

/** Derive a conservative token path from a CSS variable or slash name. */
export function cssVarToPath(name: string): string {
  return name
    .replace(/^--+/, '')
    .replace(/[\/\-_]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .replace(/\.+/g, '.');
}

export function parseVariableDefinitionLines(text: string): ParsedToken[] {
  const tokens: ParsedToken[] = [];
  for (const m of text.matchAll(
    /^[ \t]*([A-Za-z][\w./-]*)\s*:\s*(#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|[0-9.]+px)/gm,
  )) {
    tokens.push({
      path: cssVarToPath(m[1]),
      value: m[2],
    });
  }
  return tokens;
}

/** Parse get_variable_defs style maps. */
export function parseVariables(input: unknown): PartialDesignContext {
  const partial = emptyPartial('variables');
  if (input == null) return partial;

  let record: Record<string, unknown> | undefined;

  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return partial;
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        record = parsed as Record<string, unknown>;
      } else {
        const fromLines = parseVariableDefinitionLines(trimmed);
        if (fromLines.length) {
          partial.tokens = fromLines;
          partial.recognized = true;
        }
        return partial;
      }
    } catch {
      const fromLines = parseVariableDefinitionLines(trimmed);
      if (fromLines.length) {
        partial.tokens = fromLines;
        partial.recognized = true;
      }
      return partial;
    }
  } else if (typeof input === 'object' && !Array.isArray(input)) {
    record = input as Record<string, unknown>;
  }

  if (!record) return partial;

  for (const [key, value] of Object.entries(record)) {
    if (value === undefined || value === null) continue;
    partial.tokens.push({
      path: cssVarToPath(key),
      value: String(value),
    });
  }
  if (partial.tokens.length) partial.recognized = true;
  return partial;
}

/** Structured JSON shape (existing fixture / agent-built objects). */
export function parseStructuredJson(root: Record<string, unknown>): PartialDesignContext {
  const partial = emptyPartial('json');
  const name =
    asString(root.name) || asString(root.componentName) || asString(root.component) || undefined;
  const fileKey = asString(root.fileKey) || asString(root.file_key) || undefined;
  const nodeId =
    asString(root.nodeId) || asString(root.node_id) || asString(root.id) || undefined;

  const hasShape =
    Boolean(name) ||
    asArray(root.variants).length > 0 ||
    asArray(root.componentPropertyDefinitions).length > 0 ||
    asArray(root.props).length > 0 ||
    asArray(root.tokens).length > 0 ||
    asArray(root.anatomy).length > 0 ||
    asArray(root.componentSetVariants).length > 0 ||
    asArray(root.boundVariables).length > 0;

  if (!hasShape) return partial;
  partial.recognized = true;
  partial.name = name;
  partial.fileKey = fileKey;
  partial.nodeId = nodeId;

  const variants = collectVariants(root);
  partial.variants = variants;
  partial.props = collectProps(root, variants);
  partial.states = collectStates(root, variants, partial.props);
  partial.tokens = collectTokens(root);
  partial.anatomy = dedupeAnatomy(collectAnatomy(root), partial.name);
  partial.textLayers = collectText(root);

  if (asString(root.notes)) partial.rawNotes.push(asString(root.notes)!);
  if (asString(root.summary)) partial.rawNotes.push(asString(root.summary)!);

  return partial;
}

export function mergePartials(parts: PartialDesignContext[]): PartialDesignContext {
  const merged = emptyPartial();
  const axes = new Map<string, { values: string[]; defaultValue?: string }>();
  const states = new Set<string>();
  const anatomy: string[] = [];
  const textLayers: string[] = [];
  const tokens: ParsedToken[] = [];
  const variants: ParsedVariant[] = [];
  const notes: string[] = [];
  let recognized = false;

  for (const part of parts) {
    if (!part.recognized) continue;
    recognized = true;
    if (!merged.name && part.name) merged.name = part.name;
    if (!merged.fileKey && part.fileKey) merged.fileKey = part.fileKey;
    if (!merged.nodeId && part.nodeId) merged.nodeId = part.nodeId;
    if (part.kind && !merged.kind) merged.kind = part.kind;

    for (const v of part.variants) variants.push(v);
    for (const p of part.props) {
      if (!axes.has(p.name)) axes.set(p.name, { values: [], defaultValue: p.defaultValue });
      const entry = axes.get(p.name)!;
      if (p.defaultValue && !entry.defaultValue) entry.defaultValue = p.defaultValue;
      for (const val of p.values || []) {
        if (!entry.values.includes(val)) entry.values.push(val);
      }
    }
    for (const s of part.states) states.add(s);
    for (const a of part.anatomy) if (!anatomy.includes(a)) anatomy.push(a);
    for (const t of part.textLayers) if (!textLayers.includes(t)) textLayers.push(t);
    tokens.push(...part.tokens);
    notes.push(...part.rawNotes);
  }

  // Also fold variant property maps into axes
  for (const v of variants) {
    if (!v.props) continue;
    for (const [k, val] of Object.entries(v.props)) {
      if (!axes.has(k)) axes.set(k, { values: [], defaultValue: val });
      const entry = axes.get(k)!;
      if (!entry.values.includes(val)) entry.values.push(val);
      if (!entry.defaultValue) entry.defaultValue = val;
    }
  }

  merged.recognized = recognized;
  merged.variants = variants;
  merged.props = [...axes.entries()].map(([name, v]) => ({
    name,
    values: v.values.length ? v.values : undefined,
    defaultValue: v.defaultValue,
  }));
  merged.states = [...states];
  merged.anatomy = dedupeAnatomy(anatomy, merged.name);
  merged.textLayers = textLayers;
  merged.tokens = dedupeTokens(tokens);
  merged.rawNotes = unique(notes);
  return merged;
}

/**
 * Detect input shape(s) and parse. Throws when a non-empty string matches none
 * of the supported shapes.
 */
export function parseDesignContextInput(
  context: unknown,
  options: { fileKey?: string; nodeId?: string; variables?: unknown } = {},
): { partial: PartialDesignContext; warning?: string } {
  const parts: PartialDesignContext[] = [];
  const texts: string[] = [];

  if (typeof context === 'string') {
    const trimmed = context.trim();
    if (!trimmed) {
      return {
        partial: emptyPartial(),
        warning: 'Empty context string; draft will contain TODO markers for all facts.',
      };
    }
    // Try JSON first
    const asJson = tryParseJson(trimmed);
    if (asJson !== undefined) {
      parts.push(...parseUnknownValue(asJson, texts));
    } else {
      texts.push(trimmed);
    }
  } else {
    parts.push(...parseUnknownValue(context, texts));
  }

  for (const text of texts) {
    parts.push(...parseTextBlob(text));
  }

  if (options.variables !== undefined) {
    parts.push(parseVariables(options.variables));
  }

  const merged = mergePartials(parts);
  if (options.fileKey) merged.fileKey = options.fileKey;
  if (options.nodeId) merged.nodeId = options.nodeId;

  const anyText = texts.some((t) => t.trim().length > 0) || typeof context === 'string';
  if (!merged.recognized && anyText && typeof context === 'string' && context.trim()) {
    const asJson = tryParseJson(context.trim());
    // JSON that isn't a recognised shape and has no extractable text payloads
    if (asJson === undefined || (!looksLikeXml(context) && !looksLikeCode(context) && !hasCssTokenHints(context))) {
      // If we already tried and got nothing from structured/mcp unwraps:
      if (parts.every((p) => !p.recognized) && texts.every((t) => !looksLikeXml(t) && !looksLikeCode(t) && !hasCssTokenHints(t))) {
        throw new Error(SUPPORTED_SHAPES_MESSAGE);
      }
    }
  }

  // Garbage object with no useful fields and no text
  if (!merged.recognized) {
    const isEmptyObject =
      context &&
      typeof context === 'object' &&
      !Array.isArray(context) &&
      Object.keys(context as object).length === 0;
    if (isEmptyObject) {
      return {
        partial: merged,
        warning: 'Empty design-context object; draft will contain TODO markers for all facts.',
      };
    }
    if (typeof context === 'string' && context.trim()) {
      throw new Error(SUPPORTED_SHAPES_MESSAGE);
    }
  }

  let warning: string | undefined;
  if (merged.recognized && !hasUsefulFacts(merged)) {
    warning =
      'Input shape was recognised but yielded little usable structure; review TODO markers carefully. Extraction is heuristic.';
  } else if (merged.recognized) {
    warning =
      'Extraction from Figma MCP output is heuristic. Review the draft and resolve TODO markers before publish.';
  }

  return { partial: merged, warning };
}

function parseUnknownValue(value: unknown, texts: string[]): PartialDesignContext[] {
  const parts: PartialDesignContext[] = [];
  if (value == null) return parts;

  if (typeof value === 'string') {
    texts.push(value);
    return parts;
  }

  if (Array.isArray(value)) {
    // MCP content array
    const extracted = extractTextPayloads(value);
    if (extracted.length) {
      texts.push(...extracted);
      const mcp = emptyPartial('mcp');
      mcp.recognized = extracted.some((t) => looksLikeXml(t) || looksLikeCode(t) || hasCssTokenHints(t) || Boolean(tryParseJson(t)));
      // Mark mcp recognized only via child parses; still push texts
    } else {
      for (const item of value) {
        if (item && typeof item === 'object' && !Array.isArray(item)) {
          parts.push(parseStructuredJson(item as Record<string, unknown>));
        } else if (typeof item === 'string') {
          texts.push(item);
        }
      }
    }
    return parts;
  }

  if (typeof value === 'object') {
    const rec = value as Record<string, unknown>;
    // Prefer structured parse when it looks like our JSON shape
    const structured = parseStructuredJson(rec);
    if (structured.recognized) parts.push(structured);

    // MCP envelope / nested merges — collect text
    const extracted = extractTextPayloads(rec);
    for (const t of extracted) {
      // Skip if this text is just a JSON dump of the same structured object name fields
      if (structured.recognized && t.length < 500 && !looksLikeXml(t) && !looksLikeCode(t)) {
        continue;
      }
      texts.push(t);
    }

    // Nested local/remote without going through extract (already covered)
    return parts;
  }

  return parts;
}

function parseTextBlob(text: string): PartialDesignContext[] {
  const parts: PartialDesignContext[] = [];
  const trimmed = text.trim();
  if (!trimmed) return parts;

  const asJson = tryParseJson(trimmed);
  if (asJson !== undefined && typeof asJson === 'object') {
    const nestedTexts: string[] = [];
    parts.push(...parseUnknownValue(asJson, nestedTexts));
    for (const t of nestedTexts) parts.push(...parseTextBlob(t));
    return parts;
  }

  // Combined: parse XML regions and code regions independently
  if (looksLikeXml(trimmed)) {
    parts.push(parseXmlMetadata(trimmed));
  }
  if (looksLikeCode(trimmed) || hasCssTokenHints(trimmed)) {
    parts.push(parseDesignContextCode(trimmed));
  }

  if (parts.length === 0) {
    // No shape matched — caller may throw for top-level strings
    parts.push(emptyPartial());
  }
  return parts;
}

function hasUsefulFacts(p: PartialDesignContext): boolean {
  return Boolean(
    p.name ||
      p.props.length ||
      p.variants.length ||
      p.tokens.length ||
      p.anatomy.length ||
      p.states.length ||
      p.textLayers.length,
  );
}

function tryParseJson(text: string): unknown | undefined {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function matchFirst(text: string, re: RegExp): string | undefined {
  const m = text.match(re);
  return m?.[1];
}

function unique<T>(items: T[]): T[] {
  return [...new Set(items)];
}

/**
 * Case-insensitive anatomy de-dupe. Drops the root component name (so both
 * "Button" and "button" are removed when root is Button). Raw HTML tags are
 * omitted at parse time when data-name / layer names exist; this helper only
 * de-dupes and strips the root. Order is stable (first wins).
 */
export function dedupeAnatomy(parts: string[], rootName?: string): string[] {
  const rootLower = rootName?.trim().toLowerCase();
  const seen = new Set<string>();
  const out: string[] = [];

  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();

    if (rootLower && lower === rootLower) continue;
    if (seen.has(lower)) continue;

    seen.add(lower);
    out.push(trimmed);
  }
  return out;
}

/**
 * Merge token rows that describe the same binding:
 * - same path (code var() + variables map) → one row, keep real property
 * - variable path+value matching a property+value row when the path fits the property
 * Unmatched variables are listed once.
 */
function dedupeTokens(tokens: ParsedToken[]): ParsedToken[] {
  const out: ParsedToken[] = [];

  for (const t of tokens) {
    const idx = out.findIndex((e) => tokensMatch(e, t));
    if (idx >= 0) {
      out[idx] = mergeTokenRow(out[idx], t);
    } else {
      out.push({ ...t });
    }
  }
  return out;
}

function tokensMatch(a: ParsedToken, b: ParsedToken): boolean {
  if (a.path && b.path && a.path === b.path) return true;

  // Identical triple
  if (
    (a.property || '') === (b.property || '') &&
    (a.path || '') === (b.path || '') &&
    (a.value || '') === (b.value || '')
  ) {
    return true;
  }

  // Variable (path+value, no property) ↔ code (property+value, no path) when values match
  // and the path is related to the property — avoids merging unrelated 16px rows.
  if (a.value && b.value && a.value === b.value) {
    const aProp = a.property;
    const bProp = b.property;
    const aPath = a.path;
    const bPath = b.path;
    if (aPath && !bPath && bProp && !aProp && pathFitsProperty(aPath, bProp)) return true;
    if (bPath && !aPath && aProp && !bProp && pathFitsProperty(bPath, aProp)) return true;
  }

  return false;
}

function pathFitsProperty(path: string, property: string): boolean {
  const p = path.toLowerCase();
  const prop = property.toLowerCase();
  if (p.includes(prop)) return true;
  if (prop === 'background' && /(background|bg|fill)/.test(p)) return true;
  if (prop === 'color' && /(color|text|fg|foreground)/.test(p)) return true;
  if (prop === 'radius' && /(radius|rounded|corner)/.test(p)) return true;
  if (prop === 'border-color' && /(border.*color|stroke)/.test(p)) return true;
  if (prop === 'border-width' && /(border.*width|stroke.*width)/.test(p)) return true;
  if (prop === 'font-size' && /(font.*size|text.*size|type.*size)/.test(p)) return true;
  if (prop === 'font-weight' && /(font.*weight|weight)/.test(p)) return true;
  if (prop === 'line-height' && /(line.?height|leading)/.test(p)) return true;
  if (prop === 'opacity' && /opacity/.test(p)) return true;
  if (prop === 'shadow' && /(shadow|elevation)/.test(p)) return true;
  return false;
}

function mergeTokenRow(a: ParsedToken, b: ParsedToken): ParsedToken {
  return {
    property: a.property || b.property,
    path: a.path || b.path,
    value: a.value || b.value,
  };
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function collectVariants(root: Record<string, unknown>): ParsedVariant[] {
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
    // Also parse name="key=value, …" when properties map missing
    const name = asString(rec.name);
    if (name && VARIANT_NAME_RE.test(name) && Object.keys(props).length === 0) {
      Object.assign(props, parseVariantName(name));
    }
    return {
      name,
      props: Object.keys(props).length ? props : undefined,
      nodeId: asString(rec.nodeId) || asString(rec.id),
    };
  });
}

function collectProps(
  root: Record<string, unknown>,
  variants: Array<{ props?: Record<string, string> }>,
): ParsedProp[] {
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
    values: [...values],
    defaultValue: [...values][0],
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
  }
  return [...fromVariants];
}

function collectTokens(root: Record<string, unknown>): ParsedToken[] {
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
