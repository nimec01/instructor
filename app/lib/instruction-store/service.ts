import type { Instruction } from '../instruction/schema';
import type { InstructionRepository } from './repository';
import type { InstructionRecord } from './types';
import { v7 as uuidv7 } from 'uuid';
import { parseInstruction, serializeInstruction } from '../instruction/yaml';
import { extractInstructionMetadata } from './metadata';

export interface CreateInstructionInput {
  yaml: string;
  draftId?: string;
  id?: string;
  ownerId?: string | null;
}

export interface UpdateInstructionInput {
  yaml: string;
  draftId?: string;
}

export type StoreErrorCode
  = | 'missing_yaml'
    | 'invalid_yaml'
    | 'not_found'
    | 'media_invalid'
    | 'unresolved_reference'
    | 'invalid_nested_instruction';

export type StoreResult<T>
  = | { ok: true; data: T; cleanupObjectKeys?: string[] }
    | { ok: false; error: { code: StoreErrorCode } };

type ParsedYaml = { ok: true; instruction: Instruction } | { ok: false; code: StoreErrorCode };
type NestedInstructionError = Extract<StoreErrorCode, 'unresolved_reference' | 'invalid_nested_instruction'>;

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

function getAssetIds(instruction: Instruction): string[] {
  return [
    ...new Set(instruction.steps.flatMap(step => [step.image, step.video].filter((id): id is string => Boolean(id)))),
  ];
}

async function validateNestedInstructions(
  repository: InstructionRepository,
  instruction: Instruction,
): Promise<NestedInstructionError | null> {
  const pendingIds = instruction.steps
    .map(step => step.instruction)
    .filter((id): id is string => Boolean(id));
  const resolvedIds = new Set<string>();

  while (pendingIds.length > 0) {
    const id = pendingIds.shift()!;
    if (resolvedIds.has(id)) {
      continue;
    }
    resolvedIds.add(id);

    const record = await repository.getById(id);
    if (!record) {
      return 'unresolved_reference';
    }

    for (const step of record.instruction.steps) {
      if (step.instruction) {
        pendingIds.push(step.instruction);
      }
    }
  }

  return null;
}

async function saveInstructionRecord(
  repository: InstructionRepository,
  record: InstructionRecord,
  mode: 'create' | 'update',
  instruction: Instruction,
  assetIds: string[],
  draftId?: string,
): Promise<{ ok: true; record: InstructionRecord; cleanupObjectKeys: string[] } | { ok: false; code: StoreErrorCode }> {
  const nestedError = await validateNestedInstructions(repository, instruction);
  if (nestedError) {
    return { ok: false, code: nestedError };
  }

  if (repository.saveWithMedia) {
    return repository.saveWithMedia(record, { mode, assetIds, draftId });
  }

  if (assetIds.length > 0) {
    return { ok: false, code: 'media_invalid' };
  }

  const saved = mode === 'create'
    ? await repository.create(record)
    : await repository.update(record);

  if (!saved)
    return { ok: false, code: 'not_found' };

  return { ok: true, record: saved, cleanupObjectKeys: [] };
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
    id: input.id ?? uuidv7(),
    ownerId: input.ownerId ?? null,
    instruction: parsed.instruction,
    yaml: serializeInstruction(parsed.instruction),
    ...extractInstructionMetadata(parsed.instruction),
    createdAt: now,
    updatedAt: now,
  };

  const saved = await saveInstructionRecord(
    repository,
    record,
    'create',
    parsed.instruction,
    getAssetIds(parsed.instruction),
    input.draftId,
  );
  if (!saved.ok) {
    return {
      ok: false,
      error: { code: saved.code },
    };
  }

  return {
    ok: true,
    data: saved.record,
    ...(saved.cleanupObjectKeys.length > 0
      ? { cleanupObjectKeys: saved.cleanupObjectKeys }
      : {}),
  };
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

  const duplicated: Instruction = {
    ...source.instruction,
    name: `Copy of ${source.instruction.name}`,
  };

  const record: InstructionRecord = {
    id: uuidv7(),
    instruction: duplicated,
    yaml: serializeInstruction(duplicated),
    ...extractInstructionMetadata(duplicated),
    createdAt: now,
    updatedAt: now,
  };

  const duplicatedAssetIds = getAssetIds(duplicated);
  const saved = await saveInstructionRecord(repository, record, 'create', duplicated, duplicatedAssetIds);
  if (!saved.ok) {
    return {
      ok: false,
      error: { code: saved.code },
    };
  }

  return {
    ok: true,
    data: saved.record,
    ...(saved.cleanupObjectKeys.length > 0
      ? { cleanupObjectKeys: saved.cleanupObjectKeys }
      : {}),
  };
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

  const updatedRecord: InstructionRecord = {
    ...existing,
    instruction: parsed.instruction,
    yaml: serializeInstruction(parsed.instruction),
    ...extractInstructionMetadata(parsed.instruction),
    updatedAt: now,
  };

  const saved = await saveInstructionRecord(
    repository,
    updatedRecord,
    'update',
    parsed.instruction,
    getAssetIds(parsed.instruction),
    input.draftId,
  );
  if (!saved.ok) {
    return {
      ok: false,
      error: { code: saved.code },
    };
  }

  return {
    ok: true,
    data: saved.record,
    ...(saved.cleanupObjectKeys.length > 0
      ? { cleanupObjectKeys: saved.cleanupObjectKeys }
      : {}),
  };
}

export async function deleteInstruction(
  repository: InstructionRepository,
  id: string,
): Promise<StoreResult<undefined>> {
  const removed = repository.deleteWithMedia
    ? await repository.deleteWithMedia(id)
    : { deleted: await repository.delete(id), objectKeys: [] };

  if (!removed.deleted) {
    return {
      ok: false,
      error: { code: 'not_found' },
    };
  }

  return {
    ok: true,
    data: undefined,
    ...(removed.objectKeys.length > 0
      ? { cleanupObjectKeys: removed.objectKeys }
      : {}),
  };
}
