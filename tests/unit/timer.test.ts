import { describe, expect, it } from 'vitest';
import {
  adjustTimerForElapsedTime,
  createTimerState,
  isStepComplete,
  navigateToStep,
  tickTimer,
} from '~/lib/playback/timer';

describe('timer', () => {
  describe('createTimerState', () => {
    it('creates timer state with no duration steps having no countdown', () => {
      const state = createTimerState(['s1', 's2'], 's1');

      expect(state.currentStepId).toBe('s1');
      expect(state.totalElapsed).toBe(0);
      expect(state.stepTimers.s1).toEqual({
        duration: undefined,
        countdownRemaining: undefined,
        elapsed: 0,
        complete: false,
      });
    });

    it('creates timer state with a duration step having countdown set', () => {
      const state = createTimerState(['s1'], 's1', { s1: 600 });

      expect(state.stepTimers.s1!.duration).toBe(600);
      expect(state.stepTimers.s1!.countdownRemaining).toBe(600);
      expect(state.stepTimers.s1!.elapsed).toBe(0);
    });
  });

  describe('tickTimer', () => {
    it('advances elapsed time for the current step', () => {
      const initial = createTimerState(['s1', 's2'], 's1');
      const after = tickTimer(initial, 1000);

      expect(after.stepTimers.s1!.elapsed).toBe(1000);
      expect(after.stepTimers.s2!.elapsed).toBe(0);
      expect(after.totalElapsed).toBe(1000);
    });

    it('counts down duration when step has a duration', () => {
      const initial = createTimerState(['s1'], 's1', { s1: 600 });
      const after = tickTimer(initial, 5);

      expect(after.stepTimers.s1!.countdownRemaining).toBe(595);
      expect(after.stepTimers.s1!.elapsed).toBe(5);
    });

    it('marks step complete when countdown reaches zero', () => {
      const initial = createTimerState(['s1'], 's1', { s1: 5 });
      const after = tickTimer(initial, 5);

      expect(after.stepTimers.s1!.countdownRemaining).toBe(0);
      expect(after.stepTimers.s1!.complete).toBe(true);
    });

    it('does not count down steps without a duration', () => {
      const initial = createTimerState(['s1'], 's1');
      const after = tickTimer(initial, 3000);

      expect(after.stepTimers.s1!.countdownRemaining).toBeUndefined();
      expect(after.stepTimers.s1!.elapsed).toBe(3000);
      expect(after.stepTimers.s1!.complete).toBe(false);
    });

    it('only advances the current step, not background steps', () => {
      const initial = createTimerState(['s1', 's2'], 's1', { s1: 10, s2: 10 });
      const after = tickTimer(initial, 3);

      expect(after.stepTimers.s1!.elapsed).toBe(3);
      expect(after.stepTimers.s1!.countdownRemaining).toBe(7);
      expect(after.stepTimers.s2!.elapsed).toBe(0);
      expect(after.stepTimers.s2!.countdownRemaining).toBe(10);
    });
  });

  describe('navigateToStep', () => {
    it('resets the target step timer when navigating back', () => {
      let state = createTimerState(['s1', 's2', 's3'], 's1', { s1: 10, s2: 10, s3: 10 });
      state = tickTimer(state, 5);
      state = navigateToStep(state, 's2');
      state = tickTimer(state, 2);

      const navigated = navigateToStep(state, 's1');

      expect(navigated.currentStepId).toBe('s1');
      expect(navigated.stepTimers.s1!.elapsed).toBe(0);
      expect(navigated.stepTimers.s1!.countdownRemaining).toBe(10);
      expect(navigated.stepTimers.s1!.complete).toBe(false);
    });

    it('preserves the previously-current step timer when navigating back', () => {
      let state = createTimerState(['s1', 's2'], 's1', { s1: 10, s2: 10 });
      state = tickTimer(state, 3);

      const navigated = navigateToStep(state, 's2');

      expect(navigated.currentStepId).toBe('s2');
      expect(navigated.stepTimers.s1!.elapsed).toBe(3);
      expect(navigated.stepTimers.s1!.countdownRemaining).toBe(7);
    });

    it('does not reset a step that was not revisited', () => {
      let state = createTimerState(['s1', 's2', 's3'], 's1', { s1: 10, s2: 10, s3: 10 });
      state = tickTimer(state, 2);
      state = navigateToStep(state, 's2');
      state = tickTimer(state, 3);

      const navigated = navigateToStep(state, 's1');

      expect(navigated.stepTimers.s2!.elapsed).toBe(1);
      expect(navigated.stepTimers.s2!.countdownRemaining).toBe(9);
    });
  });

  describe('concurrent branch timers', () => {
    it('adjusts every active branch timer when restoring elapsed time', () => {
      const state = createTimerState(
        ['branch-a', 'branch-b'],
        'branch-a',
        { 'branch-a': 10, 'branch-b': 10 },
      );

      const after = adjustTimerForElapsedTime(state, 3, ['branch-a', 'branch-b']);

      expect(after.stepTimers['branch-a']!.elapsed).toBe(3);
      expect(after.stepTimers['branch-a']!.countdownRemaining).toBe(7);
      expect(after.stepTimers['branch-b']!.elapsed).toBe(3);
      expect(after.stepTimers['branch-b']!.countdownRemaining).toBe(7);
      expect(after.totalElapsed).toBe(3);
    });

    it('ticks every active branch while a concurrent group is running', () => {
      const state = createTimerState(
        ['branch-a', 'branch-b'],
        'branch-a',
        { 'branch-a': 10, 'branch-b': 10 },
      );

      const after = tickTimer(state, 3, ['branch-a', 'branch-b']);

      expect(after.stepTimers['branch-a']!.elapsed).toBe(3);
      expect(after.stepTimers['branch-a']!.countdownRemaining).toBe(7);
      expect(after.stepTimers['branch-b']!.elapsed).toBe(3);
      expect(after.stepTimers['branch-b']!.countdownRemaining).toBe(7);
    });

    it('keeps background branch timers untouched while current step advances', () => {
      const state = createTimerState(
        ['s1', 's2-branch-a', 's2-branch-b'],
        's2-branch-a',
        { 's2-branch-a': 10, 's2-branch-b': 10 },
      );

      const after = tickTimer(state, 3);

      expect(after.stepTimers['s2-branch-a']!.elapsed).toBe(3);
      expect(after.stepTimers['s2-branch-a']!.countdownRemaining).toBe(7);
      expect(after.stepTimers['s2-branch-b']!.elapsed).toBe(0);
      expect(after.stepTimers['s2-branch-b']!.countdownRemaining).toBe(10);
    });

    it('navigating to a branch step resets only that branch timer', () => {
      let state = createTimerState(
        ['s1', 's2-branch-a', 's2-branch-b'],
        's2-branch-a',
        { 's2-branch-a': 10, 's2-branch-b': 10 },
      );
      state = tickTimer(state, 3);

      const navigated = navigateToStep(state, 's2-branch-b');

      expect(navigated.currentStepId).toBe('s2-branch-b');
      expect(navigated.stepTimers['s2-branch-a']!.elapsed).toBe(3);
      expect(navigated.stepTimers['s2-branch-a']!.countdownRemaining).toBe(7);
      expect(navigated.stepTimers['s2-branch-b']!.elapsed).toBe(0);
      expect(navigated.stepTimers['s2-branch-b']!.countdownRemaining).toBe(10);
    });
  });

  describe('isStepComplete', () => {
    it('returns false for a step without duration', () => {
      const state = createTimerState(['s1'], 's1');

      expect(isStepComplete(state, 's1')).toBe(false);
    });

    it('returns false when countdown has not reached zero', () => {
      const state = createTimerState(['s1'], 's1', { s1: 10 });
      const after = tickTimer(state, 5);

      expect(isStepComplete(after, 's1')).toBe(false);
    });

    it('returns true when countdown has reached zero', () => {
      const state = createTimerState(['s1'], 's1', { s1: 5 });
      const after = tickTimer(state, 5);

      expect(isStepComplete(after, 's1')).toBe(true);
    });
  });
});
