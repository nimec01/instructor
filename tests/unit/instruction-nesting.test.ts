import type { InstructionRecord } from '~/lib/instruction-store/types';
import { describe, expect, it } from 'vitest';
import { MemoryInstructionRepository } from '~/lib/instruction-store/memory-repository';
import { collectNestedInstructionIds } from '../../server/utils/instruction-nesting';

function makeRecord(
  id: string,
  nestedIds: string[] = [],
): InstructionRecord {
  const steps = nestedIds.length > 0
    ? nestedIds.map(nestedId => ({
        text: `Start ${nestedId}`,
        instruction: nestedId,
      }))
    : [
        { text: `${id} step` },
      ];

  return {
    id,
    instruction: {
      name: id,
      steps,
    },
    yaml: 'intentionally stale and invalid: [',
    name: id,
    stepCount: steps.length,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    cascadingUpdatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

describe('instruction nesting', () => {
  it('collects nested instruction references from structured records', async () => {
    const repository = new MemoryInstructionRepository();
    await repository.create(makeRecord('child', ['grandchild']));
    await repository.create(makeRecord('grandchild'));

    const nestedIds = await collectNestedInstructionIds(
      makeRecord('root', ['child']).instruction,
      repository,
    );

    expect(nestedIds).toEqual(['child', 'grandchild']);
  });
});
