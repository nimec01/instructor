import type { PlaybackSession } from '~/lib/playback/session';
import { describe, expect, it } from 'vitest';
import { isSessionComplete, sessionReducer } from '~/lib/playback/session';

const STEP_IDS = ['s1', 's2', 's3'];

function createTestSession(stepIds: string[] = STEP_IDS): PlaybackSession {
  return sessionReducer(undefined, { type: 'start', instructionId: 'inst-1', stepIds });
}

describe('session reducer', () => {
  describe('start', () => {
    it('creates a session with the first step as current', () => {
      const session = createTestSession();

      expect(session.instructionId).toBe('inst-1');
      expect(session.currentStepIndex).toBe(0);
      expect(session.stepIds).toEqual(['s1', 's2', 's3']);
      expect(session.completedSteps).toEqual([]);
      expect(session.skippedSteps).toEqual([]);
      expect(session.timer).toEqual({
        stepTimers: {
          s1: {
            duration: undefined,
            countdownRemaining: undefined,
            elapsed: 0,
            complete: false,
          },
          s2: {
            duration: undefined,
            countdownRemaining: undefined,
            elapsed: 0,
            complete: false,
          },
          s3: {
            duration: undefined,
            countdownRemaining: undefined,
            elapsed: 0,
            complete: false,
          },
        },
        currentStepId: 's1',
        totalElapsed: 0,
      });
      expect(session.paused).toBe(false);
    });
  });

  describe('completeStep', () => {
    it('marks the step as completed and advances to the next', () => {
      const next = sessionReducer(createTestSession(), { type: 'completeStep', stepId: 's1' });

      expect(next.completedSteps).toEqual(['s1']);
      expect(next.currentStepIndex).toBe(1);
    });

    it('does not pass a concurrent group with an unfinished branch', () => {
      let session = sessionReducer(undefined, {
        type: 'start',
        instructionId: 'inst-1',
        stepIds: [
          'before',
          'branch-a',
          'branch-b',
          'after',
        ],
        concurrentGroupStepIds: [
          ['branch-a', 'branch-b'],
        ],
      });

      session = sessionReducer(session, { type: 'completeStep', stepId: 'before' });
      session = sessionReducer(session, { type: 'navigateToStep', stepId: 'branch-b' });
      session = sessionReducer(session, { type: 'completeStep', stepId: 'branch-b' });

      expect(session.currentStepIndex).toBe(1);
      expect(session.stepIds[session.currentStepIndex]).toBe('branch-a');

      session = sessionReducer(session, { type: 'completeStep', stepId: 'branch-a' });

      expect(session.currentStepIndex).toBe(3);
      expect(session.stepIds[session.currentStepIndex]).toBe('after');
    });

    it('does not complete a later step before unfinished concurrent branches', () => {
      let session = sessionReducer(undefined, {
        type: 'start',
        instructionId: 'inst-1',
        stepIds: ['branch-a', 'branch-b', 'after'],
        concurrentGroupStepIds: [
          ['branch-a', 'branch-b'],
        ],
      });

      session = sessionReducer(session, { type: 'navigateToStep', stepId: 'after' });
      session = sessionReducer(session, { type: 'completeStep', stepId: 'after' });

      expect(session.currentStepIndex).toBe(0);
      expect(isSessionComplete(session)).toBe(false);
    });

    it('marks the session complete when finishing the last step', () => {
      let session = createTestSession();
      session = sessionReducer(session, { type: 'completeStep', stepId: 's1' });
      session = sessionReducer(session, { type: 'completeStep', stepId: 's2' });
      const final = sessionReducer(session, { type: 'completeStep', stepId: 's3' });

      expect(final.completedSteps).toEqual(['s1', 's2', 's3']);
      expect(final.currentStepIndex).toBe(3);
    });

    it('skips over already-completed steps when advancing', () => {
      let session = createTestSession();
      session = sessionReducer(session, { type: 'completeStep', stepId: 's1' });
      session = sessionReducer(session, { type: 'completeStep', stepId: 's2' });
      session = sessionReducer(session, { type: 'completeStep', stepId: 's3' });
      // Session is complete at index 3; going back and re-completing s1 should not change index
      session = { ...session, currentStepIndex: 0 };
      const next = sessionReducer(session, { type: 'completeStep', stepId: 's1' });

      expect(next.currentStepIndex).toBe(3);
      expect(next.completedSteps).toEqual(['s1', 's2', 's3']);
    });
  });

  describe('skipStep', () => {
    it('adds the optional step to skipped and advances', () => {
      const session = sessionReducer(createTestSession(), { type: 'skipStep', stepId: 's2' });

      expect(session.skippedSteps).toEqual(['s2']);
      expect(session.currentStepIndex).toBe(1);
    });

    it('does not pass a concurrent group with an unfinished branch after skipping', () => {
      let session = sessionReducer(undefined, {
        type: 'start',
        instructionId: 'inst-1',
        stepIds: ['branch-a', 'branch-b', 'after'],
        concurrentGroupStepIds: [
          ['branch-a', 'branch-b'],
        ],
      });

      session = sessionReducer(session, { type: 'navigateToStep', stepId: 'branch-b' });
      session = sessionReducer(session, { type: 'skipStep', stepId: 'branch-b' });

      expect(session.currentStepIndex).toBe(0);
      expect(session.stepIds[session.currentStepIndex]).toBe('branch-a');

      session = sessionReducer(session, { type: 'skipStep', stepId: 'branch-a' });

      expect(session.currentStepIndex).toBe(2);
      expect(session.stepIds[session.currentStepIndex]).toBe('after');
    });

    it('does not skip past unfinished concurrent branches to a later step', () => {
      let session = sessionReducer(undefined, {
        type: 'start',
        instructionId: 'inst-1',
        stepIds: ['branch-a', 'branch-b', 'after'],
        concurrentGroupStepIds: [
          ['branch-a', 'branch-b'],
        ],
      });

      session = sessionReducer(session, { type: 'navigateToStep', stepId: 'after' });
      session = sessionReducer(session, { type: 'skipStep', stepId: 'after' });

      expect(session.currentStepIndex).toBe(0);
      expect(isSessionComplete(session)).toBe(false);
    });

    it('marks the session complete when skipping the last uncompleted step', () => {
      let session = createTestSession();
      session = sessionReducer(session, { type: 'completeStep', stepId: 's1' });
      session = sessionReducer(session, { type: 'skipStep', stepId: 's2' });
      const final = sessionReducer(session, { type: 'skipStep', stepId: 's3' });

      expect(final.skippedSteps).toEqual(['s2', 's3']);
      expect(final.currentStepIndex).toBe(3);
    });
  });

  describe('pause / resume', () => {
    it('pauses the session', () => {
      const session = sessionReducer(createTestSession(), { type: 'pause' });

      expect(session.paused).toBe(true);
    });

    it('resumes a paused session', () => {
      let session = createTestSession();
      session = sessionReducer(session, { type: 'pause' });
      session = sessionReducer(session, { type: 'resume' });

      expect(session.paused).toBe(false);
    });
  });

  describe('navigateToStep', () => {
    it('changes the current step', () => {
      const session = sessionReducer(createTestSession(), { type: 'navigateToStep', stepId: 's3' });

      expect(session.currentStepIndex).toBe(2);
      expect(session.stepIds[session.currentStepIndex]).toBe('s3');
    });

    it('is a no-op when navigating to the current step', () => {
      const session = createTestSession();
      const next = sessionReducer(session, { type: 'navigateToStep', stepId: 's1' });

      expect(next).toBe(session);
    });
  });

  describe('isSessionComplete', () => {
    it('returns false for a fresh session', () => {
      expect(isSessionComplete(createTestSession())).toBe(false);
    });

    it('returns true when all steps are completed', () => {
      let session = createTestSession();
      session = sessionReducer(session, { type: 'completeStep', stepId: 's1' });
      session = sessionReducer(session, { type: 'completeStep', stepId: 's2' });
      session = sessionReducer(session, { type: 'completeStep', stepId: 's3' });

      expect(isSessionComplete(session)).toBe(true);
    });

    it('returns true when all steps are either completed or skipped', () => {
      let session = createTestSession();
      session = sessionReducer(session, { type: 'completeStep', stepId: 's1' });
      session = sessionReducer(session, { type: 'skipStep', stepId: 's2' });
      session = sessionReducer(session, { type: 'skipStep', stepId: 's3' });

      expect(isSessionComplete(session)).toBe(true);
    });

    it('returns false when some steps remain', () => {
      let session = createTestSession();
      session = sessionReducer(session, { type: 'completeStep', stepId: 's1' });

      expect(isSessionComplete(session)).toBe(false);
    });
  });
});
