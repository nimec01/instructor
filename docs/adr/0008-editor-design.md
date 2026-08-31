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
- Raw-YAML mode stays as the source of truth; the wizard is a view layer.
- Toggling validates before switching: invalid YAML is not accepted by the
  wizard, and an invalid wizard state is not written back to YAML.
- Templates reduce the setup burden for common instruction types.