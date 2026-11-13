import type { PlaybackSession } from './session';
import type { StorageAdapter } from './storage';

export const PLAYBACK_SESSION_STORAGE_KEY = 'session';

export type PlaybackSessionInvalidationReason = 'differentInstruction' | 'outdatedInstruction';

export function loadPlaybackSession(
  storage: StorageAdapter | undefined,
  instructionId: string,
  instructionCascadingUpdatedAt?: Date | string,
): {
  savedSession: unknown;
  session: PlaybackSession | undefined;
  invalidationReason: PlaybackSessionInvalidationReason | undefined;
} {
  const savedSession = storage?.get(PLAYBACK_SESSION_STORAGE_KEY);
  const invalidationReason = getPlaybackSessionInvalidationReason(
    savedSession,
    instructionId,
    instructionCascadingUpdatedAt,
  );
  if (invalidationReason)
    storage?.remove(PLAYBACK_SESSION_STORAGE_KEY);

  return {
    savedSession,
    session: invalidationReason || !isPlaybackSession(savedSession)
      ? undefined
      : savedSession,
    invalidationReason,
  };
}

function getPlaybackSessionInvalidationReason(
  savedSession: unknown,
  instructionId: string,
  instructionCascadingUpdatedAt?: Date | string,
): PlaybackSessionInvalidationReason | undefined {
  if (savedSession === undefined)
    return undefined;
  if (!isPlaybackSession(savedSession))
    return 'outdatedInstruction';
  if (savedSession.instructionId !== instructionId)
    return 'differentInstruction';

  const currentTimestamp = toMilliseconds(instructionCascadingUpdatedAt);
  if (currentTimestamp === undefined
    || savedSession.instructionCascadingUpdatedAt !== currentTimestamp) {
    return 'outdatedInstruction';
  }
}

export function isPlaybackSession(value: unknown): value is PlaybackSession {
  if (!isRecord(value) || !isRecord(value.timer)) {
    return false;
  }

  return typeof value.instructionId === 'string'
    && (value.instructionCascadingUpdatedAt === undefined || typeof value.instructionCascadingUpdatedAt === 'number')
    && Array.isArray(value.stepIds)
    && value.stepIds.every(stepId => typeof stepId === 'string')
    && typeof value.currentStepIndex === 'number'
    && Number.isInteger(value.currentStepIndex)
    && value.currentStepIndex >= 0
    && value.currentStepIndex < value.stepIds.length
    && Array.isArray(value.completedSteps)
    && value.completedSteps.every(stepId => typeof stepId === 'string')
    && Array.isArray(value.skippedSteps)
    && value.skippedSteps.every(stepId => typeof stepId === 'string')
    && typeof value.paused === 'boolean'
    && isRecord(value.timer.stepTimers)
    && typeof value.timer.currentStepId === 'string'
    && typeof value.timer.totalElapsed === 'number';
}

export function toMilliseconds(value: Date | string | undefined): number | undefined {
  if (value === undefined)
    return undefined;

  const timestamp = value instanceof Date
    ? value.getTime()
    : Date.parse(value);
  return Number.isFinite(timestamp)
    ? timestamp
    : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
