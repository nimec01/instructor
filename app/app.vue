<script setup lang="ts">
import { computed } from 'vue';

const { t } = useI18n();
const route = useRoute();
const showGlobalAccountControls = computed(() => route.meta.layout !== 'app-shell');
</script>

<template>
  <div>
    <a
      href="#main-content"
      class="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100]"
    >
      {{ t('app.skipToContent') }}
    </a>
    <NuxtRouteAnnouncer />
    <AccountControls v-if="showGlobalAccountControls" />
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>
