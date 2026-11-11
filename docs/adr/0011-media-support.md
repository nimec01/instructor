# ADR-0011: Instruction-scoped media assets

## Status

Accepted

## Context

Steps may need images or videos to help the user understand what to do. Media
must remain private, persist independently of editor sessions, and avoid
embedding large payloads or temporary URLs in instruction YAML.

## Decision

Each media upload is a private S3-compatible object owned by exactly one
instruction. The media-assets table stores a stable UUID, an opaque object key,
the original filename, verified content type and size, upload state, and
timestamps. A staged upload is associated with its editor draft until the
instruction save commits.

Step `image` and `video` fields contain only UUID asset IDs. The editor uploads
directly to object storage using a short-lived signed PUT URL, then asks the
server to verify object size and file signatures before the asset becomes ready.
The YAML never contains data URLs, local paths, external URLs, or signed URLs.
The editor is upload-only; reusing media in another instruction requires a new
copy.

Allowed types are JPEG, PNG, WebP, and GIF images, plus MP4 and WebM videos.
Images are limited to 20 MB and videos to 200 MB. Incomplete and unattached
staged uploads are removed after 24 hours. An asset cannot be deleted while
referenced; media removed by a save is deleted only after that save commits.

Playback requests reads for the current and next steps only through an
application endpoint that checks access to the owning Instruction before
redirecting to a signed storage URL. The signed URL is a bearer capability until
it expires after one hour; playback can request a fresh URL when it encounters
an expired link. Video responses preserve byte-range access for seeking.
Instruction duplication copies each media object and assigns new IDs so
ownership remains instruction-scoped.

## Consequences

- Private storage credentials and object keys stay on the server.
- S3-compatible bucket CORS must permit the app origin and signed PUT/GET
  headers; bucket access itself must remain private.
- S3ninja at `http://localhost:9000` is the local manual-testing target.
- Automated storage tests should use a mocked storage adapter.
