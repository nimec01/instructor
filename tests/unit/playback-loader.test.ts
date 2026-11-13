import type { InstructionRecord } from '~/lib/instruction-store/types';
import type { DurationString, Instruction } from '~/lib/instruction/schema';
import { describe, expect, it } from 'vitest';
import { loadPlaybackData } from '~/lib/playback/load';

const ROOT_INSTRUCTION: Instruction = {
  name: 'Rice bowl',
  type: 'recipe',
  tools: [
    { name: 'Scale', optional: true },
  ],
  ingredients: ['Rice'],
  estimated_duration: '20m' as DurationString,
  steps: [
    { id: 'nested', text: 'Prepare sauce', instruction: 'child' },
    {
      id: 'mix',
      text: 'Mix ingredients',
      duration: '30s' as DurationString,
      image: '00000000-0000-4000-8000-000000000001',
      video: '00000000-0000-4000-8000-000000000002',
      group: 'prep',
      optional: true,
    },
    { id: 'serve', text: 'Serve', group: 'prep' },
  ],
};

const CHILD_INSTRUCTION: Instruction = {
  name: 'Sauce',
  steps: [
    {
      id: 'stir',
      text: 'Stir sauce',
      duration: '2m' as DurationString,
      optional: true,
    },
  ],
};

describe('loadPlaybackData', () => {
  it('builds playback from structured root and nested instruction records', async () => {
    const records: Record<string, Pick<InstructionRecord, 'instruction'>> = {
      root: { instruction: ROOT_INSTRUCTION },
      child: { instruction: CHILD_INSTRUCTION },
    };

    const result = await loadPlaybackData('root', records.root!, async (id) => {
      const record = records[id];
      return record
        ? { status: 'allowed', record }
        : { status: 'not_found' };
    });

    expect(result.ok).toBe(true);
    if (!result.ok)
      throw new Error('Expected playback data');

    expect(result.data.instruction).toBe(ROOT_INSTRUCTION);
    expect(result.data.plan.estimatedDuration).toBe(1200);
    expect(result.data.plan.flatSteps).toEqual([
      {
        id: 'stir',
        text: 'Stir sauce',
        duration: 120,
        optional: true,
        originInstructionId: 'child',
      },
      {
        id: 'mix',
        text: 'Mix ingredients',
        duration: 30,
        image: '00000000-0000-4000-8000-000000000001',
        video: '00000000-0000-4000-8000-000000000002',
        group: 'prep',
        optional: true,
        originInstructionId: 'root',
      },
      {
        id: 'serve',
        text: 'Serve',
        group: 'prep',
        originInstructionId: 'root',
      },
    ]);
    expect(result.data.plan.concurrentGroups[0]?.steps.map(step => step.id)).toEqual([
      'mix',
      'serve',
    ]);
  });

  it('reports unresolved nested instruction references', async () => {
    const result = await loadPlaybackData(
      'root',
      { instruction: ROOT_INSTRUCTION },
      async () => ({ status: 'not_found' }),
    );

    expect(result).toEqual({
      ok: false,
      error: {
        type: 'unresolved_reference',
        instructionId: 'child',
        message: 'Unresolved reference: instruction "child" could not be found.',
      },
    });
  });

  it('reports revoked nested reference permission separately', async () => {
    const result = await loadPlaybackData(
      'root',
      { instruction: ROOT_INSTRUCTION },
      async () => ({ status: 'forbidden' }),
    );

    expect(result).toEqual({
      ok: false,
      error: {
        type: 'reference_permission_denied',
        instructionId: 'child',
        message: 'A nested instruction is no longer available for reference.',
      },
    });
  });

  it('reports deleted nested instructions separately from revoked permission', async () => {
    const result = await loadPlaybackData(
      'root',
      { instruction: ROOT_INSTRUCTION },
      async () => ({ status: 'deleted' }),
    );

    expect(result).toEqual({
      ok: false,
      error: {
        type: 'deleted_reference',
        instructionId: 'child',
        message: 'A nested instruction has been deleted.',
      },
    });
  });
});
