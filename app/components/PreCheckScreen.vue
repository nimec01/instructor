<script setup lang="ts">
import type { PreCheckState } from '~/lib/playback/precheck';
import IconArrowLeft from '~icons/tabler/arrow-left';

const props = defineProps<{
  instructionName: string;
  state: PreCheckState;
  canProceed: boolean;
}>();

const emit = defineEmits<{
  confirm: [name: string];
  acknowledge: [name: string];
  unconfirm: [name: string];
  unacknowledge: [name: string];
  start: [restart: boolean];
  exit: [];
}>();
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-6 p-6">
    <h2 class="text-2xl font-bold">
      Pre-check: {{ props.instructionName }}
    </h2>
    <p class="text-base-content/70">
      Confirm you have the required items before starting.
    </p>

    <div v-if="props.state.items.length === 0" class="text-base-content/50">
      No tools or ingredients required.
    </div>

    <div class="w-full max-w-md space-y-2">
      <div
        v-for="item in props.state.items"
        :key="item.name"
        class="flex items-center gap-3 rounded-box border border-base-300 p-3"
      >
        <input
          type="checkbox"
          class="checkbox checkbox-sm"
          :checked="props.state.confirmedItems.includes(item.name)"
          @change="
            props.state.confirmedItems.includes(item.name)
              ? emit('unconfirm', item.name)
              : emit('confirm', item.name)
          "
        >
        <div class="flex-1">
          <span class="font-medium">{{ item.name }}</span>
          <span class="badge badge-sm badge-ghost ml-2">{{ item.type }}</span>
        </div>
        <button
          class="btn btn-xs btn-ghost"
          :class="props.state.acknowledgedMissing.includes(item.name) ? 'btn-warning' : ''"
          @click="
            props.state.acknowledgedMissing.includes(item.name)
              ? emit('unacknowledge', item.name)
              : emit('acknowledge', item.name)
          "
        >
          {{ props.state.acknowledgedMissing.includes(item.name) ? 'Missing (acknowledged)' : 'Mark missing' }}
        </button>
      </div>
    </div>

    <div class="flex gap-3">
      <button class="btn btn-ghost" @click="emit('exit')">
        <IconArrowLeft class="h-4 w-4" />
        Back
      </button>
      <button class="btn btn-primary" :disabled="!props.canProceed" @click="emit('start', false)">
        Start
      </button>
    </div>
  </div>
</template>
