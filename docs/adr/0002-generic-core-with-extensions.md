# ADR-0002: Generic core with type-specific extensions

## Status

Accepted

## Context

Instructions are intentionally generic (a food recipe, a chore, a tutorial).
Some data is meaningful for any instruction (name, steps, tags, tools),
whereas other data only applies to certain kinds (for example `ingredients`
for a recipe). We want the editor and player to be able to react to the
kind of instruction without the generic model growing to fit every special
case, and without a nested `extensions` keyword that adds visual noise.

## Decision

Every instruction document has a fixed generic core. An optional top-level
`type` field selects a type-specific extension. When `type` is declared
(for example `recipe`), fields belonging to that type (such as
`ingredients`) become valid. Fields are never grouped under an `extension`
or similar keyword; they sit at the root alongside the generic core.

The app ships initially with the generic core plus a `recipe` extension.
Additional types may be added later; a "chore" is modeled with the generic
core alone.

## Consequences

- The type of an instruction is immediately visible and reversible.
- The validator and wizard can branch on `type` to show the right fields.
- Unknown keys from other types are not silently ignored; validation
  enforces the declared type.
- Adding a new type is additive and does not disturb existing documents.