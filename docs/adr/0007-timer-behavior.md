# ADR-0007: Timer behavior

## Status

Accepted

## Context

A step may carry a duration, which triggers a countdown timer during
playback. Timers interact with back-navigation and concurrent branches. We
need clear rules for what happens to timers in these situations.

## Decision

- A duration is displayed as a human-readable countdown (e.g. `10:00`
  counting down to `0:00`).
- The current step also tracks time spent on that step (count-up timer).
- The playback screen shows total time elapsed for the full instruction.
- When navigating back to a previous step, that step's timer is reset.
  The current step's timer is preserved.
- When a concurrent branch has a running timer and the user is on another
  branch, the timer continues running in the background and is visible in
  the concurrent-tabs view.

## Consequences

- The user always knows how much time is left on the active step.
- Going back is non-destructive to the current step's timer state.
- Concurrent timers running across branches do not block each other.