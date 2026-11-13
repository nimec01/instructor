import { deleteInstruction } from '~/lib/instruction-store/service';
import { deleteCommittedMedia } from '../../utils/media-service';
import { getMediaStorage } from '../../utils/media-storage';
import { getMediaAssetRepository, getRepository } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';

  const repository = await getRepository(event);

  const result = await deleteInstruction(repository, id);

  if (!result.ok) {
    throw createError({
      statusCode: result.error.code === 'in_use'
        ? 409
        : 404,
      statusMessage: result.error.code === 'in_use'
        ? 'This instruction is in use'
        : 'Instruction not found',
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
          : 'Failed to clean up instruction media',
      });
    }
  }

  setResponseStatus(event, 204);

  return null;
});
