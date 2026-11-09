# ADR-0003: Nested instructions flattened and color-coded in playback

## Status

Accepted

## Context

An instruction can reference other instructions to build a composed flow (for
example a dinner instruction that references a sauce instruction and a garlic
bread instruction). We need a clear, readable way to author and present this.

## Decision

A step may carry an `instruction` reference, meaning "start this nested
instruction here". The reference is the database ID of another instruction.
Playback expands the referenced instruction's steps into the parent flow at
that point. Steps originating from a nested instruction are visually
distinguished by a deterministic color selected from that instruction ID, so
the user can tell which sub-flow a step belongs to.

References are resolved directly from the instruction store; there is no
top-level instruction map or file-path resolution. Saving validates that
referenced instructions exist and that their YAML is valid, including
transitive references. Playback also detects unresolved references and cycles.

## Consequences

- The authored parent flow reads top to bottom with nested steps inlined.
- Playback shows a single continuous, ordered progression.
- The same instruction ID selects the same color across playback sessions.
- Missing references and invalid referenced YAML are caught when saving;
  cycles are reported when playback builds the flattened plan.