---
"instructor": patch
---

Fix three playback and editor bugs: saving a pasted valid YAML instruction now substitutes the id parsed from the YAML, so it no longer fails when YAML mode is never switched to the wizard; the playback timer no longer double-counts elapsed time (was running many times too fast); and the current step's elapsed time is now displayed correctly by initializing per-step timers when a session starts
