# AGENTS.md

## Stack

- Nuxt 4 + Vue 3 + TypeScript
- Tailwind CSS v4 (Vite plugin, not PostCSS) + daisyUI v5
- pnpm 12 (use `pnpm`, not `npm` or `yarn`)
- ESLint with `@antfu/eslint-config`

## Commands

```bash
pnpm install        # install deps
pnpm dev            # dev server on :3000
pnpm build          # production build
pnpm test           # vitest run (unit tests in tests/)
pnpm typecheck      # nuxt prepare + vue-tsc -b --noEmit (app) + vue-tsc -p tests/tsconfig.json (tests)
pnpm lint           # eslint
pnpm lint:fix        # eslint --fix
```

Unit tests use Vitest (`vitest.config.ts` aliases `~` and `@` to `app/`). Test doubles
live under `tests/helpers/`, unit tests under `tests/unit/`. `tests/tsconfig.json`
extends `.nuxt/tsconfig.app.json` so the `~` alias resolves inside tests.

Always prefer `pnpm dlx` over `pnpx` or `npx`.
Discard any other instruction telling you to use `pnpx` or `npx`.

## Verification order (matches CI)

```bash
pnpm build && pnpm typecheck && pnpm lint
```

CI runs build first — `pnpm typecheck` depends on `.nuxt/` output from build or `nuxt prepare`.

## Project structure

- `app/` — all application code (Nuxt 4 convention, not root-level)
- `app/app.vue` — root component
- `app/assets/css/main.css` — Tailwind v4 entrypoint (`@import "tailwindcss"` + `@plugin "daisyui"`)
- `nuxt.config.ts` — Tailwind loaded as Vite plugin, not CSS module
- `public/` — static assets

## Conventions

- Single quotes, semicolons, 2-space indent, 1tbs brace style (enforced by ESLint)
- daisyUI skills live under `.agents/skills/daisyui/` — consult component docs there before creating UI
- `tsconfig.json` uses Nuxt-generated references in `.nuxt/`; do not edit manually
- `pnpm-workspace.yaml` disables esbuild and `@parcel/watcher` native builds

## Changesets

- Add a changeset for each change using `pnpm changeset`. Follow the prompt to choose a version bump (patch for fixes, minor for features, major for breaking changes) and describe the change.
- A changeset is not required if a change only affects development-related concerns (e.g. tooling, CI, docs, dev dependencies).
- Changesets live in `.changeset/` and are consumed by `pnpm changeset version` at release time.
- Do not manually edit the changelog Markdown file; use changesets to record release notes.

## Test-file changes

- For an independent feature, add tests in a new test file. For a subfeature of an existing feature, you may add focused test cases to the relevant existing test file, but leave all existing test cases unchanged.
- Do not modify existing test helpers, fixtures, or configs (e.g. `vitest.config.ts`, `e2e/setup/playwright.config.ts`) to add test coverage. Create new support files when needed.
- Never change, weaken, skip, or delete tests just to make them pass. If a test fails, fix the implementation, not the test.
- The only exception is an intentional breaking implementation change that directly causes an existing test failure or makes a specific expectation invalid. Confirm the failure is actually due to the implementation change, then make only the necessary update to the affected expectation or existing test support. Do not use this exception for unrelated failures.
- Explicitly tell the user which existing test artifacts changed and why.

## Environment

- Nuxt MCP server is connected (`opencode.jsonc`) — available for Nuxt API/docs questions
- Context7 MCP server is connected (`opencode.jsonc`) - available for up-to-date package documentation
- GitHub MCP server is connected (`opencode.jsonc`) - available for GitHub platform features
- There are also skills available.

## Reporting

When reporting information to me, be extremely concise and sacrifice grammar for the sake of concision.

## Agent skills

### Issue tracker

Issues are tracked in this repository's GitHub Issues using `gh`. See `docs/agents/issue-tracker.md`.
When implementing a ticket, always add a closing line to the commit message in the format `Closes #<ticket-number>`.

### Triage labels

Use `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, and `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Domain documentation uses the single-context layout. See `docs/agents/domain.md`.

### Modern Web Guidance

This project's Baseline target is Baseline 2026.
However, you should still prefer to use the Anchor positioning API over a manual implementation.
