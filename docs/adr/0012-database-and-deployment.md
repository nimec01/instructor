# ADR-0012: Database layer and deployment model

## Status

Accepted

## Context

The instructions are the primary data artifact of the app, and the app needs a
persistent store for them. The deployment story should remain platform
independent so the database and host can change without reworking the
application.

## Decision

Instruction documents and instruction-scoped media metadata are stored in the
database and accessed through **Drizzle ORM**. Structured instruction fields
are the source of truth; validated YAML is an import format and generated
export. Media objects themselves live in private S3-compatible storage, while
the `media_assets` table tracks their UUIDs, ownership, verification state,
and opaque object keys.

For now the database driver is **libSQL (SQLite variant) via Drizzle**. The
same database also stores Better Auth users, accounts, sessions, verification
state, and instance-auth policy when account authentication is enabled. The
Better Auth Drizzle adapter and migrations have been exercised against
file-backed libSQL. Media storage is configured server-side with the
S3-compatible endpoint, bucket, region, credentials, and path-style access
settings. Browser uploads and playback reads use short-lived signed requests;
storage credentials are never sent to the browser.

Deployment uses **server-rendered routes** (Nitro server routes), not a static
export. Playback state, per ADR-0006, remains in browser `localStorage`.

## Consequences

- A single Drizzle schema serves instruction, media metadata, and optional auth
  tables.
- Local development uses file-backed libSQL and a separately configured
  S3-compatible service such as S3ninja.
- Server routes are required for upload verification, ownership checks, signed
  reads, save transactions, and cleanup.
- Generated instruction YAML remains human-readable and includes stable media
  IDs, never temporary storage URLs or object keys.
- Existing data URLs and media paths require re-upload before the new schema is
  used for editing or playback.
