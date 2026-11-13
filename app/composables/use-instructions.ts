import type { InstructionPermissions, InstructionRecord } from '~/lib/instruction-store/types';
import { parseDuration } from '~/lib/instruction/duration';

export interface InstructionSummary {
  id: string;
  name: string;
  type?: string;
  tags?: string[];
  stepCount: number;
  estimatedDuration?: string;
  permissions?: InstructionPermissions;
}

export type DurationRange = 'under15' | '15to30' | '30to60' | 'over60';

export interface SummaryFilters {
  query?: string;
  tags?: string[];
  durationRange?: DurationRange;
}

// Summaries map directly from the indexed metadata fields; the structured
// instruction is not parsed here because those fields are updated on every write.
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

  if (record.permissions)
    summary.permissions = record.permissions;

  return summary;
}

export const DURATION_RANGES: DurationRange[] = [
  'under15',
  '15to30',
  '30to60',
  'over60',
];

// A range is an open lower bound (excluded) and a closed upper bound (included),
// so a duration of exactly 15m falls into the "under15" range and 30m into "15to30".
interface DurationRangeOption {
  min?: number;
  max?: number;
}

const DURATION_RANGE_OPTIONS: Record<DurationRange, DurationRangeOption> = {
  'under15': { max: 15 * 60 },
  '15to30': { min: 15 * 60, max: 30 * 60 },
  '30to60': { min: 30 * 60, max: 60 * 60 },
  'over60': { min: 60 * 60 },
};

export function filterSummaries(summaries: InstructionSummary[], filters: SummaryFilters): InstructionSummary[] {
  const query = filters.query?.trim().toLowerCase() ?? '';
  const tags = filters.tags ?? [];

  return summaries.filter((summary) => {
    if (query && !summary.name.toLowerCase().includes(query)) {
      return false;
    }

    if (tags.length > 0) {
      const summaryTags = summary.tags ?? [];
      if (!tags.every(tag => summaryTags.includes(tag))) {
        return false;
      }
    }

    if (filters.durationRange) {
      const seconds = summary.estimatedDuration
        ? parseDurationSeconds(summary.estimatedDuration)
        : null;
      if (seconds === null || !matchesDurationRange(seconds, DURATION_RANGE_OPTIONS[filters.durationRange])) {
        return false;
      }
    }

    return true;
  });
}

function parseDurationSeconds(value: string): number | null {
  try {
    return parseDuration(value);
  } catch {
    return null;
  }
}

function matchesDurationRange(seconds: number, range: DurationRangeOption): boolean {
  if (range.min !== undefined && seconds <= range.min) {
    return false;
  }

  if (range.max !== undefined && seconds > range.max) {
    return false;
  }

  return true;
}
