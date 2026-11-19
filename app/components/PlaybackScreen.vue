<script setup lang="ts">
import type { Instruction } from '~/lib/instruction/schema';
import type { PlaybackSessionInvalidationReason } from '~/lib/playback/session-validation';
import type { StorageAdapter } from '~/lib/playback/storage';
import type { FlatStep, PlaybackPlan } from '~/lib/playback/types';
import { computed, ref, toRef, watch } from 'vue';
import IconCheck from '~icons/tabler/check';
import IconMenu2 from '~icons/tabler/menu-2';
import IconX from '~icons/tabler/x';
import { formatDuration } from '~/lib/instruction/duration';
import { getInstructionColorClass, mediaReferenceKey } from '~/lib/playback';
import { createLocalStorage } from '~/lib/playback/local-storage';

const props = defineProps<{
  instruction: Instruction;
  plan: PlaybackPlan;
  instructionId: string;
  instructionCascadingUpdatedAt?: Date | string;
  resumeInvalidationReason?: PlaybackSessionInvalidationReason;
}>();

const emit = defineEmits<{
  exit: [];
}>();

const { t } = useI18n();

const storage: StorageAdapter | undefined = import.meta.client
  ? createLocalStorage('instructor:', window.localStorage)
  : undefined;

const {
  phase,
  session,
  precheck,
  currentStep,
  elapsedFormatted,
  documentTitle,
  resumeInvalidationReason: playbackResumeInvalidationReason,
  lateSyncStartStepIds,
  completeStep,
  skipStep,
  navigateToStep,
  previousStep,
  pause,
  resume,
  startPlayback,
  confirmPreCheckItem,
  skipOptionalPreCheckItem,
  unskipOptionalPreCheckItem,
  acknowledgeMissing,
  unconfirmPreCheckItem,
  unacknowledgeMissing,
} = usePlayback(
  toRef(props, 'instruction'),
  toRef(props, 'plan'),
  props.instructionId,
  storage,
  props.instructionCascadingUpdatedAt,
);

const resumeInvalidationReason = computed(() => playbackResumeInvalidationReason ?? props.resumeInvalidationReason);

useHead({ title: documentTitle });

const showSidebar = ref(false);
const mobileSidebarDialog = ref<HTMLDialogElement | null>(null);
const helpModal = ref<{ showModal: () => void; closeModal: () => void } | null>(null);
const mediaUrls = ref<Record<string, string>>({});
const mediaError = ref<string | null>(null);
let mediaRequestId = 0;
const failedMediaUrls = new Map<string, string>();

watch(showSidebar, (isOpen) => {
  const dialog = mobileSidebarDialog.value;
  if (!dialog)
    return;

  if (isOpen && !dialog.open)
    dialog.showModal();
  else if (!isOpen && dialog.open)
    dialog.close();
}, { flush: 'post' });

function completeCurrentStep() {
  if (currentStep.value) {
    completeStep(currentStep.value.id);
  }
}

function togglePause() {
  if (session.value?.paused) {
    resume();
  } else {
    pause();
  }
}

usePlaybackKeys(phase, {
  completeCurrentStep,
  previousStep,
  togglePause,
});

function originColorClass(originInstructionId: string): string {
  return getInstructionColorClass(originInstructionId);
}

function getGroupSteps(groupId: string): FlatStep[] {
  const group = props.plan.concurrentGroups.find(g => g.group === groupId);
  return group?.steps ?? [];
}

const groupSteps = computed<FlatStep[]>(() => {
  if (!currentStep.value?.group) {
    return [];
  }
  return getGroupSteps(currentStep.value.group);
});
const lateSyncStartSteps = computed(() => {
  const lateStepIds = new Set(lateSyncStartStepIds.value);
  return props.plan.flatSteps.filter(step => lateStepIds.has(step.id));
});
const concurrentPanelId = 'playback-concurrent-panel';
const currentConcurrentTabId = computed(() => {
  if (!currentStep.value)
    return undefined;

  const index = groupSteps.value.findIndex(step => step.id === currentStep.value?.id);
  return index < 0
    ? undefined
    : `${concurrentPanelId}-tab-${index}`;
});

const totalTimeLabel = computed(() => {
  if (!session.value) {
    return undefined;
  }
  const elapsed = session.value.timer.totalElapsed;
  if (props.plan.estimatedDuration) {
    return `${formatDuration(Math.ceil(elapsed))} / ${formatDuration(props.plan.estimatedDuration)}`;
  }
  return formatDuration(Math.ceil(elapsed));
});

const currentAndNextMedia = computed(() => {
  const currentSession = session.value;
  if (!currentSession)
    return [];

  const stepIds = currentSession.stepIds;
  const index = currentSession.currentStepIndex;
  const steps = [stepIds[index], stepIds[index + 1]]
    .map(stepId => props.plan.flatSteps.find(step => step.id === stepId))
    .filter((step): step is FlatStep => Boolean(step));
  return [
    ...new Map(steps.flatMap(step => [step.image, step.video]
      .filter((assetId): assetId is string => Boolean(assetId))
      .map(assetId => [
        `${step.originInstructionId}:${assetId}`,
        {
          instructionId: step.originInstructionId,
          assetId,
        },
      ] as const))).values(),
  ];
});
const currentAndNextMediaKey = computed(() => currentAndNextMedia.value
  .map(reference => mediaReferenceKey(reference.instructionId, reference.assetId))
  .join('|'));

async function loadCurrentAndNextMedia() {
  const requestId = ++mediaRequestId;
  const references = currentAndNextMedia.value;
  mediaError.value = null;
  mediaUrls.value = {};
  if (references.length === 0)
    return;

  try {
    const urls = await $fetch<Record<string, string>>(`/api/instructions/${props.instructionId}/media-urls`, {
      method: 'POST',
      body: { media: references },
    });
    if (requestId === mediaRequestId)
      mediaUrls.value = urls;
  } catch (error) {
    if (requestId === mediaRequestId) {
      mediaError.value = error instanceof Error
        ? error.message
        : 'Failed to load instruction media';
    }
  }
}

if (import.meta.client) {
  watch(currentAndNextMediaKey, loadCurrentAndNextMedia, { immediate: true });
}

function refreshMedia(instructionId: string, assetId: string) {
  const key = mediaReferenceKey(instructionId, assetId);
  const failedUrl = mediaUrls.value[key];
  if (!failedUrl || failedMediaUrls.get(key) === failedUrl)
    return;
  failedMediaUrls.set(key, failedUrl);

  const references = currentAndNextMedia.value;
  if (references.some(reference => mediaReferenceKey(reference.instructionId, reference.assetId) === key))
    void loadCurrentAndNextMedia();
}
</script>

<template>
  <div class="flex h-screen flex-col overflow-hidden bg-base-100">
    <!-- Pre-check -->
    <div
      v-if="phase === 'precheck'"
      class="flex flex-1 flex-col items-center justify-center gap-4 p-6"
    >
      <div v-if="resumeInvalidationReason" role="alert" class="alert alert-info max-w-xl">
        <span>
          {{ t(resumeInvalidationReason === 'differentInstruction'
            ? 'playback.resumeInvalidatedDifferentInstruction'
            : 'playback.resumeInvalidatedOutdatedInstruction') }}
        </span>
      </div>
      <PreCheckScreen
        :instruction-name="props.instruction.name"
        :state="precheck"
        :can-proceed="true"
        @confirm="confirmPreCheckItem"
        @skip-optional="skipOptionalPreCheckItem"
        @unskip-optional="unskipOptionalPreCheckItem"
        @acknowledge="acknowledgeMissing"
        @unconfirm="unconfirmPreCheckItem"
        @unacknowledge="unacknowledgeMissing"
        @start="startPlayback"
        @exit="emit('exit')"
      />
    </div>

    <!-- Resume -->
    <div
      v-else-if="phase === 'resume'"
      class="flex flex-1 flex-col items-center justify-center gap-6 p-6"
    >
      <h2 class="text-2xl font-bold">
        {{ props.instruction.name }}
      </h2>
      <p class="text-base-content/70 text-center">
        {{ t('playback.resumeMessage') }}
      </p>
      <div class="flex gap-3">
        <button class="btn btn-primary" @click="startPlayback(false)">
          {{ t('playback.resumeSession') }}
        </button>
        <button class="btn btn-ghost" @click="startPlayback(true)">
          {{ t('playback.restart') }}
        </button>
      </div>
    </div>

    <!-- Complete -->
    <div
      v-else-if="phase === 'complete'"
      class="flex flex-1 flex-col items-center justify-center gap-4 p-6"
    >
      <div class="text-6xl">
        <IconCheck class="h-16 w-16" />
      </div>
      <h2 class="text-2xl font-bold">
        {{ props.instruction.name }}
      </h2>
      <p class="text-base-content/70">
        {{ t('playback.allStepsCompleted', { duration: elapsedFormatted }) }}
      </p>
      <button class="btn btn-primary" @click="emit('exit')">
        {{ t('playback.backToInstructions') }}
      </button>
    </div>

    <!-- Playing -->
    <template v-else>
      <!-- Top bar -->
      <div class="flex items-center justify-between border-b border-base-300 px-4 py-2">
        <button class="btn btn-ghost btn-sm" @click="emit('exit')">
          <IconX class="h-4 w-4" />
          {{ t('app.exit') }}
        </button>
        <span class="font-medium">{{ props.instruction.name }}</span>
        <div class="flex items-center gap-1">
          <button
            class="btn btn-ghost btn-sm"
            type="button"
            :aria-label="t('playback.keyboardShortcutsTooltip')"
            :title="t('playback.keyboardShortcutsTooltip')"
            @click="helpModal?.showModal()"
          >
            ?
          </button>
          <button
            class="btn btn-ghost btn-sm sm:hidden"
            :aria-label="t('playback.steps')"
            aria-controls="playback-mobile-sidebar"
            :aria-expanded="showSidebar"
            @click="showSidebar = !showSidebar"
          >
            <IconMenu2 class="h-4 w-4" />
          </button>
        </div>
      </div>

      <div class="flex flex-1 overflow-hidden">
        <!-- Sidebar (desktop) -->
        <StepSidebar
          :steps="props.plan.flatSteps"
          :session="session"
          :late-sync-start-step-ids="lateSyncStartStepIds"
          :origin-color-class="originColorClass"
          :mobile="false"
          @navigate="navigateToStep"
        />

        <!-- Sidebar (mobile overlay) -->
        <dialog
          id="playback-mobile-sidebar"
          ref="mobileSidebarDialog"
          aria-labelledby="playback-mobile-sidebar-title"
          class="fixed inset-0 z-40 m-0 h-dvh w-screen max-w-none overflow-hidden border-0 bg-transparent p-0 overscroll-contain sm:hidden"
          @close="showSidebar = false"
        >
          <button
            type="button"
            class="absolute inset-0 h-full w-full bg-black/50"
            :aria-label="t('app.close')"
            @click="showSidebar = false"
          />
          <div class="relative h-full w-80 max-w-[85vw] bg-base-100">
            <StepSidebar
              :steps="props.plan.flatSteps"
              :session="session"
              :late-sync-start-step-ids="lateSyncStartStepIds"
              :origin-color-class="originColorClass"
              :mobile="true"
              @navigate="navigateToStep"
              @close="showSidebar = false"
            />
          </div>
        </dialog>

        <!-- Main area -->
        <div class="flex flex-1 flex-col overflow-y-auto p-4 sm:p-6">
          <div
            v-if="lateSyncStartSteps.length"
            role="status"
            class="mb-4 flex justify-center"
            aria-live="polite"
          >
            <span class="badge badge-warning h-auto whitespace-normal px-3 py-2 text-center">
              {{ t('playback.syncStartLate', { steps: lateSyncStartSteps.map(step => step.text).join(', ') }) }}
            </span>
          </div>
          <div v-if="currentStep" class="flex flex-1 flex-col items-center gap-4">
            <ConcurrentTabs
              v-if="currentStep.group"
              :steps="groupSteps"
              :active-step-id="currentStep.id"
              :session="session"
              :panel-id="concurrentPanelId"
              @navigate="navigateToStep"
            />
            <div
              id="playback-concurrent-panel"
              :role="currentStep.group ? 'tabpanel' : undefined"
              :aria-labelledby="currentConcurrentTabId"
            >
              <StepCard
                :step="currentStep"
                :session="session"
                :media-urls="mediaUrls"
                :media-error="mediaError"
                @complete="completeStep"
                @skip="skipStep"
                @toggle-pause="togglePause"
                @refresh-media="refreshMedia"
              />
            </div>
          </div>
        </div>
      </div>

      <ProgressBar
        :session="session"
        :estimated-remaining-label="totalTimeLabel"
      />
    </template>

    <HelpModal ref="helpModal" />
  </div>
</template>
