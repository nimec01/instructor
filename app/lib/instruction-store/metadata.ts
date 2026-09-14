import type { Instruction } from '~/lib/instruction/schema';

// The subset of an instruction that is mirrored into the `instructions`
// table so lists and lookups do not have to parse the stored YAML. The YAML
// document remains the source of truth; these columns are derived from it on
// every write and never edited independently.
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
