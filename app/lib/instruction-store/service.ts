import type { InstructionRepository } from './repository';
import type { InstructionRecord } from './types';

export interface CreateInstructionInput {
  id: string;
  yaml: string;
}

export interface UpdateInstructionInput {
  yaml: string;
}

export type StoreErrorCode = 'missing_id' | 'missing_yaml' | 'not_found' | 'conflict';

export type StoreResult<T> = { ok: true; data: T } | { ok: false; error: { code: StoreErrorCode } };

export async function listInstructions(
  repository: InstructionRepository,
): Promise<InstructionRecord[]> {
  return repository.list();
}

export async function getInstruction(
  repository: InstructionRepository,
  id: string,
): Promise<StoreResult<InstructionRecord>> {
  const record = await repository.getById(id);

  if (!record) {
    return { ok: false, error: { code: 'not_found' } };
  }

  return { ok: true, data: record };
}

export async function createInstruction(
  repository: InstructionRepository,
  input: CreateInstructionInput,
  now: Date = new Date(),
): Promise<StoreResult<InstructionRecord>> {
  if (input.id.length === 0) {
    return { ok: false, error: { code: 'missing_id' } };
  }

  if (input.yaml.length === 0) {
    return { ok: false, error: { code: 'missing_yaml' } };
  }

  if (await repository.getById(input.id)) {
    return { ok: false, error: { code: 'conflict' } };
  }

  const record: InstructionRecord = {
    id: input.id,
    yaml: input.yaml,
    createdAt: now,
    updatedAt: now,
  };

  const created = await repository.create(record);

  return { ok: true, data: created };
}

export async function updateInstruction(
  repository: InstructionRepository,
  id: string,
  input: UpdateInstructionInput,
  now: Date = new Date(),
): Promise<StoreResult<InstructionRecord>> {
  if (input.yaml.length === 0) {
    return { ok: false, error: { code: 'missing_yaml' } };
  }

  const existing = await repository.getById(id);

  if (!existing) {
    return { ok: false, error: { code: 'not_found' } };
  }

  const updated = await repository.update({ ...existing, yaml: input.yaml, updatedAt: now });

  if (!updated) {
    return { ok: false, error: { code: 'not_found' } };
  }

  return { ok: true, data: updated };
}

export async function deleteInstruction(
  repository: InstructionRepository,
  id: string,
): Promise<StoreResult<undefined>> {
  const removed = await repository.delete(id);

  if (!removed) {
    return { ok: false, error: { code: 'not_found' } };
  }

  return { ok: true, data: undefined };
}
