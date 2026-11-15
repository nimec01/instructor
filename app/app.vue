<script setup lang="ts">
const { t } = useI18n();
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
    <NuxtLayout>
      <NuxtPage />
    </NuxtLayout>
  </div>
</template>
