<script setup lang="ts">
import IconUser from '~icons/tabler/user';
import { getAuthErrorMessage } from '~/lib/auth';

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const authenticationRedirect = computed(() => {
  if (typeof route.query.redirectTo !== 'string')
    return undefined;
  return route.query.redirectTo;
});

const { data: authConfig } = await useFetch('/api/auth/config', {
  key: 'auth-config',
});

const { data: session } = await useFetch<{
  user: {
    name: string;
    username: string;
    role?: string;
  };
} | null>('/api/auth/get-session', {
  key: 'auth-session',
  immediate: authConfig.value?.enabled ?? false,
});

const menuRoot = ref<HTMLDivElement>();
const menuToggle = ref<HTMLButtonElement>();
const menuOpen = ref(false);
const signOutError = ref('');
const linkCallbackError = ref('');
const usernameInitials = computed(() => session.value?.user.username.slice(0, 2).toUpperCase() ?? '');
const signInPath = computed(() => localePath({
  path: '/login',
  query: {
    ...(authenticationRedirect.value && { redirectTo: authenticationRedirect.value }),
  },
}));
const createAccountPath = computed(() => {
  const path = authConfig.value?.usernamePasswordEnabled
    ? '/register'
    : '/login';
  return localePath({
    path,
    query: {
      ...(authenticationRedirect.value && { redirectTo: authenticationRedirect.value }),
      ...(!authConfig.value?.usernamePasswordEnabled && { createAccount: '1' }),
    },
  });
});

if (route.path.split('/').filter(Boolean).at(-1) !== 'account'
  && typeof route.query.error === 'string'
  && route.query.linkError === '1') {
  linkCallbackError.value = t('auth.providerLinkError');
}

function closeMenu() {
  menuOpen.value = false;
}

function handleOutsidePointerDown(event: PointerEvent) {
  if (menuOpen.value && event.target instanceof Node && !menuRoot.value?.contains(event.target))
    closeMenu();
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && menuOpen.value) {
    closeMenu();
    menuToggle.value?.focus();
  }
}

onMounted(() => {
  document.addEventListener('pointerdown', handleOutsidePointerDown);
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  document.removeEventListener('pointerdown', handleOutsidePointerDown);
  window.removeEventListener('keydown', handleKeydown);
});

async function signOut() {
  closeMenu();
  signOutError.value = '';
  try {
    await $fetch('/api/auth/sign-out', {
      method: 'POST',
      body: {},
    });
    await refreshNuxtData('auth-session');
    await navigateTo(localePath('/login'));
  } catch (error) {
    signOutError.value = getAuthErrorMessage(error, t('auth.unexpectedError'));
  }
}
</script>

<template>
  <div
    v-if="authConfig?.enabled && (authConfig.usernamePasswordEnabled || authConfig.oidcProviders?.length)"
    ref="menuRoot"
    class="dropdown dropdown-end"
    :class="{ 'dropdown-open': menuOpen }"
  >
    <button
      ref="menuToggle"
      type="button"
      class="btn btn-ghost btn-circle"
      :aria-label="t('app.accountMenu')"
      :aria-expanded="menuOpen"
      aria-controls="account-menu"
      @click="menuOpen = !menuOpen"
    >
      <div v-if="session?.user" class="avatar avatar-placeholder">
        <div class="grid h-8 w-8 place-items-center rounded-full bg-neutral text-sm font-semibold text-neutral-content">
          {{ usernameInitials }}
        </div>
      </div>
      <IconUser v-else aria-hidden="true" class="h-5 w-5" />
    </button>

    <nav
      v-if="menuOpen"
      id="account-menu"
      :aria-label="t('app.accountMenu')"
      class="dropdown-content z-50 mt-2 w-56 rounded-box border border-base-300 bg-base-100 p-2 shadow-lg"
    >
      <ul class="menu menu-sm">
        <li v-if="session?.user?.role === 'admin'">
          <NuxtLink :to="localePath('/admin')" @click="closeMenu">
            {{ t('adminSettings.title') }}
          </NuxtLink>
        </li>
        <li v-if="session?.user">
          <NuxtLink :to="localePath('/account')" @click="closeMenu">
            {{ t('accountSettings.title') }}
          </NuxtLink>
        </li>
        <li v-if="!session?.user">
          <NuxtLink :to="signInPath" @click="closeMenu">
            {{ t('auth.signIn') }}
          </NuxtLink>
        </li>
        <li v-if="!session?.user && authConfig.registrationAvailable">
          <NuxtLink :to="createAccountPath" @click="closeMenu">
            {{ t('auth.createAccount') }}
          </NuxtLink>
        </li>
        <li v-if="session?.user">
          <button type="button" @click="signOut">
            {{ t('auth.signOut') }}
          </button>
        </li>
      </ul>
    </nav>

    <span v-if="signOutError" role="alert" class="absolute right-0 top-full z-50 mt-2 w-64 text-sm text-error">
      {{ signOutError }}
    </span>
    <span v-if="linkCallbackError" role="alert" class="absolute right-0 top-full z-50 mt-2 w-64 text-sm text-error">
      {{ linkCallbackError }}
    </span>
  </div>
</template>
