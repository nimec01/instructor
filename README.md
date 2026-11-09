# Instructor

A web application for authoring and playing back step-by-step instructions.
Instructions are authored as human-readable YAML documents and stored in a
database. Playback guides the user through each step with timers, progress
tracking, and support for concurrent tasks.

## Features

- **Instruction authoring** via the same type-aware wizard or raw YAML editor
  on create and edit pages, with validation, bidirectional switching, and
  templates available only when creating instructions. Failed saves preserve
  the form and show actionable feedback.
- **Interactive playback** with per-step countdown/count-up timers, progress
  tracking, pause/resume, and local state persistence across sessions.
- **Nested instructions** that flatten into the parent flow, with color-coded
  origins in the step list. `sync_end` starts nested work at its latest start
  time when both instructions have duration estimates; late starts are flagged.
- **Concurrent groups** for parallel steps with fork-join semantics.
- **Pre-check screen** to confirm required tools and ingredients before
  playback starts.
- **Private media storage** with direct signed uploads, instruction-scoped
  asset IDs in YAML, and lazily signed playback URLs.
- **Accessibility support** with a localized skip-to-content link, labeled
  editor controls, and screen-reader progress feedback.

## Getting started

```shell
pnpm install
pnpm db:seed    # insert sample instructions
pnpm dev        # start the dev server on :3000
```

## Hosting with Docker Compose

```yaml
services:
  instructor:
    container_name: instructor
    image: ghcr.io/nimec01/instructor
    user: '1000:1000'
    restart: unless-stopped
    ports:
      - 3000:3000
    volumes:
      - ./data:/app/.data
```

Make sure the `./data` folder has correct permissions.

The app is then reachable at <http://localhost:3000>.

## Media storage

Configure S3-compatible storage using server-only environment variables:

```shell
NUXT_MEDIA_STORAGE_ENDPOINT=http://localhost:9000
NUXT_MEDIA_STORAGE_BUCKET=instructor-media
NUXT_MEDIA_STORAGE_REGION=eu-west-1
NUXT_MEDIA_STORAGE_ACCESS_KEY_ID=your-access-key
NUXT_MEDIA_STORAGE_SECRET_ACCESS_KEY=your-secret-key
NUXT_MEDIA_STORAGE_FORCE_PATH_STYLE=true
```

Create the bucket as private. Configure bucket CORS to allow the local and
deployed app origins, `GET`, `HEAD`, and `PUT`, the `Content-Type` and `Range`
request headers, and expose `Accept-Ranges`, `Content-Length`, `Content-Range`,
and `ETag`. For example:

```json
[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://app.example.com"],
    "AllowedMethods": ["GET", "HEAD", "PUT"],
    "AllowedHeaders": ["Content-Type", "Range"],
    "ExposeHeaders": ["Accept-Ranges", "Content-Length", "Content-Range", "ETag"],
    "MaxAgeSeconds": 3600
  }
]
```


## Commands

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start the development server |
| `pnpm build` | Production build |
| `pnpm typecheck` | Run TypeScript type checking |
| `pnpm lint` | Run ESLint |
| `pnpm lint:fix` | Run ESLint with auto-fix |
| `pnpm test:unit` | Run unit tests (Vitest) |
| `pnpm test:e2e` | Run end-to-end tests (Playwright) |
| `pnpm db:generate` | Generate Drizzle migrations |
| `pnpm db:migrate` | Apply database migrations |
| `pnpm db:seed` | Seed the database with sample instructions |

## Stack

- [Nuxt 4](https://nuxt.com) (Vue 3, TypeScript)
- [Tailwind CSS v4](https://tailwindcss.com) with [daisyUI 5](https://daisyui.com)
- [Drizzle ORM](https://orm.drizzle.team) with [libSQL](https://docs.turso.tech/sdk/ts/quickstart)
- [Zod](https://zod.dev) for schema validation
- [Vitest](https://vitest.dev) for unit tests
- [Playwright](https://playwright.dev) for end-to-end tests

## Project structure

```
app/
  components/      # Vue components (playback, editor, pre-check)
  composables/     # Vue composables (editor state, instructions, playback)
  lib/             # Pure logic (schema, YAML, playback engine, timer, storage)
  pages/           # File-based routes
  assets/css/      # Tailwind entrypoint
server/
  api/             # Nitro server routes
  db/              # Drizzle schema, migrations, repository
docs/
  adr/             # Architecture Decision Records
  glossary.md      # Domain terminology
tests/
  unit/            # Vitest unit tests
e2e/               # Playwright end-to-end tests
```

## Architecture

Design decisions are documented as Architecture Decision Records in
`docs/adr/`. The domain vocabulary is defined in `docs/glossary.md`.

Key decisions:

- Instructions are validated YAML documents (ADR-0001, ADR-0002).
- Storage uses Drizzle ORM with libSQL/SQLite (ADR-0012).
- Playback state persists to `localStorage` only (ADR-0006).
- Media metadata is stored in Drizzle and private media objects use configured
  S3-compatible storage (ADR-0011, ADR-0012).

## License

AGPL-3.0-or-later
