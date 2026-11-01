import { cleanupExpiredMedia, MediaServiceError } from '../../utils/media-service';
import { getMediaStorage } from '../../utils/media-storage';
import { getMediaAssetRepository } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  try {
    return {
      removed: await cleanupExpiredMedia(
        await getMediaAssetRepository(event),
        getMediaStorage(event),
      ),
    };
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
