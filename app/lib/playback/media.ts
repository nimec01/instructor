import type { MediaAsset } from '~/lib/instruction/schema';

const INLINE_MEDIA_PATTERN = /^(?:data:|https?:\/\/)/;

// A step's `image` / `video` value is either a key into the instruction's
// top-level `media` map (authored YAML) or a self-contained value the editor
// embedded inline (a data URL or an absolute URL).
export function resolveStepMedia(
  value: string | undefined,
  media: Record<string, MediaAsset> | undefined,
): string | undefined {
  if (!value) {
    return undefined;
  }

  if (INLINE_MEDIA_PATTERN.test(value)) {
    return value;
  }

  const asset = media?.[value];
  return asset?.image ?? asset?.video;
}
