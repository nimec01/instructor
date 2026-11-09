# ADR-0004: Concurrency via explicit groups with fork-join semantics

## Status

Accepted

## Context

A composed instruction can be inefficient if steps that could run in parallel
are forced to run in sequence. We want the author to be able to express that a
set of steps run concurrently, and the player to wait for all of them to
finish before continuing (activity-diagram join semantics).

## Decision

Parallelism is expressed by an explicit `group` identifier on steps. Steps
with the same `group` run concurrently; steps without a `group` belong to the
implicit default group and run in sequence. Playback presents each concurrent
group's branches as tabs, where each tab shows the currently active step of
that branch. The player waits for all branches in a group to complete before
proceeding to the next step (fork-join).

Within an instruction, a group identifier may appear in only one contiguous
run; each step in that run is one branch of the concurrent group.

An explicit group identifier was chosen over a nested `concurrent` block
because it keeps the step list flat, which is easier to author from a wizard
and easier for a human to read.

## Consequences

- Grouping is visible directly on each step in the raw YAML.
- The wizard must be able to assign steps to groups.
- Tabs keep one branch active at a time while still signaling that multiple
  steps remain.