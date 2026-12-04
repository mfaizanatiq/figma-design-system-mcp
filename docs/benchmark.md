# Spec benchmark

Measures how much **component specs** (served by this MCP) improve AI coding-agent output when composing a tiny stub design system. This is **not** a formal industry standard. Methodology takes inspiration from [open-design-system-bench](https://github.com/christophhdesign/open-design-system-bench) (intent-level prompts, hidden ground truth, mechanical graders, context levels, honest reporting). Do not treat either project as a normative standard.

## What is held constant

- **Stub library** `@example/ds` under `eval/fixtures/ds/` — Button, Card, Checkbox, Dialog, TextField plus tokens from `tokens/base.json`. Graders always use this stub; agent-visible workdirs may hide it.
- **Intent-level tasks** in `eval/tasks/*.json` — product language only; they never name the expected components.
- **Hidden ground truth** in `eval/tasks/ground-truth/` — never copied into the agent prompt; may cite `specs/<id>.md#<section>`.
- **Mechanical graders** in `eval/graders/` — deterministic AST / regex / `tsc` checks.

## Context levels

Types encode props and variants; they cannot encode when to use a component, content rules, behavioural accessibility, semantic token roles, or edge cases. Contexts are therefore separated so the benchmark can show (or honestly fail to show) spec value.

| Level | What the agent sees |
| --- | --- |
| `none` | `PROMPT.md` + empty `README.md` only. Instruction that `@example/ds` exists; **no** `ds/`, specs, `node_modules`, or `tsconfig`. |
| `agents-md` | `none` + generic `eval/contexts/AGENTS.md` (tokens, no invented props, accessible names — **no** per-component facts). |
| `types` | `none` + stub public types (`ds/index.d.ts` + package metadata). No specs. |
| `specs` | `none` + this MCP over stdio (`.cursor/mcp.json` in the temp workdir). Specs are **not** copied into the workdir in MCP mode. **Without** types. Preferred when the agent CLI supports MCP (`--approve-mcps`). |
| `specs-inline` | Fallback for agents without MCP: `none` + full specs pasted into the prompt / copied into the workdir. Still **without** types. |
| `types+specs` | Union of `types` + specs via MCP (HTTP adapters fall back to `types+specs-inline`). |

Agent workdirs are provisioned under a fresh OS temp parent (`ds-bench-run-*`/`<cell id>`), never inside this repo. After the agent finishes, `Solution.tsx` is graded in a **separate** grading directory that has `ds/`, `node_modules`, and `tsconfig`. Agent workdirs are deleted unless `--keep-workdirs` is passed.

### Filesystem sandbox (context isolation)

Workspace isolation alone is not enough: a local agent CLI can still read this checkout (or Cursor’s project cache) from elsewhere on the machine. On **macOS (darwin)**, the `cursor-agent` adapter enables `sandbox-exec` by default (`eval/runners/cursor-agent.json` → `sandbox.type: "macos-sandbox-exec"`). The runner writes a seatbelt profile under the per-run temp parent that **denies file-read** of:

- `{repoRoot}` — this repository
- `{repoParent}` — the directory that contains it (e.g. `~/Documents/projects`)
- `{cursorProjectCache}` — only `~/.cursor/projects/<path-with-slashes-as-dashes>` for this repo (denying all of `~/.cursor/projects` breaks workspace trust)

**Extending `denyRead`:** machine-specific leak paths (for example `~/.codex`, `~/.npm/_npx`, or `/tmp/e2e*` clones) must **not** be hard-coded into the default profile — they differ per host. Add them in either of these ways:

1. Extra entries in the runner’s `sandbox.denyRead` array (tokens `{repoRoot}` / `{repoParent}` / `{cursorProjectCache}`, `~`-prefixed paths, or absolute paths).
2. Repeatable CLI flag `--deny-read <path>` (merged after the runner list).

Because those denies block this repo, MCP contexts (`specs` / `types+specs`) **stage** a copy of `dist/`, `package.json`, production `node_modules`, `specs/`, and `tokens/` to a temp directory outside the denied paths, and `.cursor/mcp.json` points at that stage (`DS_SPEC_ROOT` = stage). The MCP child inherits the sandbox and must read only the stage.

`npm run bench` (not dry-run) runs a **sandbox probe** first: `sandbox-exec` must fail to read a repo canary (`package.json`) and must succeed reading a file under the run parent. A failed probe aborts the run.

Pass `--no-sandbox` only for debugging. It prints a large warning that results are **not** valid for context comparison, stamps `sandbox: false` into `manifest.json`, and the report header shows `sandbox: off` (otherwise `sandbox: on`).

On non-darwin platforms the sandbox config is ignored with a loud warning. For publication-grade isolation there, run the harness in a clean container or VM that does **not** contain this repo:

```dockerfile
# Untested example — adjust base image / Node version to match engines.node.
FROM node:22-bookworm
WORKDIR /bench
# Copy only the harness + stub fixtures; do NOT mount your laptop checkout of the specs repo.
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
CMD ["npm", "run", "bench"]
```

```bash
# Untested: ephemeral container without a host bind-mount of this repo
docker run --rm -it node:22-bookworm bash -lc '…clone or COPY harness; npm ci; npm run bench'
```

Default `--contexts`: `none,types,specs`.

## Mechanical graders and weights

| Check | Weight | Pass means |
| --- | --- | --- |
| `imports` | 0.15 | Only `@example/ds` / `react` / relative; expected components present; no unknown components |
| `props` | 0.20 | Spec custom props/values ⊆ schema; DOM attrs/events (`onClick`, `aria-*`, …) allowed; traps fail invented variants |
| `tokens` | 0.10 | No raw hex / `rgb()` / `hsl()` / raw px·rem in styles; `tokens.*` and `var(--…)` allowed |
| `a11y` | 0.15 | Static rules below |
| `compile` | 0.15 | `tsc --noEmit` against the stub (strict JSX; requires `@types/react`) |
| `rules` | 0.25 | Spec-backed behavioural rules listed on the task (content, a11y behaviour, token roles, edge cases). Vacuous pass when the task lists none |

Task score = weighted mean. Reports also show per-check pass rates. Optional `--judge` scores are **never** mixed into the mechanical score.

### Accessibility rule mapping

Derived from each bundled spec’s Accessibility section:

| Spec guidance | Machine check |
| --- | --- |
| Text field: label / `aria-*` name | `A11Y-INPUT-NAME` |
| Button: accessible name; icon-only needs `aria-label` | `A11Y-BUTTON-NAME`, `A11Y-ICON-BUTTON` |
| Dialog: title / labelled; dismiss or cancel path | `A11Y-DIALOG-TITLE`, `A11Y-DIALOG-DISMISS` |
| Checkbox: label / `aria-*` / wrapping `<label>` / `<label htmlFor>` | `A11Y-CHECKBOX-LABEL` |
| No positive `tabIndex` | `A11Y-TABINDEX` |
| Click handlers on non-interactive elements need a role | `A11Y-CLICK-ROLE` |

### Spec behavioural rules (`rules` grader)

Deterministic AST/regex checks. Prefer **false negatives** over false positives. Findings cite `source: specs/<id>.md#<section>`.

| Rule id | Spec citation | Blind spots (prefer FN) |
| --- | --- | --- |
| `RULE-DESTRUCTIVE-EMPHASIS` | `specs/dialog.md#content-rules` | `primaryAction` via opaque variable |
| `RULE-DESTRUCTIVE-VERB-LABEL` | `specs/dialog.md#content-rules` | label from expression / i18n helper |
| `RULE-SAFE-CANCEL` | `specs/dialog.md#content-rules` | custom dismiss outside Dialog API |
| `RULE-NO-FOCUS-DESTRUCTIVE` | `specs/dialog.md#accessibility` | focus moved in `useEffect` / ref |
| `RULE-FIELD-ERROR-STATE` | `specs/text-field.md#content-rules` | error only in unresolved runtime state |
| `RULE-NO-PLACEHOLDER-AS-LABEL` | `specs/text-field.md#content-rules` | label via spread props |
| `RULE-ICON-ONLY-NAME` | `specs/button.md#accessibility` | name via unresolved `aria-labelledby` |
| `RULE-CARD-ACTION-FOCUSABLE` | `specs/card.md#accessibility` | `actions={variable}` without Button JSX |
| `RULE-NO-NESTED-INTERACTIVE` | `specs/card.md#accessibility` | `interactive` from non-literal expression |
| `RULE-SEMANTIC-TOKEN-ROLE` | `specs/button.md#token-bindings` | danger colour only in CSS modules |
| `RULE-CARD-EMPTY-DESCRIPTION` | `specs/card.md#content-rules` | placeholder copy in children, not `description` |
| `RULE-LONG-TEXT-NO-WRAP` | `specs/card.md#content-rules` | truncation only via CSS class names |

## Commands

```bash
npm run build
npm run bench:dry          # self-check compile env + print plan only
npm run bench              # self-check, then run agents (costs time/API)
npm run bench:report       # markdown table from latest results
npm run bench:regrade -- eval/results/<timestamp>  # re-score saved Solution.tsx files
npm run bench:spec-quality # quality table for specs/
```

`bench` / `bench:dry` abort with a clear message if the compile self-check fails (e.g. missing `@types/react`), so harness environment bugs cannot silently zero the compile score. Reports always include `compile` and `rules` pass-rate rows.

Flags for `node eval/run.mjs`: `--tasks`, `--contexts`, `--runs N`, `--agent`, `--dry-run`, `--judge`, `--keep-workdirs`, `--no-sandbox`, `--deny-read <path>` (repeatable; extends the sandbox deny list).

`--dry-run` prints the plan (including `sandbox: true|false`), the `sandbox: on/off` line, and for each context the exact file list the agent will see. It does **not** run the sandbox probe.

### cursor-agent invocation

On darwin with sandbox enabled, the adapter expands roughly to:

```bash
sandbox-exec -f /tmp/ds-bench-run-…/bench.sb \
  ~/.local/bin/cursor-agent -p --force --trust --approve-mcps \
  --output-format text \
  --workspace {workdir} \
  {promptFile}
```

Without sandbox (non-darwin or `--no-sandbox`):

```bash
~/.local/bin/cursor-agent -p --force --trust --approve-mcps \
  --output-format text \
  --workspace {workdir} \
  {promptFile}
```

Workspace is a fresh temp agent directory (context-filtered files only); for `specs` / `types+specs` it includes `.cursor/mcp.json` pointing at the **staged** MCP server when sandbox staging is on, otherwise this repo’s `dist/index.js`. For `none` / `agents-md` / `specs` the workdir has **no** `ds/` types. The prompt tells the agent to work only inside that directory.

OpenAI-compatible HTTP adapter uses `BENCH_API_KEY`, `BENCH_BASE_URL`, `BENCH_MODEL` (see `.env.example`). `specs` → `specs-inline`; `types+specs` → `types+specs-inline`.

## Results

Artefacts: `eval/results/<timestamp>/` (gitignored except `README.md`).

<!-- RESULTS_PLACEHOLDER: baseline numbers are pending until maintainers commit a real run. Do not invent scores. -->

**Baseline: pending a clean run** (see [Pilot runs and why there is no baseline yet](#pilot-runs-and-why-there-is-no-baseline-yet)). After the first publication-grade run, replace this placeholder with the report output (include date, agent, model, n per cell). Never cherry-pick or fabricate.

Earlier unpublished runs (including folders under `eval/results/` that scored ≈ 1.000 in every context) had a **context leak**: grading wrote `ds/` and `node_modules` into the agent workdir, so `none` was not blind. Those results are **invalid** as a context comparison and were discarded. Do not treat them as a baseline.

## Pilot runs and why there is no baseline yet

Pilot observations recorded **4 Dec 2026** on the maintainer’s Mac with `cursor-agent`. These scores are **invalid for comparison** — they are contamination evidence, not a published baseline. Do not cite them as proof that specs help or do not help.

Three pilot runs were made. All scored **1.000 mechanical in every context, including `none`**:

| Pilot | Scope | Notes |
| --- | --- | --- |
| (a) | 8 tasks × `none` / `agents-md` / `specs`, n=1 | Saturated across all cells |
| (b) | 14 tasks × `none` / `types` / `specs`, n=2 | Partly completed (~37 of 84 cells), then aborted; same saturation |
| (c) | 1 task × `none` / `types` / `specs`, n=1 | After the workdir-leak fix and the macOS sandbox; still 1.000 each |

A diagnostic asked the agent to list every source it could use for the stub API. It found: copies of this repo’s specs elsewhere on disk (maintainer test clones under `/tmp`, an `npx` cache of the published package under `~/.npm/_npx`), prior agent transcripts under `~/.cursor/projects` and `~/.codex` that contain generated solutions, and the public GitHub raw URL for `specs/dialog.md` (the repo is public). So the `none` context was **not** blind; the saturated scores are contamination, not evidence that specs do not help.

**Conclusion:** no valid baseline has been published. Status: pending a clean run (offline container or VM without the repo, transcripts, or network access to this repository — or a private/renamed copy of the stub library and specs).

### Contamination vectors

Checklist of leak paths observed or plausible on a developer laptop:

- [ ] **Local copies** — other checkouts, `/tmp` clones, e2e scratch trees
- [ ] **Package caches** — `~/.npm/_npx` (or similar) holding a published copy of this package / specs
- [ ] **Agent transcripts / memory** — `~/.cursor/projects`, `~/.codex`, chat history that already solved the tasks
- [ ] **Public GitHub** — raw URLs for `specs/*.md` and the stub when the repo is public
- [ ] **Web search** — agent tools that can discover the public repo without a local path

Default sandbox denies only `{repoRoot}`, `{repoParent}`, and `{cursorProjectCache}`. Extend with `--deny-read` / runner `denyRead` for host-specific local paths; network and public-GitHub contamination require an offline or private setup (below).

### How to run a publication-grade baseline

1. **Clean container or VM** — no host bind-mount of this repo; no Cursor/Codex transcript directories; no prior solutions on disk.
2. **No network route** to GitHub / npm for this repository (offline or egress-blocked), **or** use a renamed private copy of the stub library and specs. A future `--obfuscate` flag (rename package / paths so public knowledge does not match) is suggested as **future work** — not implemented yet.
3. **Pin** agent CLI version and model; record them in the run manifest.
4. Use **n ≥ 5** per cell.
5. Report **confidence intervals** or at least **per-cell variance** (not only means).
6. **Publish raw results** under `eval/results/<timestamp>/` (solutions, scores, manifest) alongside the summary table.

## Threats to validity

- **Small n** — single reps are directional; raise `--runs` for means.
- **Single agent / model** — scores do not generalise across vendors.
- **Stub library** — not a production design system; measures spec/context lift on a controlled API.
- **Heuristic graders** — AST/static checks miss visual and runtime a11y; `rules` prefers false negatives.
- **LLM variance** — generation and optional judge are stochastic.
- **Contamination** — prior chat memory, package caches, sibling clones, or global MCP/skills can leak; see [Contamination vectors](#contamination-vectors). Cells use isolated workdirs, but host config may still influence some CLIs.
- **Filesystem escape** — a local agent CLI with filesystem access could still read files outside the workdir (for example a cloned copy of this repo elsewhere on the machine). On macOS the runner wraps `cursor-agent` in `sandbox-exec` to deny reads of this repo, its parent projects folder, and this repo’s Cursor project cache, and stages the MCP server outside those paths. Extra host-specific denies go through `sandbox.denyRead` or `--deny-read`. That only blocks **local** reads. The agent can still use the **network** and could in principle fetch this public repo from GitHub; for publication-grade runs, prefer an offline / network-restricted clean container or VM without a host checkout of the specs. `--no-sandbox` results are not valid for context comparison. Pilot runs after the workdir-leak fix still saturated at 1.000 including `none` (invalid — see [Pilot runs](#pilot-runs-and-why-there-is-no-baseline-yet)).
- **Task authorship** — prompts and ground truth are hand-written for this stub.

## Adding tasks or agents

1. Add `eval/tasks/<id>.json` with `id` + intent `prompt` (no component names).
2. Add matching `eval/tasks/ground-truth/<id>.json` (include `expected.rules` + citations when testing spec-only behaviour).
3. Cover components deliberately; include composition, trap, and intent/rule tasks.
4. Add `eval/runners/<id>.json` with a command template or `kind: "http"`.
5. Extend samples under `eval/fixtures/samples/` and grader unit tests (good + bad per rule).

## Spec quality

See [spec-quality-checklist.md](./spec-quality-checklist.md). Optional `quality` input on `validate_spec` (same tool — no new MCP tool).
