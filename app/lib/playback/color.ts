const INSTRUCTION_COLORS = [
  'border-l-primary',
  'border-l-secondary',
  'border-l-accent',
  'border-l-info',
  'border-l-success',
  'border-l-warning',
  'border-l-error',
];

export function getInstructionColorClass(instructionId: string): string {
  let hash = 0;
  for (const character of instructionId) {
    hash = (hash * 31 + character.charCodeAt(0)) >>> 0;
  }

  return INSTRUCTION_COLORS[hash % INSTRUCTION_COLORS.length]!;
}
