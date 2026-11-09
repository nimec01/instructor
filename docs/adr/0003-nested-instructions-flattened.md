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

The `instruction` value is the database ID of the referenced instruction.
References are resolved directly from the instructions store; there is no
top-level instruction map or file-path resolution. Save validation checks
referenced instructions exist and contain valid YAML, while playback also
detects unresolved references and cycles.

## Consequences

- The authored parent flow reads top to bottom with nested steps inlined.
- Playback shows a single continuous, ordered progression.
- Color-coding assigns a stable, consistent color to each instruction ID.
- Invalid references are caught early via upfront validation.