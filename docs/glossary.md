# Glossary

## Instruction

A standalone definition of a sequence of actions with an optional purpose
(such as a recipe or a chore). Instructions are authored as human-readable
YAML files. Each instruction has a unique ID and is the primary entity the
app manages.

## Step

The smallest unit of action within an instruction. A step always carries a
human-readable message and may reference an optional timer (duration), media,
a nested instruction, a concurrent group, or an optional flag.

## Nested Instruction

An instruction referenced by a step of another instruction. Referencing an
instruction through a step starts that instruction at that point in the
parent's flow. The editor flattens nested instructions into the parent flow,
and their steps are visually distinguished (color-coded) during playback.

## Concurrent Group

A set of steps that are meant to be carried out in parallel. Steps sharing a
group identifier are presented as concurrently running branches. Playback
waits for all branches in a group to complete before proceeding (fork-join /
activity-diagram semantics). A step not assigned to a group belongs to the
implicit "default" group.

## sync_end

An optional flag on a nested-instruction reference. When set, the scheduler
places the nested instruction such that it ends at the same time as the parent
instruction, instead of starting it immediately when its step is reached. This
is used to keep a composed instruction efficient, so the user does not idle
between the last sub-task and the finish.

## Instruction Type

A named, optional classification of an instruction (for example `recipe`).
The type controls which type-specific fields are valid on the document; the
generic core fields are always valid regardless of type. Type-specific fields
such as `ingredients` are only meaningful when the matching type is declared.

## Tool

A reusable physical item required by an instruction, for example a knife or a
cutting board. Tools are confirmed by the user before playback starts. They
are distinct from ingredients in that they are not consumed.

## Ingredient

A consumable item used by a recipe, carrying a name, an amount, and a unit.
Ingredients are presented on a checklist that the user confirms before
starting playback.

## Media Asset

A named image or video referenced by a step. Media are declared once in a
top-level map and referenced by key from individual steps.

## Duration

A human-readable length of time (for example `10m` or `1h30m`). When present
on a step it drives a countdown timer during playback. When present on an
instruction it is the estimated total time, used for scheduling and progress
(estimated end time).

## Playback

The interactive mode in which a user is guided step by step through an
instruction. Playback includes a pre-check (confirming tools and ingredients),
current-step guidance, timers, progress, navigation back, and pause/resume
with locally persisted state.

## Editor

The authoring interface for instructions. It offers a type-aware wizard
(default) and a raw YAML editor, with toggling between the two.

## Optional Step

A step flagged as `optional`. It is shown during playback but can be skipped
without being marked complete.