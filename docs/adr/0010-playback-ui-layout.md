# ADR-0010: Playback UI layout

## Status

Accepted

## Context

During playback, the user needs to see the current step, its context,
timers, progress, and navigation controls. Concurrent branches, nested
instructions, and optional steps add visual complexity that must remain
legible.

## Decision

The playback screen is split into:

- **Main area**: Current step text, parent-instruction name, step timer
  (countdown) and time spent (count-up), optional-step badge, media. When
  concurrent tabs are active, each tab shows the currently active step of
  that branch, clearly labeled as belonging to a different branch.
- **Sidebar** (play-mode only): A list of all steps in the instruction,
  showing done/pending status per step. Steps originating from nested
  instructions are color-coded per parent instruction.
- **Progress bar**: Steps completed / total steps, with estimated end time.
- **Top bar**: Exit button only (no site navigation during playback).

Step completion is triggered by button click or swipe, either of which the
user may use.

## Consequences

- The sidebar provides a fast overview without leaving playback.
- Color-coding keeps nested-instruction context visible at a glance.
- Tabs in the main area make one concurrent branch active at a time while
  signaling other pending branches.