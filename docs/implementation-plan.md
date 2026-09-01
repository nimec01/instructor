# Implementation Plan

This plan implements the "playable instructions" application described by the
ADRs in `docs/adr/`. It is executed in eight ordered stages. Each stage ends
green on the CI verification order (`pnpm build && pnpm typecheck && pnpm lint
&& pnpm test:unit`) and, where applicable, `pnpm test:e2e`, and ships a
changeset when it introduces shipped code.

The core computation layers (stages 1, 3, 4, 5) precede their user interfaces
(stages 6, 7) so each stage stays independently testable without a UI.

## Key technical decisions

- Instructions are validated YAML documents (ADR-0001, ADR-0002, ADR-0005).
- Instructions are stored in a database via **Drizzle ORM** for platform
  independence; the concrete driver is **libSQL (SQLite variant)** (ADR-0012).
- Deployment uses server-rendered routes and a managed database, not a static
  export; the stock Cloudflare Pages workflow is not the deployment path
  (ADR-0012).
- Editor-uploaded media is held as data URLs / base64 in client state and is
  not durably persisted (ADR-0011, ADR-0012).
- Playback state persists to `localStorage` only; authored content lives in the
  database (ADR-0006, ADR-0012).

## Stage 1: Domain model and YAML validation (ADR-0001, ADR-0002, ADR-0005)

- Zod schemas for the generic core (`id`, `name`, `tags`, `tools`,
  `estimated_duration`, `steps`, `media`, `instructions`), the `Step` model
  (`id`, `text`, `duration`, `image`/`video`, `instruction` plus `sync_end`,
  `group`, `optional`), and the `recipe` extension (`ingredients`).
- Duration parser and formatter (`10m`, `1h30m` in seconds and back).
- YAML parse, validate, and map to a typed `Instruction` with path-aware
  errors; reject unknown and foreign-type keys.
- Pure and unit-tested; no database.

## Stage 2: Database store and server API (ADR-0001, ADR-0012)

- Drizzle schema storing the raw YAML as the source of truth so it round-trips
  through the editor.
- A thin repository abstraction over Drizzle so the concrete driver stays
  swappable; default libSQL/SQLite provider for local development.
- Nitro server routes: list, get by id, create, update, delete, and
  nested-instruction resolution by id.
- Seed one `recipe` and one generic `chore`.
- Unit-tested with an in-memory driver.

## Stage 3: Playback core engine (ADR-0003, ADR-0004, ADR-0009)

- Pure functions to flatten nested instructions into a linear step sequence,
  carrying a per-step origin instruction id for color-coding.
- Build concurrent branches from `group` (fork-join semantics; the default
  group is serial).
- Compute `sync_end` latest start from `estimated_duration`, degrading to
  start-at-step when a duration is missing.
- Heavily unit-tested; no UI.

## Stage 4: Timer model and behavior (ADR-0007)

- Pure reducer for per-step countdown, per-step count-up, and total elapsed.
- Back-navigation resets the revisited step's timer and preserves the current
  step's; concurrent branch timers keep running in the background.
- Unit-tested with mocked time.

## Stage 5: Playback state and persistence (ADR-0006)

- Session reducer: current index, completed steps, optional skips, timer
  states, paused state.
- `localStorage` persistence with a resume/restart prompt.
- Pre-check data model: tools and ingredients, confirm-all versus
  acknowledge-missing.
- Unit-tested with a mocked storage adapter.

## Stage 6: Playback UI and pre-check (ADR-0010, ADR-0007, ADR-0011)

- Playback screen: top bar (exit), main area (current step, timers, optional
  badge, media, concurrent tabs with live background timers), sidebar (step
  list, nested color-coding), progress bar with estimated end.
- Pre-check screen presented before playback.
- Step completion via button click or swipe.
- Media rendering from data URLs / state.
- Component and end-to-end tests.

## Stage 7: Editor (ADR-0008)

- Wizard view: type-aware, recipe and chore templates, ingredients for recipe,
  group/optional/duration assignment, media upload and preview as data URLs.
- Raw YAML view with the YAML as source of truth.
- Toggle between views in both directions, validating before switching.
- Editor end-to-end tests.

## Stage 8: Landing page, polish, and docs

- Home page listing instructions with links to playback and edit.
- Final full QA: build, typecheck, lint, unit, and end-to-end.
- Changesets and glossary/README alignment.
