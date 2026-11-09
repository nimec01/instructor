import { describe, expect, it } from 'vitest';
import { getInstructionColorClass } from '~/lib/playback';

describe('getInstructionColorClass', () => {
  it('assigns the same color to an instruction across composition orders', () => {
    const firstComposition = new Map([
      [
        'parent-a',
        getInstructionColorClass('parent-a'),
      ],
      [
        'shared-child',
        getInstructionColorClass('shared-child'),
      ],
      [
        'child-a',
        getInstructionColorClass('child-a'),
      ],
    ]);
    const secondComposition = new Map([
      [
        'parent-b',
        getInstructionColorClass('parent-b'),
      ],
      [
        'child-b',
        getInstructionColorClass('child-b'),
      ],
      [
        'shared-child',
        getInstructionColorClass('shared-child'),
      ],
    ]);

    expect(secondComposition.get('shared-child')).toBe(firstComposition.get('shared-child'));
  });
});
