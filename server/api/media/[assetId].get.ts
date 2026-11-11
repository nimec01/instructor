import { getMediaStorage } from '../../utils/media-storage';
import { getMediaAssetRepository, getRepository } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const assetId = getRouterParam(event, 'assetId') ?? '';
  const asset = await (await getMediaAssetRepository(event)).getById(assetId);
  if (!asset || asset.status !== 'ready' || !asset.instructionId) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Media asset not found',
    });
  }

  const instruction = await (await getRepository(event)).getById(asset.instructionId);
  if (!instruction) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Media asset not found',
    });
  }

  const url = await getMediaStorage(event).createReadUrl(asset.objectKey, asset.contentType);
  return sendRedirect(event, url, 302);
});
