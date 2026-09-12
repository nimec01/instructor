<script setup lang="ts">
import type { Instruction, InstructionBase } from '~/lib/instruction/schema';
import type { PlaybackPlan } from '~/lib/playback/types';
import { computed, onMounted, ref } from 'vue';
import { parseInstruction } from '~/lib/instruction/yaml';
import { buildPlaybackPlan } from '~/lib/playback/plan';

definePageMeta({ layout: false });

const route = useRoute();
const { t } = useI18n();
const localePath = useLocalePath();
const id = computed(() => route.params.id as string);

const instruction = ref<Instruction | null>(null);
const plan = ref<PlaybackPlan | null>(null);
const error = ref<string | null>(null);
const loading = ref(true);

const nestedInstructions = ref<Map<string, InstructionBase>>(new Map());

async function fetchInstruction() {
  loading.value = true;
  error.value = null;

  try {
    const record = await $fetch<{ id: string; yaml: string }>(`/api/instructions/${id.value}`);

    const result = parseInstruction(record.yaml);
    if (!result.ok) {
      error.value = t('playback.invalidInstruction', { errors: result.errors.map(e => e.message).join(', ') });
      return;
    }

    instruction.value = result.data;

    if (result.data.instructions) {
      for (const [refId] of Object.entries(result.data.instructions)) {
        try {
          const nestedRecord = await $fetch<{ id: string; yaml: string }>(`/api/instructions/${refId}`);
          const nestedResult = parseInstruction(nestedRecord.yaml);
          if (nestedResult.ok) {
            nestedInstructions.value.set(refId, nestedResult.data);
          }
        } catch {
          // Nested instruction not found; will be caught by buildPlaybackPlan
        }
      }
    }

    const resolver = (refId: string) => nestedInstructions.value.get(refId);
    const planResult = buildPlaybackPlan(result.data, resolver);

    if (!planResult.ok) {
      error.value = planResult.error.message;
      return;
    }

    plan.value = planResult.data;
  } catch (e) {
    error.value = e instanceof Error ? e.message : t('editor.loadErrorUnexpected');
  } finally {
    loading.value = false;
  }
}

onMounted(fetchInstruction);

useHead({ title: computed(() => instruction.value?.name ?? t('playback.pageTitle')) });
</script>

<template>
  <div class="h-screen bg-base-100">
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
      @exit="$router.push(localePath('/'))"
    />
  </div>
</template>
