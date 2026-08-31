# ADR-0001: YAML as the instruction definition format

## Status

Accepted

## Context

Instructions are the primary data artifact of the app. They must be
human-readable and ideally hand-editable, so a user can author or review an
instruction with no special tooling. At the same time, the format must express
a structured model: steps, durations, media, nested instruction references,
concurrent groups, tools, ingredients, and metadata.

## Decision

Instructions are defined as YAML files. The file name matches the instruction
ID (for example `pasta-dinner.yaml` for `id: pasta-dinner`). YAML is chosen
over alternatives such as JSON (no comments, no anchors, less readable),
TOML (weaker support for nesting/tags), and a bespoke format (no tooling
benefits).

## Consequences

- Instructions can be versioned, diffed, and reviewed like source files.
- A single parser can validate structure and surface overlapping data.
- YAML's anchors/aliases are available for advanced authoring but are not
  required by the editor.
- The editor needs a raw YAML mode in addition to the wizard to stay aligned
  with the source of truth.