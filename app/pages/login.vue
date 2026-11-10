<script setup lang="ts">
import { getAuthErrorMessage } from '~/lib/auth';

const { t } = useI18n();
const localePath = useLocalePath();

useHead({
  title: t('auth.signIn'),
});

const { data: authConfig } = await useFetch('/api/auth/config', {
  key: 'auth-config',
});

const username = ref('');
const password = ref('');
const errorMessage = ref('');
const submitting = ref(false);

async function signIn() {
  submitting.value = true;
  errorMessage.value = '';

  try {
    await $fetch('/api/auth/sign-in/username', {
      method: 'POST',
      body: {
        username: username.value,
        password: password.value,
      },
    });
    await refreshNuxtData('auth-session');
    await navigateTo(localePath('/'));
  } catch (error) {
    errorMessage.value = getAuthErrorMessage(error, t('auth.unexpectedError'));
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main id="main-content" class="grid min-h-screen place-items-center p-4">
    <section class="card card-border w-full max-w-md bg-base-200">
      <div class="card-body">
        <h1 class="card-title">
          {{ t('auth.signIn') }}
        </h1>

        <div v-if="!authConfig?.enabled || !authConfig.usernamePasswordEnabled" role="alert" class="alert alert-info">
          {{ t('auth.unavailable') }}
        </div>

        <form v-else class="space-y-4" @submit.prevent="signIn">
          <fieldset class="fieldset">
            <label for="username" class="fieldset-legend">{{ t('auth.username') }}</label>
            <input
              id="username"
              v-model="username"
              class="input w-full"
              name="username"
              type="text"
              autocomplete="username"
              required
            >
          </fieldset>

          <fieldset class="fieldset">
            <label for="password" class="fieldset-legend">{{ t('auth.password') }}</label>
            <input
              id="password"
              v-model="password"
              class="input w-full"
              name="password"
              type="password"
              autocomplete="current-password"
              required
            >
          </fieldset>

          <div v-if="errorMessage" role="alert" class="alert alert-error">
            {{ errorMessage }}
          </div>

          <button class="btn btn-block" type="submit" :disabled="submitting">
            {{ submitting ? t('auth.signingIn') : t('auth.signIn') }}
          </button>
        </form>

        <p v-if="authConfig?.registrationAvailable" class="text-sm">
          {{ t('auth.noAccount') }}
          <NuxtLink :to="localePath('/register')" class="link">
            {{ t('auth.createAccount') }}
          </NuxtLink>
        </p>
        <NuxtLink :to="localePath('/')" class="link">
          {{ t('app.back') }}
        </NuxtLink>
      </div>
    </section>
  </main>
</template>
