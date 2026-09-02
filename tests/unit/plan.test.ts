import type { DurationString, InstructionBase } from '~/lib/instruction/schema';
import { describe, expect, it } from 'vitest';
import { buildPlaybackPlan } from '~/lib/playback/plan';

describe('buildPlaybackPlan', () => {
  it('flattens a simple instruction with no nesting', () => {
    const instruction: InstructionBase = {
      id: 'simple',
      name: 'Simple',
      steps: [
        { id: 's1', text: 'First' },
        { id: 's2', text: 'Second' },
      ],
    };

    const plan = buildPlaybackPlan(instruction, () => undefined);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    expect(plan.data.flatSteps).toHaveLength(2);
    expect(plan.data.concurrentGroups).toHaveLength(0);
  });

  it('computes estimatedDuration from the instruction', () => {
    const instruction: InstructionBase = {
      id: 'timed',
      name: 'Timed',
      estimated_duration: '10m' as DurationString,
      steps: [
        { id: 's1', text: 'First' },
      ],
    };

    const plan = buildPlaybackPlan(instruction, () => undefined);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    expect(plan.data.estimatedDuration).toBe(600);
  });

  it('returns undefined estimatedDuration when instruction has none', () => {
    const instruction: InstructionBase = {
      id: 'no-duration',
      name: 'No Duration',
      steps: [
        { id: 's1', text: 'First' },
      ],
    };

    const plan = buildPlaybackPlan(instruction, () => undefined);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    expect(plan.data.estimatedDuration).toBeUndefined();
  });

  it('computes sync_start_offset when parent and nested have estimated_duration', () => {
    const parent: InstructionBase = {
      id: 'parent',
      name: 'Parent',
      estimated_duration: '30m' as DurationString,
      steps: [
        { id: 's1', text: 'First' },
        { id: 's2', text: 'Start sub', instruction: 'child', sync_end: true },
      ],
    };

    const child: InstructionBase = {
      id: 'child',
      name: 'Child',
      estimated_duration: '10m' as DurationString,
      steps: [
        { id: 'c1', text: 'Child step' },
      ],
    };

    const resolver = (id: string) => (id === 'child' ? child : undefined);
    const plan = buildPlaybackPlan(parent, resolver);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    // child steps should have syncStartOffset = 30m - 10m = 20m = 1200s
    const childStep = plan.data.flatSteps.find(s => s.id === 'c1');
    expect(childStep).toBeDefined();
    expect(childStep!.syncStartOffset).toBe(1200);
  });

  it('degrades sync_end when parent has no estimated_duration', () => {
    const parent: InstructionBase = {
      id: 'parent',
      name: 'Parent',
      steps: [
        { id: 's1', text: 'First' },
        { id: 's2', text: 'Start sub', instruction: 'child', sync_end: true },
      ],
    };

    const child: InstructionBase = {
      id: 'child',
      name: 'Child',
      estimated_duration: '10m' as DurationString,
      steps: [
        { id: 'c1', text: 'Child step' },
      ],
    };

    const resolver = (id: string) => (id === 'child' ? child : undefined);
    const plan = buildPlaybackPlan(parent, resolver);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    const childStep = plan.data.flatSteps.find(s => s.id === 'c1');
    expect(childStep).toBeDefined();
    expect(childStep!.syncStartOffset).toBeUndefined();
  });

  it('degrades sync_end when nested instruction has no estimated_duration', () => {
    const parent: InstructionBase = {
      id: 'parent',
      name: 'Parent',
      estimated_duration: '30m' as DurationString,
      steps: [
        { id: 's1', text: 'First' },
        { id: 's2', text: 'Start sub', instruction: 'child', sync_end: true },
      ],
    };

    const child: InstructionBase = {
      id: 'child',
      name: 'Child',
      steps: [
        { id: 'c1', text: 'Child step' },
      ],
    };

    const resolver = (id: string) => (id === 'child' ? child : undefined);
    const plan = buildPlaybackPlan(parent, resolver);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    const childStep = plan.data.flatSteps.find(s => s.id === 'c1');
    expect(childStep).toBeDefined();
    expect(childStep!.syncStartOffset).toBeUndefined();
  });

  it('includes concurrent groups from grouped steps', () => {
    const instruction: InstructionBase = {
      id: 'parallel',
      name: 'Parallel',
      steps: [
        { id: 's1', text: 'Before' },
        { id: 's2', text: 'A', group: 'work' },
        { id: 's3', text: 'B', group: 'work' },
        { id: 's4', text: 'After' },
      ],
    };

    const plan = buildPlaybackPlan(instruction, () => undefined);

    if (!plan.ok || plan.kind !== 'plan')
      throw new Error('Expected plan');

    expect(plan.data.concurrentGroups).toHaveLength(1);
    expect(plan.data.concurrentGroups[0]!.group).toBe('work');
    expect(plan.data.concurrentGroups[0]!.steps.map(s => s.id)).toEqual(['s2', 's3']);
  });

  it('returns a FlattenError for a cycle', () => {
    const instruction: InstructionBase = {
      id: 'self',
      name: 'Self',
      steps: [
        { id: 's1', text: 'Step', instruction: 'self' },
      ],
    };

    const plan = buildPlaybackPlan(instruction, id => (id === 'self' ? instruction : undefined));

    expect(plan.ok).toBe(false);
    expect(plan.kind).toBe('flatten_error');
  });

  it('returns a FlattenError for an unresolved reference', () => {
    const instruction: InstructionBase = {
      id: 'parent',
      name: 'Parent',
      steps: [
        { id: 's1', text: 'Step', instruction: 'missing' },
      ],
    };

    const plan = buildPlaybackPlan(instruction, () => undefined);

    expect(plan.ok).toBe(false);
    expect(plan.kind).toBe('flatten_error');
  });
});
