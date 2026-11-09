import type { InstructionBase, InstructionItem } from '~/lib/instruction/schema';

export interface PreCheckItem {
  type: 'tool' | 'ingredient';
  name: string;
  required: boolean;
}

export interface PreCheckState {
  items: PreCheckItem[];
  confirmedItems: string[];
  acknowledgedMissing: string[];
  skippedItems: string[];
}

function addPreCheckItem(items: PreCheckItem[], type: PreCheckItem['type'], entry: InstructionItem) {
  const name = typeof entry === 'string'
    ? entry
    : entry.name;
  const required = typeof entry === 'string'
    || entry.optional !== true;

  items.push({ type, name, required });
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
    confirmedItems: [],
    acknowledgedMissing: [],
    skippedItems: [],
  };
}

export function getUnresolvedPreCheckItems(state: PreCheckState): string[] {
  const confirmedSet = new Set(state.confirmedItems);
  const acknowledgedSet = new Set(state.acknowledgedMissing);
  const unresolvedNames = new Set<string>();

  for (const item of state.items) {
    if (item.required && !confirmedSet.has(item.name) && !acknowledgedSet.has(item.name)) {
      unresolvedNames.add(item.name);
    }
  }

  return [...unresolvedNames];
}

export function isPreCheckSatisfied(state: PreCheckState): boolean {
  return getUnresolvedPreCheckItems(state).length === 0;
}
