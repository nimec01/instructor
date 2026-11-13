import type { Step } from '../../app/lib/instruction/schema';
import type { instructionStepsTable } from './schema';

type InstructionStepInsert = typeof instructionStepsTable.$inferInsert;

export function instructionStepsToRows(instructionId: string, steps: Step[]): InstructionStepInsert[] {
  return steps.map((step, position) => ({
    instructionId,
    position,
    stepId: step.id ?? null,
    text: step.text,
    duration: step.duration ?? null,
    image: step.image ?? null,
    video: step.video ?? null,
    instruction: step.instruction ?? null,
    syncEnd: step.sync_end ?? false,
    group: step.group ?? null,
    optional: step.optional ?? false,
  }));
}
