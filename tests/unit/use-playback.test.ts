import type { DurationString, Instruction } from '~/lib/instruction/schema';
import type { PlaybackPlan } from '~/lib/playback/types';
import { describe, expect, it, vi } from 'vitest';
import { nextTick, ref } from 'vue';
import { isPreCheckSatisfied, usePlayback } from '~/composables/use-playback';
import { createMemoryStorage } from '~/lib/playback/storage';

const roughGuide: PlaybackPlan = {
  flatSteps: [
    {
      id: 's1',
      text: 'Boil water',
      duration: 600,
      originInstructionId: 'pasta',
    },
    {
      id: 's2',
      text: 'Add pasta',
      duration: 600,
      originInstructionId: 'pasta',
    },
    {
      id: 's3',
      text: 'Strain',
      duration: 120,
      originInstructionId: 'pasta',
    },
  ],
  concurrentGroups: [],
};
const CASCADE_UPDATED_AT = new Date('2026-01-01T00:00:00.000Z');

function makeInstruction(overrides: Partial<Instruction> = {}): Instruction {
  return {
    name: 'Pasta Dinner',
    type: 'recipe',
    tools: ['Large pot'],
    ingredients: ['Spaghetti'],
    steps: [
      { id: 's1', text: 'Boil water', duration: '10m' as DurationString },
    ],
    ...overrides,
  };
}

describe('usePlayback', () => {
  it('shows the current step timer in the playback title', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const plan = ref<PlaybackPlan>({
      flatSteps: [
        {
          id: 's1',
          text: 'Wait',
          duration: 5,
          originInstructionId: 'pasta',
        },
      ],
      concurrentGroups: [],
      estimatedDuration: 60,
    });
    const pb = usePlayback(ref(makeInstruction()), plan, 'pasta', createMemoryStorage());

    try {
      expect(pb.documentTitle.value).toBe('Pasta Dinner');

      pb.startPlayback();
      expect(pb.documentTitle.value).toBe('5s - Pasta Dinner');

      vi.advanceTimersByTime(1200);
      expect(pb.documentTitle.value).toBe('4s - Pasta Dinner');

      vi.advanceTimersByTime(4000);
      expect(pb.documentTitle.value).toBe('0s - Pasta Dinner');
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('keeps the instruction title when the current step has no timer', () => {
    vi.useFakeTimers();
    const plan: PlaybackPlan = {
      flatSteps: [
        {
          id: 's1',
          text: 'Wait',
          originInstructionId: 'pasta',
        },
      ],
      concurrentGroups: [],
      estimatedDuration: 60,
    };
    const pb = usePlayback(ref(makeInstruction()), ref(plan), 'pasta', createMemoryStorage());

    try {
      pb.startPlayback();

      expect(pb.documentTitle.value).toBe('Pasta Dinner');
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('starts in precheck phase with a fresh session', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    const pb = usePlayback(instruction, plan, 'pasta', storage);

    expect(pb.phase.value).toBe('precheck');
    expect(pb.session.value).toBeUndefined();
    expect(pb.precheck.value.items.length).toBe(2);
    expect(pb.currentStep.value).toBeUndefined();
  });

  it('populates a precheck item for each tool and ingredient', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const pb = usePlayback(instruction, plan, 'pasta', createMemoryStorage());

    const names = pb.precheck.value.items.map(i => i.name);
    expect(names).toContain('Large pot');
    expect(names).toContain('Spaghetti');
  });

  it('starting playback creates a session at the first step', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    const pb = usePlayback(instruction, plan, 'pasta', storage);

    pb.startPlayback();

    expect(pb.phase.value).toBe('playing');
    expect(pb.session.value?.instructionId).toBe('pasta');
    expect(pb.session.value?.stepIds).toEqual(['s1', 's2', 's3']);
    expect(pb.currentStep.value?.id).toBe('s1');
    expect(pb.currentStep.value?.text).toBe('Boil water');
  });

  it('stores the cascading timestamp with a new session', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    const pb = usePlayback(instruction, plan, 'pasta', storage, CASCADE_UPDATED_AT);

    pb.startPlayback();

    expect(pb.session.value?.instructionCascadingUpdatedAt).toBe(CASCADE_UPDATED_AT.getTime());
  });

  it('runs every timed branch while another concurrent tab is selected', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const before = {
      id: 'before',
      text: 'Before',
      duration: 10,
      originInstructionId: 'pasta',
    };
    const branchA = {
      id: 'branch-a',
      text: 'Branch A',
      duration: 10,
      group: 'work',
      originInstructionId: 'pasta',
    };
    const branchB = {
      id: 'branch-b',
      text: 'Branch B',
      duration: 10,
      group: 'work',
      originInstructionId: 'pasta',
    };
    const plan: PlaybackPlan = {
      flatSteps: [before, branchA, branchB],
      concurrentGroups: [
        {
          group: 'work',
          steps: [branchA, branchB],
        },
      ],
    };
    const pb = usePlayback(ref(makeInstruction()), ref(plan), 'pasta', createMemoryStorage());

    try {
      pb.startPlayback();
      vi.advanceTimersByTime(2000);

      expect(pb.session.value?.timer.stepTimers.before?.elapsed).toBeCloseTo(2);
      expect(pb.session.value?.timer.stepTimers['branch-a']?.elapsed).toBe(0);
      expect(pb.session.value?.timer.stepTimers['branch-b']?.elapsed).toBe(0);

      pb.completeStep('before');
      vi.advanceTimersByTime(2000);

      expect(pb.session.value?.timer.stepTimers['branch-a']?.elapsed).toBeCloseTo(2);
      expect(pb.session.value?.timer.stepTimers['branch-b']?.elapsed).toBeCloseTo(2);

      pb.navigateToStep('branch-b');
      vi.advanceTimersByTime(1000);

      expect(pb.currentStep.value?.id).toBe('branch-b');
      expect(pb.session.value?.timer.stepTimers['branch-a']?.elapsed).toBeCloseTo(3);
      expect(pb.session.value?.timer.stepTimers['branch-b']?.elapsed).toBeCloseTo(3);
      expect(pb.session.value?.timer.stepTimers['branch-a']?.countdownRemaining).toBeCloseTo(7);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('starts sync_end work at its target while the parent step remains active', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const parentStep = {
      id: 'parent',
      text: 'Parent work',
      originInstructionId: 'pasta',
    };
    const nestedStep = {
      id: 'nested',
      text: 'Nested work',
      originInstructionId: 'child',
      syncStartOffset: 5,
    };
    const plan: PlaybackPlan = {
      flatSteps: [parentStep, nestedStep],
      concurrentGroups: [],
    };
    const pb = usePlayback(ref(makeInstruction()), ref(plan), 'pasta', createMemoryStorage());

    try {
      pb.startPlayback();
      vi.advanceTimersByTime(7000);

      expect(pb.currentStep.value?.id).toBe('parent');
      expect(pb.session.value?.timer.stepTimers.parent?.elapsed).toBeCloseTo(7);
      expect(pb.session.value?.timer.stepTimers.nested?.elapsed).toBeCloseTo(2);
      expect(pb.lateSyncStartStepIds.value).toEqual([]);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('starts overdue sync_end work immediately and exposes its late status', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const plan: PlaybackPlan = {
      flatSteps: [
        {
          id: 'parent',
          text: 'Parent work',
          originInstructionId: 'pasta',
        },
        {
          id: 'nested',
          text: 'Nested work',
          originInstructionId: 'child',
          syncStartOffset: -5,
        },
      ],
      concurrentGroups: [],
    };
    const pb = usePlayback(ref(makeInstruction()), ref(plan), 'pasta', createMemoryStorage());

    try {
      pb.startPlayback();
      vi.advanceTimersByTime(2000);

      expect(pb.currentStep.value?.id).toBe('parent');
      expect(pb.session.value?.timer.stepTimers.nested?.elapsed).toBeCloseTo(2);
      expect(pb.lateSyncStartStepIds.value).toEqual(['nested']);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('runs parent work while a scheduled nested step authored first waits and starts', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const plan: PlaybackPlan = {
      flatSteps: [
        {
          id: 'nested',
          text: 'Nested work',
          originInstructionId: 'child',
          syncStartOffset: 5,
        },
        {
          id: 'parent',
          text: 'Parent work',
          originInstructionId: 'pasta',
        },
      ],
      concurrentGroups: [],
    };
    const pb = usePlayback(ref(makeInstruction()), ref(plan), 'pasta', createMemoryStorage());

    try {
      pb.startPlayback();
      vi.advanceTimersByTime(3000);
      expect(pb.session.value?.timer.stepTimers.nested?.elapsed).toBe(0);

      vi.advanceTimersByTime(2000);
      expect(pb.session.value?.timer.stepTimers.nested?.elapsed).toBe(0);

      vi.advanceTimersByTime(1000);
      expect(pb.currentStep.value?.id).toBe('parent');
      expect(pb.session.value?.stepIds).toEqual(['parent', 'nested']);
      expect(pb.session.value?.timer.stepTimers.parent?.elapsed).toBeCloseTo(6);
      expect(pb.session.value?.timer.stepTimers.nested?.elapsed).toBeCloseTo(1);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('resumes saved playback on parent work before a not-yet-due nested step', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const plan: PlaybackPlan = {
      flatSteps: [
        {
          id: 'nested',
          text: 'Nested work',
          originInstructionId: 'child',
          syncStartOffset: 5,
        },
        {
          id: 'parent',
          text: 'Parent work',
          originInstructionId: 'pasta',
        },
      ],
      concurrentGroups: [],
    };
    const storage = createMemoryStorage();
    storage.set('session', {
      instructionId: 'pasta',
      instructionCascadingUpdatedAt: CASCADE_UPDATED_AT.getTime(),
      stepIds: ['nested', 'parent'],
      durations: {},
      currentStepIndex: 0,
      completedSteps: [],
      skippedSteps: [],
      timer: {
        stepTimers: {
          nested: { elapsed: 0, complete: false },
          parent: { elapsed: 0, complete: false },
        },
        currentStepId: 'nested',
        totalElapsed: 0,
      },
      paused: false,
      lastUpdatedAt: Date.now(),
    });
    const pb = usePlayback(ref(makeInstruction()), ref(plan), 'pasta', storage, CASCADE_UPDATED_AT);

    try {
      pb.startPlayback();
      vi.advanceTimersByTime(1000);

      expect(pb.currentStep.value?.id).toBe('parent');
      expect(pb.session.value?.timer.stepTimers.parent?.elapsed).toBeCloseTo(1);
      expect(pb.session.value?.timer.stepTimers.nested?.elapsed).toBe(0);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('uses the reference position when a nested step has no sync schedule', () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    const plan: PlaybackPlan = {
      flatSteps: [
        {
          id: 'parent',
          text: 'Parent work',
          originInstructionId: 'pasta',
        },
        {
          id: 'nested',
          text: 'Nested work',
          originInstructionId: 'child',
        },
      ],
      concurrentGroups: [],
    };
    const pb = usePlayback(ref(makeInstruction()), ref(plan), 'pasta', createMemoryStorage());

    try {
      pb.startPlayback();
      pb.completeStep('parent');
      vi.advanceTimersByTime(1000);

      expect(pb.currentStep.value?.id).toBe('nested');
      expect(pb.session.value?.timer.stepTimers.nested?.elapsed).toBeCloseTo(1);
      expect(pb.lateSyncStartStepIds.value).toEqual([]);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('enters resume phase when a saved session exists for the same instruction', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    storage.set('session', {
      instructionId: 'pasta',
      instructionCascadingUpdatedAt: CASCADE_UPDATED_AT.getTime(),
      stepIds: ['s1', 's2', 's3'],
      durations: {},
      currentStepIndex: 1,
      completedSteps: ['s1'],
      skippedSteps: [],
      timer: { stepTimers: {}, currentStepId: 's2', totalElapsed: 12 },
      paused: false,
    });

    const pb = usePlayback(instruction, plan, 'pasta', storage, CASCADE_UPDATED_AT);

    expect(pb.phase.value).toBe('resume');
    expect(pb.session.value?.currentStepIndex).toBe(1);
    expect(pb.currentStep.value?.id).toBe('s2');
  });

  it('discards a saved session when the instruction cascading timestamp changed', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    storage.set('session', {
      instructionId: 'pasta',
      instructionCascadingUpdatedAt: Date.parse('2026-03-01T00:00:00.000Z'),
      stepIds: ['s1', 's2', 's3'],
      durations: {},
      currentStepIndex: 1,
      completedSteps: ['s1'],
      skippedSteps: [],
      timer: { stepTimers: {}, currentStepId: 's2', totalElapsed: 12 },
      paused: false,
    });

    const pb = usePlayback(
      instruction,
      plan,
      'pasta',
      storage,
      '2026-03-01T00:00:00.001Z',
    );

    expect(pb.phase.value).toBe('precheck');
    expect(storage.get('session')).toBeUndefined();
    expect(pb.resumeInvalidationReason).toBe('outdatedInstruction');
  });

  it('discards a legacy saved session without a cascading timestamp', () => {
    const storage = createMemoryStorage();
    storage.set('session', {
      instructionId: 'pasta',
      stepIds: ['s1', 's2', 's3'],
      durations: {},
      currentStepIndex: 1,
      completedSteps: ['s1'],
      skippedSteps: [],
      timer: { stepTimers: {}, currentStepId: 's2', totalElapsed: 12 },
      paused: false,
    });

    const pb = usePlayback(
      ref(makeInstruction()),
      ref(roughGuide),
      'pasta',
      storage,
      CASCADE_UPDATED_AT,
    );

    expect(pb.phase.value).toBe('precheck');
    expect(storage.get('session')).toBeUndefined();
    expect(pb.resumeInvalidationReason).toBe('outdatedInstruction');
  });

  it('enters precheck for a saved session belonging to a different instruction', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    storage.set('session', {
      instructionId: 'other',
      stepIds: ['a'],
      durations: {},
      currentStepIndex: 0,
      completedSteps: [],
      skippedSteps: [],
      timer: { stepTimers: {}, currentStepId: 'a', totalElapsed: 0 },
      paused: false,
    });

    const pb = usePlayback(instruction, plan, 'pasta', storage);

    expect(pb.phase.value).toBe('precheck');
  });

  it('discards a saved session belonging to a different instruction', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    storage.set('session', {
      instructionId: 'other',
      instructionCascadingUpdatedAt: CASCADE_UPDATED_AT.getTime(),
      stepIds: ['a'],
      durations: {},
      currentStepIndex: 0,
      completedSteps: [],
      skippedSteps: [],
      timer: { stepTimers: {}, currentStepId: 'a', totalElapsed: 0 },
      paused: false,
    });

    const pb = usePlayback(instruction, plan, 'pasta', storage, CASCADE_UPDATED_AT);

    expect(storage.get('session')).toBeUndefined();
    expect(pb.resumeInvalidationReason).toBe('differentInstruction');
  });

  it('resuming keeps the saved session and starts playing', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    storage.set('session', {
      instructionId: 'pasta',
      instructionCascadingUpdatedAt: CASCADE_UPDATED_AT.getTime(),
      stepIds: ['s1', 's2', 's3'],
      durations: {},
      currentStepIndex: 2,
      completedSteps: ['s1', 's2'],
      skippedSteps: [],
      timer: { stepTimers: {}, currentStepId: 's3', totalElapsed: 30 },
      paused: false,
    });

    const pb = usePlayback(instruction, plan, 'pasta', storage, CASCADE_UPDATED_AT);
    expect(pb.phase.value).toBe('resume');

    pb.startPlayback(false);

    expect(pb.phase.value).toBe('playing');
    expect(pb.session.value?.completedSteps).toEqual(['s1', 's2']);
    expect(pb.currentStep.value?.id).toBe('s3');
  });

  it('restarting from resume goes back to the pre-check screen', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    storage.set('session', {
      instructionId: 'pasta',
      instructionCascadingUpdatedAt: CASCADE_UPDATED_AT.getTime(),
      stepIds: ['s1', 's2', 's3'],
      durations: {},
      currentStepIndex: 2,
      completedSteps: ['s1', 's2'],
      skippedSteps: [],
      timer: { stepTimers: {}, currentStepId: 's3', totalElapsed: 30 },
      paused: false,
    });

    const pb = usePlayback(instruction, plan, 'pasta', storage, CASCADE_UPDATED_AT);
    expect(pb.phase.value).toBe('resume');

    pb.startPlayback(true);

    expect(pb.phase.value).toBe('precheck');
    expect(pb.session.value).toBeUndefined();
    expect(storage.get('session')).toBeDefined();
  });

  it('starting from the pre-check after a restart starts a fresh session', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    storage.set('session', {
      instructionId: 'pasta',
      instructionCascadingUpdatedAt: CASCADE_UPDATED_AT.getTime(),
      stepIds: ['s1', 's2', 's3'],
      durations: {},
      currentStepIndex: 2,
      completedSteps: ['s1', 's2'],
      skippedSteps: [],
      timer: { stepTimers: {}, currentStepId: 's3', totalElapsed: 30 },
      paused: false,
    });

    const pb = usePlayback(instruction, plan, 'pasta', storage, CASCADE_UPDATED_AT);
    pb.startPlayback(true);
    expect(pb.phase.value).toBe('precheck');

    pb.startPlayback(false);

    expect(pb.phase.value).toBe('playing');
    expect(pb.session.value?.completedSteps).toEqual([]);
    expect(pb.currentStep.value?.id).toBe('s1');
  });

  it('completing the final step transitions to complete phase', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const pb = usePlayback(instruction, plan, 'pasta', createMemoryStorage());

    pb.startPlayback();
    pb.completeStep('s1');
    pb.completeStep('s2');
    pb.completeStep('s3');

    expect(pb.phase.value).toBe('complete');
  });

  it('persists the session to storage', async () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    const pb = usePlayback(instruction, plan, 'pasta', storage);

    pb.startPlayback();
    pb.completeStep('s1');
    await nextTick();

    const saved = storage.get('session') as { completedSteps: string[] } | undefined;
    expect(saved).toBeDefined();
    expect(saved?.completedSteps).toContain('s1');
  });

  it('navigates to a step and updates the current step', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const pb = usePlayback(instruction, plan, 'pasta', createMemoryStorage());

    pb.startPlayback();
    pb.navigateToStep('s3');

    expect(pb.currentStep.value?.id).toBe('s3');
  });

  it('restarting preserves the saved session until a new session starts', async () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    const pb = usePlayback(instruction, plan, 'pasta', storage);

    pb.startPlayback();
    pb.completeStep('s1');
    await nextTick();
    expect(pb.session.value?.completedSteps).toContain('s1');

    pb.startPlayback(true);

    expect(pb.session.value).toBeUndefined();
    expect(storage.get('session')).toBeDefined();

    pb.startPlayback(false);
    await nextTick();

    expect(storage.get('session')).toBeDefined();
    expect(pb.session.value?.completedSteps).toEqual([]);
  });

  it('overwrites the saved session when starting a new session', async () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const storage = createMemoryStorage();
    storage.set('session', {
      instructionId: 'pasta',
      instructionCascadingUpdatedAt: CASCADE_UPDATED_AT.getTime(),
      stepIds: ['s1', 's2', 's3'],
      durations: {},
      currentStepIndex: 2,
      completedSteps: ['s1', 's2'],
      skippedSteps: [],
      timer: { stepTimers: {}, currentStepId: 's3', totalElapsed: 30 },
      paused: false,
    });

    const pb = usePlayback(instruction, plan, 'pasta', storage, CASCADE_UPDATED_AT);
    pb.startPlayback(true);
    pb.startPlayback(false);
    await nextTick();

    const saved = storage.get('session') as {
      currentStepIndex: number;
      completedSteps: string[];
      timer: { currentStepId: string; totalElapsed: number };
    };
    expect(saved.currentStepIndex).toBe(0);
    expect(saved.completedSteps).toEqual([]);
    expect(saved.timer.currentStepId).toBe('s1');
    expect(saved.timer.totalElapsed).toBe(0);
  });

  it('confirms and acknowledges precheck items', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const pb = usePlayback(instruction, plan, 'pasta', createMemoryStorage());
    const pot = pb.precheck.value.items.find(item => item.name === 'Large pot')!;
    const spaghetti = pb.precheck.value.items.find(item => item.name === 'Spaghetti')!;

    pb.confirmPreCheckItem(pot.id);
    pb.acknowledgeMissing(spaghetti.id);

    expect(pb.precheck.value.confirmedItemIds).toContain(pot.id);
    expect(pb.precheck.value.acknowledgedMissingItemIds).toContain(spaghetti.id);
  });

  it('skips optional precheck items without bypassing unresolved required items', () => {
    const instruction = ref(makeInstruction({
      tools: ['Large pot'],
      ingredients: [
        'Spaghetti',
        { name: 'Parmesan', optional: true },
      ],
    }));
    const plan = ref(roughGuide);
    const pb = usePlayback(instruction, plan, 'pasta', createMemoryStorage());
    const pot = pb.precheck.value.items.find(item => item.name === 'Large pot')!;
    const spaghetti = pb.precheck.value.items.find(item => item.name === 'Spaghetti')!;
    const parmesan = pb.precheck.value.items.find(item => item.name === 'Parmesan')!;

    pb.skipOptionalPreCheckItem(parmesan.id);

    expect(pb.precheck.value.skippedItemIds).toContain(parmesan.id);
    expect(pb.precheck.value.skippedItemIds).not.toContain(pot.id);
    expect(isPreCheckSatisfied(pb.precheck.value)).toBe(false);

    pb.confirmPreCheckItem(pot.id);
    pb.acknowledgeMissing(spaghetti.id);

    expect(isPreCheckSatisfied(pb.precheck.value)).toBe(true);
  });

  it('keeps skip and confirmation actions independent for same-named items', () => {
    const instruction = ref(makeInstruction({
      tools: [
        { name: 'Scale', optional: true },
        'Scale',
      ],
      ingredients: [
        { name: 'Parmesan', optional: true },
      ],
    }));
    const plan = ref(roughGuide);
    const pb = usePlayback(instruction, plan, 'pasta', createMemoryStorage());
    const optionalItem = pb.precheck.value.items[0]!;
    const requiredItem = pb.precheck.value.items[1]!;

    pb.skipOptionalPreCheckItem(optionalItem.id);

    expect(pb.precheck.value.skippedItemIds).toEqual([optionalItem.id]);
    expect(isPreCheckSatisfied(pb.precheck.value)).toBe(false);

    pb.confirmPreCheckItem(requiredItem.id);

    expect(pb.precheck.value.confirmedItemIds).toEqual([requiredItem.id]);
    expect(isPreCheckSatisfied(pb.precheck.value)).toBe(true);
  });

  it('pauses and resumes the session', () => {
    const instruction = ref(makeInstruction());
    const plan = ref(roughGuide);
    const pb = usePlayback(instruction, plan, 'pasta', createMemoryStorage());

    pb.startPlayback();
    expect(pb.session.value?.paused).toBe(false);

    pb.pause();
    expect(pb.session.value?.paused).toBe(true);

    pb.resume();
    expect(pb.session.value?.paused).toBe(false);
  });
});
