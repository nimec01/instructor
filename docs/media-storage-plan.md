# Plan: Instruction-scoped media in S3-compatible storage

## Goal

Replace media embedded in editor state and media paths/URLs in instruction YAML
with uploaded files in private S3-compatible object storage. The browser uploads
directly to storage through a short-lived signed request. Instructions contain
stable asset IDs; the app issues temporary read URLs only when playback needs
the media.

## Decisions

- Each uploaded asset belongs to one instruction; assets are not shared across
  instructions.
- Keep the editor upload-only for now. Do not build a library browser.
- Put stable asset IDs directly in each step's `image` or `video` field. Do not
  store signed URLs, local paths, or data URLs in YAML.
- Use private objects and signed reads. The app is restricted to a private
  network; there are no per-user accounts or ownership boundaries.
- Playback requests media for the current and next step.
- Accept JPEG, PNG, WebP, and GIF images, plus MP4 and WebM videos. Exclude SVG.
- Set limits of 20 MB per image and 200 MB per video.
- Clean up incomplete or unattached uploads after 24 hours.
- Block deletion while an asset is referenced. When an asset is removed from an
  instruction and the save succeeds, it can be deleted.
- Do not retain compatibility with existing URLs or paths. The app is
  experimental; flag old references for re-upload.
- Use mocked storage in automated tests. Use S3ninja at
  `http://localhost:9090` for local manual testing.

## Data contract

The instruction schema changes from arbitrary strings and a top-level `media`
map to UUID asset IDs on the step:

```yaml
steps:
  - text: Check the texture
    image: 0192abcd-1234-7abc-8def-0123456789ab
```

`image` and `video` remain optional, but when present must be valid asset IDs.
Remove the top-level `media` map and reject data URLs, HTTP URLs, and local
paths. Update the Zod schema, editor types/conversion, JSON schema, and playback
resolver together.

Add a media-assets table with an ID, nullable instruction association while an
upload is staged, opaque object key, original filename, verified content type
and size, upload status, and timestamps. Do not derive object keys from
user-supplied filenames. A ready asset may be associated with only one
instruction.

## Upload and save flow

1. The editor sends filename, claimed content type, size, and the instruction
   or draft context to an upload-intent API.
2. The server validates the allowlist and size limit, creates a pending asset
   record and opaque object key, then returns a short-lived signed upload
   request. S3 credentials remain server-side.
3. The browser uploads the file directly to the configured S3-compatible
   endpoint. Configure bucket CORS for the app origin and required upload
   headers.
4. The browser calls a completion API. The server checks the stored object
   exists, verifies its size, and checks file signatures against the allowlisted
   media types rather than trusting the browser-supplied content type. Reject
   and remove objects that fail verification.
5. On instruction save, validate that each referenced asset is ready and is
   either staged for this draft or already belongs to this instruction. Bind
   staged assets to the instruction as part of the save. For a new instruction,
   keep uploads staged until the create operation succeeds.
6. When a successful save removes an asset reference, delete that
   instruction-owned asset. If a save fails, do not delete the old media.
7. Remove incomplete or unattached staged objects and records after 24 hours.

Use presigned upload policies with a content-length range when the chosen
provider supports them, and verify size again on completion. Verify that
S3ninja supports the selected signing mode; if it does not, use a compatible
signed PUT flow and reject/delete over-limit objects after upload.

## Editor and YAML behavior

Replace the `FileReader` data-URL upload path in `EditorWizard.vue` with the
upload-intent/direct-upload/completion flow. Keep the stable asset ID in
serializable editor state; keep any signed preview URL separately and
ephemerally. The wizard can attach newly uploaded media, but will not browse
the library. Reusing an asset in another instruction is intentionally
unsupported; users must upload a separate copy.

Update YAML parsing and validation to reject legacy media forms with a clear
error. Before cutover, scan stored instructions and report those requiring
media re-upload. Do not silently drop old media values.

## Playback

Replace `resolveStepMedia`'s inline URL and `media`-map handling with an
instruction-scoped signed-read flow. When playback reaches a step, request
signed read URLs for its media and the next step's media. Do not serialize or
persist those URLs. Avoid downloading an entire next-step video just to
preload it; load only what the player needs.

Configure read responses with the correct content type and support byte-range
requests for video seeking. Use an expiry long enough for playback and refresh
the URL if it expires before playback finishes. A signed URL is a bearer link:
private storage prevents public bucket access, but anyone with access to the
private app can request and use a temporary media link.

## Ownership, deletion, and duplication

Every media read and mutation must verify the asset belongs to the instruction
being edited or played. Reject attempts to use another instruction's asset ID.
Delete an asset only after confirming it is no longer referenced and the
instruction save has committed.

Instruction duplication currently copies YAML. To preserve media while keeping
assets instruction-scoped, duplication must copy each referenced object to a
new object key, create new asset IDs, and rewrite the duplicate's YAML. If an
object copy fails, fail the duplication and clean up any partial copies rather
than leaving broken references.

## Configuration and validation

Configure the S3-compatible endpoint, bucket, region, credentials, and
path-style access through server-side environment variables. Set up CORS for
the local app and deployed app origin. Keep S3ninja as a local manual target;
automated unit/API tests mock the storage adapter.

Test schema acceptance/rejection, upload intent validation, completion checks,
instruction ownership, save and cleanup behavior, duplication, and playback
loading of only current/next media. Update ADR-0011, ADR-0012, and the README
when implementing the change.

## Implementation sequence

1. Add the asset schema, database migration, storage adapter, and
   configuration.
2. Implement signed upload intents, completion verification, cleanup, and
   instruction-scoped save validation.
3. Update editor state and uploads to keep IDs separate from ephemeral preview
   URLs.
4. Update playback to obtain and refresh signed read URLs lazily.
5. Handle duplication/deletion, report legacy references, update docs, and
   verify the end-to-end flow against a configured S3-compatible service.
