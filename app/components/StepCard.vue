<script setup lang="ts">
import type { Instruction } from '~/lib/instruction/schema';
import type { PlaybackSession } from '~/lib/playback/session';
import type { FlatStep } from '~/lib/playback/types';
import { computed } from 'vue';
import IconCheck from '~icons/tabler/check';
import IconChevronRight from '~icons/tabler/chevron-right';
import IconPlayerPause from '~icons/tabler/player-pause';
import IconPlayerPlay from '~icons/tabler/player-play';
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

const hasDuration = computed(() => props.step.duration !== undefined);

const clockProgress = computed(() => {
  if (!hasDuration.value || !props.step.duration) {
    return 0;
  }
  const remaining = countdownRemaining.value;
  return ((props.step.duration - remaining) / props.step.duration) * 100;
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
    <div class="flex items-center gap-4 text-sm">
      <div v-if="hasDuration" class="relative h-16 w-16">
        <svg class="h-full w-full -rotate-90" viewBox="0 0 36 36">
          <circle
            cx="18"
            cy="18"
            r="15.91549430918954"
            fill="none"
            class="stroke-base-300"
            stroke-width="2"
          />
          <circle
            cx="18"
            cy="18"
            r="15.91549430918954"
            fill="none"
            class="stroke-primary"
            stroke-width="2"
            stroke-dasharray="100"
            :stroke-dashoffset="100 - clockProgress"
            stroke-linecap="round"
          />
        </svg>
        <span class="absolute inset-0 flex items-center justify-center font-mono text-xs font-semibold">
          {{ formatDuration(countdownRemaining) }}
        </span>
      </div>
      <div v-if="hasDuration" class="flex flex-col">
        <span class="text-base-content/50">Elapsed</span>
        <span class="font-mono text-lg">{{ formatDuration(elapsed) }}</span>
      </div>
    </div>

    <!-- Actions -->
    <div class="mt-6 flex gap-3">
      <button
        class="btn btn-primary btn-wide"
        @click="emit('complete', props.step.id)"
      >
        <IconCheck class="h-4 w-4" />
        Complete step
      </button>
      <button
        v-if="props.step.optional"
        class="btn btn-ghost"
        @click="emit('skip', props.step.id)"
      >
        <IconChevronRight class="h-4 w-4" />
        Skip
      </button>
      <button
        v-if="hasDuration"
        class="btn btn-ghost"
        @click="emit('togglePause')"
      >
        <IconPlayerPause v-if="!props.session?.paused" class="h-4 w-4" />
        <IconPlayerPlay v-else class="h-4 w-4" />
        {{ props.session?.paused ? 'Resume' : 'Pause' }}
      </button>
    </div>
  </div>
</template>
