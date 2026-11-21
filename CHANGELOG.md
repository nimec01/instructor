# nuxt-app

## 0.4.3

### Patch Changes

- aab22ae: Save reference permission changes alongside sharing settings
- 868db39: Allow locale message requests through the auth gate
- d69f3bd: Use instruction names in edit page titles
- a5da2e2: Use DaisyUI's responsive drawer for playback steps
- d26f80a: Improve accessibility and form semantics
- 25312d3: Fix some german translations

## 0.4.2

### Patch Changes

- d2622cc: Reduce production Docker image to runtime dependencies

## 0.4.1

### Patch Changes

- 4670bb0: Allow production Docker install to skip disallowed dependency builds

## 0.4.0

### Minor Changes

- d87a2ef: Show the current step timer in the playback tab title.
- 193123d: Schedule sync_end nested work alongside parent playback
- 601e8da: Add User suspension and safe deletion lifecycle controls
- 6616587: Add independent public and all-registered-User sharing grants for Instructions.
- 4254d9e: Add administrator settings hub
- 4845de1: Allow Instruction owners to grant actions to Sharing Groups
- 358f8eb: Add host-configured OIDC sign-in and identity linking
- 70c67be: Add owner-controlled permission checks for nested instruction references.
- ae3db27: Add optional username/password accounts with guarded first-user administrator setup.
- 5c9b144: Resume saved playthroughs only when the instruction and its cascading timestamp are unchanged.
- 1f58b43: Add an OIDC email verification policy that allows sign-in without requiring verification.
- 134ece8: Safely delete referenced instructions while retaining tombstones and warning their owners about affected references.
- 8a6e4fd: Align the sharing-group directory with the instruction overview
- 0d2b19d: Add the responsive application shell for Instructions and Sharing Groups
- eb78e47: Add Sharing Groups with configurable membership, discovery, and join requests.
- f2955b1: Validate verification email delivery and SMTP configuration
- a7ba415: Run playback from structured instruction records instead of stored YAML.
- cc5a71a: Clarify localized, account-neutral sign-in errors
- 4a2af88: Move reference access into sharing options
- e5d12d0: Persist instructions as structured database records and generate YAML exports
- a942335: Add self-service account deletion
- 167224f: Make Instructions private to their owners

### Patch Changes

- f1fe1e2: Validate nested instruction references and keep playback colors stable
- bcbf68d: Add account settings page with provider management and account deletion.
- b2b8fc1: Drop the legacy YAML database column without migrating its contents
- a16d5ae: Warn operators when first-account registration is blocked by missing bootstrap configuration.
- 9283bf4: Point administrator subpage back links to the administrator settings hub.
- bca8727: Add state-aware account menu to the app shell
- c8478a9: Support optional tools and ingredients in pre-check
- 616cc8d: Reject duplicate explicit step IDs while preserving positional fallback IDs
- 5b59b07: Allow incomplete wizard drafts to switch between views
- d249eb4: Require matching password confirmation when creating an account.
- 7dce7c6: Add an optional application-wide authentication gate for pages and API requests.
- 84f4aaf: Explain OIDC email verification requirement
- 888583e: Move sidebar controls to the navbar and layer the sidebar above it
- 84b1d96: Enforce nested, media, and duplication access rules
- cd81204: Move the Instruction overview to `/instructions` with locale-aware redirects from the root path.
- 5c9b2d4: Show account controls instead of the sign-in link for signed-in non-admin users.
- 9688760: Defer linked-account loading until after hydration to avoid signed-in landing mismatches.
- 518f6ab: Hide the sharing groups link in the sidebar when no user is logged in.
- 820e1e3: Add a back link to playback errors
- d35a27e: Show localized confirmation and guidance after email verification.
- d34c325: Keep instruction workflows on structured data.
- 0b9c175: Redirect signed-in users away from login and registration pages.
- af6cef6: Hide already linked OIDC providers from account controls
- c7033b6: Enforce contiguous concurrent groups and run branch timers in parallel

## 0.3.0

### Minor Changes

- 99155c7: Share the Instruction authoring flow between create and edit.
- 3008730: Sync instruction filters with the URL, protect unsaved editor changes, and improve keyboard navigation in editor and playback controls.

### Patch Changes

- d2e7382: update logo
- 2c6fd38: Improve accessibility of navigation, forms, progress, and media in the app.
- 18fb450: Show consistent, actionable save errors when creating or editing instructions.
- 2af9773: Show "Continue" instead of "Pause" when a step timer is paused.
- d94a5ef: Wrap pre-check item controls below long names on small screens
- 8f24cd8: Center text in pre check screen
- db71ef7: Improve mobile instruction editor navigation layout
- 95662d2: Fix overflow of pause/resume button on mobile
- 30a1650: unify pre-check eligibility and missing-item feedback

## 0.2.0

### Minor Changes

- cb1202d: Add a duplicate action for existing instructions on the home page and the edit page. Duplicating creates a new instruction named "Copy of ..." and redirects to its edit page.
- 6e9cb3c: Replace embedded editor media with instruction-scoped private asset storage

### Patch Changes

- d28e5ae: Update padding in landing page navbar
- b50209b: Fix the data directory resolving to `/.data` in production builds. The database path and migrations folder are now resolved from the working directory instead of the bundled module URL, so the Docker container writes to the mounted `/app/.data` volume.

## 0.1.0

### Minor Changes

- e246eac: Make id's for steps optional. You now only need to specify an id if you need to reference the step.
- a9166ae: Add delete instruction option on the edit page with a confirmation dialog.
- 040b81d: Internationalize the UI: all user-facing text in pages and components is now translated via @nuxtjs/i18n with initial English and German locale files. A language switcher in the navbar and locale-prefixed navigation links let users switch between English and German while preserving the selected language.
- fc96f59: Serve the JSON schema for the instruction YAML format at `/api/-/instruction-schema.json`, generated from the Zod schema via `z.toJSONSchema`. This allows editors and tooling to validate instruction YAML files against the same schema the parser uses.
- 7d8d3d8: The instruction store now mirrors derived metadata (name, type, tags, step count, estimated duration) into new database columns on every write, backed by a Drizzle migration, so lists and lookups no longer parse the stored YAML. Seed documents get generated ids (uuidv7) instead of fixed slugs. The instruction YAML format is strict: a document-level `id` key is rejected as an unknown key. Nested playback steps are flagged with the referencing instruction id, and the playback composable now takes an explicit instruction id so it can detect saved sessions for the right document.
- 1c92bd5: Add structured pino logging to the API server. Requests are logged with method, path, status, and duration. Failed requests are logged at error level with request context (query, params, body) and the serialized error. A logger is attached to each event context. Database migrations applied during server startup are logged at info level. The log level defaults to `debug` in dev and `warn` in production and can be overridden with the `NUXT_LOG_LEVEL` environment variable.
- 923700d: Add tag and duration filters to the instructions overview page. A tag chip bar above the list lists every distinct tag as a toggle (multi-select AND), and a duration dropdown filters by preset ranges (up to 15m, 15-30m, 30-60m, over 60m). Instruction cards now show the type as an explicit "Type: ..." chip that is visually distinct from tags, and tags on cards are no longer interactive. A "No matching instructions" state with a "Clear filters" action appears when active filters exclude everything.
- 92718ba: Add name search filter to the instructions overview page.
- c67cf8d: Show the time for when a timer ends

### Patch Changes

- 4ff0583: Enforce precheck completion before starting playthrough, highlighting missing items and allowing them to be marked as missing.
- f147e48: Fix media not displaying during playback when attached via the editor wizard. Editor-uploaded media is stored as an inline data URL on the step, but playback only resolved step values as keys into the top-level media map. Playback now renders inline data URLs and absolute URLs as-is and falls back to media-map lookup for authored keys.
- f0cd071: Hide pause/resume button for steps without duration
- c06d54a: Simplify the instruction creation wizard by showing only step text by default and adding optional step fields on demand.
- 8d02d20: Restarting an interrupted instruction now shows the pre-check screen before starting playback instead of skipping straight to the steps. The saved session remains available if the user leaves before starting the new session.
- 568ef66: Adjust resume to subtract elapsed time when reopening after browser close.
- f7ebe5e: Translate the instruction type badge on the home page so the recipe type is shown in the active locale instead of the raw English value.
- b6797c7: Fixes for mobile display

## 0.0.2

### Patch Changes

- 6cfcee7: Fix docker build

## 0.0.1

### Patch Changes

- f64db56: Initial implementation

## 0.0.0

### Major Changes

- Initial template scaffold: Nuxt 4 + Vue 3 + TypeScript + Tailwind CSS v4 + daisyUI 5 with a blank starter app, testing (Vitest + Playwright), linting, and CI/CD.
