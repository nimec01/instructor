# ADR-0017: Structured instruction persistence

## Status

Accepted

Instruction fields are the canonical persisted representation: scalar fields
and arrays without database references live on the instruction record, while
steps are stored as ordered records. YAML is validated on import and generated
for export, but imported formatting and comments are never retained as a
second source of truth. This lets the wizard and YAML editor share one
validated model while preserving step order and making authored values
available to database queries.
