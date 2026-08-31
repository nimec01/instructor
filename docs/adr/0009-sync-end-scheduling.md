# ADR-0009: sync_end scheduling semantics

## Status

Accepted

## Context

When an instruction is composed of multiple sub-instructions, we want the
user to not idle between finishing one sub-instruction and the end of the
overall instruction. An optional `sync_end` flag on a nested-instruction
reference allows this.

## Decision

When a nested-instruction reference carries `sync_end: true`, the scheduler
computes the latest possible start time for that sub-instruction such that
it ends at the same time as the parent instruction, using the
`estimated_duration` of both.

When `sync_end` is absent or false, the nested instruction starts as soon
as its step is reached in the linear flow.

If `estimated_duration` is missing from either the parent or the nested
instruction, `sync_end` has no scheduling effect and the nested instruction
starts at its step position, identical to the `sync_end: false` case.

## Consequences

- `sync_end` is purely a scheduling hint and does not change the step order.
- The computed start time is displayed during playback as informational.
- Missing `estimated_duration` degrades gracefully rather than erroring.