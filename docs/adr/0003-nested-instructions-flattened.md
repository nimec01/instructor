# ADR-0003: Nested instructions flattened and color-coded in playback

## Status

Accepted

## Context

An instruction can reference other instructions to build a composed flow (for
example a dinner instruction that references a sauce instruction and a garlic
bread instruction). We need a clear, readable way to author and present this.

## Decision

A step may carry an `instruction` reference, meaning "start this nested
instruction here". The editor flattens the referenced instruction's steps
into the parent flow at that point. During playback, steps that originate
from a nested instruction are visually distinguished by color-coding per
referenced instruction, so the user can tell at a glance which sub-flow a
step belongs to.

Nested instructions are declared in a top-level `instructions` map. Each
entry has an optional `path` for explicit file resolution; when omitted, the
instruction is resolved by ID from the instructions store. Validation checks
referenced instructions exist and are valid before playback or editing.

## Consequences

- The authored parent flow reads top to bottom with nested steps inlined.
- Playback shows a single continuous, ordered progression.
- Color-coding requires a stable, consistent per-instruction color.
- Invalid references are caught early via upfront validation.