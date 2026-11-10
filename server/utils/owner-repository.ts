import type { InstructionRepository } from '~/lib/instruction-store/repository';

export function createOwnerRepository(
  repository: InstructionRepository,
  ownerId: string | null,
): InstructionRepository {
  const getOwnedRecord = async (id: string) => {
    if (!ownerId)
      return null;

    const record = await repository.getById(id);
    return record?.ownerId === ownerId
      ? record
      : null;
  };

  const scoped: InstructionRepository = {
    async list() {
      if (!ownerId)
        return [];

      return (await repository.list()).filter(record => record.ownerId === ownerId);
    },

    getById: getOwnedRecord,

    async create(record) {
      if (!ownerId)
        throw new Error('An authenticated user is required to create an Instruction.');

      return repository.create({ ...record, ownerId });
    },

    async update(record) {
      if (!await getOwnedRecord(record.id))
        return null;

      return repository.update({ ...record, ownerId });
    },

    async delete(id) {
      if (!await getOwnedRecord(id))
        return false;

      return repository.delete(id);
    },
  };

  const saveWithMedia = repository.saveWithMedia;
  if (saveWithMedia) {
    scoped.saveWithMedia = async (record, options) => {
      if (!ownerId || (options.mode === 'update' && !await getOwnedRecord(record.id))) {
        return {
          ok: false,
          code: 'not_found',
        };
      }

      return saveWithMedia({ ...record, ownerId }, options);
    };
  }

  const deleteWithMedia = repository.deleteWithMedia;
  if (deleteWithMedia) {
    scoped.deleteWithMedia = async (id) => {
      if (!await getOwnedRecord(id))
        return { deleted: false, objectKeys: [] };

      return deleteWithMedia(id);
    };
  }

  return scoped;
}
