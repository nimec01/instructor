<script setup lang="ts">
import { getOidcVerificationMessage, getSignInErrorMessage } from '~/lib/auth';
import { useAuthSession } from '~/lib/auth-client';
import { getSafeAuthenticationRedirectPath } from '~/lib/authentication-routes';

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const postSignInPath = computed(() => getSafeAuthenticationRedirectPath(route.query.redirectTo) ?? localePath('/instructions'));

useHead({
  title: t('auth.signIn'),
});

const { data: authConfig, error: authConfigError } = await useFetch('/api/auth/config', {
  key: 'auth-config',
});
const { refresh: refreshSession } = await useAuthSession(authConfig.value?.enabled ?? false);

const username = ref('');
const password = ref('');
const errorMessage = ref('');
const submitting = ref(false);
const oidcErrorMessage = ref('');
const oidcSubmittingProvider = ref('');
const selectedProviderId = ref(authConfig.value?.oidcProviders?.[0]?.providerId ?? '');
const oidcRegistrationMode = ref(Boolean(
  authConfig.value?.bootstrapRequired
  || (route.query.createAccount === '1' && authConfig.value?.registrationAvailable),
));
const oidcUsername = ref('');
const oidcDisplayName = ref('');
const bootstrapToken = ref('');
watch(() => route.query.createAccount, (createAccount) => {
  if (createAccount === '1' && authConfig.value?.registrationAvailable)
    oidcRegistrationMode.value = true;
});
const oidcVerificationMessage = computed(() => getOidcVerificationMessage(
  route.query.verification,
  key => t(key),
));
if (typeof route.query.error === 'string' && !oidcVerificationMessage.value)
  oidcErrorMessage.value = t('auth.signInFailed');

async function signIn() {
  submitting.value = true;
  errorMessage.value = '';

  try {
    await $fetch('/api/auth/sign-in/username', {
      method: 'POST',
      body: {
        username: username.value,
        password: password.value,
        callbackURL: `${window.location.origin}${localePath({
          path: '/verify-email',
          query: { verified: '1' },
        })}`,
      },
    });
    await refreshSession();
    await navigateTo(postSignInPath.value);
  } catch (error) {
    errorMessage.value = getSignInErrorMessage(error, key => t(key));
  } finally {
    submitting.value = false;
  }
}

async function signInWithOidc() {
  const providerId = selectedProviderId.value;
  if (!providerId)
    return;

  oidcSubmittingProvider.value = providerId;
  oidcErrorMessage.value = '';

  try {
    const response = await $fetch<{ url?: string }>('/api/auth/sign-in/social', {
      method: 'POST',
      body: {
        provider: providerId,
        callbackURL: `${window.location.origin}${postSignInPath.value}`,
        errorCallbackURL: `${window.location.origin}${localePath('/login')}`,
        ...(oidcRegistrationMode.value && {
          requestSignUp: true,
          username: oidcUsername.value,
          displayName: oidcDisplayName.value,
          ...(authConfig.value?.bootstrapRequired && { bootstrapToken: bootstrapToken.value }),
        }),
      },
    });

    if (!response.url)
      throw new Error(t('auth.unexpectedError'));

    window.location.assign(response.url);
  } catch (error) {
    oidcErrorMessage.value = getSignInErrorMessage(error, key => t(key));
    oidcSubmittingProvider.value = '';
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

        <div v-if="authConfigError" role="alert" class="alert alert-info">
          {{ t('auth.signInUnavailable') }}
        </div>
        <div
          v-else-if="!authConfig?.enabled || (!authConfig.usernamePasswordEnabled && !authConfig.oidcProviders?.length)"
          role="alert"
          class="alert alert-info"
        >
          {{ t('auth.unavailable') }}
        </div>

        <form v-if="authConfig?.enabled && authConfig.usernamePasswordEnabled" class="space-y-4" @submit.prevent="signIn">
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

        <div v-if="authConfig?.enabled && authConfig.oidcProviders?.length" class="space-y-4">
          <div v-if="authConfig.usernamePasswordEnabled" class="divider">
            {{ t('auth.or') }}
          </div>
          <h2 class="text-sm font-semibold">
            {{ t('auth.oidcSignIn') }}
          </h2>

          <form class="space-y-4" @submit.prevent="signInWithOidc">
            <div v-if="authConfig.registrationAvailable" class="space-y-3">
              <p v-if="authConfig.bootstrapRequired" class="text-sm text-base-content/70">
                {{ t('auth.oidcFirstAccount') }}
              </p>
              <label v-else class="label cursor-pointer justify-start gap-2">
                <input
                  v-model="oidcRegistrationMode"
                  class="checkbox"
                  type="checkbox"
                  name="oidc-registration"
                >
                <span>{{ t('auth.oidcCreateAccount') }}</span>
              </label>

              <div v-if="oidcRegistrationMode" class="space-y-3">
                <fieldset class="fieldset">
                  <label for="oidc-display-name" class="fieldset-legend">{{ t('auth.displayName') }}</label>
                  <input
                    id="oidc-display-name"
                    v-model="oidcDisplayName"
                    class="input w-full"
                    name="display-name"
                    type="text"
                    autocomplete="name"
                    maxlength="100"
                    required
                  >
                </fieldset>
                <fieldset class="fieldset">
                  <label for="oidc-username" class="fieldset-legend">{{ t('auth.username') }}</label>
                  <input
                    id="oidc-username"
                    v-model="oidcUsername"
                    class="input w-full"
                    name="username"
                    type="text"
                    autocomplete="username"
                    minlength="3"
                    maxlength="30"
                    pattern="[A-Za-z0-9_]+"
                    required
                  >
                </fieldset>
                <fieldset v-if="authConfig.bootstrapRequired" class="fieldset">
                  <label for="oidc-bootstrap-token" class="fieldset-legend">{{ t('auth.bootstrapToken') }}</label>
                  <input
                    id="oidc-bootstrap-token"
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
              </div>
            </div>

            <div class="space-y-2">
              <button
                v-for="provider in authConfig.oidcProviders"
                :key="provider.providerId"
                class="btn btn-block"
                type="submit"
                :disabled="Boolean(oidcSubmittingProvider)"
                @click="selectedProviderId = provider.providerId"
              >
                {{ oidcSubmittingProvider === provider.providerId ? t('auth.redirectingToProvider') : t('auth.continueWithProvider', { provider: provider.name }) }}
              </button>
            </div>
          </form>
          <div v-if="oidcVerificationMessage" role="alert" class="alert alert-info">
            {{ oidcVerificationMessage }}
          </div>
          <div v-else-if="oidcErrorMessage" role="alert" class="alert alert-error">
            {{ oidcErrorMessage }}
          </div>
        </div>

        <p v-if="authConfig?.registrationAvailable && authConfig.usernamePasswordEnabled" class="text-sm">
          {{ t('auth.noAccount') }}
          <NuxtLink :to="localePath('/register')" class="link">
            {{ t('auth.createAccount') }}
          </NuxtLink>
        </p>
        <NuxtLink :to="localePath('/instructions')" class="link">
          {{ t('app.back') }}
        </NuxtLink>
      </div>
    </section>
  </main>
</template>
