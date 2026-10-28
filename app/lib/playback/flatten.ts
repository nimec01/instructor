import type { FlatStep, FlattenResult, InstructionResolver } from './types';
import type { InstructionBase } from '~/lib/instruction/schema';
import { parseDuration } from '~/lib/instruction/duration';

// `ownerUuid` is the uuid of the instruction the step text belongs to: the root
// instruction for its own steps, and the referenced instruction's uuid for the
// steps that were expanded in place of a nested reference. Step ids are only
// unique within their owning instruction, so the owner uuid is what ties a flat
// step back to the document it came from.
export function flattenSteps(
  instruction: InstructionBase,
  ownerUuid: string,
  resolve: InstructionResolver,
): FlattenResult {
  return flattenInstruction(instruction, ownerUuid, resolve, new Set());
}

function toFlatStep(step: InstructionBase['steps'][number], ownerUuid: string, sourceStepIndex: number): FlatStep {
  const flatStep: FlatStep = {
    id: step.id ?? `step-${sourceStepIndex + 1}`,
    text: step.text,
    originInstructionId: ownerUuid,
  };

  if (step.duration !== undefined) {
    flatStep.duration = parseDuration(step.duration);
  }

  if (step.image !== undefined) {
    flatStep.image = step.image;
  }

  if (step.video !== undefined) {
    flatStep.video = step.video;
  }

  if (step.group !== undefined) {
    flatStep.group = step.group;
  }

  if (step.optional !== undefined) {
    flatStep.optional = step.optional;
  }

  return flatStep;
}

function flattenInstruction(
  instruction: InstructionBase,
  ownerUuid: string,
  resolve: InstructionResolver,
  resolvedIds: Set<string>,
): FlattenResult {
  const flatSteps: FlatStep[] = [];

  for (const [index, step] of instruction.steps.entries()) {
    if (!step.instruction) {
      flatSteps.push(toFlatStep(step, ownerUuid, index));
      continue;
    }

    if (resolvedIds.has(step.instruction)) {
      return {
        ok: false,
        error: {
          type: 'cycle_detected',
          instructionId: step.instruction,
          message: `Cycle detected: instruction "${step.instruction}" is already being resolved.`,
        },
      };
    }

    const nested = resolve(step.instruction);
    if (!nested) {
      return {
        ok: false,
        error: {
          type: 'unresolved_reference',
          instructionId: step.instruction,
          message: `Unresolved reference: instruction "${step.instruction}" could not be found.`,
        },
      };
    }

    const childResolvedIds = new Set(resolvedIds);
    childResolvedIds.add(step.instruction);

    const childResult = flattenInstruction(nested, step.instruction, resolve, childResolvedIds);
    if (!childResult.ok) {
      return childResult;
    }

    let childSteps = childResult.data;

    if (step.duration && childSteps.length > 0 && childSteps[0]!.duration === undefined) {
      childSteps = [
        {
          ...childSteps[0]!,
          duration: parseDuration(step.duration),
        },
        ...childSteps.slice(1),
      ];
    }

    flatSteps.push(...childSteps);
  }

  return { ok: true, data: flatSteps };
}
