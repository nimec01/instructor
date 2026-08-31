# ADR-0011: Media support

## Status

Accepted

## Context

Steps may need to show images or videos to help the user understand what to
do (for example a photo showing the desired food texture). Media should be
referenced cleanly in the YAML and resolved by the app at runtime.

## Decision

A top-level `media` map declares named assets by key. Steps reference these
keys via `image` or `video` fields. Both images and videos are supported.
Media assets are resolved relative to the instruction's file location when
served, or embedded in the app's asset store when using the wizard.

## Consequences

- Reusing the same media across steps does not duplicate file references.
- The media map keeps step entries short and readable.
- The editor should support uploading and previewing media.