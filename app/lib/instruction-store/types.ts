import type { Instruction } from '../instruction/schema';

export interface InstructionRecord {
  id: string;
  ownerId?: string | null;
  allowReference?: boolean;
  permissions?: InstructionPermissions;
  instruction: Instruction;
  // Generated from structured data for API export; never persisted as authored source.
  yaml: string;
  name: string;
  type?: string | null;
  tags?: string[] | null;
  stepCount: number;
  estimatedDuration?: string | null;
  // Dates arrive as strings once serialized over the wire (Nuxt SSR payload);
  // nothing on the client reads these, so accept either representation.
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface InstructionPermissions {
  view: boolean;
  edit: boolean;
  duplicate: boolean;
  delete: boolean;
  manageSharing: boolean;
  canReference?: boolean;
  inUse?: boolean;
}
