#!/usr/bin/env node
/**
 * Print a markdown report from eval/results/<timestamp>/ (latest by default).
 * Never fabricates scores — if no results exist, says so.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const resultsRoot = join(__dirname, 'results');

function listRunDirs() {
  if (!existsSync(resultsRoot)) return [];
  return readdirSync(resultsRoot)
    .map((name) => join(resultsRoot, name))
    .filter((p) => {
      try {
        return statSync(p).isDirectory() && existsSync(join(p, 'results.json'));
      } catch {
        return false;
      }
    })
    .sort();
}

function mean(nums) {
  if (!nums.length) return null;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

function main() {
  const argDir = process.argv[2];
  const dirs = listRunDirs();
  if (argDir) {
    const target = argDir.startsWith('/') ? argDir : join(resultsRoot, argDir);
    if (!existsSync(join(target, 'results.json'))) {
      console.log('No results found at', target);
      console.log('Run `npm run bench` first, or pass a results directory.');
      process.exit(0);
    }
    printReport(target);
    return;
  }
  if (!dirs.length) {
    console.log('No benchmark results found under eval/results/.');
    console.log('Results are pending until a baseline run is committed.');
    console.log('Run `npm run bench` (or `npm run bench:dry` to print a plan).');
    process.exit(0);
  }
  printReport(dirs[dirs.length - 1]);
}

function printReport(dir) {
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  const results = JSON.parse(readFileSync(join(dir, 'results.json'), 'utf8'));

  console.log('# Spec benchmark report');
  console.log('');
  console.log(`- Date: ${manifest.createdAt}`);
  console.log(`- Agent: ${manifest.agent}`);
  console.log(`- Model: ${manifest.model || 'n/a'}`);
  console.log(`- sandbox: ${manifest.sandbox === true ? 'on' : 'off'}`);
  console.log(`- n (cells): ${results.length}`);
  console.log(`- Results dir: ${dir}`);
  console.log('');

  const tasks = [...new Set(results.map((r) => r.taskId))];
  const contexts = [...new Set(results.map((r) => r.context))];

  // task × context mean score
  console.log('## Task × context (mean mechanical score, n)');
  console.log('');
  console.log('| Task | ' + contexts.map((c) => c).join(' | ') + ' |');
  console.log('| --- | ' + contexts.map(() => '---').join(' | ') + ' |');
  for (const task of tasks) {
    const cells = contexts.map((ctx) => {
      const subset = results.filter((r) => r.taskId === task && r.context === ctx && r.grade);
      const m = mean(subset.map((r) => r.grade.score));
      const n = subset.length;
      if (m == null) return '— (n=0)';
      return `${m.toFixed(3)} (n=${n})`;
    });
    console.log(`| ${task} | ${cells.join(' | ')} |`);
  }
  console.log('');

  // Context means + delta vs none
  console.log('## Context means vs `none`');
  console.log('');
  console.log('| Context | Mean | n | Δ vs none |');
  console.log('| --- | --- | --- | --- |');
  const noneScores = results.filter((r) => r.context === 'none' && r.grade).map((r) => r.grade.score);
  const noneMean = mean(noneScores);
  for (const ctx of contexts) {
    const scores = results.filter((r) => r.context === ctx && r.grade).map((r) => r.grade.score);
    const m = mean(scores);
    const n = scores.length;
    const delta =
      m == null || noneMean == null || ctx === 'none' ? '—' : (m - noneMean >= 0 ? '+' : '') + (m - noneMean).toFixed(3);
    console.log(`| ${ctx} | ${m == null ? '—' : m.toFixed(3)} | ${n} | ${delta} |`);
  }
  console.log('');

  // Per-check pass rates
  console.log('## Per-check pass rates');
  console.log('');
  const checkNames = ['imports', 'props', 'tokens', 'a11y', 'compile', 'rules'];
  console.log('| Check | Pass rate | n |');
  console.log('| --- | --- | --- |');
  for (const name of checkNames) {
    const checks = results.flatMap((r) => (r.grade?.checks || []).filter((c) => c.name === name));
    const n = checks.length;
    const passed = checks.filter((c) => c.passed).length;
    console.log(`| ${name} | ${n ? (passed / n).toFixed(3) : '—'} | ${n} |`);
  }
  console.log('');

  const judged = results.filter((r) => r.judge && !r.judge.skipped);
  if (judged.length) {
    console.log('## LLM judge (separate; not mixed into mechanical score)');
    console.log('');
    console.log(`Cells with judge output: ${judged.length}`);
    console.log('');
  }

  const missing = results.filter((r) => !r.grade).length;
  if (missing) {
    console.log(`Note: ${missing} cell(s) had no gradeable Solution.tsx.`);
  }
}

main();
