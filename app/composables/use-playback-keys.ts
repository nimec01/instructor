import type { Ref } from 'vue';
import type { PlaybackPhase } from './use-playback';
import { getCurrentInstance, onMounted, onUnmounted } from 'vue';

interface PlaybackActions {
  completeCurrentStep: () => void;
  previousStep: () => void;
  togglePause: () => void;
}

function isInteractiveElementFocused(): boolean {
  const el = document.activeElement;
  if (!el || el === document.body) {
    return false;
  }
  return el.matches('a[href], button, input, select, textarea, [role="button"], [role="tab"]')
    || (el as HTMLElement).isContentEditable;
}

export function usePlaybackKeys(
  phase: Ref<PlaybackPhase>,
  actions: PlaybackActions,
) {
  function handleKeydown(event: KeyboardEvent) {
    if (phase.value !== 'playing') {
      return;
    }
    if (isInteractiveElementFocused()) {
      return;
    }

    switch (event.key) {
      case ' ':
      case 'ArrowRight':
        event.preventDefault();
        actions.completeCurrentStep();
        break;
      case 'ArrowLeft':
        event.preventDefault();
        actions.previousStep();
        break;
      case 'p':
      case 'P':
        event.preventDefault();
        actions.togglePause();
        break;
    }
  }

  if (getCurrentInstance()) {
    onMounted(() => {
      window.addEventListener('keydown', handleKeydown);
    });

    onUnmounted(() => {
      window.removeEventListener('keydown', handleKeydown);
    });
  }
}
