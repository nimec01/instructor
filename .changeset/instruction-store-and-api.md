---
'instructor': minor
---

Add database store and server API for instructions (Stage 2 of implementation plan): a Drizzle-backed repository with an in-memory driver for tests, an instruction service layer, REST server routes for list/get/create/update/delete, and a seed command that inserts a recipe and a chore. The schema is managed with drizzle-kit migrations (`db:generate`, `db:migrate`) rather than being created eagerly at startup.
