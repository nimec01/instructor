import type { StepTimer, TimerState } from './types';

function createStepTimer(duration?: number): StepTimer {
  return {
    duration,
    countdownRemaining: duration,
    elapsed: 0,
    complete: false,
  };
}

export function createTimerState(
  stepIds: string[],
  currentStepId: string,
  durations?: Record<string, number>,
): TimerState {
  const stepTimers: Record<string, StepTimer> = {};
  for (const id of stepIds) {
    stepTimers[id] = createStepTimer(durations?.[id]);
  }
  return { stepTimers, currentStepId, totalElapsed: 0 };
}

export function tickTimer(
  state: TimerState,
  now: number,
  runningStepIds: string[] = [state.currentStepId],
): TimerState {
  const delta = now - state.totalElapsed;
  if (delta <= 0) {
    return state;
  }

  const stepTimers = { ...state.stepTimers };
  for (const stepId of new Set(runningStepIds)) {
    const current = { ...stepTimers[stepId]! };

    current.elapsed += delta;

    if (current.countdownRemaining !== undefined) {
      current.countdownRemaining = Math.max(0, current.countdownRemaining - delta);
      if (current.countdownRemaining === 0) {
        current.complete = true;
      }
    }

    stepTimers[stepId] = current;
  }

  return {
    stepTimers,
    currentStepId: state.currentStepId,
    totalElapsed: now,
  };
}

export function adjustTimerForElapsedTime(
  state: TimerState,
  elapsedSeconds: number,
  runningStepIds: string[] = [state.currentStepId],
): TimerState {
  if (elapsedSeconds <= 0) {
    return state;
  }

  const stepTimers = { ...state.stepTimers };
  for (const stepId of new Set(runningStepIds)) {
    const current = stepTimers[stepId];
    if (!current)
      continue;

    const updatedCurrent = { ...current };

    updatedCurrent.elapsed += elapsedSeconds;

    if (updatedCurrent.countdownRemaining !== undefined) {
      updatedCurrent.countdownRemaining = Math.max(0, updatedCurrent.countdownRemaining - elapsedSeconds);
      if (updatedCurrent.countdownRemaining === 0) {
        updatedCurrent.complete = true;
      }
    }

    stepTimers[stepId] = updatedCurrent;
  }

  return {
    stepTimers,
    currentStepId: state.currentStepId,
    totalElapsed: state.totalElapsed + elapsedSeconds,
  };
}

export function navigateToStep(state: TimerState, stepId: string, resetTarget = true): TimerState {
  if (stepId === state.currentStepId) {
    return state;
  }

  const stepTimers = { ...state.stepTimers };
  if (resetTarget) {
    stepTimers[stepId] = createStepTimer(stepTimers[stepId]!.duration);
  }

  return {
    stepTimers,
    currentStepId: stepId,
    totalElapsed: state.totalElapsed,
  };
}

export function isStepComplete(state: TimerState, stepId: string): boolean {
  return state.stepTimers[stepId]?.complete ?? false;
}
