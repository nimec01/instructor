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

- **Main area**: Current step text, step timer (countdown) and time spent
  (count-up), optional-step badge, and media. When
  concurrent tabs are active, each tab represents one step/branch; unfinished
  steps' timers continue while another tab is selected.
- **Sidebar** (play-mode only): A list of all steps in the instruction,
  showing completion status per step. Steps originating from nested
  instructions are color-coded by their source instruction.
- **Progress bar**: Steps completed / total steps, with total elapsed time and,
  when supplied, the instruction's estimated duration.
- **Top bar**: Instruction title, shortcut-help control, mobile sidebar toggle,
  and exit; no site navigation during playback.

Step completion is triggered by the completion button or the Space / Right
Arrow keyboard shortcuts. The Left Arrow navigates to the previous step, and
P toggles pause/resume. Optional steps also have a skip button. Swipe
completion is not supported.

## Consequences

- The sidebar provides a fast overview without leaving playback.
- Color-coding keeps nested-instruction context visible at a glance.
- Tabs in the main area select among single-step concurrent branches. Support
  for branches with multiple sequential steps is under exploration in
  [#47](https://github.com/nimec01/instructor/issues/47).