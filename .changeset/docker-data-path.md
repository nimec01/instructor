---
"instructor": patch
---

Fix the data directory resolving to `/.data` in production builds. The database path and migrations folder are now resolved from the working directory instead of the bundled module URL, so the Docker container writes to the mounted `/app/.data` volume.
