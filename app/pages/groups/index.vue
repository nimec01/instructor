<script setup lang="ts">
import type { SharingGroupSummary } from '~/lib/sharing-groups';

definePageMeta({
  layout: 'app-shell',
  layoutProps: { title: 'sharingGroups.title' },
});

const { t } = useI18n();
const localePath = useLocalePath();

useHead({
  title: t('sharingGroups.title'),
});

const { data: groups, status, error } = await useFetch<SharingGroupSummary[]>('/api/groups', {
  default: () => [],
});
</script>

<template>
  <main id="main-content" class="mx-auto max-w-5xl space-y-6 p-6">
    <header class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-center">
        <NuxtLink :to="localePath('/instructions')" class="btn btn-ghost btn-sm">
          {{ t('app.backToInstructions') }}
        </NuxtLink>
        <h1 class="text-2xl font-bold">
          {{ t('sharingGroups.title') }}
        </h1>
      </div>
      <NuxtLink :to="localePath('/groups/new')" class="btn">
        {{ t('sharingGroups.create') }}
      </NuxtLink>
    </header>

    <div v-if="status === 'pending'" class="flex justify-center py-8 sm:flex-row">
      <span class="loading loading-spinner loading-lg" />
    </div>
    <div v-else-if="error" role="alert" class="alert alert-error">
      {{ t('sharingGroups.loadError') }}
    </div>
    <p v-else-if="groups.length === 0" class="text-base-content/70">
      {{ t('sharingGroups.empty') }}
    </p>
    <ul v-else class="grid gap-4 sm:grid-cols-2">
      <li v-for="group in groups" :key="group.id" class="card card-border bg-base-200">
        <div class="card-body">
          <h2 class="card-title">
            {{ group.name }}
          </h2>
          <p class="text-sm text-base-content/70">
            {{ group.description }}
          </p>
          <div class="card-actions justify-end">
            <NuxtLink :to="localePath(`/groups/${group.id}`)" class="btn btn-sm">
              {{ group.isMember ? t('sharingGroups.members') : t('sharingGroups.title') }}
            </NuxtLink>
          </div>
        </div>
      </li>
    </ul>
  </main>
</template>
