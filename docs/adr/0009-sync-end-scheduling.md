# ADR-0009: sync_end scheduling semantics

## Status

Accepted

## Context

When an instruction is composed of multiple sub-instructions, we want the
user to not idle between finishing one sub-instruction and the end of the
overall instruction. An optional `sync_end` flag on a nested-instruction
reference allows this.

## Decision

When a nested-instruction reference carries `sync_end: true`, playback
calculates a scheduled start offset as the parent's `estimated_duration`
minus the nested instruction's `estimated_duration`. The nested instruction's
steps are scheduled at that offset so their estimated end aligns with the
parent's estimated end.

When `sync_end` is absent or false, the nested instruction starts as soon
as its step is reached in the linear flow.

If `estimated_duration` is missing from either instruction, `sync_end` has no
scheduling effect and the nested instruction starts in normal flow order. If
the calculated offset is in the past (the nested estimate is longer than the
remaining parent estimate), it starts immediately and playback indicates the
late start.

## Consequences

- `sync_end` is an estimate-based scheduling hint, not a guarantee of
  simultaneous completion; actual elapsed time can differ from either
  estimate.
- Scheduled nested steps are placed after the unscheduled steps in playback
  order, and their scheduled start is reflected in playback.
- The progress area distinguishes total elapsed time from the parent's
  estimated duration.
- Missing estimates fall back to normal flow order rather than causing an
  error.