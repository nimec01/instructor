import type { ComputedRef, Ref } from 'vue';
import type { InstructionBase } from '~/lib/instruction/schema';
import type { PreCheckState } from '~/lib/playback/precheck';
import type { PlaybackSession } from '~/lib/playback/session';
import type { StorageAdapter } from '~/lib/playback/storage';
import type { FlatStep, PlaybackPlan } from '~/lib/playback/types';
import { computed, getCurrentInstance, onUnmounted, ref, watch } from 'vue';
import { formatDuration } from '~/lib/instruction/duration';
import { createPreCheckItems, initialPreCheckState, isPreCheckSatisfied } from '~/lib/playback/precheck';
import { isSessionComplete, sessionReducer } from '~/lib/playback/session';
import { adjustTimerForElapsedTime, tickTimer } from '~/lib/playback/timer';

const STORAGE_KEY_SESSION = 'session';

export type PlaybackPhase = 'precheck' | 'resume' | 'playing' | 'complete';

export interface UsePlaybackReturn {
  phase: Ref<PlaybackPhase>;
  session: Ref<PlaybackSession | undefined>;
  precheck: Ref<PreCheckState>;
  currentStep: ComputedRef<FlatStep | undefined>;
  isComplete: ComputedRef<boolean>;
  elapsedFormatted: ComputedRef<string>;
  documentTitle: ComputedRef<string | undefined>;
  hasSavedSession: ComputedRef<boolean>;
  resumeInvalidationReason: 'differentInstruction' | 'outdatedInstruction' | undefined;
  lateSyncStartStepIds: ComputedRef<string[]>;
  completeStep: (stepId: string) => void;
  skipStep: (stepId: string) => void;
  navigateToStep: (stepId: string) => void;
  previousStep: () => void;
  pause: () => void;
  resume: () => void;
  startPlayback: (restart?: boolean) => void;
  confirmPreCheckItem: (itemId: string) => void;
  skipOptionalPreCheckItem: (itemId: string) => void;
  unskipOptionalPreCheckItem: (itemId: string) => void;
  acknowledgeMissing: (itemId: string) => void;
  unconfirmPreCheckItem: (itemId: string) => void;
  unacknowledgeMissing: (itemId: string) => void;
}

function formatElapsed(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function usePlayback(
  instructionRef: Ref<InstructionBase | null>,
  planRef: Ref<PlaybackPlan | null>,
  instructionId: string,
  storage?: StorageAdapter,
  instructionCascadingUpdatedAt?: Date | string,
): UsePlaybackReturn {
  const instruction = computed(() => instructionRef.value);
  const plan = computed(() => planRef.value);

  const precheckItems = computed(() => {
    return instruction.value
      ? createPreCheckItems(instruction.value)
      : [];
  });
  const precheckState = ref<PreCheckState>(
    initialPreCheckState(precheckItems.value),
  );

  function resetPrecheckState() {
    precheckState.value = initialPreCheckState(precheckItems.value);
  }

  watch(precheckItems, resetPrecheckState);

  const stepIds = computed(() => getPlaybackStepIds(plan.value));
  const concurrentGroupStepIds = computed(() => plan.value?.concurrentGroups.map(group => group.steps.map(step => step.id)) ?? []);
  const stepDurations = computed<Record<string, number>>(() => {
    const result: Record<string, number> = {};
    if (!plan.value) {
      return result;
    }
    for (const step of plan.value.flatSteps) {
      if (step.duration !== undefined) {
        result[step.id] = step.duration;
      }
    }
    return result;
  });

  const savedSession = storage?.get(STORAGE_KEY_SESSION);
  const currentCascadingTimestamp = toMilliseconds(instructionCascadingUpdatedAt);
  let hasSaved = false;
  let resumeInvalidationReason: UsePlaybackReturn['resumeInvalidationReason'];
  let initialSession: PlaybackSession | undefined;
  if (savedSession !== undefined) {
    let loaded: PlaybackSession | undefined;
    if (isPlaybackSession(savedSession)) {
      loaded = savedSession;
    }
    const matchesInstruction = loaded?.instructionId === instructionId;
    const matchesTimestamp = currentCascadingTimestamp !== undefined
      && typeof loaded?.instructionCascadingUpdatedAt === 'number'
      && loaded.instructionCascadingUpdatedAt === currentCascadingTimestamp;

    if (loaded && matchesInstruction && matchesTimestamp) {
      const currentStepId = loaded.stepIds[loaded.currentStepIndex];
      const hasMatchingSteps = loaded.stepIds.length === stepIds.value.length
        && stepIds.value.every(stepId => loaded.stepIds.includes(stepId));
      if (currentStepId && hasMatchingSteps) {
        loaded.stepIds = stepIds.value;
        loaded.currentStepIndex = stepIds.value.indexOf(currentStepId);

        const currentStep = plan.value?.flatSteps.find(step => step.id === currentStepId);
        const isWaitingForSyncStart = currentStep?.syncStartOffset !== undefined
          && currentStep.syncStartOffset > loaded.timer.totalElapsed
          && (loaded.timer.stepTimers[currentStepId]?.elapsed ?? 0) === 0;
        if (isWaitingForSyncStart) {
          const done = new Set([
            ...loaded.completedSteps,
            ...loaded.skippedSteps,
          ]);
          const parentStepId = stepIds.value.find((stepId) => {
            const step = plan.value?.flatSteps.find(candidate => candidate.id === stepId);
            return step?.syncStartOffset === undefined && !done.has(stepId);
          });
          if (parentStepId) {
            loaded.currentStepIndex = stepIds.value.indexOf(parentStepId);
            loaded.timer = { ...loaded.timer, currentStepId: parentStepId };
          }
        }
        loaded.concurrentGroupStepIds ??= concurrentGroupStepIds.value;
        if (typeof loaded.lastUpdatedAt === 'number') {
          const now = Date.now();
          const elapsedMs = now - loaded.lastUpdatedAt;
          if (elapsedMs > 0) {
            const elapsedSeconds = elapsedMs / 1000;
            const done = new Set([
              ...loaded.completedSteps,
              ...loaded.skippedSteps,
            ]);
            const activeSyncStepIds = getSyncStartSteps(plan.value)
              .filter(step => done.has(step.id)
                || (loaded.timer.stepTimers[step.id]?.elapsed ?? 0) > 0
                || loaded.lateSyncStartStepIds?.includes(step.id))
              .map(step => step.id);
            loaded.timer = adjustTimerForElapsedTime(
              loaded.timer,
              elapsedSeconds,
              getRunningStepIds(loaded, activeSyncStepIds, getScheduledSyncSteps(plan.value)),
            );
            loaded.lastUpdatedAt = now;
          }
        }
        initialSession = loaded;
        hasSaved = true;
      } else {
        storage?.remove(STORAGE_KEY_SESSION);
        resumeInvalidationReason = 'outdatedInstruction';
      }
    } else {
      storage?.remove(STORAGE_KEY_SESSION);
      resumeInvalidationReason = loaded && !matchesInstruction
        ? 'differentInstruction'
        : 'outdatedInstruction';
    }
  }

  const session = ref<PlaybackSession | undefined>(initialSession);
  const phase = ref<PlaybackPhase>(hasSaved ? 'resume' : 'precheck');
  const timerOffset = ref(0);
  const activeSyncStartStepIds = ref<string[]>([]);
  let timerInterval: ReturnType<typeof setInterval> | null = null;

  const lateSyncStartStepIds = computed(() => session.value?.lateSyncStartStepIds ?? []);

  function initializeSyncStartSteps(currentSession: PlaybackSession): PlaybackSession {
    const done = new Set([
      ...currentSession.completedSteps,
      ...currentSession.skippedSteps,
    ]);
    const active = new Set(activeSyncStartStepIds.value);
    const late = new Set(currentSession.lateSyncStartStepIds ?? []);

    for (const step of getSyncStartSteps(plan.value)) {
      if (done.has(step.id) || (currentSession.timer.stepTimers[step.id]?.elapsed ?? 0) > 0) {
        active.add(step.id);
      } else if (step.syncStartOffset! <= currentSession.timer.totalElapsed) {
        active.add(step.id);
        if (step.syncStartOffset! < currentSession.timer.totalElapsed) {
          late.add(step.id);
        }
      }
    }

    activeSyncStartStepIds.value = [...active];
    return {
      ...currentSession,
      lateSyncStartStepIds: [...late],
    };
  }

  function startTimer() {
    if (timerInterval) {
      return;
    }
    timerOffset.value = Date.now();
    timerInterval = setInterval(() => {
      if (!session.value || session.value.paused) {
        return;
      }
      // Measure the wall-clock time since the last tick (or since the last
      // resume/step change, which resets the offset) and add only that
      // increment. tickTimer treats its argument as the new cumulative total
      // and derives the delta itself; passing a value that already includes
      // totalElapsed would add the accumulated time back on every tick.
      const currentSession = session.value;
      const previousTimer = currentSession.timer;
      const increment = (Date.now() - timerOffset.value) / 1000;
      const nextTotalElapsed = previousTimer.totalElapsed + increment;
      const scheduledSyncSteps = getScheduledSyncSteps(plan.value);
      const pendingSyncStarts = getSyncStartSteps(plan.value)
        .filter(step => !activeSyncStartStepIds.value.includes(step.id) && step.syncStartOffset! <= nextTotalElapsed)
        .sort((a, b) => a.syncStartOffset! - b.syncStartOffset!);
      let nextTimer = previousTimer;
      let tickFrom = previousTimer.totalElapsed;
      const late = new Set(currentSession.lateSyncStartStepIds ?? []);

      for (const step of pendingSyncStarts) {
        const offset = step.syncStartOffset!;
        const startAt = Math.max(tickFrom, Math.min(offset, nextTotalElapsed));
        if (startAt > tickFrom) {
          nextTimer = tickTimer(
            nextTimer,
            startAt,
            getRunningStepIds(currentSession, activeSyncStartStepIds.value, scheduledSyncSteps),
          );
          tickFrom = startAt;
        }

        activeSyncStartStepIds.value = [...activeSyncStartStepIds.value, step.id];
        if (offset < previousTimer.totalElapsed) {
          late.add(step.id);
        }
      }

      nextTimer = tickTimer(
        nextTimer,
        nextTotalElapsed,
        getRunningStepIds(currentSession, activeSyncStartStepIds.value, scheduledSyncSteps),
      );
      session.value = {
        ...currentSession,
        timer: nextTimer,
        lateSyncStartStepIds: [...late],
      };
      timerOffset.value = Date.now();
    }, 100);
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function persistSession() {
    const currentSession = session.value;
    if (!currentSession || !storage) {
      return;
    }
    // A completed session must not be re-persisted: the watcher fires async
    // after the complete step removes the session from storage, and writing it
    // back here would leave a stale "in progress" session behind.
    if (isSessionComplete(currentSession)) {
      storage.remove(STORAGE_KEY_SESSION);
      return;
    }
    const sessionToPersist = currentSession.paused
      ? {
          ...currentSession,
          lastUpdatedAt: Date.now(),
        }
      : currentSession;
    storage.set(STORAGE_KEY_SESSION, sessionToPersist);
  }

  watch(session, persistSession, { deep: true });

  function completeStep(stepId: string) {
    if (!session.value) {
      return;
    }
    session.value = sessionReducer(session.value, { type: 'completeStep', stepId });
    timerOffset.value = Date.now();
    if (isSessionComplete(session.value)) {
      phase.value = 'complete';
      stopTimer();
    }
  }

  function skipStep(stepId: string) {
    if (!session.value) {
      return;
    }
    session.value = sessionReducer(session.value, { type: 'skipStep', stepId });
    timerOffset.value = Date.now();
    if (isSessionComplete(session.value)) {
      phase.value = 'complete';
      stopTimer();
    }
  }

  function navigateToStep(stepId: string) {
    if (!session.value) {
      return;
    }
    session.value = sessionReducer(session.value, { type: 'navigateToStep', stepId });
    timerOffset.value = Date.now();
  }

  function previousStep() {
    if (!session.value) {
      return;
    }
    const prevIndex = session.value.currentStepIndex - 1;
    if (prevIndex < 0) {
      return;
    }
    const prevStepId = session.value.stepIds[prevIndex];
    if (prevStepId) {
      navigateToStep(prevStepId);
    }
  }

  function pause() {
    if (!session.value) {
      return;
    }
    session.value = sessionReducer(session.value, { type: 'pause' });
  }

  function resume() {
    if (!session.value) {
      return;
    }
    session.value = sessionReducer(session.value, { type: 'resume' });
    timerOffset.value = Date.now();
  }

  function startPlayback(restart = false) {
    if (!plan.value) {
      return;
    }
    if (restart) {
      session.value = undefined;
      activeSyncStartStepIds.value = [];
      resetPrecheckState();
      phase.value = 'precheck';
      return;
    }
    if (phase.value === 'precheck') {
      if (storage) {
        storage.remove(STORAGE_KEY_SESSION);
      }
      session.value = sessionReducer(undefined, {
        type: 'start',
        instructionId,
        instructionCascadingUpdatedAt: currentCascadingTimestamp,
        stepIds: stepIds.value,
        durations: stepDurations.value,
        concurrentGroupStepIds: concurrentGroupStepIds.value,
      });
    }
    if (session.value) {
      session.value = initializeSyncStartSteps(session.value);
    }
    phase.value = 'playing';
    timerOffset.value = Date.now();
    startTimer();
  }

  const currentStep = computed(() => {
    if (!session.value || !plan.value) {
      return undefined;
    }
    const stepId = session.value.stepIds[session.value.currentStepIndex];
    return plan.value.flatSteps.find(s => s.id === stepId);
  });

  const isComplete = computed(() => {
    return session.value
      ? isSessionComplete(session.value)
      : false;
  });

  const elapsedFormatted = computed(() => {
    if (!session.value) {
      return '0:00';
    }
    return formatElapsed(session.value.timer.totalElapsed);
  });

  const documentTitle = computed(() => {
    const name = instruction.value?.name;
    if (!name) {
      return undefined;
    }

    if (phase.value !== 'playing' || !session.value) {
      return name;
    }

    const currentStepId = currentStep.value?.id;
    const stepRemaining = currentStepId
      ? session.value.timer.stepTimers[currentStepId]?.countdownRemaining
      : undefined;

    if (stepRemaining === undefined) {
      return name;
    }

    return `${formatDuration(Math.max(0, Math.ceil(stepRemaining)))} - ${name}`;
  });

  const hasSavedSession = computed(() => hasSaved);

  function confirmPreCheckItem(itemId: string) {
    const state = precheckState.value;
    if (state.confirmedItemIds.includes(itemId)) {
      return;
    }
    precheckState.value = {
      ...state,
      confirmedItemIds: [...state.confirmedItemIds, itemId],
      skippedItemIds: state.skippedItemIds.filter(id => id !== itemId),
    };
  }

  function skipOptionalPreCheckItem(itemId: string) {
    const state = precheckState.value;
    const item = state.items.find(candidate => candidate.id === itemId);
    if (!item || item.required || state.skippedItemIds.includes(itemId)) {
      return;
    }
    precheckState.value = {
      ...state,
      confirmedItemIds: state.confirmedItemIds.filter(id => id !== itemId),
      acknowledgedMissingItemIds: state.acknowledgedMissingItemIds.filter(id => id !== itemId),
      skippedItemIds: [...state.skippedItemIds, itemId],
    };
  }

  function unskipOptionalPreCheckItem(itemId: string) {
    const state = precheckState.value;
    precheckState.value = {
      ...state,
      skippedItemIds: state.skippedItemIds.filter(id => id !== itemId),
    };
  }

  function acknowledgeMissing(itemId: string) {
    const state = precheckState.value;
    if (state.acknowledgedMissingItemIds.includes(itemId)) {
      return;
    }
    precheckState.value = {
      ...state,
      acknowledgedMissingItemIds: [...state.acknowledgedMissingItemIds, itemId],
    };
  }

  function unconfirmPreCheckItem(itemId: string) {
    const state = precheckState.value;
    precheckState.value = {
      ...state,
      confirmedItemIds: state.confirmedItemIds.filter(id => id !== itemId),
    };
  }

  function unacknowledgeMissing(itemId: string) {
    const state = precheckState.value;
    precheckState.value = {
      ...state,
      acknowledgedMissingItemIds: state.acknowledgedMissingItemIds.filter(id => id !== itemId),
    };
  }

  if (getCurrentInstance()) {
    onUnmounted(stopTimer);
  }

  return {
    phase,
    session,
    precheck: precheckState,
    currentStep,
    isComplete,
    elapsedFormatted,
    documentTitle,
    hasSavedSession,
    resumeInvalidationReason,
    lateSyncStartStepIds,
    completeStep,
    skipStep,
    navigateToStep,
    previousStep,
    pause,
    resume,
    startPlayback,
    confirmPreCheckItem,
    skipOptionalPreCheckItem,
    unskipOptionalPreCheckItem,
    acknowledgeMissing,
    unconfirmPreCheckItem,
    unacknowledgeMissing,
  };
}

export { isPreCheckSatisfied };

function isPlaybackSession(value: unknown): value is PlaybackSession {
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function toMilliseconds(value: Date | string | undefined): number | undefined {
  if (value === undefined) {
    return undefined;
  }

  let timestamp: number;
  if (value instanceof Date) {
    timestamp = value.getTime();
  } else {
    timestamp = Date.parse(value);
  }
  if (!Number.isFinite(timestamp)) {
    return undefined;
  }
  return timestamp;
}

function getRunningStepIds(
  session: PlaybackSession,
  syncStartStepIds: string[] = [],
  scheduledSyncSteps: FlatStep[] = [],
): string[] {
  const currentStepId = session.stepIds[session.currentStepIndex];
  const done = new Set([
    ...session.completedSteps,
    ...session.skippedSteps,
  ]);
  const activeSyncStartOrigins = new Set(
    scheduledSyncSteps
      .filter(step => syncStartStepIds.includes(step.id))
      .map(step => step.originInstructionId),
  );
  const waitingSyncStartStepIds = new Set(
    scheduledSyncSteps
      .filter(step => !activeSyncStartOrigins.has(step.originInstructionId))
      .map(step => step.id),
  );
  const group = currentStepId
    ? session.concurrentGroupStepIds?.find(stepIds => stepIds.includes(currentStepId))
    : undefined;
  let runningStepIds: string[];
  if (group) {
    runningStepIds = group.filter(stepId => !done.has(stepId) && !waitingSyncStartStepIds.has(stepId));
  } else if (currentStepId && !waitingSyncStartStepIds.has(currentStepId)) {
    runningStepIds = [currentStepId];
  } else {
    runningStepIds = [];
  }

  return [
    ...new Set([
      ...runningStepIds,
      ...syncStartStepIds.filter(stepId => !done.has(stepId)),
    ]),
  ];
}

function getSyncStartSteps(plan: PlaybackPlan | null): FlatStep[] {
  const scheduledOrigins = new Set<string>();
  return getScheduledSyncSteps(plan).filter((step) => {
    if (scheduledOrigins.has(step.originInstructionId)) {
      return false;
    }
    scheduledOrigins.add(step.originInstructionId);
    return true;
  });
}

function getScheduledSyncSteps(plan: PlaybackPlan | null): FlatStep[] {
  return plan?.flatSteps.filter(step => step.syncStartOffset !== undefined) ?? [];
}

function getPlaybackStepIds(plan: PlaybackPlan | null): string[] {
  const flatSteps = plan?.flatSteps ?? [];
  return [
    ...flatSteps.filter(step => step.syncStartOffset === undefined),
    ...flatSteps.filter(step => step.syncStartOffset !== undefined),
  ].map(step => step.id);
}
