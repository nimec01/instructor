# ADR-0008: Editor design

## Status

Accepted

## Context

Instructions should be authorable both by non-technical users (via a form)
and by users comfortable with YAML (via a text editor). The editor should
support type-specific templates and allow switching between the two modes.

## Decision

The editor offers two views:

- **Wizard view** (default for new instructions): A type-aware form. When a
  type is selected, type-specific fields (for example `ingredients` for
  `recipe`) are shown. The wizard supports templates for common types
  (recipe, chore). The chore template uses the generic core only.

- **Raw YAML view**: A text editor showing the YAML directly.

The user can toggle freely between wizard and raw-YAML view for any
instruction, in both directions. The wizard opens by default for new
instructions; existing instructions open in the wizard by default.

## Consequences

- The wizard lowers the barrier for non-developers.
- Raw-YAML mode is a validated import/export view; the structured instruction
  record is the source of truth (see ADR-0017).
- Switching from the wizard to YAML always exposes the generated draft, even
  when it is incomplete. Returning to the wizard restores an unchanged draft
  or validates edited YAML before accepting it; explicit validation and saving
  report schema errors.
- Templates reduce the setup burden for common instruction types.