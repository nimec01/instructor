<script setup lang="ts">
import IconPencil from '~icons/tabler/pencil';
import IconPlayerPlay from '~icons/tabler/player-play';
import IconPlus from '~icons/tabler/plus';
import IconSearch from '~icons/tabler/search';
import { buildSummaries } from '~/composables/use-instructions';

const { t } = useI18n();
const localePath = useLocalePath();

useHead({ title: t('app.instructions') });

const { data: records, status, error } = await useFetch('/api/instructions');

const searchQuery = ref('');

const summaries = computed(() => {
  if (!records.value) {
    return [];
  }
  const query = searchQuery.value.trim().toLowerCase();
  const all = buildSummaries(records.value);
  if (!query) {
    return all;
  }
  return all.filter(s => s.name.toLowerCase().includes(query));
});
</script>

<template>
  <div class="min-h-screen bg-base-100">
    <div class="navbar bg-base-200">
      <div class="navbar-start">
        <span class="text-xl font-bold">{{ t('app.instructions') }}</span>
      </div>
      <div class="navbar-end gap-2">
        <LocaleSwitcher />
        <NuxtLink :to="localePath('/instruction/new')" class="btn btn-primary btn-sm">
          <IconPlus class="h-4 w-4" />
          {{ t('app.newInstruction') }}
        </NuxtLink>
      </div>
    </div>

    <div class="p-6">
      <!-- Search -->
      <div v-if="records && records.length > 0" class="relative mb-4">
        <IconSearch class="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50" />
        <input
          v-model="searchQuery"
          type="text"
          :placeholder="t('home.searchPlaceholder')"
          class="input input-sm input-bordered pl-8 w-full"
        >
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
        <div class="hero-content text-center">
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

            <div class="flex flex-wrap gap-1">
              <span v-if="summary.type" class="badge badge-primary badge-sm">
                {{ summary.type }}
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
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
