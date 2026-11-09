# ADR-0004: Concurrency via explicit groups with fork-join semantics

## Status

Accepted

## Context

A composed instruction can be inefficient if steps that could run in parallel
are forced to run in sequence. We want the author to be able to express that a
set of steps run concurrently, and the player to wait for all of them to
finish before continuing (activity-diagram join semantics).

## Decision

Parallelism is expressed by an explicit `group` identifier on steps. A group
is a contiguous run in the step list; each step in that run is one
single-step branch. Steps without a `group` run in sequence. Playback presents
the group's branches as tabs, and waits for every step in the group to be
completed or skipped before proceeding (fork-join).

Within an instruction, a group identifier may appear in only one contiguous
run. A branch containing multiple sequential steps is not currently supported.
Its design is tracked in [#47](https://github.com/nimec01/instructor/issues/47).

An explicit group identifier was chosen over a nested `concurrent` block
because it keeps the step list flat, which is easier to author from a wizard
and easier for a human to read.

## Consequences

- Grouping is visible directly on each step in the raw YAML.
- The wizard must be able to assign steps to groups.
- Tabs let the user select one branch step at a time; unfinished branch timers
  continue while another branch is selected.