<script setup lang="ts">
import type { PlaybackSession } from '~/lib/playback/session';
import type { FlatStep } from '~/lib/playback/types';

const props = defineProps<{
  steps: FlatStep[];
  session: PlaybackSession | undefined;
  originColorClass: (originInstructionId: string) => string;
  mobile: boolean;
}>();

const emit = defineEmits<{
  navigate: [stepId: string];
  close: [];
}>();

function getStatusClasses(stepId: string): string {
  if (!props.session) {
    return '';
  }
  const isCurrent = props.session.stepIds[props.session.currentStepIndex] === stepId;
  const isDone = props.session.completedSteps.includes(stepId);
  const isSkipped = props.session.skippedSteps.includes(stepId);

  if (isCurrent) {
    return 'border-l-4 border-l-primary bg-primary/10';
  }
  if (isDone) {
    return 'border-l-4 border-l-success opacity-70';
  }
  if (isSkipped) {
    return 'border-l-4 border-l-warning opacity-50';
  }
  return 'border-l-4 border-l-transparent';
}

function getStepIcon(stepId: string): string {
  if (!props.session) {
    return '○';
  }
  if (props.session.completedSteps.includes(stepId)) {
    return '✓';
  }
  if (props.session.skippedSteps.includes(stepId)) {
    return '–';
  }
  if (props.session.stepIds[props.session.currentStepIndex] === stepId) {
    return '►';
  }
  return '○';
}
</script>

<template>
  <aside
    class="w-64 shrink-0 overflow-y-auto p-3 space-y-1"
    :class="[
      mobile ? 'border-r-0' : 'hidden border-r border-base-300 sm:block',
    ]"
  >
    <div
      v-if="mobile"
      class="mb-3 flex items-center justify-between"
    >
      <span class="text-xs font-semibold uppercase text-base-content/50">Steps</span>
      <button class="btn btn-ghost btn-xs" @click="emit('close')">
        ✕
      </button>
    </div>
    <div
      v-else
      class="mb-3 text-xs font-semibold uppercase text-base-content/50"
    >
      Steps
    </div>

    <div
      v-for="(step, index) in props.steps"
      :key="step.id"
      class="flex cursor-pointer items-center gap-2 rounded-box px-3 py-2 text-sm transition-colors hover:bg-base-200"
      :class="[
        getStatusClasses(step.id),
        props.originColorClass(step.originInstructionId),
      ]"
      @click="emit('navigate', step.id); emit('close')"
    >
      <span class="w-5 text-center text-xs">{{ getStepIcon(step.id) }}</span>
      <span class="flex-1 truncate">{{ index + 1 }}. {{ step.text }}</span>
      <span v-if="step.optional" class="badge badge-xs badge-ghost">opt</span>
    </div>
  </aside>
</template>
