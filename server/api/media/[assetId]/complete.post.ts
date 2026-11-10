import { completeUpload, MediaServiceError } from '../../../utils/media-service';
import { getMediaStorage } from '../../../utils/media-storage';
import { getMediaAssetRepository, requireInstructionOwner } from '../../../utils/repository';

export default defineEventHandler(async (event) => {
  await requireInstructionOwner(event);
  const assetId = getRouterParam(event, 'assetId') ?? '';
  const body = await readBody<{ draftId?: unknown }>(event);

  try {
    return await completeUpload(
      assetId,
      body.draftId,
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
