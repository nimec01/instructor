import { parseInstruction } from '~/lib/instruction/yaml';

export interface InstructionSummary {
  id: string;
  name: string;
  type?: string;
  tags?: string[];
  stepCount: number;
  estimatedDuration?: string;
}

interface InstructionLike {
  id: string;
  yaml: string;
}

export function buildSummaries(records: InstructionLike[]): InstructionSummary[] {
  return records
    .map(record => buildSummary(record))
    .filter((s): s is InstructionSummary => s !== null);
}

function buildSummary(record: InstructionLike): InstructionSummary | null {
  const result = parseInstruction(record.yaml);
  if (!result.ok) {
    return null;
  }
  const { name, type, tags, steps, estimated_duration } = result.data;
  return {
    id: record.id,
    name,
    type,
    tags,
    stepCount: steps.length,
    estimatedDuration: estimated_duration,
  };
}
