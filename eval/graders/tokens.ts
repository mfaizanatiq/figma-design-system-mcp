import type { GraderResult } from './types.js';

const HEX_RE = /#[0-9a-fA-F]{3,8}\b/;
const RGB_RE = /\brgba?\s*\(/i;
const HSL_RE = /\bhsla?\s*\(/i;
const RAW_SIZE_RE = /(?<![\w-])\d+(\.\d+)?(px|rem)\b/;

/** True when the line only uses approved token accessors / CSS variables (no raw colours). */
function isTokenOrCssVarReference(line: string): boolean {
  // tokens.color… / tokens.space… lookups and var(--…) strings are always allowed
  if (/\btokens\./.test(line) && !HEX_RE.test(line) && !RGB_RE.test(line) && !HSL_RE.test(line)) {
    return true;
  }
  if (/var\(\s*--[\w-]+\s*\)/.test(line) && !HEX_RE.test(line.replace(/var\(\s*--[\w-]+\s*\)/g, ''))) {
    return true;
  }
  return false;
}

/**
 * Token discipline: no raw hex/rgb/hsl or raw px/rem in style attributes / CSS strings.
 * `tokens.*` lookups and `var(--…)` strings are explicitly allowed (not false positives).
 */
export function gradeTokens(source: string): GraderResult {
  const findings: GraderResult['findings'] = [];

  // Focus on style={{...}} and css` ` / style strings — scan whole file but ignore import paths
  const lines = source.split('\n');
  lines.forEach((line, i) => {
    if (/^\s*import\b/.test(line) || /^\s*\/\//.test(line)) return;
    if (isTokenOrCssVarReference(line) && !HEX_RE.test(line) && !RGB_RE.test(line) && !HSL_RE.test(line)) {
      // Still flag raw sizes if present without a CSS variable
      if (/(style\s*=|css`|styled)/.test(line) && RAW_SIZE_RE.test(line) && !line.includes('var(--')) {
        findings.push({
          ruleId: 'TOK-RAW-SIZE',
          message: `Line ${i + 1}: raw px/rem in styles; prefer spacing/size tokens.`,
          severity: 'error',
        });
      }
      return;
    }
    // Allow tokens.css contents only if not agent solution — agent file shouldn't define hex tokens
    if (HEX_RE.test(line) && !line.includes('var(--')) {
      findings.push({
        ruleId: 'TOK-HEX',
        message: `Line ${i + 1}: raw hex colour is not allowed; use tokens / CSS variables.`,
        severity: 'error',
      });
    }
    if (RGB_RE.test(line)) {
      findings.push({
        ruleId: 'TOK-RGB',
        message: `Line ${i + 1}: rgb()/rgba() is not allowed; use tokens / CSS variables.`,
        severity: 'error',
      });
    }
    if (HSL_RE.test(line)) {
      findings.push({
        ruleId: 'TOK-HSL',
        message: `Line ${i + 1}: hsl()/hsla() is not allowed; use tokens / CSS variables.`,
        severity: 'error',
      });
    }
    if (/(style\s*=|css`|styled)/.test(line) && RAW_SIZE_RE.test(line) && !line.includes('var(--')) {
      findings.push({
        ruleId: 'TOK-RAW-SIZE',
        message: `Line ${i + 1}: raw px/rem in styles; prefer spacing/size tokens.`,
        severity: 'error',
      });
    }
  });

  // Also catch style objects spanning lines: scan style={{ blocks
  const styleBlocks = source.matchAll(/style=\{\{([\s\S]*?)\}\}/g);
  for (const block of styleBlocks) {
    const body = block[1];
    if (HEX_RE.test(body) || RGB_RE.test(body) || HSL_RE.test(body)) {
      if (!findings.some((f) => f.ruleId.startsWith('TOK-'))) {
        findings.push({
          ruleId: 'TOK-STYLE-RAW',
          message: 'Raw colour value found inside a style={{ }} block.',
          severity: 'error',
        });
      }
    }
    if (RAW_SIZE_RE.test(body) && !/var\(--/.test(body)) {
      findings.push({
        ruleId: 'TOK-STYLE-SIZE',
        message: 'Raw px/rem found inside a style={{ }} block.',
        severity: 'error',
      });
    }
  }

  const errors = findings.filter((f) => f.severity === 'error').length;
  const score = errors === 0 ? 1 : Math.max(0, 1 - errors * 0.25);
  return { name: 'tokens', score, passed: errors === 0, findings };
}
