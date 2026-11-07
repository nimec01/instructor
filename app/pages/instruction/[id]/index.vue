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

async function fetchNestedInstructions(root: InstructionBase): Promise<Map<string, InstructionBase>> {
  const instructionsByUuid = new Map<string, InstructionBase>();
  const queuedUuids = new Set<string>();
  const queue: InstructionBase[] = [root];

  while (queue.length > 0) {
    const current = queue.shift()!;

    for (const step of current.steps) {
      const refUuid = step.instruction;
      if (!refUuid || instructionsByUuid.has(refUuid) || queuedUuids.has(refUuid)) {
        continue;
      }

      queuedUuids.add(refUuid);

      try {
        const record = await $fetch<{ id: string; yaml: string }>(`/api/instructions/${refUuid}`);
        const result = parseInstruction(record.yaml);

        if (result.ok) {
          instructionsByUuid.set(refUuid, result.data);
          queue.push(result.data);
        }
      } catch {
        // Nested instruction not found; will be caught by buildPlaybackPlan
      }
    }
  }

  return instructionsByUuid;
}

async function fetchInstruction() {
  loading.value = true;
  error.value = null;

  try {
    const record = await $fetch<{ id: string; yaml: string }>(`/api/instructions/${id.value}`);

    const result = parseInstruction(record.yaml);
    if (!result.ok) {
      error.value = t('playback.invalidInstruction', {
        errors: result.errors.map(e => e.message).join(', '),
      });
      return;
    }

    instruction.value = result.data;
    nestedInstructions.value = await fetchNestedInstructions(result.data);

    const resolver = (refUuid: string) => nestedInstructions.value.get(refUuid);
    const planResult = buildPlaybackPlan(result.data, id.value, resolver);

    if (!planResult.ok) {
      error.value = planResult.error.message;
      return;
    }

    plan.value = planResult.data;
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
      @exit="$router.push(localePath('/'))"
    />
  </main>
</template>
