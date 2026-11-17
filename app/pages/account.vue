<script setup lang="ts">
definePageMeta({
  layout: 'app-shell',
  layoutProps: { title: 'accountSettings.title' },
});

const { t } = useI18n();

useHead({
  title: t('accountSettings.title'),
});
</script>

<template>
  <main id="main-content" class="mx-auto max-w-3xl space-y-4 p-4">
    <AccountManagement />
  </main>
</template>
