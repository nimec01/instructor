import type { InstructionRecord } from './types';

/**
 * Thin persistence seam over the instruction store. Implementations decide how
 * records are stored (in-memory, Drizzle over libSQL, and so on). The concrete
 * driver stays swappable behind this interface.
 */
export interface InstructionRepository {
  list: () => Promise<InstructionRecord[]>;
  getById: (id: string) => Promise<InstructionRecord | null>;
  getByIdForReference?: (id: string) => Promise<{
    status: 'allowed';
    record: InstructionRecord;
  } | {
    status: 'forbidden';
  } | {
    status: 'deleted';
  } | {
    status: 'not_found';
  }>;
  hasReferences?: (id: string) => Promise<boolean>;
  create: (record: InstructionRecord) => Promise<InstructionRecord>;
  update: (record: InstructionRecord) => Promise<InstructionRecord | null>;
  delete: (id: string) => Promise<boolean>;
  saveWithMedia?: (
    record: InstructionRecord,
    options: {
      mode: 'create' | 'update';
      assetIds: string[];
      draftId?: string;
    },
  ) => Promise<{
    ok: true;
    record: InstructionRecord;
    cleanupObjectKeys: string[];
  } | {
    ok: false;
    code: 'not_found' | 'media_invalid' | 'cyclic_reference';
  }>;
  deleteWithMedia?: (id: string) => Promise<{
    deleted: boolean;
    objectKeys: string[];
  }>;
}
