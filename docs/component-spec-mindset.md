# The component-spec mindset

A design system that AI agents can build from needs more than screenshots and a Figma file. It needs a **component specification**: one Markdown document per component that designers, developers, content writers and AI tools all treat as the shared contract.

## Why one spec

| Audience | What they need from the same file |
| --- | --- |
| Designer | Intended appearance, exceptions, states and content boundaries |
| Developer | Props API, tokens, states, accessibility and acceptance checks |
| Content | Label rules, truncation, localisation ownership, error copy |
| AI agent | Structured, complete facts — not inferred geometry or guessed copy |

When each audience keeps a private note, the notes drift. When everyone builds from one gated Markdown file, drift becomes a diff.

## Specs as source of truth

1. **Figma is an input.** Selection metadata, variables and design context feed a draft.
2. **The spec is the contract.** Gaps are marked TODO; values are never invented.
3. **Code is an output.** Implementation briefs and builds follow the published spec.
4. **Gates keep quality mechanical.** Required sections, token existence, states and accessibility are checked by tools, not by hope.

## What “done” means

A published spec lets someone recreate the component without opening Figma for missing facts. If a builder must guess a radius, a state or a string, the spec is not done — rename it draft and list the gaps.

## Working with agents

Ask agents to:

- generate drafts from design context,
- validate before publishing,
- produce implementation briefs from specs,
- implement and test against acceptance criteria.

Do not ask agents to “match the design” from a screenshot alone when a spec exists. The Markdown is the brief.
