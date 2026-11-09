import type { InstructionBase, InstructionItem } from '~/lib/instruction/schema';

export interface PreCheckItem {
  id: string;
  type: 'tool' | 'ingredient';
  name: string;
  required: boolean;
}

export interface PreCheckState {
  items: PreCheckItem[];
  confirmedItemIds: string[];
  acknowledgedMissingItemIds: string[];
  skippedItemIds: string[];
}

function addPreCheckItem(items: PreCheckItem[], type: PreCheckItem['type'], entry: InstructionItem) {
  const name = typeof entry === 'string'
    ? entry
    : entry.name;
  const required = typeof entry === 'string'
    || entry.optional !== true;

  items.push({
    id: `${type}-${items.length}`,
    type,
    name,
    required,
  });
}

export function createPreCheckItems(instruction: InstructionBase): PreCheckItem[] {
  const items: PreCheckItem[] = [];

  if (instruction.tools) {
    for (const tool of instruction.tools) {
      addPreCheckItem(items, 'tool', tool);
    }
  }

  if ('ingredients' in instruction && Array.isArray(instruction.ingredients)) {
    for (const ingredient of instruction.ingredients) {
      addPreCheckItem(items, 'ingredient', ingredient);
    }
  }

  return items;
}

export function initialPreCheckState(items: PreCheckItem[]): PreCheckState {
  return {
    items,
    confirmedItemIds: [],
    acknowledgedMissingItemIds: [],
    skippedItemIds: [],
  };
}

export function getUnresolvedPreCheckItemIds(state: PreCheckState): string[] {
  const confirmedIds = new Set(state.confirmedItemIds);
  const acknowledgedIds = new Set(state.acknowledgedMissingItemIds);
  const unresolvedIds = new Set<string>();

  for (const item of state.items) {
    if (item.required && !confirmedIds.has(item.id) && !acknowledgedIds.has(item.id)) {
      unresolvedIds.add(item.id);
    }
  }

  return [...unresolvedIds];
}

export function isPreCheckSatisfied(state: PreCheckState): boolean {
  return getUnresolvedPreCheckItemIds(state).length === 0;
}
