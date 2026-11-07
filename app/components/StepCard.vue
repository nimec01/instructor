<script setup lang="ts">
import type { PlaybackSession } from '~/lib/playback/session';
import type { FlatStep } from '~/lib/playback/types';
import { computed } from 'vue';
import IconCheck from '~icons/tabler/check';
import IconChevronRight from '~icons/tabler/chevron-right';
import IconPlayerPause from '~icons/tabler/player-pause';
import IconPlayerPlay from '~icons/tabler/player-play';
import { formatDuration } from '~/lib/instruction/duration';
import { mediaReferenceKey } from '~/lib/playback';

const props = defineProps<{
  step: FlatStep;
  session: PlaybackSession | undefined;
  mediaUrls: Record<string, string>;
  mediaError?: string | null;
}>();

const emit = defineEmits<{
  complete: [stepId: string];
  skip: [stepId: string];
  togglePause: [];
  refreshMedia: [instructionId: string, assetId: string];
}>();

const { t } = useI18n();

const countdownRemaining = computed(() => {
  const timer = props.session?.timer.stepTimers[props.step.id];
  return Math.ceil(timer?.countdownRemaining ?? 0);
});

const elapsed = computed(() => {
  const timer = props.session?.timer.stepTimers[props.step.id];
  return Math.ceil(timer?.elapsed ?? 0);
});

const hasDuration = computed(() => props.step.duration !== undefined);

const isTimerRunning = computed(() => !!props.session && !props.session.paused);

const clockProgress = computed(() => {
  if (!hasDuration.value || !props.step.duration) {
    return 0;
  }
  const remaining = countdownRemaining.value;
  return ((props.step.duration - remaining) / props.step.duration) * 100;
});

const endsAt = computed(() => {
  if (!hasDuration.value) {
    return null;
  }

  const now = Date.now();
  const endTime = new Date(now + countdownRemaining.value * 1000);
  const hours = endTime.getHours().toString().padStart(2, '0');
  const minutes = endTime.getMinutes().toString().padStart(2, '0');

  return `${hours}:${minutes}`;
});

const imageUrl = computed(() => props.step.image
  ? props.mediaUrls[mediaReferenceKey(props.step.originInstructionId, props.step.image)]
  : undefined);
const videoUrl = computed(() => props.step.video
  ? props.mediaUrls[mediaReferenceKey(props.step.originInstructionId, props.step.video)]
  : undefined);

function refreshMedia(assetId: string | undefined) {
  if (assetId)
    emit('refreshMedia', props.step.originInstructionId, assetId);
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
        {{ t('playback.optional') }}
      </span>
    </div>

    <!-- Media -->
    <div v-if="props.step.image || props.step.video" class="mb-4">
      <div v-if="props.mediaError" role="alert" class="alert alert-error mb-3">
        <span>{{ props.mediaError }}</span>
      </div>
      <img
        v-if="props.step.image && imageUrl"
        :src="imageUrl"
        :alt="props.step.text"
        class="max-h-64 max-w-full rounded-box object-contain"
        @error="refreshMedia(props.step.image)"
      >
      <video
        v-else-if="props.step.video && videoUrl"
        :src="videoUrl"
        controls
        class="max-h-64 max-w-full rounded-box object-contain"
        @error="refreshMedia(props.step.video)"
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
      <div v-if="hasDuration" class="flex flex-col gap-1">
        <div class="flex flex-col">
          <span class="text-base-content/50">{{ t('playback.elapsed') }}</span>
          <span class="font-mono text-lg">{{ formatDuration(elapsed) }}</span>
        </div>
        <div v-if="endsAt" class="text-base-content/70">
          {{ t('playback.endsAt', { time: endsAt }) }}
        </div>
      </div>
    </div>

    <!-- Actions -->
    <div class="mt-6 flex gap-3">
      <button
        class="btn btn-primary grow"
        @click="emit('complete', props.step.id)"
      >
        <IconCheck class="h-4 w-4" />
        {{ t('playback.completeStep') }}
      </button>
      <button
        v-if="props.step.optional"
        class="btn btn-ghost"
        @click="emit('skip', props.step.id)"
      >
        <IconChevronRight class="h-4 w-4" />
        {{ t('playback.skip') }}
      </button>
      <button
        v-if="hasDuration"
        class="btn btn-ghost"
        @click="emit('togglePause')"
      >
        <IconPlayerPause v-if="isTimerRunning" class="h-4 w-4" />
        <IconPlayerPlay v-else class="h-4 w-4" />
        {{ isTimerRunning ? t('playback.pauseTimer') : t('playback.resumeTimer') }}
      </button>
    </div>
  </div>
</template>
