import type { Instruction } from '../instruction/schema';

// The searchable metadata stored alongside the structured instruction.
export interface InstructionMetadata {
  name: string;
  type: string | null;
  tags: string[] | null;
  stepCount: number;
  estimatedDuration: string | null;
}

export function extractInstructionMetadata(instruction: Instruction): InstructionMetadata {
  return {
    name: instruction.name,
    type: instruction.type ?? null,
    tags: instruction.tags ?? null,
    stepCount: instruction.steps.length,
    estimatedDuration: instruction.estimated_duration ?? null,
  };
}
