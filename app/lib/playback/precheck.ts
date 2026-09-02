import type { InstructionBase } from '~/lib/instruction/schema';

export interface PreCheckItem {
  type: 'tool' | 'ingredient';
  name: string;
  required: boolean;
}

export interface PreCheckState {
  items: PreCheckItem[];
  confirmedItems: string[];
  acknowledgedMissing: string[];
}

export function createPreCheckItems(instruction: InstructionBase): PreCheckItem[] {
  const items: PreCheckItem[] = [];

  if (instruction.tools) {
    for (const tool of instruction.tools) {
      items.push({ type: 'tool', name: tool, required: true });
    }
  }

  if ('ingredients' in instruction && Array.isArray(instruction.ingredients)) {
    for (const ingredient of instruction.ingredients) {
      items.push({ type: 'ingredient', name: ingredient, required: true });
    }
  }

  return items;
}

export function initialPreCheckState(items: PreCheckItem[]): PreCheckState {
  return {
    items,
    confirmedItems: [],
    acknowledgedMissing: [],
  };
}

export function isPreCheckSatisfied(state: PreCheckState): boolean {
  const requiredNames = state.items.filter(item => item.required).map(item => item.name);
  if (requiredNames.length === 0) {
    return true;
  }

  const confirmedSet = new Set(state.confirmedItems);
  const acknowledgedSet = new Set(state.acknowledgedMissing);

  return requiredNames.every(name => confirmedSet.has(name) || acknowledgedSet.has(name));
}
