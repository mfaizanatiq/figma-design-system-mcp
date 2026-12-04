import { access, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { basename, dirname, extname, join, resolve, sep } from 'node:path';
import { parseSpecMarkdown, toSpecId, type ParsedSpec } from '../parser/markdown.js';
import { parseTokenDocument, type TokenIndex } from '../parser/tokens.js';
import type { ComponentSummary, Source } from './types.js';

export class LocalSource implements Source {
  readonly name = 'local';

  constructor(
    private readonly specsPath: string,
    private readonly tokensPath: string,
  ) {}

  async listComponents(): Promise<ComponentSummary[]> {
    const files = await this.listSpecFiles();
    const summaries: ComponentSummary[] = [];
    for (const file of files) {
      const raw = await readFile(file, 'utf8');
      const spec = parseSpecMarkdown(raw, basename(file, '.md'));
      summaries.push({
        id: spec.id,
        name: spec.frontMatter.component || spec.h1 || spec.id,
        status: spec.frontMatter.status,
        category: spec.frontMatter.category || 'uncategorised',
        summary: spec.frontMatter.summary || '',
        path: file,
      });
    }
    return summaries.sort((a, b) => a.name.localeCompare(b.name));
  }

  async getSpec(id: string): Promise<ParsedSpec> {
    const slug = toSpecId(id);
    const files = await this.listSpecFiles();
    const match = files.find((f) => toSpecId(basename(f, '.md')) === slug);
    if (!match) {
      throw new Error(`No spec found for "${id}". Use list_components to see available ids.`);
    }
    const raw = await readFile(match, 'utf8');
    return parseSpecMarkdown(raw, basename(match, '.md'));
  }

  async getTokens(): Promise<TokenIndex> {
    const files = await this.listTokenFiles();
    if (files.length === 0) {
      return { tokens: [], byPath: new Map() };
    }
    const merged: TokenIndex = { tokens: [], byPath: new Map() };
    for (const file of files) {
      const raw = await readFile(file, 'utf8');
      const doc = JSON.parse(raw) as unknown;
      const index = parseTokenDocument(doc, basename(file));
      for (const token of index.tokens) {
        merged.tokens.push(token);
        merged.byPath.set(token.path, token);
      }
    }
    return merged;
  }

  async writeSpec(id: string, markdown: string): Promise<string> {
    const slug = toSpecId(id);
    if (!slug) throw new Error('Component id is empty after sanitisation.');
    const target = this.safeSpecPath(slug);
    const root = resolve(dirname(this.specsPath));
    try {
      await access(root);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new Error(
          `DS_SPEC_ROOT "${root}" does not exist. Create specs/ and tokens/ there, or unset DS_SPEC_ROOT to use the bundled examples.`,
        );
      }
      throw error;
    }
    // Create specs/ inside an existing root; do not create the root itself.
    await mkdir(this.specsPath, { recursive: true });
    // Validate parse before writing
    parseSpecMarkdown(markdown, slug);
    await writeFile(target, markdown.endsWith('\n') ? markdown : `${markdown}\n`, 'utf8');
    return target;
  }

  private safeSpecPath(slug: string): string {
    const target = resolve(this.specsPath, `${slug}.md`);
    const root = resolve(this.specsPath);
    if (target !== root && !target.startsWith(root + sep)) {
      throw new Error('Refusing to write outside the specs directory.');
    }
    if (slug.includes('..') || slug.includes('/') || slug.includes('\\')) {
      throw new Error('Invalid component id: path traversal is not allowed.');
    }
    return target;
  }

  private async listSpecFiles(): Promise<string[]> {
    try {
      const entries = await readdir(this.specsPath, { withFileTypes: true });
      return entries
        .filter((e) => e.isFile() && extname(e.name).toLowerCase() === '.md')
        .map((e) => join(this.specsPath, e.name))
        .sort();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
  }

  private async listTokenFiles(): Promise<string[]> {
    try {
      const entries = await readdir(this.tokensPath, { withFileTypes: true });
      return entries
        .filter((e) => e.isFile() && extname(e.name).toLowerCase() === '.json')
        .map((e) => join(this.tokensPath, e.name))
        .sort();
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
  }
}
