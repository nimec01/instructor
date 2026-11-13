import type { TimerState } from './types';
import { createTimerState, navigateToStep as timerNavigateToStep } from './timer';

export interface PlaybackSession {
  instructionId: string;
  instructionCascadingUpdatedAt?: number;
  stepIds: string[];
  concurrentGroupStepIds?: string[][];
  durations: Record<string, number>;
  currentStepIndex: number;
  completedSteps: string[];
  skippedSteps: string[];
  lateSyncStartStepIds?: string[];
  timer: TimerState;
  paused: boolean;
  lastUpdatedAt?: number;
}

export type SessionAction
  = | { type: 'start'; instructionId: string; instructionCascadingUpdatedAt?: number; stepIds: string[]; durations?: Record<string, number>; concurrentGroupStepIds?: string[][] }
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

function constrainToConcurrentGroupBarrier(
  session: PlaybackSession,
  candidateIndex: number,
  completedSteps: string[],
  skippedSteps: string[],
): number {
  const done = new Set([
    ...completedSteps,
    ...skippedSteps,
  ]);
  let constrainedIndex = candidateIndex;

  for (const groupStepIds of session.concurrentGroupStepIds ?? []) {
    for (const stepId of groupStepIds) {
      const stepIndex = session.stepIds.indexOf(stepId);
      if (stepIndex >= 0 && stepIndex < constrainedIndex && !done.has(stepId)) {
        constrainedIndex = stepIndex;
      }
    }
  }

  return constrainedIndex;
}

function findNextIndexAfterGroupAction(
  session: PlaybackSession,
  stepId: string,
  completedSteps: string[],
  skippedSteps: string[],
  startIndex: number,
): number {
  const groupStepIds = session.concurrentGroupStepIds?.find(group => group.includes(stepId));
  let nextIndex: number;
  if (!groupStepIds) {
    nextIndex = findNextUncompletedIndex(session.stepIds, completedSteps, skippedSteps, startIndex);
  } else {
    const done = new Set([
      ...completedSteps,
      ...skippedSteps,
    ]);
    const groupIndices = groupStepIds
      .map(groupStepId => session.stepIds.indexOf(groupStepId))
      .filter(index => index >= 0);

    nextIndex = -1;
    for (const index of groupIndices) {
      if (!done.has(session.stepIds[index]!)) {
        nextIndex = index;
        break;
      }
    }

    if (nextIndex < 0) {
      const lastGroupIndex = Math.max(...groupIndices);
      nextIndex = findNextUncompletedIndex(
        session.stepIds,
        completedSteps,
        skippedSteps,
        Math.max(startIndex, lastGroupIndex + 1),
      );
    }
  }

  return constrainToConcurrentGroupBarrier(
    session,
    nextIndex,
    completedSteps,
    skippedSteps,
  );
}

function startSession(
  instructionId: string,
  instructionCascadingUpdatedAt: number | undefined,
  stepIds: string[],
  durations?: Record<string, number>,
  concurrentGroupStepIds?: string[][],
): PlaybackSession {
  return {
    instructionId,
    ...(instructionCascadingUpdatedAt !== undefined
      ? { instructionCascadingUpdatedAt }
      : {}),
    stepIds,
    concurrentGroupStepIds,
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

  const currentStepIndex = findNextIndexAfterGroupAction(
    session,
    stepId,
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

  if (session.concurrentGroupStepIds?.some(group => group.includes(stepId))) {
    currentStepIndex = findNextIndexAfterGroupAction(
      session,
      stepId,
      session.completedSteps,
      skippedSteps,
      session.currentStepIndex,
    );
  } else if (isCurrentStep) {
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

  currentStepIndex = constrainToConcurrentGroupBarrier(
    session,
    currentStepIndex,
    session.completedSteps,
    skippedSteps,
  );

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
  const targetGroup = session.concurrentGroupStepIds?.find(group => group.includes(stepId));
  const done = new Set([
    ...session.completedSteps,
    ...session.skippedSteps,
  ]);
  const isActiveGroup = targetGroup?.some(groupStepId => !done.has(groupStepId)) ?? false;
  timer = timerNavigateToStep(timer, stepId, !isActiveGroup);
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
        ? action.instructionCascadingUpdatedAt
        : undefined,
      action.type === 'start'
        ? action.stepIds
        : [],
      action.type === 'start'
        ? action.durations
        : undefined,
      action.type === 'start'
        ? action.concurrentGroupStepIds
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
