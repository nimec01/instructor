<script setup lang="ts">
import type { Instruction } from '~/lib/instruction/schema';
import type { PlaybackSession } from '~/lib/playback/session';
import type { FlatStep } from '~/lib/playback/types';
import { computed } from 'vue';
import { formatDuration } from '~/lib/instruction/duration';

const props = defineProps<{
  step: FlatStep;
  session: PlaybackSession | undefined;
  instruction: Instruction | null;
}>();

const emit = defineEmits<{
  complete: [stepId: string];
  skip: [stepId: string];
  togglePause: [];
}>();

const countdownRemaining = computed(() => {
  const timer = props.session?.timer.stepTimers[props.step.id];
  return Math.ceil(timer?.countdownRemaining ?? 0);
});

const elapsed = computed(() => {
  const timer = props.session?.timer.stepTimers[props.step.id];
  return Math.ceil(timer?.elapsed ?? 0);
});

function resolveMediaUrl(key: string | undefined): string | undefined {
  if (!key || !props.instruction?.media) {
    return undefined;
  }
  const asset = props.instruction.media[key];
  return asset?.image ?? asset?.video;
}
</script>

<template>
  <div class="w-full max-w-xl rounded-box border border-base-300 bg-base-200 p-6">
    <div class="mb-4 flex items-start justify-between">
      <h2 class="text-xl font-semibold leading-snug">
        {{ props.step.text }}
      </h2>
      <span
        v-if="props.step.optional"
        class="badge badge-warning badge-sm shrink-0 ml-3"
      >
        Optional
      </span>
    </div>

    <!-- Media -->
    <div
      v-if="resolveMediaUrl(props.step.image) || resolveMediaUrl(props.step.video)"
      class="mb-4"
    >
      <img
        v-if="props.step.image && resolveMediaUrl(props.step.image)"
        :src="resolveMediaUrl(props.step.image)"
        :alt="props.step.text"
        class="w-full rounded-box object-cover max-h-64"
      >
      <video
        v-else-if="props.step.video && resolveMediaUrl(props.step.video)"
        :src="resolveMediaUrl(props.step.video)"
        controls
        class="w-full rounded-box max-h-64"
      />
    </div>

    <!-- Timers -->
    <div class="flex items-center gap-6 text-sm">
      <div v-if="props.step.duration !== undefined" class="flex items-center gap-2">
        <span class="text-base-content/50">Countdown:</span>
        <span class="font-mono text-lg font-semibold">
          {{ formatDuration(countdownRemaining) }}
        </span>
      </div>
      <div class="flex items-center gap-2">
        <span class="text-base-content/50">Elapsed:</span>
        <span class="font-mono text-lg">
          {{ formatDuration(elapsed) }}
        </span>
      </div>
    </div>

    <!-- Actions -->
    <div class="mt-6 flex gap-3">
      <button
        class="btn btn-primary btn-wide"
        @click="emit('complete', props.step.id)"
      >
        Complete step
      </button>
      <button
        v-if="props.step.optional"
        class="btn btn-ghost"
        @click="emit('skip', props.step.id)"
      >
        Skip
      </button>
      <button
        class="btn btn-ghost"
        @click="emit('togglePause')"
      >
        {{ props.session?.paused ? '▶ Resume' : '⏸ Pause' }}
      </button>
    </div>
  </div>
</template>
