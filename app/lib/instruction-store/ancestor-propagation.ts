export function createCascadingTimestampPropagationPlan(
  changedId: string,
  parentsByReferencedId: ReadonlyMap<string, ReadonlySet<string>>,
): {
  orderedIds: string[];
  referencedIdsByParentId: Map<string, Set<string>>;
} {
  const discovered = new Set([changedId]);
  const pending = [changedId];

  while (pending.length > 0) {
    const referencedId = pending.shift()!;
    for (const parentId of parentsByReferencedId.get(referencedId) ?? []) {
      if (discovered.has(parentId))
        continue;
      discovered.add(parentId);
      pending.push(parentId);
    }
  }

  const referencedIdsByParentId = new Map<string, Set<string>>();
  for (const referencedId of discovered) {
    for (const parentId of parentsByReferencedId.get(referencedId) ?? []) {
      if (!discovered.has(parentId))
        continue;

      const referencedIds = referencedIdsByParentId.get(parentId) ?? new Set<string>();
      referencedIds.add(referencedId);
      referencedIdsByParentId.set(parentId, referencedIds);
    }
  }

  const remainingChildrenByParentId = new Map([...discovered].map(id => [
    id,
    referencedIdsByParentId.get(id)?.size ?? 0,
  ]));
  if (remainingChildrenByParentId.get(changedId) !== 0)
    throw new Error(`Cannot propagate cascading timestamps through a cycle from instruction ${changedId}`);

  const orderedIds: string[] = [];
  const ready = [changedId];
  while (ready.length > 0) {
    const referencedId = ready.shift()!;
    orderedIds.push(referencedId);

    for (const parentId of parentsByReferencedId.get(referencedId) ?? []) {
      if (!discovered.has(parentId))
        continue;

      const remainingChildren = remainingChildrenByParentId.get(parentId);
      if (remainingChildren === undefined)
        continue;
      const nextRemainingChildren = remainingChildren - 1;
      remainingChildrenByParentId.set(parentId, nextRemainingChildren);
      if (nextRemainingChildren === 0)
        ready.push(parentId);
    }
  }

  if (orderedIds.length !== discovered.size)
    throw new Error(`Cannot propagate cascading timestamps through a cycle from instruction ${changedId}`);

  return {
    orderedIds,
    referencedIdsByParentId,
  };
}
