#!/usr/bin/env node
/**
 * Re-grade saved Solution.tsx files without calling any agent.
 * Usage: node eval/regrade.mjs <results-dir>
 *        npm run bench:regrade -- <results-dir>
 *
 * Writes results-regraded.json beside the original results.json.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const require = createRequire(import.meta.url);

async function loadGraders() {
  const compiled = join(__dirname, 'dist/graders/index.js');
  const build = spawnSync(
    process.execPath,
    [require.resolve('typescript/bin/tsc'), '-p', join(__dirname, 'tsconfig.json')],
    { cwd: root, encoding: 'utf8' },
  );
  if (build.status !== 0) {
    console.error(build.stdout || build.stderr);
    throw new Error('Failed to compile eval/graders');
  }
  return import(pathToFileURL(compiled).href + `?t=${Date.now()}`);
}

function loadGroundTruth(id) {
  const path = join(__dirname, 'tasks/ground-truth', `${id}.json`);
  if (!existsSync(path)) throw new Error(`Missing ground truth for task ${id}`);
  return JSON.parse(readFileSync(path, 'utf8'));
}

function findSolution(resultsDir, cell) {
  const cellDir = join(resultsDir, `${cell.taskId}__${cell.context}__${cell.run}`);
  const local = join(cellDir, 'Solution.tsx');
  if (existsSync(local)) return readFileSync(local, 'utf8');
  if (cell.solutionPath && existsSync(cell.solutionPath)) {
    return readFileSync(cell.solutionPath, 'utf8');
  }
  return null;
}

async function main() {
  const arg = process.argv[2];
  if (!arg) {
    console.error('Usage: npm run bench:regrade -- <results-dir>');
    process.exit(1);
  }
  const resultsDir = arg.startsWith('/') ? arg : resolve(process.cwd(), arg);
  const resultsPath = join(resultsDir, 'results.json');
  if (!existsSync(resultsPath)) {
    console.error(`No results.json in ${resultsDir}`);
    process.exit(1);
  }

  const graders = await loadGraders();
  graders.assertCompileEnvironment();
  const schema = graders.deriveSchemaFromSpecs(join(root, 'specs'));

  const original = JSON.parse(readFileSync(resultsPath, 'utf8'));
  const regraded = [];

  for (const cell of original) {
    const solution = findSolution(resultsDir, cell);
    let grade = null;
    if (solution) {
      const truth = loadGroundTruth(cell.taskId);
      grade = graders.gradeSolution(solution, truth, schema);
    }
    const next = { ...cell, grade, regradedAt: new Date().toISOString() };
    regraded.push(next);
    const score = grade ? grade.score.toFixed(3) : 'NO_SOLUTION';
    const checks = grade
      ? grade.checks.map((c) => `${c.name}=${c.passed ? 'pass' : 'fail'}(${c.score.toFixed(2)})`).join(' ')
      : '';
    console.log(`${cell.taskId} @ ${cell.context} run ${cell.run}: score=${score} ${checks}`);
  }

  const outPath = join(resultsDir, 'results-regraded.json');
  writeFileSync(outPath, JSON.stringify(regraded, null, 2));
  console.log('');
  console.log(`Wrote ${regraded.length} regraded cells to ${outPath}`);

  // Summary table
  console.log('');
  console.log('## Regraded scores');
  console.log('| Task | Context | Old score | New score | Passed |');
  console.log('| --- | --- | --- | --- | --- |');
  for (let i = 0; i < regraded.length; i++) {
    const oldG = original[i]?.grade;
    const newG = regraded[i].grade;
    console.log(
      `| ${regraded[i].taskId} | ${regraded[i].context} | ${
        oldG ? oldG.score.toFixed(3) : '—'
      } | ${newG ? newG.score.toFixed(3) : '—'} | ${newG ? newG.passed : '—'} |`,
    );
  }

  // Per-check pass rates (including compile as its own row)
  console.log('');
  console.log('## Per-check pass rates (regraded)');
  const checkNames = ['imports', 'props', 'tokens', 'a11y', 'compile', 'rules'];
  console.log('| Check | Pass rate | n |');
  console.log('| --- | --- | --- |');
  for (const name of checkNames) {
    const checks = regraded.flatMap((r) => (r.grade?.checks || []).filter((c) => c.name === name));
    const n = checks.length;
    const passed = checks.filter((c) => c.passed).length;
    console.log(`| ${name} | ${n ? (passed / n).toFixed(3) : '—'} | ${n} |`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
