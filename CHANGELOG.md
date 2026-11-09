# nuxt-app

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
