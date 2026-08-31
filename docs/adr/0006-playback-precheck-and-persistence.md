# ADR-0006: Playback pre-check and state persistence

## Status

Accepted

## Context

Before starting a playback, the user should confirm that they have all the
required tools and ingredients. During playback, the user should be able to
pause and resume. The app should handle interruptions gracefully, and resume
where the user left off without requiring a server.

## Decision

Before playback starts, a pre-check screen lists all tools and ingredients
(for recipe-type instructions) with checkboxes. The user must confirm all
required items before proceeding. Optional items are flagged and can be
skipped.

Playback state (current step, completed steps, timer states, paused state)
is persisted locally in the browser (localStorage). When the user returns to
an interrupted playback session, the app asks whether to resume or restart.

## Consequences

- The pre-check is a lightweight guardrail, not a hard requirement. The user
  can still start playback if they acknowledge they lack an item.
- No server or account is needed to persist state.
- State is browser-local and cannot be transferred across devices.
- The resume/restart choice avoids accidental data loss without being
  paternalistic.