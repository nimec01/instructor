import type { FlatStep } from '~/lib/playback/types';
import { describe, expect, it } from 'vitest';
import { buildConcurrentGroups } from '~/lib/playback/concurrent';

function makeStep(id: string, group?: string): FlatStep {
  const step: FlatStep = { id, text: `Step ${id}`, originInstructionId: 'test' };
  if (group !== undefined) {
    step.group = group;
  }
  return step;
}

describe('buildConcurrentGroups', () => {
  it('returns no groups when all steps are sequential', () => {
    const steps: FlatStep[] = [
      makeStep('s1'),
      makeStep('s2'),
      makeStep('s3'),
    ];

    const groups = buildConcurrentGroups(steps);

    expect(groups).toHaveLength(0);
  });

  it('returns no groups for an empty step list', () => {
    const groups = buildConcurrentGroups([]);

    expect(groups).toHaveLength(0);
  });

  it('groups consecutive steps with the same group identifier', () => {
    const steps: FlatStep[] = [
      makeStep('s1'),
      makeStep('s2', 'parallel-1'),
      makeStep('s3', 'parallel-1'),
      makeStep('s4'),
    ];

    const groups = buildConcurrentGroups(steps);

    expect(groups).toHaveLength(1);
    expect(groups[0]!.group).toBe('parallel-1');
    expect(groups[0]!.steps).toHaveLength(2);
    expect(groups[0]!.steps.map(s => s.id)).toEqual(['s2', 's3']);
  });

  it('creates separate groups for different group identifiers', () => {
    const steps: FlatStep[] = [
      makeStep('s1'),
      makeStep('s2', 'group-a'),
      makeStep('s3', 'group-a'),
      makeStep('s4', 'group-b'),
      makeStep('s5', 'group-b'),
      makeStep('s6'),
    ];

    const groups = buildConcurrentGroups(steps);

    expect(groups).toHaveLength(2);
    expect(groups[0]!.group).toBe('group-a');
    expect(groups[0]!.steps.map(s => s.id)).toEqual(['s2', 's3']);
    expect(groups[1]!.group).toBe('group-b');
    expect(groups[1]!.steps.map(s => s.id)).toEqual(['s4', 's5']);
  });

  it('creates a group with a single step', () => {
    const steps: FlatStep[] = [
      makeStep('s1', 'solo-group'),
    ];

    const groups = buildConcurrentGroups(steps);

    expect(groups).toHaveLength(1);
    expect(groups[0]!.group).toBe('solo-group');
    expect(groups[0]!.steps).toHaveLength(1);
    expect(groups[0]!.steps[0]!.id).toBe('s1');
  });

  it('handles non-adjacent groups with the same identifier as separate groups', () => {
    const steps: FlatStep[] = [
      makeStep('s1', 'parallel'),
      makeStep('s2'),
      makeStep('s3', 'parallel'),
    ];

    const groups = buildConcurrentGroups(steps);

    expect(groups).toHaveLength(2);
    expect(groups[0]!.steps.map(s => s.id)).toEqual(['s1']);
    expect(groups[1]!.steps.map(s => s.id)).toEqual(['s3']);
  });

  it('preserves step order within a group', () => {
    const steps: FlatStep[] = [
      makeStep('s1', 'g'),
      makeStep('s2', 'g'),
      makeStep('s3', 'g'),
    ];

    const groups = buildConcurrentGroups(steps);

    expect(groups).toHaveLength(1);
    expect(groups[0]!.steps.map(s => s.id)).toEqual(['s1', 's2', 's3']);
  });

  it('handles all steps in one group', () => {
    const steps: FlatStep[] = [
      makeStep('s1', 'all-parallel'),
      makeStep('s2', 'all-parallel'),
      makeStep('s3', 'all-parallel'),
    ];

    const groups = buildConcurrentGroups(steps);

    expect(groups).toHaveLength(1);
    expect(groups[0]!.steps).toHaveLength(3);
  });
});
