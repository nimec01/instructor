---
"instructor": minor
---

The instruction store now mirrors derived metadata (name, type, tags, step count, estimated duration) into new database columns on every write, backed by a Drizzle migration, so lists and lookups no longer parse the stored YAML. Seed documents get generated ids (uuidv7) instead of fixed slugs. The instruction YAML format is strict: a document-level `id` key is rejected as an unknown key. Nested playback steps are flagged with the referencing instruction id, and the playback composable now takes an explicit instruction id so it can detect saved sessions for the right document.