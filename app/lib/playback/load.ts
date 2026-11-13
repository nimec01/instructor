import type { FlattenError, PlaybackPlan } from './types';
import type { InstructionRecord } from '~/lib/instruction-store/types';
import type { Instruction, InstructionBase } from '~/lib/instruction/schema';
import { buildPlaybackPlan } from './plan';

type InstructionRecordData = Pick<InstructionRecord, 'instruction'>;
type FetchInstructionResult
  = | { status: 'allowed'; record: InstructionRecordData }
    | { status: 'deleted' | 'forbidden' | 'not_found' };
type FetchInstruction = (id: string, referencedById: string) => Promise<FetchInstructionResult>;

export type PlaybackLoadResult
  = | { ok: true; data: { instruction: Instruction; plan: PlaybackPlan } }
    | { ok: false; error: FlattenError };

export async function loadPlaybackData(
  rootId: string,
  rootRecord: InstructionRecordData,
  fetchInstruction: FetchInstruction,
): Promise<PlaybackLoadResult> {
  const nestedInstructions = new Map<string, InstructionBase>();
  const resolvedEdges = new Set<string>();
  const queuedIds = new Set<string>([rootId]);
  const queue: Array<{ id: string; instruction: InstructionBase }> = [
    { id: rootId, instruction: rootRecord.instruction },
  ];

  while (queue.length > 0) {
    const current = queue.shift()!;

    for (const step of current.instruction.steps) {
      const nestedId = step.instruction;
      if (!nestedId) {
        continue;
      }

      const edgeKey = `${current.id}:${nestedId}`;
      if (resolvedEdges.has(edgeKey))
        continue;
      resolvedEdges.add(edgeKey);

      const result = await fetchInstruction(nestedId, current.id);
      if (result.status === 'deleted') {
        return {
          ok: false,
          error: {
            type: 'deleted_reference',
            instructionId: nestedId,
            message: 'A nested instruction has been deleted.',
          },
        };
      }

      if (result.status === 'forbidden') {
        return {
          ok: false,
          error: {
            type: 'reference_permission_denied',
            instructionId: nestedId,
            message: 'A nested instruction is no longer available for reference.',
          },
        };
      }

      if (result.status === 'allowed') {
        nestedInstructions.set(nestedId, result.record.instruction);
        if (!queuedIds.has(nestedId)) {
          queuedIds.add(nestedId);
          queue.push({ id: nestedId, instruction: result.record.instruction });
        }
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
