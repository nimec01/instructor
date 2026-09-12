---
"instructor": patch
---

Fix media not displaying during playback when attached via the editor wizard. Editor-uploaded media is stored as an inline data URL on the step, but playback only resolved step values as keys into the top-level media map. Playback now renders inline data URLs and absolute URLs as-is and falls back to media-map lookup for authored keys.
