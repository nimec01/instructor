import type { InstructionRecord } from '~/lib/instruction-store/types';

export interface InstructionSummary {
  id: string;
  name: string;
  type?: string;
  tags?: string[];
  stepCount: number;
  estimatedDuration?: string;
}

// Summaries map directly from the mirrored columns; the stored YAML is not
// parsed here because the database mirrors the derived metadata on every write.
export function buildSummaries(records: InstructionRecord[]): InstructionSummary[] {
  return records.map(record => buildSummary(record));
}

function buildSummary(record: InstructionRecord): InstructionSummary {
  const summary: InstructionSummary = {
    id: record.id,
    name: record.name,
    stepCount: record.stepCount,
  };

  if (record.type) {
    summary.type = record.type;
  }

  if (record.tags) {
    summary.tags = record.tags;
  }

  if (record.estimatedDuration) {
    summary.estimatedDuration = record.estimatedDuration;
  }

  return summary;
}
