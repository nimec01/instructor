import type { InstructionRepository } from '~/lib/instruction-store/repository';
import type { InstructionRecord } from '~/lib/instruction-store/types';
import { describe, expect, it } from 'vitest';
import { emptyInstructionAudienceGrants } from '../../server/utils/instruction-sharing';
import { createInstructionAccessRepository } from '../../server/utils/owner-repository';

function makeRecord(allowReference: boolean): InstructionRecord {
  return {
    id: 'target',
    ownerId: 'owner',
    allowReference,
    instruction: {
      name: 'Target',
      steps: [
        { text: 'Do the work' },
      ],
    },
    yaml: 'name: Target\nsteps:\n  - text: Do the work\n',
    name: 'Target',
    stepCount: 1,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    cascadingUpdatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

function repositoryFor(record: InstructionRecord): InstructionRepository {
  return {
    async list() {
      return [record];
    },
    async getById(id) {
      return id === record.id
        ? record
        : null;
    },
    async create(next) {
      return next;
    },
    async update(next) {
      return next;
    },
    async delete() {
      return true;
    },
  };
}

describe('instruction reference access', () => {
  it('requires view and owner permission for others but always allows the owner', async () => {
    const record = makeRecord(false);
    const loadGrants = async (ids: string[]) => new Map(ids.map(id => [
      id,
      {
        ...emptyInstructionAudienceGrants(),
        public: { view: true, edit: false, duplicate: false },
      },
    ]));
    const loadReferencedIds = async (ids: string[]) => new Set(ids);
    const viewerRepository = createInstructionAccessRepository(
      repositoryFor(record),
      'viewer',
      loadGrants,
      async () => new Set(),
      loadReferencedIds,
    );

    expect(await viewerRepository.getById('target')).toMatchObject({
      permissions: { view: true, canReference: false },
    });
    expect(
      await viewerRepository.getByIdForReference?.('target'),
    ).toEqual({
      status: 'forbidden',
    });

    record.allowReference = true;
    const viewerReference = await viewerRepository.getByIdForReference?.('target');
    expect(viewerReference).toMatchObject({
      status: 'allowed',
      record: {
        permissions: {
          view: true,
          canReference: true,
        },
      },
    });

    record.allowReference = false;
    const ownerRepository = createInstructionAccessRepository(
      repositoryFor(record),
      'owner',
      loadGrants,
      async () => new Set(),
      loadReferencedIds,
    );
    const ownerReference = await ownerRepository.getByIdForReference?.('target');
    expect(ownerReference).toMatchObject({
      status: 'allowed',
      record: {
        permissions: {
          canReference: true,
        },
      },
    });
    const ownerRecord = await ownerRepository.getById('target');
    expect(ownerRecord).toMatchObject({
      permissions: { inUse: true },
    });
  });
});
