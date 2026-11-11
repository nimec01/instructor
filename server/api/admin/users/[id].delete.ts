import { eq, inArray } from 'drizzle-orm';
import { authUserTable, instructionsTable, mediaAssetsTable } from '../../../db/schema';
import { requireInstanceAdmin } from '../../../utils/admin';
import { getLogger } from '../../../utils/logger';
import { deleteCommittedMedia } from '../../../utils/media-service';
import { getMediaStorage } from '../../../utils/media-storage';
import { getMediaAssetRepository } from '../../../utils/repository';

export default defineEventHandler(async (event) => {
  const { database } = await requireInstanceAdmin(event);
  const userId = getRouterParam(event, 'id') ?? '';
  const [user] = await database
    .select({ id: authUserTable.id })
    .from(authUserTable)
    .where(eq(authUserTable.id, userId))
    .limit(1);
  if (!user) {
    throw createError({
      statusCode: 404,
      statusMessage: 'User not found.',
    });
  }

  const ownedInstructions = await database
    .select({ id: instructionsTable.id })
    .from(instructionsTable)
    .where(eq(instructionsTable.ownerId, userId));
  const instructionIds = ownedInstructions.map(instruction => instruction.id);
  const assets = instructionIds.length
    ? await database
        .select({ id: mediaAssetsTable.id, objectKey: mediaAssetsTable.objectKey })
        .from(mediaAssetsTable)
        .where(inArray(mediaAssetsTable.instructionId, instructionIds))
    : [];

  await database.transaction(async (transaction) => {
    if (assets.length > 0) {
      await transaction
        .update(mediaAssetsTable)
        .set({
          status: 'deleting',
          updatedAt: new Date(),
        })
        .where(inArray(mediaAssetsTable.id, assets.map(asset => asset.id)));
    }
    await transaction
      .delete(authUserTable)
      .where(eq(authUserTable.id, userId));
  });

  if (assets.length > 0) {
    try {
      await deleteCommittedMedia(assets.map(asset => asset.objectKey), await getMediaAssetRepository(event), getMediaStorage(event));
    } catch (error) {
      getLogger().error({ err: error, userId }, 'Failed to clean up media for deleted User');
    }
  }

  setResponseStatus(event, 204);
  return null;
});
