import { describe, expect, it } from 'vitest';
import { loadPlaybackSession } from '~/lib/playback/session-validation';
import { createMemoryStorage } from '~/lib/playback/storage';

describe('playback session validation', () => {
  it('invalidates outdated progress before a playback plan is available', () => {
    const storage = createMemoryStorage();
    storage.set('session', {
      instructionId: 'recipe',
      instructionCascadingUpdatedAt: Date.parse('2026-03-01T00:00:00.000Z'),
      stepIds: ['step-1'],
      durations: {},
      currentStepIndex: 0,
      completedSteps: [],
      skippedSteps: [],
      timer: { stepTimers: {}, currentStepId: 'step-1', totalElapsed: 0 },
      paused: false,
    });

    const loaded = loadPlaybackSession(
      storage,
      'recipe',
      '2026-03-01T00:00:00.001Z',
    );

    expect(loaded.session).toBeUndefined();
    expect(loaded.invalidationReason).toBe('outdatedInstruction');
    expect(storage.get('session')).toBeUndefined();
  });
});
