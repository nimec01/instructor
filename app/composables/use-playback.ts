import type { ComputedRef, Ref } from 'vue';
import type { InstructionBase } from '~/lib/instruction/schema';
import type { PreCheckState } from '~/lib/playback/precheck';
import type { PlaybackSession } from '~/lib/playback/session';
import type { StorageAdapter } from '~/lib/playback/storage';
import type { FlatStep, PlaybackPlan } from '~/lib/playback/types';
import { computed, getCurrentInstance, onUnmounted, ref, watch } from 'vue';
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
  hasSavedSession: ComputedRef<boolean>;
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

  const stepIds = computed(() => plan.value?.flatSteps.map(s => s.id) ?? []);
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
  const hasSaved = !!savedSession
    && typeof savedSession === 'object'
    && 'instructionId' in savedSession
    && (savedSession as { instructionId: string }).instructionId === instructionId;

  let initialSession: PlaybackSession | undefined;
  if (hasSaved && savedSession && typeof savedSession === 'object') {
    const loaded = savedSession as PlaybackSession;
    loaded.concurrentGroupStepIds ??= concurrentGroupStepIds.value;
    if (typeof loaded.lastUpdatedAt === 'number') {
      const now = Date.now();
      const elapsedMs = now - loaded.lastUpdatedAt;
      if (elapsedMs > 0) {
        const elapsedSeconds = elapsedMs / 1000;
        loaded.timer = adjustTimerForElapsedTime(loaded.timer, elapsedSeconds, getRunningStepIds(loaded));
        loaded.lastUpdatedAt = now;
      }
    }
    initialSession = loaded;
  }

  const session = ref<PlaybackSession | undefined>(initialSession);
  const phase = ref<PlaybackPhase>(hasSaved ? 'resume' : 'precheck');
  const timerOffset = ref(0);
  const activeSyncStartStepIds = ref<string[]>([]);
  let timerInterval: ReturnType<typeof setInterval> | null = null;

  const lateSyncStartStepIds = computed(() => session.value?.lateSyncStartStepIds ?? []);

  function getSyncStartSteps(): FlatStep[] {
    return plan.value?.flatSteps.filter(step => step.syncStartOffset !== undefined) ?? [];
  }

  function initializeSyncStartSteps(currentSession: PlaybackSession): PlaybackSession {
    const done = new Set([
      ...currentSession.completedSteps,
      ...currentSession.skippedSteps,
    ]);
    const active = new Set(activeSyncStartStepIds.value);
    const late = new Set(currentSession.lateSyncStartStepIds ?? []);

    for (const step of getSyncStartSteps()) {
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
      const scheduledStepIds = getSyncStartSteps().map(step => step.id);
      const pendingSyncStarts = getSyncStartSteps()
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
            getRunningStepIds(currentSession, activeSyncStartStepIds.value, scheduledStepIds),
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
        getRunningStepIds(currentSession, activeSyncStartStepIds.value, scheduledStepIds),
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
    hasSavedSession,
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

function getRunningStepIds(
  session: PlaybackSession,
  syncStartStepIds: string[] = [],
  scheduledStepIds: string[] = [],
): string[] {
  const currentStepId = session.stepIds[session.currentStepIndex];
  const done = new Set([
    ...session.completedSteps,
    ...session.skippedSteps,
  ]);
  const waitingSyncStartStepIds = new Set(
    scheduledStepIds.filter(stepId => !syncStartStepIds.includes(stepId)),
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
