import type { MediaAsset } from '~/lib/instruction/schema';
import { describe, expect, it } from 'vitest';
import { resolveStepMedia } from '~/lib/playback/media';

function mediaMap(assets: Record<string, MediaAsset>): Record<string, MediaAsset> {
  return assets;
}

describe('resolveStepMedia', () => {
  it('returns undefined when the step has no media value', () => {
    expect(resolveStepMedia(undefined, undefined)).toBeUndefined();
  });

  it('returns an inline data URL directly when the instruction has no media map', () => {
    const dataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    expect(resolveStepMedia(dataUrl, undefined)).toBe(dataUrl);
  });

  it('returns an absolute URL directly', () => {
    const url = 'https://example.com/photo.jpg';

    expect(resolveStepMedia(url, undefined)).toBe(url);
  });

  it('resolves a step value that is a key into the media map', () => {
    const media = mediaMap({
      dough: { image: 'dough.jpg' },
      texture: { video: 'texture.mp4' },
    });

    expect(resolveStepMedia('dough', media)).toBe('dough.jpg');
    expect(resolveStepMedia('texture', media)).toBe('texture.mp4');
  });

  it('prefers the image of a media asset that declares both', () => {
    const media = mediaMap({
      demo: { image: 'demo.jpg', video: 'demo.mp4' },
    });

    expect(resolveStepMedia('demo', media)).toBe('demo.jpg');
  });

  it('returns undefined when the step value is not a key in the media map', () => {
    const media = mediaMap({
      dough: { image: 'dough.jpg' },
    });

    expect(resolveStepMedia('missing', media)).toBeUndefined();
  });
});
