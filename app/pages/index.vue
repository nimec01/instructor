<script setup lang="ts">
import type { DurationRange } from '~/composables/use-instructions';
import IconCopy from '~icons/tabler/copy';
import IconPencil from '~icons/tabler/pencil';
import IconPlayerPlay from '~icons/tabler/player-play';
import IconPlus from '~icons/tabler/plus';
import IconSearch from '~icons/tabler/search';
import { buildSummaries, DURATION_RANGES, filterSummaries } from '~/composables/use-instructions';

const { t } = useI18n();
const localePath = useLocalePath();
const router = useRouter();

useHead({
  title: t('app.instructions'),
});

const { data: records, status, error } = await useFetch('/api/instructions');

const searchQuery = ref('');
const selectedTags = ref<string[]>([]);
const durationRange = ref<DurationRange | ''>('');

const durationLabels: Record<DurationRange, string> = {
  'under15': 'home.durationUnder15',
  '15to30': 'home.duration15to30',
  '30to60': 'home.duration30to60',
  'over60': 'home.durationOver60',
};

const summaries = computed(() => {
  if (!records.value) {
    return [];
  }

  return filterSummaries(buildSummaries(records.value), {
    query: searchQuery.value,
    tags: selectedTags.value,
    durationRange: durationRange.value || undefined,
  });
});

const hasActiveFilters = computed(
  () => searchQuery.value.trim().length > 0 || selectedTags.value.length > 0 || durationRange.value !== '',
);

const allTags = computed(() => {
  if (!records.value) {
    return [];
  }

  const tags = new Set<string>();
  for (const record of records.value) {
    for (const tag of record.tags ?? []) {
      tags.add(tag);
    }
  }
  return [...tags].sort();
});

function toggleTag(tag: string) {
  const index = selectedTags.value.indexOf(tag);
  if (index >= 0) {
    selectedTags.value.splice(index, 1);
  } else {
    selectedTags.value.push(tag);
  }
}

function isTagSelected(tag: string) {
  return selectedTags.value.includes(tag);
}

function clearFilters() {
  searchQuery.value = '';
  selectedTags.value = [];
  durationRange.value = '';
}

const duplicatingId = ref<string | null>(null);
const duplicateError = ref<string | null>(null);

async function duplicateInstruction(id: string) {
  duplicateError.value = null;
  duplicatingId.value = id;

  try {
    const record = await $fetch<{ id: string }>(`/api/instructions/${id}/duplicate`, {
      method: 'POST',
    });
    await router.push(localePath(`/instruction/${record.id}/edit`));
  } catch (e) {
    duplicateError.value = e instanceof Error
      ? e.message
      : t('editor.duplicateErrorUnexpected');
  } finally {
    duplicatingId.value = null;
  }
}

function typeLabel(type: string): string {
  const labels: Record<string, string> = {
    recipe: t('editor.typeRecipe'),
  };

  return labels[type] ?? type;
}
</script>

<template>
  <div class="min-h-screen bg-base-100">
    <div class="navbar bg-base-200 px-6!">
      <div class="navbar-start">
        <h1 class="text-xl font-bold">
          {{ t('app.instructions') }}
        </h1>
      </div>
      <div class="navbar-end gap-2">
        <LocaleSwitcher />
        <NuxtLink :to="localePath('/instruction/new')" class="btn btn-primary btn-sm">
          <IconPlus class="h-4 w-4" />
          {{ t('app.newInstruction') }}
        </NuxtLink>
      </div>
    </div>

    <main id="main-content" class="p-6">
      <!-- Filter bar -->
      <div v-if="records && records.length > 0" class="mb-4 flex flex-col gap-2 sm:flex-row">
        <div class="relative flex-1">
          <IconSearch class="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50" />
          <label for="instruction-search" class="sr-only">
            {{ t('home.searchPlaceholder') }}
          </label>
          <input
            id="instruction-search"
            v-model="searchQuery"
            name="instruction-search"
            type="text"
            autocomplete="off"
            :placeholder="t('home.searchPlaceholder')"
            class="input input-sm input-bordered pl-8 w-full"
          >
        </div>

        <select
          v-model="durationRange"
          class="select select-sm select-bordered w-full sm:w-56"
          :aria-label="t('home.durationLabel')"
        >
          <option value="">
            {{ t('home.durationAll') }}
          </option>
          <option
            v-for="range in DURATION_RANGES"
            :key="range"
            :value="range"
          >
            {{ t(durationLabels[range]) }}
          </option>
        </select>
      </div>

      <!-- Tag filter -->
      <div v-if="allTags.length > 0" class="mb-4 flex flex-wrap items-center gap-2">
        <span class="text-sm text-base-content/70">{{ t('editor.tagsLabel') }}</span>
        <button
          v-for="tag in allTags"
          :key="tag"
          type="button"
          class="badge badge-sm cursor-pointer"
          :class="isTagSelected(tag) ? 'badge-primary' : 'badge-soft'"
          :aria-pressed="isTagSelected(tag)"
          @click="toggleTag(tag)"
        >
          {{ tag }}
        </button>
      </div>

      <div v-if="duplicateError" class="alert alert-error mb-4">
        <span>{{ duplicateError }}</span>
      </div>

      <!-- Loading -->
      <div v-if="status === 'pending'" class="flex justify-center py-12">
        <span class="loading loading-spinner loading-lg" />
      </div>

      <!-- Error -->
      <div v-else-if="error" class="flex justify-center py-12">
        <div class="alert alert-error max-w-md">
          <span>{{ error.message }}</span>
        </div>
      </div>

      <!-- Empty state -->
      <div v-else-if="summaries.length === 0" class="hero py-12">
        <div v-if="hasActiveFilters" class="hero-content text-center">
          <div class="max-w-md">
            <h2 class="text-2xl font-bold">
              {{ t('home.noResultsTitle') }}
            </h2>
            <p class="py-4 text-base-content/70">
              {{ t('home.noResultsDescription') }}
            </p>
            <button class="btn btn-primary" @click="clearFilters">
              {{ t('home.clearFilters') }}
            </button>
          </div>
        </div>
        <div v-else class="hero-content text-center">
          <div class="max-w-md">
            <h2 class="text-2xl font-bold">
              {{ t('home.noInstructionsTitle') }}
            </h2>
            <p class="py-4 text-base-content/70">
              {{ t('home.noInstructionsDescription') }}
            </p>
            <NuxtLink :to="localePath('/instruction/new')" class="btn btn-primary">
              {{ t('app.createInstruction') }}
            </NuxtLink>
          </div>
        </div>
      </div>

      <!-- Instruction list -->
      <div v-else class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div
          v-for="summary in summaries"
          :key="summary.id"
          class="card card-border bg-base-200"
        >
          <div class="card-body">
            <h2 class="card-title">
              {{ summary.name }}
            </h2>

            <div class="flex flex-wrap items-center gap-1">
              <span
                v-if="summary.type"
                class="badge badge-outline badge-sm"
              >
                {{ t('editor.typeLabel') }}: {{ typeLabel(summary.type) }}
              </span>
              <span
                v-for="tag in summary.tags"
                :key="tag"
                class="badge badge-soft badge-sm"
              >
                {{ tag }}
              </span>
            </div>

            <p class="text-sm text-base-content/60">
              {{ t('home.stepCount', summary.stepCount) }}
              <template v-if="summary.estimatedDuration">
                {{ t('home.durationSeparator', { duration: summary.estimatedDuration }) }}
              </template>
            </p>

            <div class="card-actions justify-end mt-2">
              <NuxtLink
                :to="localePath(`/instruction/${summary.id}`)"
                class="btn btn-primary btn-sm"
              >
                <IconPlayerPlay class="h-4 w-4" />
                {{ t('app.play') }}
              </NuxtLink>
              <NuxtLink
                :to="localePath(`/instruction/${summary.id}/edit`)"
                class="btn btn-ghost btn-sm"
              >
                <IconPencil class="h-4 w-4" />
                {{ t('app.edit') }}
              </NuxtLink>
              <button
                class="btn btn-ghost btn-sm"
                :disabled="duplicatingId === summary.id"
                @click="duplicateInstruction(summary.id)"
              >
                <span v-if="duplicatingId === summary.id" class="loading loading-spinner loading-xs" />
                <IconCopy v-else class="h-4 w-4" />
                {{ t('app.duplicate') }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  </div>
</template>
