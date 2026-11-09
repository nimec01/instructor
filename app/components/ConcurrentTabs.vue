<script setup lang="ts">
import type { PlaybackSession } from '~/lib/playback/session';
import type { FlatStep } from '~/lib/playback/types';
import { computed, ref } from 'vue';
import IconCheck from '~icons/tabler/check';
import { formatDuration } from '~/lib/instruction/duration';

const props = defineProps<{
  steps: FlatStep[];
  activeStepId: string;
  session: PlaybackSession | undefined;
  panelId: string;
}>();

const emit = defineEmits<{
  navigate: [stepId: string];
}>();

const { t } = useI18n();
const tabButtons = ref<HTMLButtonElement[]>([]);
const activeIndex = computed(() => props.steps.findIndex(step => step.id === props.activeStepId));

function handleTabKeydown(event: KeyboardEvent, currentIndex: number) {
  const lastIndex = props.steps.length - 1;
  const nextIndex = event.key === 'Home'
    ? 0
    : event.key === 'End'
      ? lastIndex
      : event.key === 'ArrowRight'
        ? (currentIndex + 1) % props.steps.length
        : event.key === 'ArrowLeft'
          ? (currentIndex - 1 + props.steps.length) % props.steps.length
          : null;

  if (nextIndex === null)
    return;

  event.preventDefault();
  event.stopPropagation();
  const nextStep = props.steps[nextIndex];
  if (nextStep) {
    emit('navigate', nextStep.id);
    tabButtons.value[nextIndex]?.focus();
  }
}

function getCountdown(step: FlatStep): string | undefined {
  if (step.duration === undefined)
    return undefined;

  const remaining = props.session?.timer.stepTimers[step.id]?.countdownRemaining;
  return formatDuration(Math.ceil(remaining ?? step.duration));
}
</script>

<template>
  <div v-if="props.steps.length > 1" class="w-full max-w-xl">
    <div role="tablist" class="tabs tabs-border" :aria-label="t('playback.concurrentBranches')">
      <button
        v-for="(branchStep, index) in props.steps"
        :id="`${props.panelId}-tab-${index}`"
        :key="branchStep.id"
        ref="tabButtons"
        role="tab"
        class="tab"
        :class="{
          'tab-active': branchStep.id === props.activeStepId,
          'text-success': props.session?.completedSteps.includes(branchStep.id),
        }"
        :aria-selected="branchStep.id === props.activeStepId"
        :aria-controls="props.panelId"
        :tabindex="index === activeIndex ? 0 : -1"
        @click="emit('navigate', branchStep.id)"
        @keydown="handleTabKeydown($event, index)"
      >
        {{ t('playback.branchLabel', { index: index + 1 }) }}
        <span v-if="getCountdown(branchStep)" class="badge badge-sm ml-2">
          {{ getCountdown(branchStep) }}
        </span>
        <IconCheck
          v-if="props.session?.completedSteps.includes(branchStep.id)"
          class="ml-1 h-3.5 w-3.5 inline-block"
        />
      </button>
    </div>
  </div>
</template>
