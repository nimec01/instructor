import type { InstructionRecord } from './types';

/**
 * Thin persistence seam over the instruction store. Implementations decide how
 * records are stored (in-memory, Drizzle over libSQL, and so on). The concrete
 * driver stays swappable behind this interface.
 */
export interface InstructionRepository {
  list: () => Promise<InstructionRecord[]>;
  getById: (id: string) => Promise<InstructionRecord | null>;
  create: (record: InstructionRecord) => Promise<InstructionRecord>;
  update: (record: InstructionRecord) => Promise<InstructionRecord | null>;
  delete: (id: string) => Promise<boolean>;
}
