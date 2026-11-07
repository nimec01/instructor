import { updateInstruction } from '~/lib/instruction-store/service';
import { deleteCommittedMedia } from '../../utils/media-service';
import { getMediaStorage } from '../../utils/media-storage';
import { getMediaAssetRepository, getRepository } from '../../utils/repository';

export default defineEventHandler(async (event) => {
  const id = getRouterParam(event, 'id') ?? '';
  const body = await readBody<{ yaml?: unknown; draftId?: unknown }>(event);

  const repository = await getRepository(event);

  const result = await updateInstruction(repository, id, {
    yaml: typeof body.yaml === 'string'
      ? body.yaml
      : '',
    draftId: typeof body.draftId === 'string'
      ? body.draftId
      : undefined,
  });

  if (!result.ok) {
    throw createError({
      statusCode: result.error.code === 'not_found'
        ? 404
        : 400,
      statusMessage: statusMessageFor(result.error.code),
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

function statusMessageFor(code: string): string {
  switch (code) {
    case 'missing_yaml':
      return 'Instruction YAML is required';
    case 'invalid_yaml':
      return 'Instruction YAML is not valid';
    case 'media_invalid':
      return 'One or more media assets are unavailable or not staged for this draft';
    default:
      return 'Bad request';
  }
}
