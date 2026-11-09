import type { DurationString, InstructionBase } from '~/lib/instruction/schema';
import { describe, expect, it } from 'vitest';
import { buildPlaybackPlan } from '~/lib/playback/plan';

describe('buildPlaybackPlan', () => {
  it('flattens a simple instruction with no nesting', () => {
    const instruction: InstructionBase = {
      name: 'Simple',
      steps: [
        { id: 's1', text: 'First' },
        { id: 's2', text: 'Second' },
      ],
    };

    const plan = buildPlaybackPlan(instruction, 'uuid-simple', () => undefined);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    expect(plan.data.flatSteps).toHaveLength(2);
    expect(plan.data.concurrentGroups).toHaveLength(0);
  });

  it('computes estimatedDuration from the instruction', () => {
    const instruction: InstructionBase = {
      name: 'Timed',
      estimated_duration: '10m' as DurationString,
      steps: [
        { id: 's1', text: 'First' },
      ],
    };

    const plan = buildPlaybackPlan(instruction, 'uuid-timed', () => undefined);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    expect(plan.data.estimatedDuration).toBe(600);
  });

  it('returns undefined estimatedDuration when instruction has none', () => {
    const instruction: InstructionBase = {
      name: 'No Duration',
      steps: [
        { id: 's1', text: 'First' },
      ],
    };

    const plan = buildPlaybackPlan(instruction, 'uuid-no-duration', () => undefined);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    expect(plan.data.estimatedDuration).toBeUndefined();
  });

  it('computes sync_start_offset when parent and nested have estimated_duration', () => {
    const parent: InstructionBase = {
      name: 'Parent',
      estimated_duration: '30m' as DurationString,
      steps: [
        { id: 's1', text: 'First' },
        {
          id: 's2',
          text: 'Start sub',
          instruction: 'child',
          sync_end: true,
        },
      ],
    };

    const child: InstructionBase = {
      name: 'Child',
      estimated_duration: '10m' as DurationString,
      steps: [
        { id: 'c1', text: 'Child step' },
      ],
    };

    const resolver = (id: string) => (id === 'child'
      ? child
      : undefined);
    const plan = buildPlaybackPlan(parent, 'uuid-parent', resolver);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    // child steps should have syncStartOffset = 30m - 10m = 20m = 1200s
    const childStep = plan.data.flatSteps.find(s => s.id === 'c1');
    expect(childStep).toBeDefined();
    expect(childStep!.syncStartOffset).toBe(1200);
  });

  it('preserves authored order and schedules each nested step at the same offset', () => {
    const parent: InstructionBase = {
      name: 'Parent',
      estimated_duration: '30m' as DurationString,
      steps: [
        { id: 'before', text: 'Before' },
        {
          id: 'reference',
          text: 'Nested work',
          instruction: 'child',
          sync_end: true,
        },
        { id: 'after', text: 'After' },
      ],
    };
    const child: InstructionBase = {
      name: 'Child',
      estimated_duration: '10m' as DurationString,
      steps: [
        { id: 'child-1', text: 'First child step' },
        { id: 'child-2', text: 'Second child step' },
      ],
    };

    const plan = buildPlaybackPlan(parent, 'uuid-parent', (id) => {
      if (id === 'child') {
        return child;
      }
      return undefined;
    });

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    expect(plan.data.flatSteps.map(step => step.id)).toEqual([
      'before',
      'child-1',
      'child-2',
      'after',
    ]);
    expect(plan.data.flatSteps.find(step => step.id === 'child-1')?.syncStartOffset).toBe(1200);
    expect(plan.data.flatSteps.find(step => step.id === 'child-2')?.syncStartOffset).toBe(1200);
  });

  it('degrades sync_end when parent has no estimated_duration', () => {
    const parent: InstructionBase = {
      name: 'Parent',
      steps: [
        { id: 's1', text: 'First' },
        {
          id: 's2',
          text: 'Start sub',
          instruction: 'child',
          sync_end: true,
        },
      ],
    };

    const child: InstructionBase = {
      name: 'Child',
      estimated_duration: '10m' as DurationString,
      steps: [
        { id: 'c1', text: 'Child step' },
      ],
    };

    const resolver = (id: string) => (id === 'child'
      ? child
      : undefined);
    const plan = buildPlaybackPlan(parent, 'uuid-parent', resolver);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    const childStep = plan.data.flatSteps.find(s => s.id === 'c1');
    expect(childStep).toBeDefined();
    expect(childStep!.syncStartOffset).toBeUndefined();
  });

  it('degrades sync_end when nested instruction has no estimated_duration', () => {
    const parent: InstructionBase = {
      name: 'Parent',
      estimated_duration: '30m' as DurationString,
      steps: [
        { id: 's1', text: 'First' },
        {
          id: 's2',
          text: 'Start sub',
          instruction: 'child',
          sync_end: true,
        },
      ],
    };

    const child: InstructionBase = {
      name: 'Child',
      steps: [
        { id: 'c1', text: 'Child step' },
      ],
    };

    const resolver = (id: string) => (id === 'child'
      ? child
      : undefined);
    const plan = buildPlaybackPlan(parent, 'uuid-parent', resolver);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    const childStep = plan.data.flatSteps.find(s => s.id === 'c1');
    expect(childStep).toBeDefined();
    expect(childStep!.syncStartOffset).toBeUndefined();
  });

  it('includes concurrent groups from grouped steps', () => {
    const instruction: InstructionBase = {
      name: 'Parallel',
      steps: [
        { id: 's1', text: 'Before' },
        { id: 's2', text: 'A', group: 'work' },
        { id: 's3', text: 'B', group: 'work' },
        { id: 's4', text: 'After' },
      ],
    };

    const plan = buildPlaybackPlan(instruction, 'uuid-parallel', () => undefined);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    expect(plan.data.concurrentGroups).toHaveLength(1);
    expect(plan.data.concurrentGroups[0]!.group).toBe('work');
    expect(plan.data.concurrentGroups[0]!.steps.map(s => s.id)).toEqual(['s2', 's3']);
  });

  it('returns a FlattenError for a cycle', () => {
    const instruction: InstructionBase = {
      name: 'Self',
      steps: [
        { id: 's1', text: 'Step', instruction: 'self' },
      ],
    };

    const plan = buildPlaybackPlan(instruction, 'uuid-self', id => (id === 'self'
      ? instruction
      : undefined));

    expect(plan.ok).toBe(false);
    expect(plan.kind).toBe('flatten_error');
  });

  it('returns a FlattenError for an unresolved reference', () => {
    const instruction: InstructionBase = {
      name: 'Parent',
      steps: [
        { id: 's1', text: 'Step', instruction: 'missing' },
      ],
    };

    const plan = buildPlaybackPlan(instruction, 'uuid-parent', () => undefined);

    expect(plan.ok).toBe(false);
    expect(plan.kind).toBe('flatten_error');
  });
});
