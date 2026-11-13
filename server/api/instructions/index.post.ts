import { createInstruction } from '~/lib/instruction-store/service';
import { instructionErrorMessage } from '../../utils/instruction-error';
import { deleteCommittedMedia } from '../../utils/media-service';
import { getMediaStorage } from '../../utils/media-storage';
import { getMediaAssetRepository, getRepository, requireInstructionOwner } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const ownerId = await requireInstructionOwner(event);
  const body = await readBody<{ yaml?: unknown; draftId?: unknown; allowReference?: unknown }>(event);

  const repository = await getRepository(event);

  const result = await createInstruction(repository, {
    yaml: typeof body.yaml === 'string'
      ? body.yaml
      : '',
    ownerId,
    draftId: typeof body.draftId === 'string'
      ? body.draftId
      : undefined,
    allowReference: body.allowReference === true,
  });

  if (!result.ok) {
    throw createError({
      statusCode: result.error.code === 'reference_permission_denied'
        ? 403
        : 400,
      statusMessage: instructionErrorMessage(result.error.code),
      data: { code: result.error.code },
    });
  }

  if (result.cleanupObjectKeys?.length) {
    try {
      await deleteCommittedMedia(result.cleanupObjectKeys, await getMediaAssetRepository(event), getMediaStorage(event));
    } catch (error) {
      throw createError({
        statusCode: 500,
        statusMessage: error instanceof Error
          ? error.message
          : 'Failed to clean up removed media',
      });
    }
  }

  setResponseStatus(event, 201);

  return result.data;
});
