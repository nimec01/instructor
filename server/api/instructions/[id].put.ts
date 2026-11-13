import { updateInstruction } from '~/lib/instruction-store/service';
import { instructionErrorMessage } from '../../utils/instruction-error';
import { deleteCommittedMedia } from '../../utils/media-service';
import { getMediaStorage } from '../../utils/media-storage';
import { getMediaAssetRepository, getRepository } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';
  const repository = await getRepository(event);
  const existing = await repository.getById(id);
  if (!existing || (useRuntimeConfig(event).auth.enabled && !existing.permissions?.edit)) {
    throw createError({ statusCode: 404, statusMessage: 'Instruction not found' });
  }

  const body = await readBody<{ yaml?: unknown; draftId?: unknown; allowReference?: unknown }>(event);

  const result = await updateInstruction(repository, id, {
    yaml: typeof body.yaml === 'string'
      ? body.yaml
      : '',
    draftId: typeof body.draftId === 'string'
      ? body.draftId
      : undefined,
    allowReference: typeof body.allowReference === 'boolean'
      ? body.allowReference
      : undefined,
  });

  if (!result.ok) {
    throw createError({
      statusCode: result.error.code === 'not_found'
        ? 404
        : result.error.code === 'reference_permission_denied'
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

  return result.data;
});
