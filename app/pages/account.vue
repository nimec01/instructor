<script setup lang="ts">
const { t } = useI18n();

useHead({
  title: t('accountSettings.title'),
});
</script>

<template>
  <main id="main-content" class="mx-auto max-w-3xl space-y-4 p-4">
    <h1 class="text-2xl font-bold">
      {{ t('accountSettings.title') }}
    </h1>
    <AccountManagement />
  </main>
</template>
