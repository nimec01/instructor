# Glossary

## Instruction

A standalone definition of a sequence of actions with an optional purpose
(such as a recipe or a chore). An instruction's human-readable YAML content is
stored in the database record's `yaml` field, with the record's database ID
identifying it. The YAML is the source of truth; derived metadata is not
authored separately.

## Step

The smallest unit of action within an instruction. A step always carries a
human-readable message and may reference an optional timer (duration), private
instruction-scoped media asset by UUID, another instruction by database ID, a
concurrent group, or an optional flag. An authored step ID is optional;
playback derives one from the step's position when absent.

## Nested Instruction

An instruction referenced by a step of another instruction. Referencing an
instruction through a step starts that instruction at that point in the
parent's flow. Playback expands nested instructions into the parent flow, and
their steps are visually distinguished by a deterministic color derived from
the referenced instruction's ID.

## Concurrent Group

A contiguous set of steps meant to be carried out in parallel. Each step is
one single-step branch, presented in a tab; unfinished branch timers continue
running while another branch is selected. Playback waits for every branch to
complete or be skipped before proceeding (fork-join semantics). A step not
assigned to a group runs in sequence. Multi-step branches are not currently
supported; see [#47](https://github.com/nimec01/instructor/issues/47).

## sync_end

An optional flag on a nested-instruction reference. When set, playback uses
the parent's and nested instruction's `estimated_duration` values to schedule
the nested instruction's start so their estimated end times align. If either
estimate is missing, normal flow order is used; if the calculated start is in
the past, the nested instruction starts immediately and playback indicates the
late start. Actual elapsed time may differ from the estimates.

## Instruction Type

A named, optional classification of an instruction (for example `recipe`).
The type controls which type-specific fields are valid on the document; the
generic core fields are always valid regardless of type. Type-specific fields
such as `ingredients` are only meaningful when the matching type is declared.

## Tool

A reusable physical item required by an instruction, for example a knife or a
cutting board. Tools are listed in the pre-playback checklist and are distinct
from ingredients in that they are not consumed. Required items must be
confirmed or acknowledged as missing; optional items can be skipped.

## Ingredient

A consumable item used by a recipe, carrying a name, an amount, and a unit.
Ingredients are presented on the pre-playback checklist. Plain-string items
are required; an item may be marked optional and skipped.

## Media Asset

A private image or video asset owned by one instruction. A step's `image` or
`video` field contains the asset's UUID; the YAML contains no top-level media
map, local path, object key, or signed URL.

## Duration

A human-readable length of time (for example `10m` or `1h30m`). A step's
duration drives a countdown and an elapsed-time counter. The instruction's
`estimated_duration` is an estimate, not a timer: playback shows total elapsed
time against it and uses it with `sync_end` to schedule nested instructions.

## Playback

The interactive mode in which a user is guided step by step through an
instruction. Playback includes a pre-check for tools and ingredients,
current-step guidance, timers, progress, navigation back, and pause/resume
with locally persisted state. Steps can be completed using the button or
Space/Right Arrow; optional steps can also be skipped.

## Editor

The authoring interface for instructions. It offers a type-aware wizard
(default) and a raw YAML editor, with toggling between the two.

## Optional Step

A step flagged as `optional`. It is shown during playback but can be skipped
without being marked complete.
## User
A person with an identity in an account-enabled installation. A User may own Instructions and participate in Sharing Groups.

## Instruction Owner
The User who owns an Instruction and controls its deletion and access grants.

## Private Instruction
An Instruction accessible only to its Instruction Owner.

## Sharing Audience
The people eligible to receive actions on an Instruction. An audience may be a Sharing Group, all registered Users, or the public.

## Access Grant
An Instruction Owner's grant of specific actions to a Sharing Audience. Multiple grants combine, and group membership applies only the actions granted to that group.

## Sharing Group
A collection of Users that can receive access to Instructions as a Sharing Audience. A Sharing Group is distinct from a Concurrent Group, which organizes parallel steps within an Instruction.

## Group Owner
The User responsible for a Sharing Group's ownership and lifecycle, including appointing managers, transferring ownership, and deleting the group.

## Group Manager
A User who administers a Sharing Group's membership, join requests, and settings. Manager status does not grant additional access to Instructions.

## Instance Administrator
A User who manages installation-wide account and group-creation policies. Administrator status does not grant access to private Instructions.