---
'instructor': minor
---

Add the instruction editor (Stage 7 of implementation plan). New routes at `/instruction/new` (create) and `/instruction/:id/edit` (edit) provide a dual-view editor per ADR-0008. A wizard view (default for both new and existing instructions) offers a type-aware form with recipe and chore templates, type-specific fields such as ingredients for recipes, and per-step group, optional, duration, nested-instruction, and media (data URL) assignment. A raw YAML view shows the YAML as the source of truth. The two views validate before switching: invalid wizard state is not written to YAML, and invalid YAML is not accepted by the wizard. Backed by a `useEditor` composable and pure conversion helpers (`wizardToYaml`, `yamlToWizard`, templates) in `app/lib/editor/`.
