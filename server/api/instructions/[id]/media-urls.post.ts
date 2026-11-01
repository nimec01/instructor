import { getInstructionMediaUrls, MediaServiceError } from '../../../utils/media-service';
import { getMediaStorage } from '../../../utils/media-storage';
import { getMediaAssetRepository, getRepository } from '../../../utils/repository';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';
  const body = await readBody<{ media?: unknown }>(event);

  try {
    return await getInstructionMediaUrls(
      id,
      body.media,
      await getRepository(event),
      await getMediaAssetRepository(event),
      getMediaStorage(event),
    );
  } catch (error) {
    if (error instanceof MediaServiceError) {
      throw createError({
        statusCode: error.statusCode,
        statusMessage: error.message,
      });
    }
    throw error;
  }
});
