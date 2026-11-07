<script setup lang="ts">
import type { PlaybackSession } from '~/lib/playback/session';
import { computed } from 'vue';

const props = defineProps<{
  session: PlaybackSession | undefined;
  estimatedRemainingLabel?: string;
}>();

const { t } = useI18n();

const progressPercent = computed(() => {
  if (!props.session || props.session.stepIds.length === 0) {
    return 0;
  }
  const completed = props.session.completedSteps.length + props.session.skippedSteps.length;
  return Math.round((completed / props.session.stepIds.length) * 100);
});
</script>

<template>
  <div class="border-t border-base-300 px-4 py-3">
    <div class="mb-1 flex items-center justify-between text-xs text-base-content/60">
      <span>{{ t('playback.stepsProgress', { completed: props.session?.completedSteps.length ?? 0, total: props.session?.stepIds.length ?? 0 }) }}</span>
      <span v-if="props.estimatedRemainingLabel">{{ props.estimatedRemainingLabel }}</span>
    </div>
    <progress
      class="progress progress-primary w-full"
      :aria-label="t('playback.stepsProgress', { completed: props.session?.completedSteps.length ?? 0, total: props.session?.stepIds.length ?? 0 })"
      :value="progressPercent"
      max="100"
    />
  </div>
</template>
