import { docsDir, loadConfig, specRootWarning, specsDir, tokensDir, type AppConfig } from '../config.js';
import { LocalSource } from './local.js';
import { FigmaSource } from './figma.js';
import type { Source } from './types.js';

export * from './types.js';
export { LocalSource } from './local.js';
export { FigmaSource } from './figma.js';
export {
  SUPPORTED_SHAPES_MESSAGE,
  parseDesignContextInput,
  parseXmlMetadata,
  parseDesignContextCode,
  parseVariables,
} from './figma-parsers.js';

export interface AppContext {
  config: AppConfig;
  source: Source;
  local: LocalSource;
  figma: FigmaSource;
  docsPath: string;
  /** Set when DS_SPEC_ROOT is configured but missing or incomplete. */
  specRootWarning?: string;
}

export function createAppContext(env: NodeJS.ProcessEnv = process.env): AppContext {
  const config = loadConfig(env);
  const local = new LocalSource(specsDir(config), tokensDir(config));
  const figma = new FigmaSource(config.figmaToken);
  const warning = specRootWarning(config);
  return {
    config,
    source: local,
    local,
    figma,
    docsPath: docsDir(config),
    ...(warning ? { specRootWarning: warning } : {}),
  };
}
