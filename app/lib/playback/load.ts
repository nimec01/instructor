import type { FlattenError, PlaybackPlan } from './types';
import type { InstructionRecord } from '~/lib/instruction-store/types';
import type { Instruction, InstructionBase } from '~/lib/instruction/schema';
import { buildPlaybackPlan } from './plan';

type InstructionRecordData = Pick<InstructionRecord, 'instruction'>;
type FetchInstruction = (id: string) => Promise<InstructionRecordData | undefined>;

export type PlaybackLoadResult
  = | { ok: true; data: { instruction: Instruction; plan: PlaybackPlan } }
    | { ok: false; error: FlattenError };

export async function loadPlaybackData(
  rootId: string,
  rootRecord: InstructionRecordData,
  fetchInstruction: FetchInstruction,
): Promise<PlaybackLoadResult> {
  const nestedInstructions = new Map<string, InstructionBase>();
  const queuedIds = new Set<string>();
  const queue: InstructionBase[] = [rootRecord.instruction];

  while (queue.length > 0) {
    const current = queue.shift()!;

    for (const step of current.steps) {
      const nestedId = step.instruction;
      if (!nestedId || nestedInstructions.has(nestedId) || queuedIds.has(nestedId)) {
        continue;
      }

      queuedIds.add(nestedId);
      const record = await fetchInstruction(nestedId);
      if (record) {
        nestedInstructions.set(nestedId, record.instruction);
        queue.push(record.instruction);
      }
    }
  }

  const instruction = rootRecord.instruction;
  const planResult = buildPlaybackPlan(instruction, rootId, id => nestedInstructions.get(id));
  if (!planResult.ok) {
    return { ok: false, error: planResult.error };
  }

  return {
    ok: true,
    data: {
      instruction,
      plan: planResult.data,
    },
  };
}
