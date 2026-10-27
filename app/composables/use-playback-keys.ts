import type { Ref } from 'vue';
import type { PlaybackPhase } from './use-playback';
import { getCurrentInstance, onMounted, onUnmounted } from 'vue';

interface PlaybackActions {
  completeCurrentStep: () => void;
  previousStep: () => void;
  togglePause: () => void;
}

function isTextInputFocused(): boolean {
  const el = document.activeElement;
  if (!el || el === document.body) {
    return false;
  }
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (el as HTMLElement).isContentEditable;
}

export function usePlaybackKeys(
  phase: Ref<PlaybackPhase>,
  actions: PlaybackActions,
) {
  function handleKeydown(event: KeyboardEvent) {
    if (phase.value !== 'playing') {
      return;
    }
    if (isTextInputFocused()) {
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
