<script setup lang="ts">
import { getAuthErrorMessage } from '~/lib/auth';
import { useAuthSession } from '~/lib/auth-client';

const { t } = useI18n();
const localePath = useLocalePath();

useHead({
  title: t('auth.createAccount'),
});

const { data: authConfig } = await useFetch('/api/auth/config', {
  key: 'auth-config',
});
const { refresh: refreshSession } = await useAuthSession(authConfig.value?.enabled ?? false);

const username = ref('');
const email = ref('');
const displayName = ref('');
const password = ref('');
const passwordConfirmation = ref('');
const bootstrapToken = ref('');
const errorMessage = ref('');
const successMessage = ref('');
const submitting = ref(false);

async function register() {
  errorMessage.value = '';
  successMessage.value = '';

  if (password.value !== passwordConfirmation.value) {
    errorMessage.value = t('auth.passwordsDoNotMatch');
    return;
  }

  submitting.value = true;

  try {
    await $fetch('/api/auth/sign-up/email', {
      method: 'POST',
      body: {
        username: username.value,
        email: email.value,
        name: displayName.value,
        password: password.value,
        callbackURL: `${window.location.origin}${localePath({
          path: '/verify-email',
          query: { verified: '1' },
        })}`,
        ...(authConfig.value?.bootstrapRequired && { bootstrapToken: bootstrapToken.value }),
      },
    });

    if (authConfig.value?.emailVerificationRequired) {
      successMessage.value = t('auth.verificationSent');
    } else {
      await refreshSession();
      await navigateTo(localePath('/instructions'));
    }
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
          {{ t('auth.createAccount') }}
        </h1>

        <div v-if="!authConfig?.enabled || !authConfig.usernamePasswordEnabled" role="alert" class="alert alert-info">
          {{ t('auth.unavailable') }}
        </div>
        <div v-else-if="!authConfig.registrationAvailable" role="alert" class="alert alert-info">
          {{ t('auth.registrationUnavailable') }}
        </div>

        <form v-else class="space-y-4" @submit.prevent="register">
          <fieldset class="fieldset">
            <label for="display-name" class="fieldset-legend">{{ t('auth.displayName') }}</label>
            <input
              id="display-name"
              v-model="displayName"
              class="input w-full"
              name="name"
              type="text"
              autocomplete="name"
              required
            >
          </fieldset>

          <fieldset class="fieldset">
            <label for="register-username" class="fieldset-legend">{{ t('auth.username') }}</label>
            <input
              id="register-username"
              v-model="username"
              class="input w-full"
              name="username"
              type="text"
              autocomplete="username"
              minlength="3"
              maxlength="30"
              required
            >
          </fieldset>

          <fieldset class="fieldset">
            <label for="email" class="fieldset-legend">{{ t('auth.email') }}</label>
            <input
              id="email"
              v-model="email"
              class="input w-full"
              name="email"
              type="email"
              autocomplete="email"
              required
            >
          </fieldset>

          <fieldset class="fieldset">
            <label for="register-password" class="fieldset-legend">{{ t('auth.password') }}</label>
            <input
              id="register-password"
              v-model="password"
              class="input w-full"
              name="password"
              type="password"
              autocomplete="new-password"
              minlength="8"
              maxlength="128"
              required
            >
          </fieldset>

          <fieldset class="fieldset">
            <label for="register-password-confirmation" class="fieldset-legend">{{ t('auth.repeatPassword') }}</label>
            <input
              id="register-password-confirmation"
              v-model="passwordConfirmation"
              class="input w-full"
              name="password-confirmation"
              type="password"
              autocomplete="new-password"
              minlength="8"
              maxlength="128"
              required
            >
          </fieldset>

          <fieldset v-if="authConfig.bootstrapRequired" class="fieldset">
            <label for="bootstrap-token" class="fieldset-legend">{{ t('auth.bootstrapToken') }}</label>
            <input
              id="bootstrap-token"
              v-model="bootstrapToken"
              class="input w-full"
              name="bootstrap-token"
              type="password"
              autocomplete="off"
              required
            >
            <p class="label">
              {{ t('auth.bootstrapDescription') }}
            </p>
          </fieldset>

          <div v-if="errorMessage" role="alert" class="alert alert-error">
            {{ errorMessage }}
          </div>
          <div v-if="successMessage" role="status" class="alert alert-success">
            {{ successMessage }}
          </div>

          <button class="btn btn-block" type="submit" :disabled="submitting">
            {{ submitting ? t('auth.creatingAccount') : t('auth.createAccount') }}
          </button>
        </form>

        <p class="text-sm">
          {{ t('auth.haveAccount') }}
          <NuxtLink :to="localePath('/login')" class="link">
            {{ t('auth.signIn') }}
          </NuxtLink>
        </p>
        <NuxtLink :to="localePath('/instructions')" class="link">
          {{ t('app.back') }}
        </NuxtLink>
      </div>
    </section>
  </main>
</template>
