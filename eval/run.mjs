#!/usr/bin/env node
/**
 * Spec benchmark runner.
 * Usage:
 *   node eval/run.mjs [--dry-run] [--tasks a,b] [--contexts none,types,specs] [--runs N]
 *                     [--agent cursor-agent|command|openai-compatible] [--judge] [--keep-workdirs]
 *                     [--no-sandbox] [--deny-read <path>]…
 *
 * Context levels:
 *   none          — PROMPT.md + empty README.md only
 *   agents-md     — none + generic AGENTS.md
 *   types         — none + stub public types (ds/index.d.ts)
 *   specs         — none + MCP (.cursor/mcp.json); specs NOT copied into workdir
 *   specs-inline  — none + specs pasted inline / copied into workdir
 *   types+specs   — types + MCP specs
 *   types+specs-inline — types + inline specs
 *
 * Agent workdirs are isolated from grading workdirs so compile/setup never
 * leaks ds/ or node_modules into the agent's view. On darwin, cursor-agent
 * runs under sandbox-exec (see runner sandbox config) unless --no-sandbox.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import {
  VALID_CONTEXTS,
  CONTEXTS_WITH_TYPES,
  CONTEXTS_WITH_AGENTS_MD,
  CONTEXTS_WITH_INLINE_SPECS,
  CONTEXTS_WITH_MCP,
  resolveContextLevel,
  expectedAgentFiles,
  provisionAgentWorkdir,
  createRunParentDir,
  createGradingWorkdir,
  removeDir,
  repoRoot,
} from './workdir.mjs';
import {
  resolveSandboxState,
  buildRunSandboxProfile,
  writeSandboxProfile,
  wrapCommandWithSandbox,
  stageMcpServer,
  createMcpStageDir,
  probeSandbox,
} from './sandbox.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const require = createRequire(import.meta.url);

export {
  VALID_CONTEXTS,
  expectedAgentFiles,
  provisionAgentWorkdir,
  resolveContextLevel,
} from './workdir.mjs';

export function parseArgs(argv) {
  const out = {
    dryRun: false,
    tasks: null,
    contexts: ['none', 'types', 'specs'],
    runs: 1,
    agent: 'cursor-agent',
    judge: false,
    keepWorkdirs: false,
    noSandbox: false,
    denyRead: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') out.dryRun = true;
    else if (a === '--judge') out.judge = true;
    else if (a === '--keep-workdirs') out.keepWorkdirs = true;
    else if (a === '--no-sandbox') out.noSandbox = true;
    else if (a === '--deny-read') {
      const path = argv[++i];
      if (!path || path.startsWith('--')) {
        throw new Error('--deny-read requires a path argument');
      }
      out.denyRead.push(path);
    } else if (a === '--tasks') out.tasks = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--contexts') out.contexts = argv[++i].split(',').map((s) => s.trim()).filter(Boolean);
    else if (a === '--runs') out.runs = Number(argv[++i]) || 1;
    else if (a === '--agent') out.agent = argv[++i];
  }
  return out;
}

async function loadGraders() {
  // Always rebuild so dry-run / tests pick up grader changes (dist can go stale).
  const compiled = join(__dirname, 'dist/graders/index.js');
  const build = spawnSync(
    process.execPath,
    [require.resolve('typescript/bin/tsc'), '-p', join(__dirname, 'tsconfig.json')],
    { cwd: root, encoding: 'utf8' },
  );
  if (build.status !== 0) {
    console.error(build.stdout || build.stderr);
    throw new Error('Failed to compile eval/graders (tsc -p eval/tsconfig.json)');
  }
  // Cache-bust dynamic import when re-running in the same Node process (vitest).
  return import(pathToFileURL(compiled).href + `?t=${Date.now()}`);
}

function loadTasks(filter) {
  const dir = join(__dirname, 'tasks');
  const files = readdirSync(dir).filter((f) => f.endsWith('.json'));
  const tasks = files.map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')));
  if (!filter) return tasks;
  return tasks.filter((t) => filter.includes(t.id));
}

function loadGroundTruth(id) {
  const path = join(__dirname, 'tasks/ground-truth', `${id}.json`);
  if (!existsSync(path)) throw new Error(`Missing ground truth for task ${id}`);
  return JSON.parse(readFileSync(path, 'utf8'));
}

function loadRunner(id) {
  const path = join(__dirname, 'runners', `${id}.json`);
  if (!existsSync(path)) throw new Error(`Unknown agent adapter: ${id}`);
  return JSON.parse(readFileSync(path, 'utf8'));
}

function expandCommand(template, vars) {
  return template
    .replaceAll('{promptFile}', vars.promptFile)
    .replaceAll('{workdir}', vars.workdir)
    .replaceAll('{contextDir}', vars.contextDir)
    .replace(/^~/, process.env.HOME || '');
}

export function buildPrompt({ task, context, workdir, contextLevel }) {
  const hasTypes = CONTEXTS_WITH_TYPES.has(contextLevel);
  const lines = [
    'Implement the following product request as React + TypeScript in Solution.tsx.',
    hasTypes
      ? 'Compose only from the stub library @example/ds (see ds/index.d.ts for the public API).'
      : 'Compose only from the design-system package @example/ds. The package exists, but its source and TypeScript types are NOT available in this workspace — do not invent an API; follow any project rules or specs you are given.',
    'Do not invent components or props. Prefer tokens / CSS variables for colour and spacing.',
    'Work only inside this directory; do not read files outside it.',
    '',
    '## Request',
    task.prompt,
    '',
  ];
  if (CONTEXTS_WITH_AGENTS_MD.has(contextLevel)) {
    lines.push('## Project rules', '', readFileSync(join(workdir, 'AGENTS.md'), 'utf8'), '');
  }
  if (CONTEXTS_WITH_INLINE_SPECS.has(contextLevel)) {
    lines.push('## Component specs (inline)', '', context.specsInline || '', '');
  }
  if (CONTEXTS_WITH_MCP.has(contextLevel)) {
    lines.push(
      '## Specs via MCP',
      'A design-system MCP server is configured for this workspace. Use get_component_spec / list_components / get_tokens_by_role to learn the API before coding.',
      '',
    );
  }
  lines.push('Write the full Solution.tsx file when done.');
  return lines.join('\n');
}

function specsInlineText() {
  const specsDir = join(root, 'specs');
  return readdirSync(specsDir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => `### ${f}\n\n${readFileSync(join(specsDir, f), 'utf8')}`)
    .join('\n\n');
}

function extractFenced(text, lang = 'tsx') {
  const re = new RegExp('```(?:' + lang + '|typescript|ts)?\\s*\\n([\\s\\S]*?)```', 'i');
  const m = text.match(re);
  return m ? m[1].trim() : null;
}

async function runHttpAgent(runner, prompt) {
  const apiKey = process.env[runner.env.apiKey];
  const baseUrl = (process.env[runner.env.baseUrl] || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env[runner.env.model] || 'gpt-4o-mini';
  if (!apiKey) throw new Error(`${runner.env.apiKey} is not set`);
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        {
          role: 'system',
          content: 'Return a single Solution.tsx in a ```tsx fence. No prose outside the fence.',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0,
    }),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const content = data.choices?.[0]?.message?.content || '';
  return extractFenced(content) || content;
}

function runCommandAgent(runner, vars, { sandboxProfilePath = null } = {}) {
  let cmd = expandCommand(runner.command, vars);
  if (sandboxProfilePath) {
    cmd = wrapCommandWithSandbox(cmd, sandboxProfilePath);
  }
  const result = spawnSync(cmd, {
    cwd: vars.workdir,
    encoding: 'utf8',
    shell: true,
    timeout: runner.timeoutMs || 600_000,
    env: { ...process.env },
  });
  return {
    status: result.status,
    stdout: result.stdout || '',
    stderr: result.stderr || '',
    error: result.error,
  };
}

async function runJudge(prompt, solution) {
  const apiKey = process.env.BENCH_API_KEY;
  const baseUrl = (process.env.BENCH_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
  const model = process.env.BENCH_MODEL || 'gpt-4o-mini';
  if (!apiKey) return { skipped: true, reason: 'BENCH_API_KEY not set' };
  const rubric = readFileSync(join(__dirname, 'judge/rubric.md'), 'utf8');
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: rubric },
        {
          role: 'user',
          content: `## Intent\n${prompt}\n\n## Solution\n\`\`\`tsx\n${solution}\n\`\`\``,
        },
      ],
      temperature: 0,
      response_format: { type: 'json_object' },
    }),
  });
  if (!res.ok) return { error: await res.text() };
  return res.json().then((d) => {
    try {
      return JSON.parse(d.choices?.[0]?.message?.content || '{}');
    } catch {
      return { raw: d.choices?.[0]?.message?.content };
    }
  });
}

function printContextFileLists(contexts, runnerKind) {
  console.log('Agent workdir file lists by context:');
  const seen = new Set();
  for (const context of contexts) {
    const effective = resolveContextLevel(context, runnerKind);
    const key = `${context}→${effective}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const label = context === effective ? context : `${context} (effective: ${effective})`;
    console.log(`context=${label}:`);
    for (const f of expectedAgentFiles(effective)) {
      console.log(`  ${f}`);
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  for (const ctx of args.contexts) {
    if (!VALID_CONTEXTS.includes(ctx)) {
      throw new Error(
        `Unknown context "${ctx}". Valid: ${VALID_CONTEXTS.filter((c) => !c.includes('inline') || c === 'specs-inline').join(', ')} (plus inline fallbacks)`,
      );
    }
  }
  const tasks = loadTasks(args.tasks);
  const runner = loadRunner(args.agent);
  const graders = await loadGraders();

  const sandboxState = resolveSandboxState(runner, { noSandbox: args.noSandbox });
  for (const w of sandboxState.warnings) {
    console.warn(w);
  }

  // Fail fast if the compile harness cannot resolve React types / token literals.
  // A missing-types failure must never silently tank agent scores.
  try {
    graders.assertCompileEnvironment();
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }

  const schema = graders.deriveSchemaFromSpecs(join(root, 'specs'));

  const plan = [];
  for (const task of tasks) {
    for (const context of args.contexts) {
      for (let run = 1; run <= args.runs; run++) {
        plan.push({ taskId: task.id, context, run });
      }
    }
  }

  const needsMcpStage =
    sandboxState.enabled &&
    sandboxState.config?.allowStaging &&
    args.contexts.some((c) => CONTEXTS_WITH_MCP.has(resolveContextLevel(c, runner.kind)));

  const manifest = {
    createdAt: new Date().toISOString(),
    agent: args.agent,
    model: process.env.BENCH_MODEL || null,
    contexts: args.contexts,
    runs: args.runs,
    tasks: tasks.map((t) => t.id),
    dryRun: args.dryRun,
    keepWorkdirs: args.keepWorkdirs,
    sandbox: sandboxState.enabled,
    cells: plan.length,
    weights: graders.GRADER_WEIGHTS,
  };

  if (args.dryRun) {
    console.log('Compile environment self-check: ok');
    console.log(`sandbox: ${sandboxState.enabled ? 'on' : 'off'}`);
    console.log('Dry run plan:');
    console.log(JSON.stringify(manifest, null, 2));
    for (const cell of plan) {
      console.log(`- task=${cell.taskId} context=${cell.context} run=${cell.run}`);
    }
    console.log('Would write results under eval/results/<timestamp>/');
    printContextFileLists(args.contexts, runner.kind);
    return;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outDir = join(__dirname, 'results', stamp);
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

  // One empty parent per benchmark run; cell dirs live underneath (never inside the repo).
  const runParent = createRunParentDir();
  let mcpStageDir = null;
  let sandboxProfilePath = null;

  try {
    if (sandboxState.enabled) {
      const allowPaths = [];
      if (needsMcpStage) {
        mcpStageDir = createMcpStageDir(runParent);
        console.log(`Staging MCP server to ${mcpStageDir}`);
        stageMcpServer(repoRoot, mcpStageDir);
        allowPaths.push(mcpStageDir);
      }
      // Always allow the run parent (agent workdirs + profile live here).
      allowPaths.push(runParent);

      const { profileText } = buildRunSandboxProfile({
        sandboxConfig: sandboxState.config,
        repoRoot,
        allowPaths,
        extraDenyRead: args.denyRead,
      });
      sandboxProfilePath = writeSandboxProfile(runParent, profileText);

      // Probe: must not read repo canary; must read a file under the run parent.
      const probeWorkdir = join(runParent, '_sandbox-probe');
      mkdirSync(probeWorkdir, { recursive: true });
      const allowedCanary = join(probeWorkdir, 'canary.txt');
      writeFileSync(allowedCanary, 'sandbox-probe-allowed\n');
      const deniedCanary = join(repoRoot, 'package.json');
      console.log('Sandbox probe self-test…');
      const probe = probeSandbox({
        profilePath: sandboxProfilePath,
        deniedFile: deniedCanary,
        allowedFile: allowedCanary,
      });
      if (!probe.ok) {
        console.error(probe.message);
        process.exit(1);
      }
      console.log(probe.message);
      removeDir(probeWorkdir);
    }

    const results = [];
    for (const cell of plan) {
      const task = tasks.find((t) => t.id === cell.taskId);
      const truth = loadGroundTruth(task.id);
      const contextLevel = resolveContextLevel(cell.context, runner.kind);
      const cellId = `${cell.taskId}__${cell.context}__${cell.run}`;
      const workdir = join(runParent, cellId);
      const provisionOpts =
        CONTEXTS_WITH_MCP.has(contextLevel) && mcpStageDir
          ? { mcpStageDir }
          : {};
      provisionAgentWorkdir(workdir, contextLevel, provisionOpts);
      const prompt = buildPrompt({
        task,
        context: {
          specsInline: CONTEXTS_WITH_INLINE_SPECS.has(contextLevel) ? specsInlineText() : '',
        },
        workdir,
        contextLevel,
      });
      const promptFile = join(workdir, 'PROMPT.md');
      writeFileSync(promptFile, prompt);

      let solution = null;
      let agentMeta = {};
      try {
        if (runner.kind === 'http') {
          solution = await runHttpAgent(runner, prompt);
          writeFileSync(join(workdir, 'Solution.tsx'), solution);
        } else {
          const ran = runCommandAgent(
            runner,
            {
              promptFile,
              workdir,
              contextDir: workdir,
            },
            { sandboxProfilePath },
          );
          agentMeta = { status: ran.status, stderr: (ran.stderr || '').slice(0, 2000) };
          const outPath = join(workdir, runner.output?.path || 'Solution.tsx');
          if (existsSync(outPath)) {
            solution = readFileSync(outPath, 'utf8');
          } else {
            solution = extractFenced(ran.stdout || '', runner.output?.fallbackStdoutFence || 'tsx');
            if (solution) writeFileSync(outPath, solution);
          }
        }
      } catch (error) {
        agentMeta.error = error instanceof Error ? error.message : String(error);
      }

      // Grade in a SEPARATE directory so ds/ + node_modules never land in the agent workdir.
      let grade = null;
      let gradeDir = null;
      if (solution) {
        gradeDir = createGradingWorkdir();
        try {
          grade = graders.gradeSolution(solution, truth, schema, { workdir: gradeDir });
        } finally {
          removeDir(gradeDir);
        }
      }

      let judge = null;
      if (args.judge && solution) {
        judge = await runJudge(task.prompt, solution);
      }

      const cellResult = {
        ...cell,
        contextEffective: contextLevel,
        agent: args.agent,
        workdir: args.keepWorkdirs ? workdir : null,
        solutionPath: null,
        grade,
        judge,
        agentMeta,
      };
      results.push(cellResult);
      const cellDir = join(outDir, cellId);
      mkdirSync(cellDir, { recursive: true });
      if (solution) {
        writeFileSync(join(cellDir, 'Solution.tsx'), solution);
        cellResult.solutionPath = join(cellDir, 'Solution.tsx');
      }
      writeFileSync(join(cellDir, 'result.json'), JSON.stringify(cellResult, null, 2));

      if (!args.keepWorkdirs) {
        removeDir(workdir);
      }

      console.log(
        `${cell.taskId} @ ${cell.context} run ${cell.run}: ${
          grade ? `score=${grade.score.toFixed(3)} passed=${grade.passed}` : 'NO_SOLUTION'
        }`,
      );
    }

    writeFileSync(join(outDir, 'results.json'), JSON.stringify(results, null, 2));
    console.log(`Wrote ${results.length} cells to ${outDir}`);
    console.log(`sandbox: ${sandboxState.enabled ? 'on' : 'off'}`);
    printContextFileLists(args.contexts, runner.kind);
  } finally {
    if (!args.keepWorkdirs) {
      removeDir(runParent);
    }
  }
}

const isMain =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
