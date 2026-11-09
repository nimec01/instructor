import type { DurationString, InstructionBase } from '~/lib/instruction/schema';
import { describe, expect, it } from 'vitest';
import { flattenSteps } from '~/lib/playback/flatten';

describe('flattenSteps', () => {
  it('uses stable positional IDs for steps without explicit IDs', () => {
    const instruction: InstructionBase = {
      name: 'Steps without IDs',
      steps: [
        { text: 'First' },
        { id: 'named', text: 'Named step' },
        { text: 'Third' },
      ],
    };

    const result = flattenSteps(instruction, 'uuid-no-ids', () => undefined);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data.map(step => step.id)).toEqual(['step-1', 'named', 'step-3']);
  });

  it('returns steps unchanged when there are no nested instructions', () => {
    const instruction: InstructionBase = {
      name: 'Simple',
      steps: [
        { id: 's1', text: 'First' },
        { id: 's2', text: 'Second' },
      ],
    };

    const result = flattenSteps(instruction, 'uuid-simple', () => undefined);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data).toHaveLength(2);
    expect(result.data[0]).toEqual({
      id: 's1',
      text: 'First',
      originInstructionId: 'uuid-simple',
    });
    expect(result.data[1]).toEqual({
      id: 's2',
      text: 'Second',
      originInstructionId: 'uuid-simple',
    });
  });

  it('carries duration from the original step', () => {
    const instruction: InstructionBase = {
      name: 'Timed',
      steps: [
        { id: 's1', text: 'Wait', duration: '5m' as DurationString },
      ],
    };

    const result = flattenSteps(instruction, 'uuid-timed', () => undefined);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data[0]!.duration).toBe(300);
  });

  it('carries optional flag from the original step', () => {
    const instruction: InstructionBase = {
      name: 'Optional Step',
      steps: [
        { id: 's1', text: 'Required' },
        { id: 's2', text: 'Optional', optional: true },
      ],
    };

    const result = flattenSteps(instruction, 'uuid-opt', () => undefined);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data[0]!.optional).toBeUndefined();
    expect(result.data[1]!.optional).toBe(true);
  });

  it('carries group from the original step', () => {
    const instruction: InstructionBase = {
      name: 'Grouped',
      steps: [
        { id: 's1', text: 'A', group: 'parallel-1' },
      ],
    };

    const result = flattenSteps(instruction, 'uuid-grouped', () => undefined);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data[0]!.group).toBe('parallel-1');
  });

  it('inlines nested instruction steps at the referencing step position', () => {
    const parent: InstructionBase = {
      name: 'Parent',
      steps: [
        { id: 's1', text: 'Before' },
        { id: 's2', text: 'Start sub', instruction: 'child' },
        { id: 's3', text: 'After' },
      ],
    };

    const child: InstructionBase = {
      name: 'Child',
      steps: [
        { id: 'c1', text: 'Child step 1' },
        { id: 'c2', text: 'Child step 2' },
      ],
    };

    const resolver = (id: string) => (id === 'child'
      ? child
      : undefined);
    const result = flattenSteps(parent, 'uuid-parent', resolver);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data).toHaveLength(4);
    expect(result.data[0]).toEqual({
      id: 's1',
      text: 'Before',
      originInstructionId: 'uuid-parent',
    });
    expect(result.data[1]).toEqual({
      id: 'c1',
      text: 'Child step 1',
      originInstructionId: 'child',
    });
    expect(result.data[2]).toEqual({
      id: 'c2',
      text: 'Child step 2',
      originInstructionId: 'child',
    });
    expect(result.data[3]).toEqual({
      id: 's3',
      text: 'After',
      originInstructionId: 'uuid-parent',
    });
  });

  it('detects cycles and returns an error', () => {
    const instruction: InstructionBase = {
      name: 'Self Ref',
      steps: [
        { id: 's1', text: 'Step', instruction: 'self-ref' },
      ],
    };

    const resolver = (id: string) => (id === 'self-ref'
      ? instruction
      : undefined);
    const result = flattenSteps(instruction, 'uuid-self', resolver);

    expect(result.ok).toBe(false);
    if (result.ok)
      return;

    expect(result.error.type).toBe('cycle_detected');
    expect(result.error.instructionId).toBe('self-ref');
  });

  it('detects indirect cycles through two instructions', () => {
    const alpha: InstructionBase = {
      name: 'Alpha',
      steps: [
        { id: 'a1', text: 'A step', instruction: 'beta' },
      ],
    };

    const beta: InstructionBase = {
      name: 'Beta',
      steps: [
        { id: 'b1', text: 'B step', instruction: 'alpha' },
      ],
    };

    const resolver = (id: string) => {
      if (id === 'alpha')
        return alpha;
      if (id === 'beta')
        return beta;
      return undefined;
    };

    const result = flattenSteps(alpha, 'uuid-alpha', resolver);

    expect(result.ok).toBe(false);
    if (result.ok)
      return;

    expect(result.error.type).toBe('cycle_detected');
  });

  it('returns an error for an unresolved nested instruction reference', () => {
    const instruction: InstructionBase = {
      name: 'Parent',
      steps: [
        { id: 's1', text: 'Do thing', instruction: 'nonexistent' },
      ],
    };

    const result = flattenSteps(instruction, 'uuid-parent', () => undefined);

    expect(result.ok).toBe(false);
    if (result.ok)
      return;

    expect(result.error.type).toBe('unresolved_reference');
    expect(result.error.instructionId).toBe('nonexistent');
  });

  it('handles deeply nested instructions', () => {
    const grandchild: InstructionBase = {
      name: 'Grandchild',
      steps: [
        { id: 'gc1', text: 'Deep step' },
      ],
    };

    const child: InstructionBase = {
      name: 'Child',
      steps: [
        { id: 'c1', text: 'Child before' },
        { id: 'c2', text: 'Nested deep', instruction: 'grandchild' },
      ],
    };

    const parent: InstructionBase = {
      name: 'Parent',
      steps: [
        { id: 'p1', text: 'Parent start' },
        { id: 'p2', text: 'Enter child', instruction: 'child' },
        { id: 'p3', text: 'Parent end' },
      ],
    };

    const resolver = (id: string) => {
      if (id === 'child')
        return child;
      if (id === 'grandchild')
        return grandchild;
      return undefined;
    };

    const result = flattenSteps(parent, 'uuid-parent', resolver);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data).toHaveLength(4);
    expect(result.data.map(s => s.id)).toEqual([
      'p1',
      'c1',
      'gc1',
      'p3',
    ]);
  });

  it('carries media fields from nested steps', () => {
    const child: InstructionBase = {
      name: 'Child',
      steps: [
        { id: 'c1', text: 'With image', image: 'child-photo.jpg' },
      ],
    };

    const parent: InstructionBase = {
      name: 'Parent',
      steps: [
        { id: 'p1', text: 'Start', instruction: 'child' },
      ],
    };

    const resolver = (id: string) => (id === 'child'
      ? child
      : undefined);
    const result = flattenSteps(parent, 'uuid-parent', resolver);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data[0]!.image).toBe('child-photo.jpg');
  });

  it('carries group from nested steps', () => {
    const child: InstructionBase = {
      name: 'Child',
      steps: [
        { id: 'c1', text: 'Grouped child', group: 'child-group' },
      ],
    };

    const parent: InstructionBase = {
      name: 'Parent',
      steps: [
        { id: 'p1', text: 'Start', instruction: 'child' },
      ],
    };

    const resolver = (id: string) => (id === 'child'
      ? child
      : undefined);
    const result = flattenSteps(parent, 'uuid-parent', resolver);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data[0]!.group).toBe('child-group');
  });

  it('uses parent step duration when nested step has no duration', () => {
    const child: InstructionBase = {
      name: 'Child',
      steps: [
        { id: 'c1', text: 'No duration' },
      ],
    };

    const parent: InstructionBase = {
      name: 'Parent',
      steps: [
        {
          id: 'p1',
          text: 'Ref child',
          duration: '3m' as DurationString,
          instruction: 'child',
        },
      ],
    };

    const resolver = (id: string) => (id === 'child'
      ? child
      : undefined);
    const result = flattenSteps(parent, 'uuid-parent', resolver);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data).toHaveLength(1);
    expect(result.data[0]!.duration).toBe(180);
    expect(result.data[0]!.id).toBe('c1');
  });
});
