<script setup lang="ts">
import { getAuthErrorMessage } from '~/lib/auth';

const { t } = useI18n();
const localePath = useLocalePath();

const { data: authConfig } = await useFetch('/api/auth/config', {
  key: 'auth-config',
});

const { data: session } = await useFetch<{
  user: {
    name: string;
    username: string;
  };
} | null>('/api/auth/get-session', {
  key: 'auth-session',
  immediate: authConfig.value?.enabled ?? false,
});

const signOutError = ref('');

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
    v-if="authConfig?.enabled && authConfig.usernamePasswordEnabled"
    class="flex flex-wrap items-center justify-end gap-2 px-4 py-2"
  >
    <span v-if="session?.user" class="text-sm">
      {{ session.user.name }}
    </span>
    <NuxtLink v-else :to="localePath('/login')" class="btn btn-ghost btn-sm">
      {{ t('auth.signIn') }}
    </NuxtLink>
    <NuxtLink
      v-if="!session?.user && authConfig.registrationAvailable"
      :to="localePath('/register')"
      class="btn btn-ghost btn-sm"
    >
      {{ t('auth.createAccount') }}
    </NuxtLink>
    <button v-if="session?.user" type="button" class="btn btn-ghost btn-sm" @click="signOut">
      {{ t('auth.signOut') }}
    </button>
    <span v-if="signOutError" role="alert" class="text-sm text-error">
      {{ signOutError }}
    </span>
  </div>
</template>
