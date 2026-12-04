import { docsDir, loadConfig, specsDir, tokensDir, type AppConfig } from '../config.js';
import { LocalSource } from './local.js';
import { FigmaSource } from './figma.js';
import type { Source } from './types.js';

export * from './types.js';
export { LocalSource } from './local.js';
export { FigmaSource } from './figma.js';

export interface AppContext {
  config: AppConfig;
  source: Source;
  local: LocalSource;
  figma: FigmaSource;
  docsPath: string;
}

export function createAppContext(env: NodeJS.ProcessEnv = process.env): AppContext {
  const config = loadConfig(env);
  const local = new LocalSource(specsDir(config), tokensDir(config));
  const figma = new FigmaSource(config.figmaToken);
  return {
    config,
    source: local,
    local,
    figma,
    docsPath: docsDir(config),
  };
}
