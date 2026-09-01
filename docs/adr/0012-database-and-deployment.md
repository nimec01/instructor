# ADR-0012: Database layer and deployment model

## Status

Accepted

## Context

The instructions are the primary data artifact of the app, and the app needs a
persistent store for them. The deployment story was not yet decided: the
repository's CI/CD scaffold was generated from a template that targets static
Cloudflare Pages, but that is not the intended production deployment. We want
the data and deployment layer to remain as platform-independent as possible so
the store and host can change without reworking the application.

## Decision

Instruction documents are stored in a database rather than being bundled or
kept only in the browser. The database is accessed through **Drizzle ORM**,
which decouples the application from any concrete engine: the schema is written
once and runs against SQLite, libSQL, Postgres, or Cloudflare D1.

For now the concrete driver is **libSQL (SQLite variant) via Drizzle**, so
local development needs no external service and remains simple. The ORM layer
keeps a future move to Postgres or D1 a configuration change rather than a
rewrite.

Deployment uses **server-rendered routes** (Nitro server routes) and a managed
database connection, not a static export. The Cloudflare Pages workflow that
came with the template is not the production deployment path.

Media uploaded through the editor is held as **data URLs / base64 in client
state** during the session and is not durably persisted; persisted instructions
reference media by key exactly as authored.

Playback state, per ADR-0006, is persisted to the browser's `localStorage`
only (resume/restart); authored content lives in the database.

## Consequences

- A single Drizzle schema serves the data layer across engines; switching
  drivers is a configuration change.
- Local development runs on file-backed libSQL with no setup; production uses
  a managed libSQL/Turso (or later Postgres/D1) connection via the same ORM.
- Server routes are required, so the app is not a static build.
- Editor-uploaded media is session-scoped; durable media storage is deferred
  until a backend asset pipeline is needed.
- Instructions round-trip through the database as raw YAML, keeping the YAML
  as the source of truth (ADR-0001).
