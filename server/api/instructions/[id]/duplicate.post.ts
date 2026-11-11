import { v7 as uuidv7 } from 'uuid';
import { createInstruction } from '~/lib/instruction-store/service';
import { parseInstruction } from '~/lib/instruction/yaml';
import { instructionErrorMessage } from '../../../utils/instruction-error';
import { collectNestedInstructionIds } from '../../../utils/instruction-nesting';
import { discardStagedMedia, duplicateInstructionMedia, MediaServiceError, rewriteDuplicatedMedia } from '../../../utils/media-service';
import { getMediaStorage } from '../../../utils/media-storage';
import { getBaseRepository, getMediaAssetRepository, getRepository, requireInstructionOwner } from '../../../utils/repository';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';
  const repository = await getRepository(event);
  const baseRepository = await getBaseRepository(event);
  const source = await repository.getById(id);
  if (!source) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Instruction not found',
    });
  }
  if (useRuntimeConfig(event).auth.enabled && !source.permissions?.duplicate) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Instruction not found',
    });
  }
  const ownerId = await requireInstructionOwner(event);

  const parsed = parseInstruction(source.yaml);
  if (!parsed.ok) {
    throw createError({
      statusCode: 400,
      statusMessage: 'Instruction YAML is not valid',
    });
  }

  const nestedInstructionIds = await collectNestedInstructionIds(parsed.data, baseRepository);
  const inaccessibleNestedInstructions = await Promise.all(nestedInstructionIds.map(async nestedId =>
    await repository.getById(nestedId) === null,
  ));
  const inaccessibleNestedInstructionCount = inaccessibleNestedInstructions.filter(Boolean).length;
  const mediaRepository = await getMediaAssetRepository(event);
  const targetId = uuidv7();
  const draftId = uuidv7();
  const sourceAssetIds = [
    ...new Set(parsed.data.steps.flatMap(step => [step.image, step.video].filter((assetId): assetId is string => Boolean(assetId)))),
  ];
  let copiedAssetIds: string[] = [];

  try {
    const idMapping = sourceAssetIds.length > 0
      ? await duplicateInstructionMedia(id, targetId, draftId, sourceAssetIds, mediaRepository, getMediaStorage(event))
      : {};
    copiedAssetIds = Object.values(idMapping);
    const yaml = rewriteDuplicatedMedia(source.yaml, `Copy of ${parsed.data.name}`, idMapping);
    const result = await createInstruction(baseRepository, { yaml, id: targetId, draftId, ownerId });

    if (!result.ok) {
      throw createError({
        statusCode: result.error.code === 'not_found'
          ? 404
          : 400,
        statusMessage: result.error.code === 'media_invalid'
          ? 'Source media could not be copied'
          : instructionErrorMessage(result.error.code),
      });
    }

    setResponseStatus(event, 201);
    return {
      ...result.data,
      inaccessibleNestedInstructionCount,
    };
  } catch (error) {
    if (copiedAssetIds.length > 0)
      await discardStagedMedia(copiedAssetIds, mediaRepository, getMediaStorage(event));
    if (error instanceof MediaServiceError) {
      throw createError({
        statusCode: error.statusCode,
        statusMessage: error.message,
      });
    }
    throw error;
  }
});
