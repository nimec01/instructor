<script setup lang="ts">
import { ref } from 'vue';
import IconArrowLeft from '~icons/tabler/arrow-left';
import IconArrowRight from '~icons/tabler/arrow-right';

const dialogRef = ref<HTMLDialogElement | null>(null);

function showModal() {
  dialogRef.value?.showModal();
}

function closeModal() {
  dialogRef.value?.close();
}

defineExpose({ showModal, closeModal });
</script>

<template>
  <dialog ref="dialogRef" class="modal">
    <div class="modal-box">
      <h3 class="text-lg font-bold">
        Keyboard Shortcuts
      </h3>
      <p class="py-2 text-sm text-base-content/60">
        Available during playback
      </p>
      <div class="divider my-1" />
      <table class="table table-sm">
        <tbody>
          <tr>
            <td class="flex gap-1">
              <kbd class="kbd kbd-sm">Space</kbd>
            </td>
            <td>Complete current step</td>
          </tr>
          <tr>
            <td class="flex gap-1">
              <kbd class="kbd kbd-sm"><IconArrowRight class="h-3 w-3" /></kbd>
            </td>
            <td>Complete current step</td>
          </tr>
          <tr>
            <td class="flex gap-1">
              <kbd class="kbd kbd-sm"><IconArrowLeft class="h-3 w-3" /></kbd>
            </td>
            <td>Previous step</td>
          </tr>
          <tr>
            <td class="flex gap-1">
              <kbd class="kbd kbd-sm">P</kbd>
            </td>
            <td>Pause / Resume timer</td>
          </tr>
          <tr>
            <td class="flex gap-1">
              <kbd class="kbd kbd-sm">Esc</kbd>
            </td>
            <td>Close this dialog</td>
          </tr>
        </tbody>
      </table>
      <div class="modal-action">
        <form method="dialog">
          <button class="btn btn-sm">
            Close
          </button>
        </form>
      </div>
    </div>
    <form method="dialog" class="modal-backdrop">
      <button>close</button>
    </form>
  </dialog>
</template>
