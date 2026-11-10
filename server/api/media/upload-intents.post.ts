import { createUploadIntent, MediaServiceError } from '../../utils/media-service';
import { getMediaStorage } from '../../utils/media-storage';
import { getMediaAssetRepository, getRepository, requireInstructionOwner } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  await requireInstructionOwner(event);
  const body = await readBody<{
    filename?: unknown;
    contentType?: unknown;
    size?: unknown;
    draftId?: unknown;
    instructionId?: unknown;
  }>(event);

  try {
    return await createUploadIntent(
      {
        filename: body.filename,
        contentType: body.contentType,
        size: body.size,
        draftId: body.draftId,
        instructionId: body.instructionId,
      },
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
