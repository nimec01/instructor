# ADR-0006: Playback pre-check and state persistence

## Status

Accepted

## Context

Before starting a playback, the user should confirm that they have all the
required tools and ingredients. During playback, the user should be able to
pause and resume. The app should handle interruptions gracefully, and resume
where the user left off without requiring a server.

## Decision

Before playback starts, a pre-check screen lists tools and, for recipe
instructions, ingredients. Required items must be checked as available or
explicitly acknowledged as missing. Optional items are marked and may be
skipped without confirmation.

Playback state (current step, completed and skipped steps, timer states, and
paused state) is persisted locally in the browser (`localStorage`). When the
user returns to an interrupted playback session, the app asks whether to resume
or restart.

## Consequences

- The pre-check is a lightweight guardrail, not a hard requirement: a user may
  start after acknowledging that a required item is missing.
- Optional checklist items need not be checked and can be explicitly skipped.
- No server or account is needed to persist state.
- State is browser-local and cannot be transferred across devices.
- The resume/restart choice avoids accidental data loss without being
  paternalistic.