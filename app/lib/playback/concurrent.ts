import type { ConcurrentGroup, FlatStep } from './types';

export function buildConcurrentGroups(flatSteps: FlatStep[]): ConcurrentGroup[] {
  const groups: ConcurrentGroup[] = [];

  let i = 0;
  while (i < flatSteps.length) {
    const step = flatSteps[i]!;

    if (step.group === undefined) {
      i++;
      continue;
    }

    const groupSteps: FlatStep[] = [];
    const group = step.group;

    while (i < flatSteps.length && flatSteps[i]!.group === group) {
      groupSteps.push(flatSteps[i]!);
      i++;
    }

    groups.push({ group, steps: groupSteps });
  }

  return groups;
}
