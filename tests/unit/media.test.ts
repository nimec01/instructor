import { describe, expect, it } from 'vitest';
import { mediaReferenceKey } from '~/lib/playback/media';

describe('mediaReferenceKey', () => {
  it('scopes an asset URL key to its owning instruction', () => {
    const assetId = '0192abcd-1234-7abc-8def-0123456789ab';

    expect(mediaReferenceKey('instruction-a', assetId)).toBe(`instruction-a:${assetId}`);
    expect(mediaReferenceKey('instruction-b', assetId)).not.toBe(mediaReferenceKey('instruction-a', assetId));
  });
});
