<script setup lang="ts">
import { getAuthErrorMessage } from '~/lib/auth';

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();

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

const signOutError = ref('');
const linkCallbackError = ref('');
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
    class="space-y-2 px-4 py-2"
  >
    <div class="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-end">
      <span v-if="session?.user" class="text-sm">
        {{ session.user.name }}
      </span>
      <NuxtLink
        v-if="session?.user?.role === 'admin'"
        :to="localePath('/admin/sharing-groups')"
        class="btn btn-ghost btn-sm"
      >
        {{ t('app.groupSettings') }}
      </NuxtLink>
      <NuxtLink
        v-if="session?.user?.role === 'admin'"
        :to="localePath('/admin/users')"
        class="btn btn-ghost btn-sm"
      >
        {{ t('adminUsers.title') }}
      </NuxtLink>
      <NuxtLink v-if="session?.user" :to="localePath('/account')" class="btn btn-ghost btn-sm">
        {{ t('accountSettings.title') }}
      </NuxtLink>
      <NuxtLink v-if="!session?.user" :to="localePath('/login')" class="btn btn-ghost btn-sm">
        {{ t('auth.signIn') }}
      </NuxtLink>
      <NuxtLink
        v-if="!session?.user && authConfig.registrationAvailable && authConfig.usernamePasswordEnabled"
        :to="localePath('/register')"
        class="btn btn-ghost btn-sm"
      >
        {{ t('auth.createAccount') }}
      </NuxtLink>
      <button v-if="session?.user" type="button" class="btn btn-ghost btn-sm" @click="signOut">
        {{ t('auth.signOut') }}
      </button>
    </div>
    <span v-if="signOutError" role="alert" class="text-sm text-error">
      {{ signOutError }}
    </span>
    <span v-if="linkCallbackError" role="alert" class="text-sm text-error">
      {{ linkCallbackError }}
    </span>
  </div>
</template>
