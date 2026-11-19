<script setup lang="ts">
import type { PlaybackSession } from '~/lib/playback/session';
import type { FlatStep } from '~/lib/playback/types';
import IconBan from '~icons/tabler/ban';
import IconCheck from '~icons/tabler/check';
import IconCircle from '~icons/tabler/circle';
import IconPlayerPlay from '~icons/tabler/player-play';
import IconX from '~icons/tabler/x';

const props = defineProps<{
  steps: FlatStep[];
  session: PlaybackSession | undefined;
  lateSyncStartStepIds: string[];
  originColorClass: (originInstructionId: string) => string;
  mobile: boolean;
}>();

const emit = defineEmits<{
  navigate: [stepId: string];
  close: [];
}>();

const { t } = useI18n();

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

function isDone(stepId: string): boolean {
  return !!props.session?.completedSteps.includes(stepId);
}

function isSkipped(stepId: string): boolean {
  return !!props.session?.skippedSteps.includes(stepId);
}

function isCurrent(stepId: string): boolean {
  return props.session?.stepIds[props.session.currentStepIndex] === stepId;
}
</script>

<template>
  <aside
    class="shrink-0 overflow-y-auto p-3 space-y-1"
    :class="[
      mobile ? 'h-full w-full bg-base-100 border-r-0' : 'w-64 hidden border-r border-base-300 sm:block',
    ]"
  >
    <div
      v-if="mobile"
      class="mb-3 flex items-center justify-between"
    >
      <h2 id="playback-mobile-sidebar-title" class="text-xs font-semibold uppercase text-base-content/50">
        {{ t('playback.steps') }}
      </h2>
      <button
        type="button"
        class="btn btn-ghost btn-xs"
        :aria-label="t('app.close')"
        :autofocus="mobile"
        @click="emit('close')"
      >
        <IconX class="h-4 w-4" />
      </button>
    </div>
    <div
      v-else
      class="mb-3 text-xs font-semibold uppercase text-base-content/50"
    >
      {{ t('playback.steps') }}
    </div>

    <button
      v-for="(step, index) in props.steps"
      :key="step.id"
      type="button"
      class="btn btn-ghost h-auto min-h-0 w-full justify-start gap-2 rounded-box px-3 py-2 text-left text-sm font-normal normal-case transition-colors hover:bg-base-200"
      :class="[
        getStatusClasses(step.id),
        props.originColorClass(step.originInstructionId),
      ]"
      :aria-current="isCurrent(step.id) ? 'step' : undefined"
      @click="emit('navigate', step.id); emit('close')"
    >
      <span class="w-5 text-center text-xs">
        <IconCircle v-if="!props.session || (!isDone(step.id) && !isSkipped(step.id) && !isCurrent(step.id))" class="h-3.5 w-3.5 inline-block" />
        <IconCheck v-else-if="isDone(step.id)" class="h-3.5 w-3.5 inline-block" />
        <IconBan v-else-if="isSkipped(step.id)" class="h-3.5 w-3.5 inline-block" />
        <IconPlayerPlay v-else-if="isCurrent(step.id)" class="h-3.5 w-3.5 inline-block" />
      </span>
      <span class="flex-1 truncate">{{ index + 1 }}. {{ step.text }}</span>
      <span v-if="props.lateSyncStartStepIds.includes(step.id)" class="badge badge-warning badge-xs">{{ t('playback.late') }}</span>
      <span v-if="step.optional" class="badge badge-xs badge-ghost">opt</span>
    </button>
  </aside>
</template>
