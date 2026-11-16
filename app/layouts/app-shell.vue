<script setup lang="ts">
import IconBook2 from '~icons/tabler/book-2';
import IconLayoutSidebarLeftCollapse from '~icons/tabler/layout-sidebar-left-collapse';
import IconLayoutSidebarLeftExpand from '~icons/tabler/layout-sidebar-left-expand';
import IconMenu2 from '~icons/tabler/menu-2';
import IconUsersGroup from '~icons/tabler/users-group';

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();

const instructionsPath = computed(() => localePath('/instructions'));
const sharingGroupsPath = computed(() => localePath('/groups'));
const isInstructionsPage = computed(() => route.path === instructionsPath.value);
const isInstructionsSection = computed(() => route.meta.navigationSection === 'instructions');
const isSharingGroupsPage = computed(
  () => route.path === sharingGroupsPath.value || route.path.startsWith(`${sharingGroupsPath.value}/`),
);
const pageTitle = computed(() => {
  if (route.meta.shellTitle === 'newInstruction')
    return t('app.newInstruction');
  if (route.meta.shellTitle === 'editInstruction')
    return t('app.editInstruction');
  return isInstructionsSection.value
    ? t('app.instructions')
    : t('app.sharingGroups');
});

const { data: authConfig } = await useFetch('/api/auth/config', {
  key: 'auth-config',
});

const { data: session } = await useFetch<{ user: { id: string; role?: string } } | null>('/api/auth/get-session', {
  key: 'auth-session',
  immediate: authConfig.value?.enabled ?? false,
});

const canCreateInstruction = computed(
  () => !authConfig.value?.enabled || Boolean(session.value?.user),
);

const sidebarCollapsed = ref(false);
const mobileDrawerOpen = ref(false);

function closeMobileDrawer() {
  mobileDrawerOpen.value = false;
}

function openMobileDrawer() {
  mobileDrawerOpen.value = true;
}

function toggleSidebar() {
  sidebarCollapsed.value = !sidebarCollapsed.value;
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape')
    closeMobileDrawer();
}

watch(
  () => route.fullPath,
  closeMobileDrawer,
);

watch(sidebarCollapsed, (collapsed) => {
  if (import.meta.client)
    localStorage.setItem('instructor.sidebarCollapsed', String(collapsed));
});

onMounted(() => {
  sidebarCollapsed.value = localStorage.getItem('instructor.sidebarCollapsed') === 'true';
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <div class="drawer min-h-screen bg-base-100 lg:drawer-open">
    <input id="app-shell-drawer" v-model="mobileDrawerOpen" type="checkbox" class="drawer-toggle">
    <div class="drawer-content flex min-h-screen min-w-0 flex-col lg:h-screen lg:min-h-0 lg:overflow-y-auto">
      <header class="navbar sticky top-0 z-30 min-h-16 flex-wrap gap-y-2 border-b border-base-300 bg-base-100 px-4 sm:px-2">
        <div class="navbar-start min-w-0 flex-1">
          <button
            class="btn btn-ghost btn-square mr-2 hidden lg:inline-flex"
            :aria-label="sidebarCollapsed ? t('app.expandSidebar') : t('app.collapseSidebar')"
            :aria-expanded="!sidebarCollapsed"
            :title="sidebarCollapsed ? t('app.expandSidebar') : t('app.collapseSidebar')"
            @click="toggleSidebar"
          >
            <IconLayoutSidebarLeftExpand v-if="sidebarCollapsed" class="h-5 w-5" />
            <IconLayoutSidebarLeftCollapse v-else class="h-5 w-5" />
          </button>
          <button
            type="button"
            class="btn btn-ghost btn-square mr-2 lg:hidden"
            :aria-label="t('app.openNavigationMenu')"
            :aria-expanded="mobileDrawerOpen"
            aria-controls="primary-navigation"
            @click="openMobileDrawer"
          >
            <IconMenu2 class="h-5 w-5" />
          </button>
          <h1 class="truncate text-lg font-bold sm:text-xl pl-2">
            {{ pageTitle }}
          </h1>
        </div>
        <div class="navbar-end w-auto flex-wrap gap-2">
          <NuxtLink
            v-if="isInstructionsPage && canCreateInstruction"
            :to="localePath('/instruction/new')"
            class="btn btn-primary btn-sm"
          >
            {{ t('app.newInstruction') }}
          </NuxtLink>
          <LocaleSwitcher />
          <AccountControls />
        </div>
      </header>

      <slot />
    </div>

    <div class="drawer-side z-40 lg:sticky lg:top-0 lg:h-screen lg:overflow-visible">
      <button
        type="button"
        class="drawer-overlay lg:hidden"
        :aria-label="t('app.closeNavigationMenu')"
        @click="closeMobileDrawer"
      />
      <aside
        class="min-h-full border-r border-base-300 bg-base-200 lg:h-full"
        :class="sidebarCollapsed ? 'w-64 lg:w-16' : 'w-64 lg:w-64'"
      >
        <div class="h-16 p-2 border-b border-base-300">
          <NuxtLink :to="localePath('/')" type="button" class="flex items-center justify-center gap-1 h-full w-full" :class="sidebarCollapsed ? 'px-0!' : ''">
            <img src="/logo.png" class="aspect-square h-10">
            <span class="text-2xl font-black" :class="sidebarCollapsed ? 'lg:hidden' : ''">Instructor</span>
          </NuxtLink>
        </div>
        <nav id="primary-navigation" :aria-label="t('app.primaryNavigation')">
          <ul class="menu w-full gap-1 px-2">
            <li>
              <NuxtLink
                :to="instructionsPath"
                :aria-label="t('app.instructionOverview')"
                :aria-current="isInstructionsSection ? 'page' : undefined"
                class="flex items-center gap-3"
                :class="[
                  { 'menu-active shadow-none bg-primary text-primary-content': isInstructionsSection, 'lg:justify-center': sidebarCollapsed },
                  sidebarCollapsed ? 'lg:tooltip lg:tooltip-right' : '',
                ]"
                :data-tip="t('app.instructionOverview')"
                :title="sidebarCollapsed ? t('app.instructionOverview') : undefined"
                @click="closeMobileDrawer"
              >
                <IconBook2 class="h-5 w-5 shrink-0" />
                <span :class="sidebarCollapsed ? 'lg:hidden' : ''">
                  {{ t('app.instructionOverview') }}
                </span>
              </NuxtLink>
            </li>
            <li v-if="session?.user">
              <NuxtLink
                :to="sharingGroupsPath"
                :aria-label="t('app.sharingGroups')"
                :aria-current="isSharingGroupsPage ? 'page' : undefined"
                class="flex items-center gap-3"
                :class="[
                  { 'menu-active shadow-none bg-primary text-primary-content': isSharingGroupsPage, 'lg:justify-center': sidebarCollapsed },
                  sidebarCollapsed ? 'lg:tooltip lg:tooltip-right' : '',
                ]"
                :data-tip="t('app.sharingGroups')"
                :title="sidebarCollapsed ? t('app.sharingGroups') : undefined"
                @click="closeMobileDrawer"
              >
                <IconUsersGroup class="h-5 w-5 shrink-0" />
                <span :class="sidebarCollapsed ? 'lg:hidden' : ''">
                  {{ t('app.sharingGroups') }}
                </span>
              </NuxtLink>
            </li>
          </ul>
        </nav>
      </aside>
    </div>
  </div>
</template>
