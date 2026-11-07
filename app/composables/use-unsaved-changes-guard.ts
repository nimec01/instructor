import type { Ref } from 'vue';
import { onMounted, onUnmounted } from 'vue';

export function useUnsavedChangesGuard(hasUnsavedChanges: Ref<boolean>, message: string) {
  const router = useRouter();

  function handleBeforeUnload(event: BeforeUnloadEvent) {
    if (!hasUnsavedChanges.value)
      return;

    event.preventDefault();
    event.returnValue = '';
  }

  const removeRouteGuard = router.beforeEach(() => {
    if (!hasUnsavedChanges.value)
      return true;

    // eslint-disable-next-line no-alert -- Native confirmation protects unsaved editor data.
    return window.confirm(message);
  });

  onMounted(() => {
    window.addEventListener('beforeunload', handleBeforeUnload);
  });
  onUnmounted(() => {
    removeRouteGuard();
    window.removeEventListener('beforeunload', handleBeforeUnload);
  });
}
