#!/usr/bin/env node
/**
 * Print a quality table for specs under DS_SPEC_ROOT/specs (or bundled specs/).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const distValidate = join(root, 'dist/validator/validate.js');
const distMarkdown = join(root, 'dist/parser/markdown.js');
const distTokens = join(root, 'dist/parser/tokens.js');

async function main() {
  const { validateSpec } = await import(pathToFileURL(distValidate).href);
  const { parseSpecMarkdown } = await import(pathToFileURL(distMarkdown).href);
  const { parseTokenDocument } = await import(pathToFileURL(distTokens).href);

  const specRoot = process.env.DS_SPEC_ROOT?.trim() || root;
  const specsDir = join(specRoot, 'specs');
  const tokensPath = join(specRoot, 'tokens/base.json');
  const tokens = parseTokenDocument(JSON.parse(readFileSync(tokensPath, 'utf8')));

  const files = readdirSync(specsDir).filter((f) => f.endsWith('.md')).sort();
  const rows = [];
  for (const file of files) {
    const raw = readFileSync(join(specsDir, file), 'utf8');
    const id = file.replace(/\.md$/, '');
    const result = validateSpec(parseSpecMarkdown(raw, id), tokens, { quality: true });
    rows.push({ id, valid: result.valid, quality: result.quality });
  }

  const dimIds = rows[0]?.quality?.dimensions.map((d) => d.id) || [];
  console.log('Spec quality (0–100). Checklist: docs/spec-quality-checklist.md');
  console.log('');
  console.log(
    ['Spec', 'Score', 'Valid', ...dimIds].join('\t'),
  );
  for (const row of rows) {
    const dims = Object.fromEntries(row.quality.dimensions.map((d) => [d.id, d.score]));
    console.log(
      [row.id, row.quality.score, row.valid ? 'yes' : 'no', ...dimIds.map((id) => dims[id])].join('\t'),
    );
  }
  console.log('');
  for (const row of rows) {
    const weak = row.quality.dimensions.filter((d) => !d.passed);
    if (weak.length) {
      console.log(`${row.id} weak dimensions:`);
      for (const d of weak) {
        console.log(`  - ${d.id} ${d.name}: ${d.score}/${d.max} (${d.notes.join('; ') || 'below threshold'})`);
      }
    }
  }
}

main().catch((err) => {
  console.error(err);
  console.error('Hint: run npm run build first.');
  process.exit(1);
});
