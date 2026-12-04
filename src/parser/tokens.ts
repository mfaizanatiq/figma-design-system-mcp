export type TokenType = 'color' | 'dimension' | 'fontFamily' | 'fontWeight' | 'number' | 'string' | 'shadow' | 'other';

export interface DesignToken {
  path: string;
  value: string | number;
  type: TokenType;
  role?: string;
  category?: string;
  component?: string;
  description?: string;
  raw: Record<string, unknown>;
}

export interface TokenIndex {
  tokens: DesignToken[];
  byPath: Map<string, DesignToken>;
}

interface TokenNode {
  $value?: unknown;
  $type?: string;
  $description?: string;
  role?: string;
  category?: string;
  component?: string;
  [key: string]: unknown;
}

function isTokenLeaf(node: unknown): node is TokenNode {
  return Boolean(node && typeof node === 'object' && '$value' in (node as object));
}

function mapType(raw?: string, path?: string): TokenType {
  const t = (raw || '').toLowerCase();
  if (t === 'color') return 'color';
  if (t === 'dimension' || t === 'spacing' || t === 'size') return 'dimension';
  if (t === 'fontfamily') return 'fontFamily';
  if (t === 'fontweight') return 'fontWeight';
  if (t === 'number') return 'number';
  if (t === 'shadow') return 'shadow';
  if (t === 'string') return 'string';
  if (path?.startsWith('color.')) return 'color';
  if (path?.startsWith('space.') || path?.startsWith('radius.') || path?.startsWith('size.')) {
    return 'dimension';
  }
  if (path?.startsWith('font.')) return 'other';
  return 'other';
}

function walk(node: TokenNode, prefix: string[], out: DesignToken[]): void {
  if (isTokenLeaf(node) && node.$value !== undefined) {
    const path = prefix.join('.');
    const value =
      typeof node.$value === 'string' || typeof node.$value === 'number'
        ? node.$value
        : JSON.stringify(node.$value);
    out.push({
      path,
      value,
      type: mapType(node.$type, path),
      role: typeof node.role === 'string' ? node.role : inferRole(path),
      category: typeof node.category === 'string' ? node.category : prefix[0],
      component: typeof node.component === 'string' ? node.component : undefined,
      description: typeof node.$description === 'string' ? node.$description : undefined,
      raw: node as Record<string, unknown>,
    });
    return;
  }

  for (const [key, child] of Object.entries(node)) {
    if (key.startsWith('$')) continue;
    if (child && typeof child === 'object') {
      walk(child as TokenNode, [...prefix, key], out);
    }
  }
}

function inferRole(path: string): string | undefined {
  const parts = path.split('.');
  if (parts[0] === 'color' && parts.length >= 2) return parts.slice(0, 2).join('.');
  if (parts[0] === 'space') return 'spacing';
  if (parts[0] === 'radius') return 'radius';
  if (parts[0] === 'font') return 'typography';
  if (parts[0] === 'shadow') return 'elevation';
  if (parts[0] === 'motion') return 'motion';
  return parts[0];
}

/** Parse W3C design-tokens-style JSON into a flat index. */
export function parseTokenDocument(doc: unknown, nameHint = 'tokens'): TokenIndex {
  if (!doc || typeof doc !== 'object') {
    throw new Error(`Token document "${nameHint}" must be a JSON object.`);
  }
  const tokens: DesignToken[] = [];
  walk(doc as TokenNode, [], tokens);
  const byPath = new Map(tokens.map((t) => [t.path, t]));
  return { tokens, byPath };
}

export interface TokenQuery {
  role?: string;
  component?: string;
  category?: string;
  pathPrefix?: string;
}

export function filterTokens(index: TokenIndex, query: TokenQuery): DesignToken[] {
  return index.tokens.filter((t) => {
    if (query.role && !(t.role?.toLowerCase().includes(query.role.toLowerCase()) || t.path.toLowerCase().includes(query.role.toLowerCase()))) {
      return false;
    }
    if (query.component && t.component?.toLowerCase() !== query.component.toLowerCase()) {
      return false;
    }
    if (query.category && t.category?.toLowerCase() !== query.category.toLowerCase()) {
      return false;
    }
    if (query.pathPrefix && !t.path.toLowerCase().startsWith(query.pathPrefix.toLowerCase())) {
      return false;
    }
    return true;
  });
}
