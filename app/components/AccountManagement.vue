<script setup lang="ts">
import type { UserDeletionImpact } from '~/lib/user-deletion';
import { getAuthErrorMessage } from '~/lib/auth';
import { authClient, useAuthSession } from '~/lib/auth-client';

const { t } = useI18n();
const route = useRoute();
const localePath = useLocalePath();

const { data: authConfig } = await useFetch('/api/auth/config', {
  key: 'auth-config',
});

const { data: session, refresh: refreshSession } = await useAuthSession(authConfig.value?.enabled ?? false);

const {
  data: linkedAccounts,
  error: linkedAccountsError,
  refresh: refreshLinkedAccounts,
} = await useAsyncData('auth-linked-accounts', async () => {
  const { data, error } = await authClient.listAccounts();
  if (error)
    throw error;
  return data;
}, {
  immediate: false,
});

const linkError = ref('');
const linkingProvider = ref('');
const deletionError = ref('');
const isDeletionLoading = ref(false);
const deletionImpact = ref<UserDeletionImpact | null>(null);
if (typeof route.query.error === 'string' && route.query.linkError === '1')
  linkError.value = t('auth.providerLinkError');

const linkableProviders = computed(() => {
  if (!session.value?.user || !linkedAccounts.value || linkedAccountsError.value)
    return [];

  const linkedProviderIds = new Set(linkedAccounts.value.map(account => account.providerId));
  return (authConfig.value?.oidcProviders ?? [])
    .filter(provider => !linkedProviderIds.has(provider.providerId));
});

watch(() => session.value?.user, async (user) => {
  if (!user) {
    linkedAccounts.value = undefined;
    return;
  }

  await refreshLinkedAccounts();
});

onMounted(() => {
  if (session.value?.user)
    void refreshLinkedAccounts();
});

async function prepareAccountDeletion() {
  deletionError.value = '';
  isDeletionLoading.value = true;
  try {
    deletionImpact.value = await $fetch<UserDeletionImpact>('/api/account/deletion-impact');
  } catch (error) {
    deletionError.value = getAuthErrorMessage(error, t('accountDeletion.loadError'));
  } finally {
    isDeletionLoading.value = false;
  }
}

function cancelAccountDeletion() {
  deletionImpact.value = null;
}

async function deleteAccount() {
  if (!deletionImpact.value)
    return;

  deletionError.value = '';
  isDeletionLoading.value = true;
  try {
    await $fetch('/api/account', { method: 'DELETE' });
    deletionImpact.value = null;
    await refreshSession();
    await navigateTo(localePath('/login'));
  } catch (error) {
    deletionError.value = getAuthErrorMessage(error, t('accountDeletion.deleteError'));
  } finally {
    isDeletionLoading.value = false;
  }
}

async function linkProvider(providerId: string) {
  linkingProvider.value = providerId;
  linkError.value = '';
  const errorCallbackURL = new URL(window.location.href);
  errorCallbackURL.searchParams.set('linkError', '1');

  try {
    const response = await $fetch<{ url?: string }>('/api/auth/link-social', {
      method: 'POST',
      body: {
        provider: providerId,
        callbackURL: window.location.href,
        errorCallbackURL: errorCallbackURL.toString(),
      },
    });

    if (!response.url)
      throw new Error(t('auth.unexpectedError'));

    window.location.assign(response.url);
  } catch (error) {
    linkError.value = getAuthErrorMessage(error, t('auth.unexpectedError'));
    linkingProvider.value = '';
  }
}
</script>

<template>
  <section v-if="authConfig?.enabled && session?.user" class="space-y-4">
    <div>
      <h2 class="text-lg font-semibold">
        {{ t('accountSettings.linkedProviders') }}
      </h2>
      <div class="flex flex-col gap-2 pt-2 sm:flex-row sm:flex-wrap">
        <button
          v-for="provider in linkableProviders"
          :key="provider.providerId"
          type="button"
          class="btn btn-ghost btn-sm"
          :disabled="Boolean(linkingProvider)"
          @click="linkProvider(provider.providerId)"
        >
          {{ linkingProvider === provider.providerId ? t('auth.linkingProvider') : t('auth.linkProvider', { provider: provider.name }) }}
        </button>
        <p v-if="linkableProviders.length === 0 && !linkedAccountsError" class="text-sm text-base-content/70">
          {{ t('accountSettings.allProvidersLinked') }}
        </p>
      </div>
    </div>
    <span v-if="linkError" role="alert" class="text-sm text-error">
      {{ linkError }}
    </span>
    <span v-if="linkedAccountsError" role="alert" class="text-sm text-error">
      {{ getAuthErrorMessage(linkedAccountsError, t('auth.unexpectedError')) }}
    </span>
    <section class="space-y-2">
      <h2 class="text-lg font-semibold">
        {{ t('accountSettings.dangerZone') }}
      </h2>
      <button
        type="button"
        class="btn btn-error btn-sm"
        :disabled="isDeletionLoading"
        @click="prepareAccountDeletion"
      >
        {{ t('accountDeletion.deleteAccount') }}
      </button>
    </section>
    <div v-if="deletionError" role="alert" class="alert alert-error">
      {{ deletionError }}
    </div>
    <UserDeletionImpactWarning
      v-if="deletionImpact"
      :impact="deletionImpact"
      :title="t('accountDeletion.warningTitle')"
      :warning="t('accountDeletion.warning')"
      :confirm-label="t('accountDeletion.confirmDelete')"
      :is-disabled="isDeletionLoading"
      @cancel="cancelAccountDeletion"
      @confirm="deleteAccount"
    />
  </section>
</template>
