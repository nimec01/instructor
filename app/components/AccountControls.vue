<script setup lang="ts">
import type { UserDeletionImpact } from '~/lib/user-deletion';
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

const {
  data: linkedAccounts,
  error: linkedAccountsError,
  refresh: refreshLinkedAccounts,
} = await useFetch<Array<{ providerId: string }>>('/api/auth/list-accounts', {
  key: 'auth-linked-accounts',
  immediate: false,
});

const signOutError = ref('');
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
    await refreshNuxtData('auth-session');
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
      <button v-if="session?.user" type="button" class="btn btn-ghost btn-sm" @click="signOut">
        {{ t('auth.signOut') }}
      </button>
      <button
        v-if="session?.user"
        type="button"
        class="btn btn-error btn-sm"
        :disabled="isDeletionLoading"
        @click="prepareAccountDeletion"
      >
        {{ t('accountDeletion.deleteAccount') }}
      </button>
    </div>
    <span v-if="signOutError" role="alert" class="text-sm text-error">
      {{ signOutError }}
    </span>
    <span v-if="linkError" role="alert" class="text-sm text-error">
      {{ linkError }}
    </span>
    <span v-if="linkedAccountsError" role="alert" class="text-sm text-error">
      {{ getAuthErrorMessage(linkedAccountsError, t('auth.unexpectedError')) }}
    </span>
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
  </div>
</template>
