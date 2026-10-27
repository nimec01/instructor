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

export function tickTimer(state: TimerState, now: number): TimerState {
  const delta = now - state.totalElapsed;
  if (delta <= 0) {
    return state;
  }

  const stepTimers = { ...state.stepTimers };
  const current = { ...stepTimers[state.currentStepId]! };

  current.elapsed += delta;

  if (current.countdownRemaining !== undefined) {
    current.countdownRemaining = Math.max(0, current.countdownRemaining - delta);
    if (current.countdownRemaining === 0) {
      current.complete = true;
    }
  }

  stepTimers[state.currentStepId] = current;

  return {
    stepTimers,
    currentStepId: state.currentStepId,
    totalElapsed: now,
  };
}

export function adjustTimerForElapsedTime(state: TimerState, elapsedSeconds: number): TimerState {
  if (elapsedSeconds <= 0) {
    return state;
  }

  const stepTimers = { ...state.stepTimers };
  const current = stepTimers[state.currentStepId];

  if (!current) {
    return {
      ...state,
      totalElapsed: state.totalElapsed + elapsedSeconds,
    };
  }

  const updatedCurrent = { ...current };

  updatedCurrent.elapsed += elapsedSeconds;

  if (updatedCurrent.countdownRemaining !== undefined) {
    updatedCurrent.countdownRemaining = Math.max(0, updatedCurrent.countdownRemaining - elapsedSeconds);
    if (updatedCurrent.countdownRemaining === 0) {
      updatedCurrent.complete = true;
    }
  }

  stepTimers[state.currentStepId] = updatedCurrent;

  return {
    ...state,
    stepTimers,
    totalElapsed: state.totalElapsed + elapsedSeconds,
  };
}

export function navigateToStep(state: TimerState, stepId: string): TimerState {
  if (stepId === state.currentStepId) {
    return state;
  }

  const stepTimers = { ...state.stepTimers };
  stepTimers[stepId] = createStepTimer(stepTimers[stepId]!.duration);

  return {
    stepTimers,
    currentStepId: stepId,
    totalElapsed: state.totalElapsed,
  };
}

export function isStepComplete(state: TimerState, stepId: string): boolean {
  return state.stepTimers[stepId]?.complete ?? false;
}
