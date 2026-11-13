import type { MediaAssetRepository } from '../../server/db/media-assets';
import type { MediaAssetRow } from '../../server/db/schema';
import type { InstructionRecord } from '~/lib/instruction-store/types';
import { describe, expect, it } from 'vitest';
import { MemoryInstructionRepository } from '~/lib/instruction-store/memory-repository';
import { getInstructionMediaUrls } from '../../server/utils/media-service';

const ASSET_ID = '018f47d1-7b6a-7abc-8def-0123456789ab';
const NOW = new Date('2026-01-01T00:00:00.000Z');

function makeRecord(
  id: string,
  steps: InstructionRecord['instruction']['steps'],
): InstructionRecord {
  return {
    id,
    instruction: {
      name: id,
      steps,
    },
    yaml: 'intentionally stale and invalid: [',
    name: id,
    stepCount: steps.length,
    createdAt: NOW,
    updatedAt: NOW,
    cascadingUpdatedAt: NOW,
  };
}

function makeMediaRepository(asset: MediaAssetRow): MediaAssetRepository {
  return {
    async create(input) {
      return {
        ...input,
        createdAt: input.createdAt ?? NOW,
        updatedAt: input.updatedAt ?? NOW,
      };
    },
    async createMany(inputs) {
      return inputs.map(input => ({
        ...input,
        createdAt: input.createdAt ?? NOW,
        updatedAt: input.updatedAt ?? NOW,
      }));
    },
    async getById(id) {
      return id === asset.id
        ? asset
        : null;
    },
    async getByIds(ids) {
      return ids.includes(asset.id)
        ? [asset]
        : [];
    },
    async markReady() {
      return false;
    },
    async listForCleanup() {
      return [];
    },
    async markDeleting() {},
    async deleteById() {},
    async deleteByObjectKey() {},
  };
}

describe('instruction media reachability', () => {
  it('finds media in nested structured instructions', async () => {
    const repository = new MemoryInstructionRepository();
    await repository.create(makeRecord('root', [
      { text: 'Start child', instruction: 'child' },
    ]));
    await repository.create(makeRecord('child', [
      { text: 'Show media', image: ASSET_ID },
    ]));
    const asset: MediaAssetRow = {
      id: ASSET_ID,
      instructionId: 'child',
      draftId: null,
      targetInstructionId: null,
      objectKey: 'assets/image',
      originalFilename: 'image.png',
      contentType: 'image/png',
      size: 12,
      status: 'ready',
      createdAt: NOW,
      updatedAt: NOW,
    };

    const urls = await getInstructionMediaUrls(
      'root',
      [
        { instructionId: 'child', assetId: ASSET_ID },
      ],
      repository,
      makeMediaRepository(asset),
    );

    expect(urls).toEqual({
      [`child:${ASSET_ID}`]: `/api/media/${ASSET_ID}`,
    });
  });
});
