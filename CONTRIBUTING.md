# Contributing

Thanks for your interest in contributing to this project!

## Getting started

Requirements: Node.js 24+ and [pnpm](https://pnpm.io/).

```bash
pnpm install
pnpm dev
```

The dev server runs at <http://localhost:3000>.

## Project structure

- `app/` — Nuxt 4 application code
  - `pages/` — routes
  - `components/` — Vue components
  - `composables/` — shared state and logic
- `tests/` — Vitest unit tests
- `e2e/` — Playwright end-to-end tests
- `.github/workflows/ci.yaml` — CI pipeline

## Code style

- TypeScript throughout, single quotes, semicolons, 2-space indent
- Use existing components and patterns; consult daisyUI docs before introducing new UI
- ESLint (`@antfu/eslint-config`) enforces style — prefer `pnpm lint:fix` over manual formatting

## Verification

Run these before submitting a pull request, in the same order as CI:

```bash
pnpm build
pnpm typecheck
pnpm lint
pnpm test
```

- `pnpm test` runs unit (Vitest) and end-to-end (Playwright) tests
- For a faster unit-test loop: `pnpm test:unit:watch`
- End-to-end tests use Playwright; run `pnpm exec playwright install` once if browsers are missing

## Committing

- Keep changes focused and write clear, descriptive commit messages
- Add a changeset for user-facing changes using `pnpm changeset`
- If a change affects behavior, update the README and the CHANGELOG (`CHANGELOG.md`) accordingly

## Reporting bugs and proposing features

- Open an issue describing the problem, the expected behavior, and steps to reproduce
- For feature requests, describe the use case so the maintainers can evaluate scope

## License

By contributing, you agree that your contributions are licensed under the project's license (see `LICENSE`).
