# ADR-0005: Step model

## Status

Accepted

## Context

The step is the core unit of action. It must express what to do, and can
optionally attach a timer, media, a nested-instruction reference, a grouping,
and whether it is optional.

## Decision

A step has the following fields:

| Field | Type | Required | Notes |
|---|---|---|---|
| `id` | string | no | When provided, unique within the instruction; otherwise playback uses a positional ID |
| `text` | string | yes | The instruction message; a timer must attach to a message |
| `duration` | duration | no | Human-readable (`10m`); drives a countdown timer |
| `image` / `video` | media key | no | References a top-level media asset |
| `instruction` | instruction id | no | Starts a nested instruction at this step |
| `group` | string | no | Concurrent-group membership |
| `optional` | boolean | no | Default false; shown but skippable in playback |

Selecting an explicit reference by ID over inline sub-instructions keeps every
leaf step a single, renderable action and keeps the document readable.

## Consequences

- A durationless step has no timer; it is simply confirmed when done.
- An optional step can be skipped without being marked complete.
- Media keys keep step files small and let one asset be reused across steps.