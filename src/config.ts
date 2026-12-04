import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

export interface AppConfig {
  /** Root folder containing specs/ and tokens/. */
  specRoot: string;
  /** True when DS_SPEC_ROOT was set to a non-empty (after trim) value. */
  specRootFromEnv: boolean;
  /** Optional Figma personal access token. */
  figmaToken?: string;
  /** Absolute path to the package root (bundled docs, examples). */
  packageRoot: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const fromEnv = env.DS_SPEC_ROOT?.trim();
  const specRootFromEnv = Boolean(fromEnv);
  const specRoot = fromEnv ? resolve(fromEnv) : packageRoot;
  const figmaToken = env.FIGMA_TOKEN?.trim() || undefined;
  return { specRoot, specRootFromEnv, figmaToken, packageRoot };
}

/**
 * One-line hint when DS_SPEC_ROOT is set but the folder (or specs/ / tokens/) is missing.
 * Returns undefined when unset, whitespace-only, or the layout looks fine.
 */
export function specRootWarning(config: AppConfig): string | undefined {
  if (!config.specRootFromEnv) return undefined;
  const root = config.specRoot;
  const specs = join(root, 'specs');
  const tokens = join(root, 'tokens');
  if (!existsSync(root)) {
    return `DS_SPEC_ROOT "${root}" does not exist. Create specs/ and tokens/ there, or unset DS_SPEC_ROOT to use the bundled examples.`;
  }
  if (!existsSync(specs) || !existsSync(tokens)) {
    return `DS_SPEC_ROOT "${root}" is missing specs/ and/or tokens/. Create specs/ and tokens/ there, or unset DS_SPEC_ROOT to use the bundled examples.`;
  }
  return undefined;
}

export function specsDir(config: AppConfig): string {
  return join(config.specRoot, 'specs');
}

export function tokensDir(config: AppConfig): string {
  return join(config.specRoot, 'tokens');
}

export function docsDir(config: AppConfig): string {
  return join(config.packageRoot, 'docs');
}
