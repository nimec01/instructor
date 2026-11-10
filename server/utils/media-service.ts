import type { MediaAssetRepository } from '../db/media-assets';
import type { MediaAssetRow } from '../db/schema';
import type { MediaStorage } from './media-storage';
import type { InstructionRepository } from '~/lib/instruction-store/repository';
import { v7 as uuidv7 } from 'uuid';
import { MediaAssetIdSchema } from '~/lib/instruction/schema';
import { parseInstruction, serializeInstruction } from '~/lib/instruction/yaml';

const IMAGE_LIMIT = 20 * 1024 * 1024;
const VIDEO_LIMIT = 200 * 1024 * 1024;
const UPLOAD_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
]);

export class MediaServiceError extends Error {
  constructor(
    readonly statusCode: number,
    message: string,
  ) {
    super(message);
    this.name = 'MediaServiceError';
  }
}

export interface UploadIntentInput {
  filename: unknown;
  contentType: unknown;
  size: unknown;
  draftId: unknown;
  instructionId?: unknown;
}

export interface MediaReference {
  instructionId: unknown;
  assetId: unknown;
}

export async function createUploadIntent(
  input: UploadIntentInput,
  instructionRepository: InstructionRepository,
  mediaRepository: MediaAssetRepository,
  storage: MediaStorage,
) {
  if (typeof input.filename !== 'string' || input.filename.trim().length === 0 || input.filename.length > 255) {
    throw new MediaServiceError(400, 'A filename of at most 255 characters is required');
  }
  if (typeof input.contentType !== 'string' || !UPLOAD_TYPES.has(input.contentType)) {
    throw new MediaServiceError(400, 'The media content type is not supported');
  }
  if (!Number.isSafeInteger(input.size) || typeof input.size !== 'number' || input.size < 1) {
    throw new MediaServiceError(400, 'A positive file size is required');
  }
  const maximumSize = input.contentType.startsWith('video/')
    ? VIDEO_LIMIT
    : IMAGE_LIMIT;
  if (input.size > maximumSize)
    throw new MediaServiceError(413, 'The file exceeds the maximum size for this media type');
  const parsedDraftId = MediaAssetIdSchema.safeParse(input.draftId);
  if (!parsedDraftId.success)
    throw new MediaServiceError(400, 'A valid draft ID is required');
  if (input.instructionId !== undefined) {
    const instruction = typeof input.instructionId === 'string'
      ? await instructionRepository.getById(input.instructionId)
      : null;
    if (!instruction || (instruction.permissions && !instruction.permissions.edit))
      throw new MediaServiceError(404, 'Instruction not found');
  }

  await cleanupExpiredMedia(mediaRepository, storage);

  const id = uuidv7();
  const objectKey = `assets/${uuidv7()}`;
  const targetInstructionId = typeof input.instructionId === 'string'
    ? input.instructionId
    : null;
  const now = new Date();
  await mediaRepository.create({
    id,
    instructionId: null,
    draftId: parsedDraftId.data,
    targetInstructionId,
    objectKey,
    originalFilename: input.filename,
    contentType: input.contentType,
    size: input.size,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  });

  return {
    assetId: id,
    uploadUrl: await storage.createUploadUrl(objectKey, input.contentType),
    requiredHeaders: { 'Content-Type': input.contentType },
  };
}

export async function completeUpload(
  assetId: string,
  draftId: unknown,
  mediaRepository: MediaAssetRepository,
  storage: MediaStorage,
) {
  const asset = await mediaRepository.getById(assetId);
  if (!asset || asset.draftId !== draftId)
    throw new MediaServiceError(404, 'Upload was not found for this draft');
  if (asset.status === 'ready') {
    return {
      assetId: asset.id,
      contentType: asset.contentType,
      previewUrl: await storage.createReadUrl(asset.objectKey, asset.contentType),
    };
  }
  if (asset.status !== 'pending')
    throw new MediaServiceError(409, 'Upload is not waiting for completion');

  const { size } = await storage.getObjectInfo(asset.objectKey);
  const maximumSize = asset.contentType.startsWith('video/')
    ? VIDEO_LIMIT
    : IMAGE_LIMIT;
  if (size !== asset.size || size > maximumSize) {
    await discardAsset(asset, mediaRepository, storage);
    throw new MediaServiceError(400, 'Uploaded file size does not match the declared size');
  }

  const signature = await storage.readObjectPrefix(asset.objectKey, 16);
  const verifiedContentType = detectContentType(signature);
  if (!verifiedContentType || verifiedContentType !== asset.contentType) {
    await discardAsset(asset, mediaRepository, storage);
    throw new MediaServiceError(400, 'Uploaded file signature does not match its declared media type');
  }

  const updated = await mediaRepository.markReady(asset.id, verifiedContentType, size);
  if (!updated)
    throw new MediaServiceError(409, 'Upload changed before completion');

  return {
    assetId: asset.id,
    contentType: verifiedContentType,
    previewUrl: await storage.createReadUrl(asset.objectKey, verifiedContentType),
  };
}

function detectContentType(bytes: Uint8Array): string | undefined {
  if (bytes.length >= 3 && bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF)
    return 'image/jpeg';
  if (bytes.length >= 8 && [
    0x89,
    0x50,
    0x4E,
    0x47,
    0x0D,
    0x0A,
    0x1A,
    0x0A,
  ].every((byte, i) => bytes[i] === byte)) {
    return 'image/png';
  }
  if (bytes.length >= 6 && ascii(bytes, 0, 3) === 'GIF' && (ascii(bytes, 3, 3) === '87a' || ascii(bytes, 3, 3) === '89a'))
    return 'image/gif';
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP')
    return 'image/webp';
  if (bytes.length >= 4 && bytes[0] === 0x1A && bytes[1] === 0x45 && bytes[2] === 0xDF && bytes[3] === 0xA3)
    return 'video/webm';
  if (bytes.length >= 8 && ascii(bytes, 4, 4) === 'ftyp')
    return 'video/mp4';
  return undefined;
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

async function discardAsset(
  asset: MediaAssetRow,
  mediaRepository: MediaAssetRepository,
  storage: MediaStorage,
): Promise<void> {
  await mediaRepository.markDeleting(asset.id);
  await storage.deleteObject(asset.objectKey);
  await mediaRepository.deleteById(asset.id);
}

export async function getInstructionMediaUrls(
  rootInstructionId: string,
  references: unknown,
  instructionRepository: InstructionRepository,
  mediaRepository: MediaAssetRepository,
  storage: MediaStorage,
): Promise<Record<string, string>> {
  if (!Array.isArray(references) || references.length > 4)
    throw new MediaServiceError(400, 'At most four media references may be requested');

  const requested = references as MediaReference[];
  if (requested.some(reference =>
    !reference
    || !MediaAssetIdSchema.safeParse(reference.assetId).success
    || typeof reference.instructionId !== 'string',
  )) {
    throw new MediaServiceError(400, 'Media references must include instruction and UUID asset IDs');
  }

  const reachableInstructionIds = await getReachableInstructionIds(rootInstructionId, instructionRepository);
  const rows = await mediaRepository.getByIds([
    ...new Set(requested.map(reference => reference.assetId as string)),
  ]);
  const byId = new Map(rows.map(row => [row.id, row]));
  const urls: Record<string, string> = {};

  for (const reference of requested) {
    const ownerId = reference.instructionId as string;
    const assetId = reference.assetId as string;
    const asset = byId.get(assetId);
    if (!reachableInstructionIds.has(ownerId) || !asset || asset.status !== 'ready' || asset.instructionId !== ownerId)
      throw new MediaServiceError(404, 'Media asset was not found for this instruction');
    urls[`${ownerId}:${assetId}`] = await storage.createReadUrl(asset.objectKey, asset.contentType);
  }

  return urls;
}

async function getReachableInstructionIds(
  rootInstructionId: string,
  instructionRepository: InstructionRepository,
): Promise<Set<string>> {
  const reachable = new Set<string>();
  const queue = [rootInstructionId];

  while (queue.length > 0) {
    const instructionId = queue.shift()!;
    if (reachable.has(instructionId))
      continue;
    reachable.add(instructionId);

    const record = await instructionRepository.getById(instructionId);
    if (!record)
      throw new MediaServiceError(404, 'Instruction not found');
    const parsed = parseInstruction(record.yaml);
    if (!parsed.ok)
      throw new MediaServiceError(409, `Instruction ${instructionId} contains invalid YAML`);

    for (const step of parsed.data.steps) {
      if (step.instruction && !reachable.has(step.instruction))
        queue.push(step.instruction);
    }
  }

  return reachable;
}

export async function cleanupExpiredMedia(
  mediaRepository: MediaAssetRepository,
  storage: MediaStorage,
  now = new Date(),
): Promise<number> {
  const expired = await mediaRepository.listForCleanup(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const failures: Error[] = [];
  let cleaned = 0;

  for (const asset of expired) {
    try {
      await storage.deleteObject(asset.objectKey);
      await mediaRepository.deleteById(asset.id);
      cleaned++;
    } catch (error) {
      failures.push(error instanceof Error
        ? error
        : new Error(String(error)));
    }
  }

  if (failures.length > 0)
    throw new AggregateError(failures, `Failed to clean up ${failures.length} expired media asset(s)`);
  return cleaned;
}

export async function deleteCommittedMedia(
  objectKeys: string[] | undefined,
  mediaRepository: MediaAssetRepository,
  storage: MediaStorage,
): Promise<void> {
  if (!objectKeys || objectKeys.length === 0)
    return;

  const failures: Error[] = [];
  for (const objectKey of objectKeys) {
    try {
      await storage.deleteObject(objectKey);
      await mediaRepository.deleteByObjectKey(objectKey);
    } catch (error) {
      failures.push(error instanceof Error
        ? error
        : new Error(String(error)));
    }
  }

  if (failures.length > 0)
    throw new AggregateError(failures, `Failed to delete ${failures.length} unreferenced media object(s)`);
}

export async function duplicateInstructionMedia(
  sourceInstructionId: string,
  targetInstructionId: string,
  draftId: string,
  assetIds: string[],
  mediaRepository: MediaAssetRepository,
  storage: MediaStorage,
): Promise<Record<string, string>> {
  const uniqueIds = [
    ...new Set(assetIds),
  ];
  const sourceAssets = await mediaRepository.getByIds(uniqueIds);
  if (
    sourceAssets.length !== uniqueIds.length
    || sourceAssets.some(asset => asset.instructionId !== sourceInstructionId || asset.status !== 'ready')
  ) {
    throw new MediaServiceError(409, 'Instruction media is missing or not owned by the source instruction');
  }

  const copies = sourceAssets.map((asset) => {
    const id = uuidv7();
    return {
      source: asset,
      id,
      objectKey: `assets/${uuidv7()}`,
    };
  });
  await mediaRepository.createMany(copies.map(({ source, id, objectKey }) => ({
    id,
    instructionId: null,
    draftId,
    targetInstructionId,
    objectKey,
    originalFilename: source.originalFilename,
    contentType: source.contentType,
    size: source.size,
    status: 'pending' as const,
  })));

  try {
    for (const copy of copies) {
      await storage.copyObject(copy.source.objectKey, copy.objectKey);
      const ready = await mediaRepository.markReady(copy.id, copy.source.contentType, copy.source.size);
      if (!ready)
        throw new MediaServiceError(500, 'Copied media could not be marked ready');
    }
  } catch (error) {
    for (const copy of copies)
      await mediaRepository.markDeleting(copy.id);
    await cleanupExpiredMedia(mediaRepository, storage);
    throw error;
  }

  return Object.fromEntries(copies.map(copy => [copy.source.id, copy.id]));
}

export async function discardStagedMedia(
  assetIds: string[],
  mediaRepository: MediaAssetRepository,
  storage: MediaStorage,
): Promise<void> {
  const rows = await mediaRepository.getByIds(assetIds);
  const failures: Error[] = [];
  for (const asset of rows) {
    try {
      await mediaRepository.markDeleting(asset.id);
      await storage.deleteObject(asset.objectKey);
      await mediaRepository.deleteById(asset.id);
    } catch (error) {
      failures.push(error instanceof Error
        ? error
        : new Error(String(error)));
    }
  }
  if (failures.length > 0)
    throw new AggregateError(failures, 'Failed to remove staged media');
}

export function rewriteDuplicatedMedia(
  sourceYaml: string,
  name: string,
  idMapping: Record<string, string>,
) {
  const parsed = parseInstruction(sourceYaml);
  if (!parsed.ok)
    throw new MediaServiceError(409, 'Source instruction YAML is invalid');

  const duplicated = {
    ...parsed.data,
    name,
    steps: parsed.data.steps.map(step => ({
      ...step,
      ...(step.image
        ? { image: idMapping[step.image] ?? step.image }
        : {}),
      ...(step.video
        ? { video: idMapping[step.video] ?? step.video }
        : {}),
    })),
  };
  return serializeInstruction(duplicated);
}
