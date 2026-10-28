import type { TimerState } from './types';
import { createTimerState, navigateToStep as timerNavigateToStep } from './timer';

export interface PlaybackSession {
  instructionId: string;
  stepIds: string[];
  durations: Record<string, number>;
  currentStepIndex: number;
  completedSteps: string[];
  skippedSteps: string[];
  timer: TimerState;
  paused: boolean;
  lastUpdatedAt?: number;
}

export type SessionAction
  = | { type: 'start'; instructionId: string; stepIds: string[]; durations?: Record<string, number> }
    | { type: 'completeStep'; stepId: string }
    | { type: 'skipStep'; stepId: string }
    | { type: 'pause' }
    | { type: 'resume' }
    | { type: 'navigateToStep'; stepId: string };

function findNextUncompletedIndex(
  stepIds: string[],
  completedSteps: string[],
  skippedSteps: string[],
  startIndex: number,
): number {
  const done = new Set([
    ...completedSteps,
    ...skippedSteps,
  ]);
  for (let i = startIndex; i < stepIds.length; i++) {
    if (!done.has(stepIds[i]!)) {
      return i;
    }
  }
  return stepIds.length;
}

function startSession(
  instructionId: string,
  stepIds: string[],
  durations?: Record<string, number>,
): PlaybackSession {
  return {
    instructionId,
    stepIds,
    durations: durations ?? {},
    currentStepIndex: 0,
    completedSteps: [],
    skippedSteps: [],
    timer: createTimerState(stepIds, stepIds[0] ?? '', durations),
    paused: false,
    lastUpdatedAt: Date.now(),
  };
}

function completeStep(session: PlaybackSession, stepId: string): PlaybackSession {
  const completedSteps = session.completedSteps.includes(stepId)
    ? session.completedSteps
    : [...session.completedSteps, stepId];

  const currentStepIndex = findNextUncompletedIndex(
    session.stepIds,
    completedSteps,
    session.skippedSteps,
    session.currentStepIndex,
  );

  const currentStepId = session.stepIds[currentStepIndex] ?? session.timer.currentStepId;

  return {
    ...session,
    completedSteps,
    currentStepIndex,
    timer: { ...session.timer, currentStepId },
    lastUpdatedAt: Date.now(),
  };
}

function skipStep(session: PlaybackSession, stepId: string): PlaybackSession {
  const skippedSteps = session.skippedSteps.includes(stepId)
    ? session.skippedSteps
    : [...session.skippedSteps, stepId];

  const isCurrentStep = session.stepIds[session.currentStepIndex] === stepId;
  let currentStepIndex = session.currentStepIndex;

  if (isCurrentStep) {
    currentStepIndex = findNextUncompletedIndex(
      session.stepIds,
      session.completedSteps,
      skippedSteps,
      session.currentStepIndex + 1,
    );
  } else {
    const skippedIndex = session.stepIds.indexOf(stepId);
    currentStepIndex = skippedIndex;
  }

  const currentStepId = session.stepIds[currentStepIndex] ?? session.timer.currentStepId;

  return {
    ...session,
    skippedSteps,
    currentStepIndex,
    timer: { ...session.timer, currentStepId },
    lastUpdatedAt: Date.now(),
  };
}

function pauseSession(session: PlaybackSession): PlaybackSession {
  return {
    ...session,
    paused: true,
    lastUpdatedAt: Date.now(),
  };
}

function resumeSession(session: PlaybackSession): PlaybackSession {
  return {
    ...session,
    paused: false,
    lastUpdatedAt: Date.now(),
  };
}

function navigate(session: PlaybackSession, stepId: string): PlaybackSession {
  const currentIndex = session.currentStepIndex;
  if (session.stepIds[currentIndex] === stepId) {
    return session;
  }

  let timer = session.timer;
  if (!timer.stepTimers[stepId]) {
    timer = {
      ...timer,
      stepTimers: {
        ...timer.stepTimers,
        [stepId]: {
          duration: session.durations[stepId],
          countdownRemaining: session.durations[stepId],
          elapsed: 0,
          complete: false,
        },
      },
    };
  }
  timer = timerNavigateToStep(timer, stepId);
  const currentStepIndex = session.stepIds.indexOf(stepId);

  return {
    ...session,
    currentStepIndex,
    timer,
    lastUpdatedAt: Date.now(),
  };
}

export function sessionReducer(
  session: PlaybackSession | undefined,
  action: SessionAction,
): PlaybackSession {
  if (!session || action.type === 'start') {
    return startSession(
      action.type === 'start'
        ? action.instructionId
        : '',
      action.type === 'start'
        ? action.stepIds
        : [],
      action.type === 'start'
        ? action.durations
        : undefined,
    );
  }

  switch (action.type) {
    case 'completeStep':
      return completeStep(session, action.stepId);
    case 'skipStep':
      return skipStep(session, action.stepId);
    case 'pause':
      return pauseSession(session);
    case 'resume':
      return resumeSession(session);
    case 'navigateToStep':
      return navigate(session, action.stepId);
  }
}

export function isSessionComplete(session: PlaybackSession): boolean {
  return session.currentStepIndex >= session.stepIds.length;
}
