import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

export interface AppConfig {
  /** Root folder containing specs/ and tokens/. */
  specRoot: string;
  /** Optional Figma personal access token. */
  figmaToken?: string;
  /** Absolute path to the package root (bundled docs, examples). */
  packageRoot: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const fromEnv = env.DS_SPEC_ROOT?.trim();
  const specRoot = fromEnv ? resolve(fromEnv) : packageRoot;
  const figmaToken = env.FIGMA_TOKEN?.trim() || undefined;
  return { specRoot, figmaToken, packageRoot };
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
