---
'instructor': minor
---

Add playback UI and pre-check screen (Stage 6 of implementation plan). A playback screen at `/instruction/:id` is composed of reusable components: `PlaybackScreen` (top-level layout with exit bar and phase switching), `StepSidebar` (step list with nested-instruction color-coding and done/pending/skipped status), `ConcurrentTabs` (branch switching with background timer signals), `StepCard` (current step with countdown/count-up timers, optional badge, and media), and `ProgressBar` (steps completion with estimated remaining time). A `PreCheckScreen` lists tools and ingredients with confirm/acknowledge-missing before playback starts. Adds a `usePlayback` composable that wires the session reducer, timer, and `localStorage` persistence via a new `createLocalStorage` adapter. Returning to an interrupted session shows a resume-or-restart prompt (per ADR-0006), and restarting clears the saved state.
