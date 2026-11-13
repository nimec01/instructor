<script setup lang="ts">
import type { InstructionRecord } from '~/lib/instruction-store/types';
import type { Instruction } from '~/lib/instruction/schema';
import type { PlaybackPlan } from '~/lib/playback/types';
import { computed, onMounted, ref } from 'vue';
import { loadPlaybackData } from '~/lib/playback/load';

definePageMeta({ layout: false });

const route = useRoute();
const { t } = useI18n();
const localePath = useLocalePath();
const id = computed(() => route.params.id as string);

const instruction = ref<Instruction | null>(null);
const instructionCascadingUpdatedAt = ref<Date | string>();
const plan = ref<PlaybackPlan | null>(null);
const error = ref<string | null>(null);
const loading = ref(true);

async function fetchInstruction() {
  loading.value = true;
  error.value = null;

  try {
    const record = await $fetch<Pick<InstructionRecord, 'id' | 'instruction' | 'cascadingUpdatedAt'>>(`/api/instructions/${id.value}`);
    const result = await loadPlaybackData(record.id, record, async (nestedId, referencedById) => {
      try {
        const nestedRecord = await $fetch<Pick<InstructionRecord, 'instruction'>>(`/api/instructions/${nestedId}/reference`, {
          query: { from: referencedById },
        });
        return { status: 'allowed', record: nestedRecord };
      } catch (e) {
        const status = typeof e === 'object' && e !== null
          ? (e as { status?: number; statusCode?: number }).status
          ?? (e as { statusCode?: number }).statusCode
          : undefined;
        if (status === 403)
          return { status: 'forbidden' };
        if (status === 410)
          return { status: 'deleted' };
        if (status === 404)
          return { status: 'not_found' };
        throw e;
      }
    });

    if (!result.ok) {
      if (result.error.type === 'reference_permission_denied') {
        error.value = t('playback.referencePermissionDenied');
      } else if (result.error.type === 'deleted_reference') {
        error.value = t('playback.deletedReference');
      } else {
        error.value = result.error.message;
      }
      return;
    }

    instruction.value = result.data.instruction;
    instructionCascadingUpdatedAt.value = record.cascadingUpdatedAt;
    plan.value = result.data.plan;
  } catch (e) {
    error.value = e instanceof Error
      ? e.message
      : t('editor.loadErrorUnexpected');
  } finally {
    loading.value = false;
  }
}

onMounted(fetchInstruction);

useHead({
  title: computed(() => instruction.value?.name ?? t('playback.pageTitle')),
});
</script>

<template>
  <main id="main-content" class="h-screen bg-base-100">
    <!-- Loading -->
    <div v-if="loading" class="flex flex-1 items-center justify-center">
      <span class="loading loading-spinner loading-lg" />
    </div>

    <!-- Error -->
    <div v-else-if="error" class="flex flex-1 items-center justify-center p-6">
      <div class="alert alert-error max-w-md">
        <span>{{ error }}</span>
      </div>
    </div>

    <!-- Not found -->
    <div v-else-if="!instruction || !plan" class="flex flex-1 items-center justify-center p-6">
      <div class="alert alert-warning max-w-md">
        <span>{{ t('playback.instructionNotFound') }}</span>
      </div>
    </div>

    <!-- Playback -->
    <PlaybackScreen
      v-else
      :instruction="instruction"
      :plan="plan"
      :instruction-id="id"
      :instruction-cascading-updated-at="instructionCascadingUpdatedAt"
      @exit="$router.push(localePath('/'))"
    />
  </main>
</template>
