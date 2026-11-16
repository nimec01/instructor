<script setup lang="ts">
import type { SharingGroupSummary } from '~/lib/sharing-groups';
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue';
import IconSearch from '~icons/tabler/search';

definePageMeta({
  layout: 'app-shell',
  layoutProps: { title: 'sharingGroups.title' },
});

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const router = useRouter();

useHead({
  title: t('sharingGroups.title'),
});

const { data: groups, status, error } = await useFetch<SharingGroupSummary[]>('/api/groups', {
  default: () => [],
});

function queryString(value: unknown): string {
  return typeof value === 'string'
    ? value
    : '';
}

const searchQuery = ref(queryString(route.query.q));

const filteredGroups = computed(() => {
  const query = searchQuery.value.trim().toLowerCase();
  if (!query) {
    return groups.value;
  }

  return groups.value.filter(group => group.name.toLowerCase().includes(query));
});

function clearSearch() {
  searchQuery.value = '';
}

function updateSearchUrl(query: string) {
  if (query === queryString(route.query.q)) {
    return;
  }

  void router.replace({
    query: {
      ...route.query,
      q: query || undefined,
    },
  });
}

watch(
  searchQuery,
  (query, _previous, onCleanup) => {
    const timeout = setTimeout(updateSearchUrl, 150, query);
    onCleanup(() => clearTimeout(timeout));
  },
);

function syncSearchFromRoute() {
  searchQuery.value = queryString(route.query.q);
}

function handlePopState() {
  void nextTick(syncSearchFromRoute);
}

onMounted(() => window.addEventListener('popstate', handlePopState));
onUnmounted(() => window.removeEventListener('popstate', handlePopState));
</script>

<template>
  <div class="bg-base-100">
    <main id="main-content" class="p-6">
      <div v-if="groups.length > 0" class="mb-4 flex flex-col gap-2 sm:flex-row">
        <div class="relative flex-1">
          <IconSearch class="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 opacity-50" />
          <label for="group-search" class="sr-only">
            {{ t('home.searchPlaceholder') }}
          </label>
          <input
            id="group-search"
            v-model="searchQuery"
            name="group-search"
            type="text"
            autocomplete="off"
            :placeholder="t('home.searchPlaceholder')"
            class="input input-sm input-bordered w-full"
          >
        </div>
        <NuxtLink :to="localePath('/groups/new')" class="btn btn-sm btn-primary">
          {{ t('sharingGroups.create') }}
        </NuxtLink>
      </div>

      <div v-if="status === 'pending'" class="flex justify-center py-12">
        <span class="loading loading-spinner loading-lg" />
      </div>
      <div v-else-if="error" role="alert" class="alert alert-error">
        {{ t('sharingGroups.loadError') }}
      </div>
      <div v-else-if="groups.length === 0" class="hero py-12">
        <div class="hero-content text-center">
          <div class="max-w-md">
            <p class="py-4 text-base-content/70">
              {{ t('sharingGroups.empty') }}
            </p>
            <NuxtLink :to="localePath('/groups/new')" class="btn btn-primary">
              {{ t('sharingGroups.create') }}
            </NuxtLink>
          </div>
        </div>
      </div>
      <div v-else-if="filteredGroups.length === 0" class="hero py-12">
        <div class="hero-content text-center">
          <div class="max-w-md">
            <h2 class="text-2xl font-bold">
              {{ t('sharingGroups.noResultsTitle') }}
            </h2>
            <p class="py-4 text-base-content/70">
              {{ t('sharingGroups.noResultsDescription') }}
            </p>
            <button class="btn btn-primary" @click="clearSearch">
              {{ t('sharingGroups.clearSearch') }}
            </button>
          </div>
        </div>
      </div>
      <ul v-else class="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <li v-for="group in filteredGroups" :key="group.id" class="card card-border bg-base-200">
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
  </div>
</template>
