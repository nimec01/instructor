import type { FlatStep, InstructionResolver, PlaybackPlan, PlaybackPlanResult } from './types';
import type { InstructionBase } from '~/lib/instruction/schema';
import { parseDuration } from '~/lib/instruction/duration';
import { buildConcurrentGroups } from './concurrent';
import { flattenSteps } from './flatten';

export function buildPlaybackPlan(
  instruction: InstructionBase,
  ownerUuid: string,
  resolve: InstructionResolver,
): PlaybackPlanResult {
  const flattened = flattenSteps(instruction, ownerUuid, resolve);

  if (!flattened.ok) {
    return { ok: false, kind: 'flatten_error', error: flattened.error };
  }

  const estimatedDuration = instruction.estimated_duration
    ? parseDuration(instruction.estimated_duration)
    : undefined;

  const flatSteps = flattened.data;
  applySyncEnd(flatSteps, instruction, resolve, estimatedDuration);

  const plan: PlaybackPlan = {
    flatSteps,
    concurrentGroups: buildConcurrentGroups(flatSteps),
  };

  if (estimatedDuration !== undefined) {
    plan.estimatedDuration = estimatedDuration;
  }

  return { ok: true, kind: 'plan', data: plan };
}

function applySyncEnd(
  flatSteps: FlatStep[],
  instruction: InstructionBase,
  resolve: InstructionResolver,
  parentDuration: number | undefined,
): void {
  for (const step of instruction.steps) {
    if (!step.instruction || !step.sync_end) {
      continue;
    }

    const nested = resolve(step.instruction);
    if (!nested || !nested.estimated_duration || parentDuration === undefined) {
      continue;
    }

    const nestedDuration = parseDuration(nested.estimated_duration);
    const offset = parentDuration - nestedDuration;

    // A step references the nested document by uuid; the reference is what
    // the expanded steps are attributed to. Schedule only its first step.
    const firstNestedStep = flatSteps.find(flatStep => flatStep.originInstructionId === step.instruction);
    if (firstNestedStep) {
      firstNestedStep.syncStartOffset = offset;
    }
  }
}
