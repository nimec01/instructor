<script setup lang="ts">
import IconLanguage from '~icons/tabler/language';

const { locale, locales } = useI18n();
</script>

<template>
  <details class="dropdown dropdown-end">
    <summary class="btn btn-ghost btn-sm">
      <IconLanguage class="h-4 w-4" />
      <span class="uppercase">{{ locale }}</span>
    </summary>
    <ul class="dropdown-content menu z-50 w-36 rounded-box bg-base-200 p-2 shadow">
      <li v-for="item in locales" :key="item.code">
        <SwitchLocalePathLink
          :locale="item.code"
          :class="{ 'menu-active': item.code === locale }"
        >
          {{ item.name }}
        </SwitchLocalePathLink>
      </li>
    </ul>
  </details>
</template>
