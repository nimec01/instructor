<script setup lang="ts">
import IconLogin from '~icons/tabler/login-2';
import IconLogout from '~icons/tabler/logout-2';
import IconSettings from '~icons/tabler/settings';
import IconShield from '~icons/tabler/shield-lock';
import IconUser from '~icons/tabler/user';
import { getAuthErrorMessage } from '~/lib/auth';
import { useAuthSession } from '~/lib/auth-client';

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

const { data: session, refresh: refreshSession } = await useAuthSession(authConfig.value?.enabled ?? false);

const signOutError = ref('');
const linkCallbackError = ref('');
const usernamePrefix = computed(() => session.value?.user.username?.slice(0, 2).toUpperCase() ?? '');
const signInPath = computed(() => localePath({
  path: '/login',
  query: {
    ...(authenticationRedirect.value && { redirectTo: authenticationRedirect.value }),
  },
}));

if (route.path.split('/').filter(Boolean).at(-1) !== 'account'
  && typeof route.query.error === 'string'
  && route.query.linkError === '1') {
  linkCallbackError.value = t('auth.providerLinkError');
}

async function signOut() {
  signOutError.value = '';
  try {
    await $fetch('/api/auth/sign-out', {
      method: 'POST',
      body: {},
    });
    await refreshSession();
    await navigateTo(localePath('/login'));
  } catch (error) {
    signOutError.value = getAuthErrorMessage(error, t('auth.unexpectedError'));
  }
}
</script>

<template>
  <template v-if="authConfig?.enabled && (authConfig.usernamePasswordEnabled || authConfig.oidcProviders?.length)">
    <button
      class="btn btn-ghost btn-circle"
      :aria-label="t('app.accountMenu')"
      popovertarget="account-controls-popover"
      style="anchor-name:--account-controls-anchor"
    >
      <div v-if="session?.user" class="avatar avatar-placeholder">
        <div class="grid h-8 w-8 place-items-center rounded-full bg-neutral text-sm font-semibold text-neutral-content">
          {{ usernamePrefix }}
        </div>
      </div>
      <IconUser v-else aria-hidden="true" class="h-5 w-5" />
    </button>
    <div id="account-controls-popover" class="dropdown dropdown-end mt-5 menu bg-base-200 rounded-box z-1 p-2 shadow-md border border-base-300" popover style="position-anchor:--account-controls-anchor">
      <ul class="menu p-0 gap-1">
        <li v-if="session?.user?.role === 'admin'">
          <NuxtLink :to="localePath('/admin')">
            <IconShield />
            {{ t('adminSettings.title') }}
          </NuxtLink>
        </li>
        <li v-if="session?.user">
          <NuxtLink :to="localePath('/account')">
            <IconSettings />
            {{ t('accountSettings.title') }}
          </NuxtLink>
        </li>
        <li v-if="!session?.user">
          <NuxtLink :to="signInPath">
            <IconLogin />
            {{ t('auth.signIn') }}
          </NuxtLink>
        </li>
        <li v-if="session?.user">
          <button type="button" class="hover:bg-error/50" @click="signOut">
            <IconLogout />
            {{ t('auth.signOut') }}
          </button>
        </li>
      </ul>

      <div v-if="signOutError" role="alert" class="alert alert-error">
        <span>
          {{ signOutError }}
        </span>
      </div>
      <div v-if="linkCallbackError" role="alert" class="alert alert-error">
        <span>
          {{ linkCallbackError }}
        </span>
      </div>
    </div>
  </template>
</template>
