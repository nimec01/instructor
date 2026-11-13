import type { InstructionRecord } from '~/lib/instruction-store/types';
import { describe, expect, it } from 'vitest';
import { buildSummaries } from '~/composables/use-instructions';
import { serializeInstruction } from '~/lib/instruction/yaml';

function record(
  id: string,
  metadata: Partial<Pick<InstructionRecord, 'name' | 'type' | 'tags' | 'stepCount' | 'estimatedDuration'>> = {},
): InstructionRecord {
  const instruction = {
    name: id,
    steps: [
      { text: id },
    ],
  };

  return {
    id,
    instruction,
    yaml: serializeInstruction(instruction),
    name: id,
    stepCount: metadata.stepCount ?? 0,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    cascadingUpdatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...metadata,
  };
}

describe('buildSummaries', () => {
  it('builds summaries from mirrored record metadata', () => {
    const records = [
      record('a', { name: 'Alpha', stepCount: 1 }),
      record('b', {
        name: 'Beta',
        type: 'recipe',
        tags: ['cooking'],
        stepCount: 2,
        estimatedDuration: '10m',
      }),
    ];

    const summaries = buildSummaries(records);

    expect(summaries).toHaveLength(2);
    expect(summaries[0]).toEqual({
      id: 'a',
      name: 'Alpha',
      type: undefined,
      tags: undefined,
      stepCount: 1,
      estimatedDuration: undefined,
    });
    expect(summaries[1]).toEqual({
      id: 'b',
      name: 'Beta',
      type: 'recipe',
      tags: ['cooking'],
      stepCount: 2,
      estimatedDuration: '10m',
    });
  });

  it('returns an empty array for an empty input', () => {
    expect(buildSummaries([])).toEqual([]);
  });

  it('omits empty optional metadata from the summary', () => {
    const records = [
      record('a'),
    ];

    const summaries = buildSummaries(records);

    const first = summaries[0];
    expect(first).toBeDefined();
    expect(first).toEqual({ id: 'a', name: 'a', stepCount: 0 });
  });

  it('preserves the original record id', () => {
    const records = [
      record('my-id'),
    ];

    const summaries = buildSummaries(records);

    const first = summaries[0];
    expect(first).toBeDefined();
    expect(first!.id).toBe('my-id');
  });
});
