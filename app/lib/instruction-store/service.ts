import type { Instruction } from '../instruction/schema';
import type { InstructionRepository } from './repository';
import type { InstructionRecord } from './types';
import { v7 as uuidv7 } from 'uuid';
import { parseInstruction, serializeInstruction } from '../instruction/yaml';
import { latestCascadingTimestamp, nextCascadingTimestamp } from './cascading-timestamp';
import { extractInstructionMetadata } from './metadata';

export interface CreateInstructionInput {
  yaml: string;
  draftId?: string;
  id?: string;
  ownerId?: string | null;
  allowReference?: boolean;
}

export interface UpdateInstructionInput {
  yaml: string;
  draftId?: string;
  allowReference?: boolean;
}

export interface DuplicateInstructionOptions {
  id?: string;
  ownerId?: string | null;
  draftId?: string;
  mediaIdMapping?: Record<string, string>;
  now?: Date;
}

export type StoreErrorCode
  = | 'missing_yaml'
    | 'invalid_yaml'
    | 'not_found'
    | 'media_invalid'
    | 'unresolved_reference'
    | 'invalid_nested_instruction'
    | 'reference_permission_denied'
    | 'cyclic_reference';

export type StoreResult<T>
  = | { ok: true; data: T; cleanupObjectKeys?: string[] }
    | { ok: false; error: { code: StoreErrorCode } };

type ParsedYaml = { ok: true; instruction: Instruction } | { ok: false; code: StoreErrorCode };
type NestedInstructionError = Extract<StoreErrorCode, 'unresolved_reference' | 'invalid_nested_instruction'>;
type NestedInstructionValidationError = NestedInstructionError | 'reference_permission_denied' | 'cyclic_reference';
type NestedInstructionValidationResult
  = { ok: true; referencedTimestamps: Array<Date | string> }
    | { ok: false; code: NestedInstructionValidationError };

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
  rootId: string,
): Promise<NestedInstructionValidationResult> {
  const pending = instruction.steps
    .map(step => step.instruction)
    .filter((id): id is string => Boolean(id))
    .reverse()
    .map(id => ({ id, exiting: false }));
  const visitingIds = new Set([rootId]);
  const resolvedIds = new Set<string>();
  const referencedTimestamps = new Map<string, Date | string>();

  while (pending.length > 0) {
    const current = pending.pop()!;
    if (current.exiting) {
      visitingIds.delete(current.id);
      resolvedIds.add(current.id);
      continue;
    }

    if (visitingIds.has(current.id))
      return { ok: false, code: 'cyclic_reference' };
    if (resolvedIds.has(current.id))
      continue;

    const access = repository.getByIdForReference
      ? await repository.getByIdForReference(current.id)
      : await repository.getById(current.id).then((record) => {
          if (!record)
            return { status: 'not_found' as const };
          if (!(record.permissions?.canReference ?? (record.allowReference === true)))
            return { status: 'forbidden' as const };
          return { status: 'allowed' as const, record };
        });
    if (access.status === 'not_found' || access.status === 'deleted') {
      return { ok: false, code: 'unresolved_reference' };
    }
    if (access.status === 'forbidden')
      return { ok: false, code: 'reference_permission_denied' };

    referencedTimestamps.set(current.id, access.record.cascadingUpdatedAt);
    visitingIds.add(current.id);
    pending.push({ id: current.id, exiting: true });
    const children = access.record.instruction.steps
      .map(step => step.instruction)
      .filter((id): id is string => Boolean(id))
      .reverse();
    pending.push(...children.map(id => ({ id, exiting: false })));
  }

  return {
    ok: true,
    referencedTimestamps: [
      ...referencedTimestamps.values(),
    ],
  };
}

async function saveInstructionRecord(
  repository: InstructionRepository,
  record: InstructionRecord,
  mode: 'create' | 'update',
  instruction: Instruction,
  assetIds: string[],
  draftId?: string,
): Promise<{ ok: true; record: InstructionRecord; cleanupObjectKeys: string[] } | { ok: false; code: StoreErrorCode }> {
  const validation = await validateNestedInstructions(repository, instruction, record.id);
  if (!validation.ok) {
    return { ok: false, code: validation.code };
  }
  const recordToSave = {
    ...record,
    cascadingUpdatedAt: latestCascadingTimestamp(record.cascadingUpdatedAt, validation.referencedTimestamps),
  };

  if (repository.saveWithMedia) {
    return repository.saveWithMedia(recordToSave, { mode, assetIds, draftId });
  }

  if (assetIds.length > 0) {
    return { ok: false, code: 'media_invalid' };
  }

  const saved = mode === 'create'
    ? await repository.create(recordToSave)
    : await repository.update(recordToSave);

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
    allowReference: input.allowReference ?? false,
    instruction: parsed.instruction,
    yaml: serializeInstruction(parsed.instruction),
    ...extractInstructionMetadata(parsed.instruction),
    createdAt: now,
    updatedAt: now,
    cascadingUpdatedAt: now,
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
  options: DuplicateInstructionOptions = {},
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
    steps: source.instruction.steps.map(step => ({
      ...step,
      ...(step.image
        ? { image: options.mediaIdMapping?.[step.image] ?? step.image }
        : {}),
      ...(step.video
        ? { video: options.mediaIdMapping?.[step.video] ?? step.video }
        : {}),
    })),
  };

  const now = options.now ?? new Date();
  const record: InstructionRecord = {
    id: options.id ?? uuidv7(),
    ownerId: options.ownerId ?? null,
    instruction: duplicated,
    yaml: serializeInstruction(duplicated),
    ...extractInstructionMetadata(duplicated),
    createdAt: now,
    updatedAt: now,
    cascadingUpdatedAt: now,
  };

  const duplicatedAssetIds = getAssetIds(duplicated);
  const saved = await saveInstructionRecord(repository, record, 'create', duplicated, duplicatedAssetIds, options.draftId);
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
  if (input.allowReference !== undefined
    && existing.permissions
    && !existing.permissions.manageSharing) {
    return {
      ok: false,
      error: { code: 'reference_permission_denied' },
    };
  }

  const updatedRecord: InstructionRecord = {
    ...existing,
    allowReference: input.allowReference ?? existing.allowReference ?? false,
    instruction: parsed.instruction,
    yaml: serializeInstruction(parsed.instruction),
    ...extractInstructionMetadata(parsed.instruction),
    updatedAt: now,
    cascadingUpdatedAt: nextCascadingTimestamp(existing.cascadingUpdatedAt, now),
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
