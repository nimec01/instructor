import type { FlatStep, FlattenResult, InstructionResolver } from './types';
import type { InstructionBase } from '~/lib/instruction/schema';
import { parseDuration } from '~/lib/instruction/duration';

export function flattenSteps(
  instruction: InstructionBase,
  resolve: InstructionResolver,
): FlattenResult {
  return flattenInstruction(instruction, resolve, new Set());
}

function toFlatStep(step: InstructionBase['steps'][number], instructionId: string): FlatStep {
  const flatStep: FlatStep = {
    id: step.id,
    text: step.text,
    originInstructionId: instructionId,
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
  resolve: InstructionResolver,
  resolvedIds: Set<string>,
): FlattenResult {
  const flatSteps: FlatStep[] = [];

  for (const step of instruction.steps) {
    if (!step.instruction) {
      flatSteps.push(toFlatStep(step, instruction.id));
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

    const childResult = flattenInstruction(nested, resolve, childResolvedIds);
    if (!childResult.ok) {
      return childResult;
    }

    let childSteps = childResult.data;

    if (step.duration && childSteps.length > 0 && childSteps[0]!.duration === undefined) {
      childSteps = [
        { ...childSteps[0]!, duration: parseDuration(step.duration) },
        ...childSteps.slice(1),
      ];
    }

    flatSteps.push(...childSteps);
  }

  return { ok: true, data: flatSteps };
}
