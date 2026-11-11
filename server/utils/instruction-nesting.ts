import type { InstructionRepository } from '~/lib/instruction-store/repository';
import type { Instruction } from '~/lib/instruction/schema';
import { parseInstruction } from '~/lib/instruction/yaml';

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
