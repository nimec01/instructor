import type { InstructionRepository } from './repository';
import type { InstructionRecord } from './types';
import type { Instruction } from '~/lib/instruction/schema';
import { v7 as uuidv7 } from 'uuid';
import { parseInstruction, serializeInstruction } from '~/lib/instruction/yaml';
import { extractInstructionMetadata } from './metadata';

export interface CreateInstructionInput {
  yaml: string;
}

export interface UpdateInstructionInput {
  yaml: string;
}

export type StoreErrorCode = 'missing_yaml' | 'invalid_yaml' | 'not_found';

export type StoreResult<T> = { ok: true; data: T } | { ok: false; error: { code: StoreErrorCode } };

type ParsedYaml = { ok: true; instruction: Instruction } | { ok: false; code: StoreErrorCode };

// The YAML document is the single source of truth: writes only accept YAML,
// parse and validate it, and derive the mirrored metadata columns from it.
function parseYamlForWrite(yaml: string): ParsedYaml {
  if (yaml.length === 0) {
    return { ok: false, code: 'missing_yaml' };
  }

  const result = parseInstruction(yaml);
  if (!result.ok) {
    return { ok: false, code: 'invalid_yaml' };
  }

  return { ok: true, instruction: result.data };
}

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
    return {
      ok: false,
      error: { code: 'not_found' },
    };
  }

  return { ok: true, data: record };
}

export async function createInstruction(
  repository: InstructionRepository,
  input: CreateInstructionInput,
  now: Date = new Date(),
): Promise<StoreResult<InstructionRecord>> {
  const parsed = parseYamlForWrite(input.yaml);

  if (!parsed.ok) {
    return {
      ok: false,
      error: { code: parsed.code },
    };
  }

  const record: InstructionRecord = {
    id: uuidv7(),
    yaml: input.yaml,
    ...extractInstructionMetadata(parsed.instruction),
    createdAt: now,
    updatedAt: now,
  };

  const created = await repository.create(record);

  return { ok: true, data: created };
}

export async function duplicateInstruction(
  repository: InstructionRepository,
  id: string,
  now: Date = new Date(),
): Promise<StoreResult<InstructionRecord>> {
  const source = await repository.getById(id);

  if (!source) {
    return {
      ok: false,
      error: { code: 'not_found' },
    };
  }

  const parsed = parseYamlForWrite(source.yaml);

  if (!parsed.ok) {
    return {
      ok: false,
      error: { code: parsed.code },
    };
  }

  const duplicated = {
    ...parsed.instruction,
    name: `Copy of ${parsed.instruction.name}`,
  };

  const record: InstructionRecord = {
    id: uuidv7(),
    yaml: serializeInstruction(duplicated),
    ...extractInstructionMetadata(duplicated),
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
  const parsed = parseYamlForWrite(input.yaml);

  if (!parsed.ok) {
    return {
      ok: false,
      error: { code: parsed.code },
    };
  }

  const existing = await repository.getById(id);

  if (!existing) {
    return {
      ok: false,
      error: { code: 'not_found' },
    };
  }

  const updated = await repository.update({
    ...existing,
    yaml: input.yaml,
    ...extractInstructionMetadata(parsed.instruction),
    updatedAt: now,
  });

  if (!updated) {
    return {
      ok: false,
      error: { code: 'not_found' },
    };
  }

  return { ok: true, data: updated };
}

export async function deleteInstruction(
  repository: InstructionRepository,
  id: string,
): Promise<StoreResult<undefined>> {
  const removed = await repository.delete(id);

  if (!removed) {
    return {
      ok: false,
      error: { code: 'not_found' },
    };
  }

  return { ok: true, data: undefined };
}
