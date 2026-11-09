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
| `id` | string | no | When provided, unique within the instruction; otherwise playback derives a positional `step-N` ID |
| `text` | string | yes | The instruction message; a timer must attach to a message |
| `duration` | duration | no | Human-readable (`10m`); drives a countdown timer |
| `image` / `video` | media UUID | no | References an instruction-scoped media asset |
| `instruction` | database ID | no | References another instruction, expanded in playback at this point |
| `group` | string | no | Concurrent-group membership |
| `optional` | boolean | no | Default false; shown but skippable in playback |

Referencing another instruction by database ID rather than embedding its YAML
keeps every leaf step a single, renderable action and the document readable.

Tools and recipe ingredients are pre-playback checklist items. A plain string
is required; an item can instead be written as `{ name: ..., optional: true }`
to make it optional.

Step IDs are scoped to their instruction, not globally unique across a nested
flow. Playback uses an explicit ID unchanged and derives `step-N` from the
source position when one is omitted, without namespacing IDs by instruction.
Reusing an ID in nested instructions can therefore produce colliding playback
IDs.

## Consequences

- A durationless step has no timer; it is simply confirmed when done.
- An optional step can be skipped without being marked complete.
- Optional checklist items can be skipped; required items must be confirmed or
  explicitly acknowledged as missing before playback starts.
- Media UUIDs keep the YAML small and refer to private assets owned by the
  instruction.