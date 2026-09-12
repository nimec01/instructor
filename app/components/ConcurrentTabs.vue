<script setup lang="ts">
import type { PlaybackSession } from '~/lib/playback/session';
import type { FlatStep } from '~/lib/playback/types';
import IconCheck from '~icons/tabler/check';

const props = defineProps<{
  steps: FlatStep[];
  activeStepId: string;
  session: PlaybackSession | undefined;
}>();

const emit = defineEmits<{
  navigate: [stepId: string];
}>();

const { t } = useI18n();
</script>

<template>
  <div v-if="props.steps.length > 1" class="w-full max-w-xl">
    <div role="tablist" class="tabs tabs-border">
      <button
        v-for="(branchStep, index) in props.steps"
        :key="branchStep.id"
        role="tab"
        class="tab"
        :class="{
          'tab-active': branchStep.id === props.activeStepId,
          'text-success': props.session?.completedSteps.includes(branchStep.id),
        }"
        @click="emit('navigate', branchStep.id)"
      >
        {{ t('playback.branchLabel', { index: index + 1 }) }}
        <IconCheck
          v-if="props.session?.completedSteps.includes(branchStep.id)"
          class="ml-1 h-3.5 w-3.5 inline-block"
        />
      </button>
    </div>
  </div>
</template>
