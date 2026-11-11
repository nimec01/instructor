import type { InstructionDatabase } from '../db/client';
import type { AudienceGrantPatch } from './instruction-sharing';
import type { InstructionRepository } from '~/lib/instruction-store/repository';
import type { Instruction } from '~/lib/instruction/schema';
import { parseInstruction } from '~/lib/instruction/yaml';
import { audienceHasViewGrant, emptyInstructionAudienceGrants, loadInstructionAudienceGrants } from './instruction-sharing';

export async function collectNestedInstructionIds(
  instruction: Instruction,
  repository: InstructionRepository,
): Promise<string[]> {
  const pendingIds = instruction.steps
    .map(step => step.instruction)
    .filter((id): id is string => Boolean(id));
  const instructionIds = new Set<string>();

  while (pendingIds.length > 0) {
    const id = pendingIds.shift()!;
    if (instructionIds.has(id))
      continue;
    instructionIds.add(id);

    const nested = await repository.getById(id);
    if (!nested)
      continue;

    const parsed = parseInstruction(nested.yaml);
    if (parsed.ok) {
      pendingIds.push(...parsed.data.steps
        .map(step => step.instruction)
        .filter((nestedId): nestedId is string => Boolean(nestedId)));
    }
  }

  return [...instructionIds];
}

export async function planNestedInstructionAccess(
  instruction: Instruction,
  ownerId: string,
  proposedGrants: AudienceGrantPatch,
  repository: InstructionRepository,
  database: InstructionDatabase,
): Promise<{
  inaccessibleInstructionCount: number;
  grantableInstructionCount: number;
  ungrantableInstructionCount: number;
  updates: Array<{ instructionId: string; patch: AudienceGrantPatch }>;
}> {
  const nestedIds = await collectNestedInstructionIds(instruction, repository);
  const nestedRecords = await Promise.all(nestedIds.map(async id => [
    id,
    await repository.getById(id),
  ] as const));
  const recordsById = new Map(nestedRecords);
  const grantsById = await loadInstructionAudienceGrants(database, nestedIds);
  const updates: Array<{ instructionId: string; patch: AudienceGrantPatch }> = [];
  let inaccessibleInstructionCount = 0;
  let grantableInstructionCount = 0;
  let ungrantableInstructionCount = 0;

  for (const nestedId of nestedIds) {
    const current = grantsById.get(nestedId) ?? emptyInstructionAudienceGrants();
    const childPatch: AudienceGrantPatch = {};

    if (proposedGrants.public?.view && !audienceHasViewGrant(current, 'public'))
      childPatch.public = { ...current.public, view: true };
    if (proposedGrants.registeredUsers?.view && !audienceHasViewGrant(current, 'registeredUsers'))
      childPatch.registeredUsers = { ...current.registeredUsers, view: true };
    for (const [groupId, actions] of Object.entries(proposedGrants.groups ?? {})) {
      if (actions.view && !audienceHasViewGrant(current, { groupId })) {
        childPatch.groups ??= {};
        childPatch.groups[groupId] = {
          ...(current.groups[groupId] ?? { view: false, edit: false, duplicate: false }),
          view: true,
        };
      }
    }

    if (Object.keys(childPatch).length === 0)
      continue;

    inaccessibleInstructionCount++;
    const record = recordsById.get(nestedId);
    if (record?.ownerId !== ownerId) {
      ungrantableInstructionCount++;
      continue;
    }

    grantableInstructionCount++;
    updates.push({ instructionId: nestedId, patch: childPatch });
  }

  return {
    inaccessibleInstructionCount,
    grantableInstructionCount,
    ungrantableInstructionCount,
    updates,
  };
}
