---
'instructor': minor
---

Add landing page listing all instructions with links to playback and editing (Stage 8 of implementation plan). The home page fetches instructions from the API, parses their YAML to extract metadata (name, type, tags, step count, estimated duration), and displays them in a responsive card grid. Each card links to playback (`/instruction/:id`) and edit (`/instruction/:id/edit`). Includes an empty state with a call-to-action to create the first instruction, and a "New Instruction" button in the navbar. Adds a `buildSummaries` composable for extracting display data from instruction records, with unit tests.
