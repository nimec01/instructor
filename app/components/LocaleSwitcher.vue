<script setup lang="ts">
import IconLanguage from '~icons/tabler/language';

const { locale, locales } = useI18n();

const menuRef = ref<HTMLUListElement>();
</script>

<template>
  <div>
    <button class="btn btn-ghost btn-sm" popovertarget="language-switch-popover" style="anchor-name:--language-switch-anchor">
      <IconLanguage class="h-4 w-4" />
      <span class="uppercase">{{ locale }}</span>
    </button>
  </div>
  <ul id="language-switch-popover" ref="menuRef" class="dropdown dropdown-end flex flex-col gap-1 mt-5 menu bg-base-200 rounded-box z-1 p-2 shadow-md border border-base-300" popover style="position-anchor:--language-switch-anchor">
    <li v-for="item in locales" :key="item.code">
      <SwitchLocalePathLink
        :locale="item.code"
        :class="{ 'menu-active bg-primary text-primary-content shadow-none': item.code === locale }"
        @click="menuRef?.hidePopover()"
      >
        {{ item.name }}
      </SwitchLocalePathLink>
    </li>
  </ul>
</template>
