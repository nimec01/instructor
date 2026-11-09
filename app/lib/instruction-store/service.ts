import type { InstructionRepository } from './repository';
import type { InstructionRecord } from './types';
import type { Instruction } from '~/lib/instruction/schema';
import { v7 as uuidv7 } from 'uuid';
import { parseInstruction, serializeInstruction } from '~/lib/instruction/yaml';
import { extractInstructionMetadata } from './metadata';

export interface CreateInstructionInput {
  yaml: string;
  draftId?: string;
  id?: string;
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

    const parsed = parseInstruction(record.yaml);
    if (!parsed.ok) {
      return 'invalid_nested_instruction';
    }

    for (const step of parsed.data.steps) {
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
  assetIds: string[],
  draftId?: string,
): Promise<{ ok: true; record: InstructionRecord; cleanupObjectKeys: string[] } | { ok: false; code: 'not_found' | 'media_invalid' }> {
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

  const nestedError = await validateNestedInstructions(repository, parsed.instruction);
  if (nestedError) {
    return {
      ok: false,
      error: { code: nestedError },
    };
  }

  const record: InstructionRecord = {
    id: input.id ?? uuidv7(),
    yaml: input.yaml,
    ...extractInstructionMetadata(parsed.instruction),
    createdAt: now,
    updatedAt: now,
  };

  const saved = await saveInstructionRecord(
    repository,
    record,
    'create',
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

  const parsed = parseYamlForWrite(source.yaml);

  if (!parsed.ok) {
    return {
      ok: false,
      error: { code: parsed.code },
    };
  }

  const nestedError = await validateNestedInstructions(repository, parsed.instruction);
  if (nestedError) {
    return {
      ok: false,
      error: { code: nestedError },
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

  const duplicatedAssetIds = getAssetIds(duplicated);
  const saved = await saveInstructionRecord(repository, record, 'create', duplicatedAssetIds);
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

  const nestedError = await validateNestedInstructions(repository, parsed.instruction);
  if (nestedError) {
    return {
      ok: false,
      error: { code: nestedError },
    };
  }

  const updatedRecord: InstructionRecord = {
    ...existing,
    yaml: input.yaml,
    ...extractInstructionMetadata(parsed.instruction),
    updatedAt: now,
  };

  const saved = await saveInstructionRecord(
    repository,
    updatedRecord,
    'update',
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
