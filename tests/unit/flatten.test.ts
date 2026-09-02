import type { DurationString, InstructionBase } from '~/lib/instruction/schema';
import { describe, expect, it } from 'vitest';
import { flattenSteps } from '~/lib/playback/flatten';

describe('flattenSteps', () => {
  it('returns steps unchanged when there are no nested instructions', () => {
    const instruction: InstructionBase = {
      id: 'simple',
      name: 'Simple',
      steps: [
        { id: 's1', text: 'First' },
        { id: 's2', text: 'Second' },
      ],
    };

    const result = flattenSteps(instruction, () => undefined);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data).toHaveLength(2);
    expect(result.data[0]).toEqual({
      id: 's1',
      text: 'First',
      originInstructionId: 'simple',
    });
    expect(result.data[1]).toEqual({
      id: 's2',
      text: 'Second',
      originInstructionId: 'simple',
    });
  });

  it('carries duration from the original step', () => {
    const instruction: InstructionBase = {
      id: 'timed',
      name: 'Timed',
      steps: [
        { id: 's1', text: 'Wait', duration: '5m' as DurationString },
      ],
    };

    const result = flattenSteps(instruction, () => undefined);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data[0]!.duration).toBe(300);
  });

  it('carries optional flag from the original step', () => {
    const instruction: InstructionBase = {
      id: 'opt',
      name: 'Optional Step',
      steps: [
        { id: 's1', text: 'Required' },
        { id: 's2', text: 'Optional', optional: true },
      ],
    };

    const result = flattenSteps(instruction, () => undefined);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data[0]!.optional).toBeUndefined();
    expect(result.data[1]!.optional).toBe(true);
  });

  it('carries group from the original step', () => {
    const instruction: InstructionBase = {
      id: 'grouped',
      name: 'Grouped',
      steps: [
        { id: 's1', text: 'A', group: 'parallel-1' },
      ],
    };

    const result = flattenSteps(instruction, () => undefined);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data[0]!.group).toBe('parallel-1');
  });

  it('inlines nested instruction steps at the referencing step position', () => {
    const parent: InstructionBase = {
      id: 'parent',
      name: 'Parent',
      steps: [
        { id: 's1', text: 'Before' },
        { id: 's2', text: 'Start sub', instruction: 'child' },
        { id: 's3', text: 'After' },
      ],
    };

    const child: InstructionBase = {
      id: 'child',
      name: 'Child',
      steps: [
        { id: 'c1', text: 'Child step 1' },
        { id: 'c2', text: 'Child step 2' },
      ],
    };

    const resolver = (id: string) => (id === 'child' ? child : undefined);
    const result = flattenSteps(parent, resolver);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data).toHaveLength(4);
    expect(result.data[0]).toEqual({
      id: 's1',
      text: 'Before',
      originInstructionId: 'parent',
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
      originInstructionId: 'parent',
    });
  });

  it('detects cycles and returns an error', () => {
    const instruction: InstructionBase = {
      id: 'self-ref',
      name: 'Self Ref',
      steps: [
        { id: 's1', text: 'Step', instruction: 'self-ref' },
      ],
    };

    const resolver = (id: string) => (id === 'self-ref' ? instruction : undefined);
    const result = flattenSteps(instruction, resolver);

    expect(result.ok).toBe(false);
    if (result.ok)
      return;

    expect(result.error.type).toBe('cycle_detected');
    expect(result.error.instructionId).toBe('self-ref');
  });

  it('detects indirect cycles through two instructions', () => {
    const alpha: InstructionBase = {
      id: 'alpha',
      name: 'Alpha',
      steps: [
        { id: 'a1', text: 'A step', instruction: 'beta' },
      ],
    };

    const beta: InstructionBase = {
      id: 'beta',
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

    const result = flattenSteps(alpha, resolver);

    expect(result.ok).toBe(false);
    if (result.ok)
      return;

    expect(result.error.type).toBe('cycle_detected');
  });

  it('returns an error for an unresolved nested instruction reference', () => {
    const instruction: InstructionBase = {
      id: 'parent',
      name: 'Parent',
      steps: [
        { id: 's1', text: 'Do thing', instruction: 'nonexistent' },
      ],
    };

    const result = flattenSteps(instruction, () => undefined);

    expect(result.ok).toBe(false);
    if (result.ok)
      return;

    expect(result.error.type).toBe('unresolved_reference');
    expect(result.error.instructionId).toBe('nonexistent');
  });

  it('handles deeply nested instructions', () => {
    const grandchild: InstructionBase = {
      id: 'grandchild',
      name: 'Grandchild',
      steps: [
        { id: 'gc1', text: 'Deep step' },
      ],
    };

    const child: InstructionBase = {
      id: 'child',
      name: 'Child',
      steps: [
        { id: 'c1', text: 'Child before' },
        { id: 'c2', text: 'Nested deep', instruction: 'grandchild' },
      ],
    };

    const parent: InstructionBase = {
      id: 'parent',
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

    const result = flattenSteps(parent, resolver);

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
      id: 'child',
      name: 'Child',
      steps: [
        { id: 'c1', text: 'With image', image: 'child-photo.jpg' },
      ],
    };

    const parent: InstructionBase = {
      id: 'parent',
      name: 'Parent',
      steps: [
        { id: 'p1', text: 'Start', instruction: 'child' },
      ],
    };

    const resolver = (id: string) => (id === 'child' ? child : undefined);
    const result = flattenSteps(parent, resolver);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data[0]!.image).toBe('child-photo.jpg');
  });

  it('carries group from nested steps', () => {
    const child: InstructionBase = {
      id: 'child',
      name: 'Child',
      steps: [
        { id: 'c1', text: 'Grouped child', group: 'child-group' },
      ],
    };

    const parent: InstructionBase = {
      id: 'parent',
      name: 'Parent',
      steps: [
        { id: 'p1', text: 'Start', instruction: 'child' },
      ],
    };

    const resolver = (id: string) => (id === 'child' ? child : undefined);
    const result = flattenSteps(parent, resolver);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data[0]!.group).toBe('child-group');
  });

  it('uses parent step duration when nested step has no duration', () => {
    const child: InstructionBase = {
      id: 'child',
      name: 'Child',
      steps: [
        { id: 'c1', text: 'No duration' },
      ],
    };

    const parent: InstructionBase = {
      id: 'parent',
      name: 'Parent',
      steps: [
        { id: 'p1', text: 'Ref child', duration: '3m' as DurationString, instruction: 'child' },
      ],
    };

    const resolver = (id: string) => (id === 'child' ? child : undefined);
    const result = flattenSteps(parent, resolver);

    expect(result.ok).toBe(true);
    if (!result.ok)
      return;

    expect(result.data).toHaveLength(1);
    expect(result.data[0]!.duration).toBe(180);
    expect(result.data[0]!.id).toBe('c1');
  });
});
