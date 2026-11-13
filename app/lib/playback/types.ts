import type { InstructionBase } from '~/lib/instruction/schema';

export interface FlatStep {
  id: string;
  text: string;
  duration?: number;
  image?: string;
  video?: string;
  group?: string;
  optional?: boolean;
  originInstructionId: string;
  originInstructionName?: string;
  syncStartOffset?: number;
}

export interface ConcurrentGroup {
  group: string;
  steps: FlatStep[];
}

export interface PlaybackPlan {
  flatSteps: FlatStep[];
  concurrentGroups: ConcurrentGroup[];
  estimatedDuration?: number;
}

export interface FlattenError {
  type: 'cycle_detected' | 'unresolved_reference' | 'reference_permission_denied' | 'deleted_reference';
  instructionId: string;
  message: string;
}

export type InstructionResolver = (id: string) => InstructionBase | undefined;

export type FlattenResult
  = | { ok: true; data: FlatStep[] }
    | { ok: false; error: FlattenError };

export type PlaybackPlanResult
  = | { ok: true; kind: 'plan'; data: PlaybackPlan }
    | { ok: false; kind: 'flatten_error'; error: FlattenError };

export interface StepTimer {
  duration?: number;
  countdownRemaining?: number;
  elapsed: number;
  complete: boolean;
}

export interface TimerState {
  stepTimers: Record<string, StepTimer>;
  currentStepId: string;
  totalElapsed: number;
}
