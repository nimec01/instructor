# ADR-0007: Timer behavior

## Status

Accepted

## Context

A step may carry a duration, which triggers a countdown timer during
playback. Timers interact with back-navigation and concurrent branches. We
need clear rules for what happens to timers in these situations.

## Decision

- A step's `duration` is displayed as a human-readable countdown (e.g.
  `10:00` counting down to `0:00`), alongside elapsed time on that step.
- Playback tracks total elapsed time separately from the instruction's
  `estimated_duration`. When an estimate exists, the progress area displays
  elapsed time against that estimate; the estimate is not a countdown timer.
- Navigating to a step outside the active concurrent group resets the target
  step's timer, while switching between unfinished steps in the active group
  preserves their timers.
- All unfinished steps in an active concurrent group accrue elapsed time and
  count down simultaneously, including while another branch is selected.

## Consequences

- The user can distinguish a step's remaining duration, its elapsed time, and
  total instruction elapsed time.
- Concurrent branch timers run independently; selecting a different branch
  does not pause the others.