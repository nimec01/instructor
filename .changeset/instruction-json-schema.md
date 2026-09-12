---
"instructor": minor
---

Serve the JSON schema for the instruction YAML format at `/api/-/instruction-schema.json`, generated from the Zod schema via `z.toJSONSchema`. This allows editors and tooling to validate instruction YAML files against the same schema the parser uses.