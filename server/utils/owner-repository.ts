import type { InstructionAudienceGrants } from './instruction-sharing';
import type { InstructionRepository } from '~/lib/instruction-store/repository';
import type { InstructionPermissions, InstructionRecord } from '~/lib/instruction-store/types';
import { emptyInstructionAudienceGrants } from './instruction-sharing';

type LoadInstructionGrants = (instructionIds: string[]) => Promise<Map<string, InstructionAudienceGrants>>;
type LoadUserSharingGroupIds = () => Promise<Set<string>>;
type LoadReferencedInstructionIds = (instructionIds: string[]) => Promise<Set<string>>;

export function createInstructionAccessRepository(
  repository: InstructionRepository,
  userId: string | null,
  loadGrants: LoadInstructionGrants,
  loadGroupIds: LoadUserSharingGroupIds,
  loadReferencedInstructionIds: LoadReferencedInstructionIds = async () => new Set(),
): InstructionRepository {
  const permissionsFor = (
    record: InstructionRecord,
    grants: InstructionAudienceGrants,
    groupIds: Set<string>,
    isReferenced: boolean,
  ): InstructionPermissions => {
    if (userId && record.ownerId === userId) {
      return {
        view: true,
        edit: true,
        duplicate: true,
        delete: true,
        manageSharing: true,
        canReference: true,
        inUse: isReferenced,
      };
    }

    const groupActions = Object.entries(grants.groups)
      .filter(([groupId]) => groupIds.has(groupId))
      .map(([, actions]) => actions);
    const view = grants.public.view
      || Boolean(userId && grants.registeredUsers.view)
      || groupActions.some(actions => actions.view);
    const edit = Boolean(userId && view && (
      grants.public.edit
      || grants.registeredUsers.edit
      || groupActions.some(actions => actions.edit)
    ));
    const duplicate = Boolean(userId && view && (
      grants.public.duplicate
      || grants.registeredUsers.duplicate
      || groupActions.some(actions => actions.duplicate)
    ));
    return {
      view,
      edit,
      duplicate,
      delete: false,
      manageSharing: false,
      canReference: Boolean(view && record.allowReference),
    };
  };

  const loadPermissions = async (record: InstructionRecord) => {
    const [grants, groupIds, referencedIds] = await Promise.all([
      loadGrants([record.id]),
      loadGroupIds(),
      loadReferencedInstructionIds([record.id]),
    ]);
    return permissionsFor(
      record,
      grants.get(record.id) ?? emptyInstructionAudienceGrants(),
      groupIds,
      referencedIds.has(record.id),
    );
  };

  const getOwnedRecord = async (id: string) => {
    if (!userId)
      return null;

    const record = await repository.getById(id);
    return record?.ownerId === userId
      ? record
      : null;
  };

  const scoped: InstructionRepository = {
    async list() {
      const records = await repository.list();
      const [grantsById, groupIds, referencedIds] = await Promise.all([
        loadGrants(records.map(record => record.id)),
        loadGroupIds(),
        loadReferencedInstructionIds(records.map(record => record.id)),
      ]);
      return records.flatMap((record) => {
        const permissions = permissionsFor(
          record,
          grantsById.get(record.id) ?? emptyInstructionAudienceGrants(),
          groupIds,
          referencedIds.has(record.id),
        );
        return permissions.view
          ? [
              { ...record, permissions },
            ]
          : [];
      });
    },

    async getById(id) {
      const record = await repository.getById(id);
      if (!record)
        return null;

      const permissions = await loadPermissions(record);
      return permissions.view
        ? { ...record, permissions }
        : null;
    },

    async getByIdForReference(id) {
      const record = await repository.getById(id);
      if (!record) {
        const status = await repository.getByIdForReference?.(id);
        return status?.status === 'deleted'
          ? { status: 'deleted' as const }
          : { status: 'not_found' as const };
      }

      const permissions = await loadPermissions(record);
      if (!permissions.view || !permissions.canReference)
        return { status: 'forbidden' };

      return {
        status: 'allowed',
        record: { ...record, permissions },
      };
    },

    async create(record) {
      if (!userId)
        throw new Error('An authenticated user is required to create an Instruction.');

      return repository.create({ ...record, ownerId: userId });
    },

    async update(record) {
      const existing = await repository.getById(record.id);
      if (!existing || !(await loadPermissions(existing)).edit)
        return null;

      return repository.update({ ...record, ownerId: existing.ownerId });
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
      if (!userId) {
        return {
          ok: false,
          code: 'not_found',
        };
      }

      const existing = options.mode === 'update'
        ? await repository.getById(record.id)
        : null;
      if (options.mode === 'update' && (!existing || !(await loadPermissions(existing)).edit)) {
        return {
          ok: false,
          code: 'not_found',
        };
      }

      return saveWithMedia({
        ...record,
        ownerId: options.mode === 'update'
          ? existing?.ownerId
          : userId,
      }, options);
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

  scoped.hasReferences = async id => (await loadReferencedInstructionIds([id])).has(id);

  return scoped;
}
