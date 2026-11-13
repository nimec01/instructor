# ADR-0001: YAML as the instruction definition format

## Status

Superseded by ADR-0017

## Context

Instructions are the primary data artifact of the app. Their authored content
must be human-readable and editable in the app. At the same time, the format
must express a structured model: steps, durations, media, nested instruction
references, concurrent groups, tools, ingredients, and metadata.

## Decision

Instruction content is authored as YAML and stored in the `yaml` field of a
database instruction record. The record's database ID identifies the
instruction; YAML is not stored in ID-named files. The YAML document is the
source of truth, and searchable metadata columns are derived from it on write.
YAML is chosen over alternatives such as JSON (no comments, no anchors, less
readable), TOML (weaker support for nesting/tags), and a bespoke format (no
tooling benefits).

## Consequences

- The database record is the persistence boundary; file-based versioning and
  file-path resolution are not part of the instruction model.
- A single parser validates structure and derives mirrored metadata.
- YAML's anchors/aliases are available for advanced authoring but are not
  required by the editor.
- The editor provides a raw YAML mode alongside the wizard, both editing the
  stored YAML source of truth.