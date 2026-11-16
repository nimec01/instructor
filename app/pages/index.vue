<script setup lang="ts">
const localePath = useLocalePath();
const route = useRoute();

await navigateTo({
  path: localePath('/instructions'),
  query: route.query,
}, { redirectCode: 302 });
</script>

<template>
  <div />
</template>
