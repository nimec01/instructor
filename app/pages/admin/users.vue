<script setup lang="ts">
import type { UserDeletionImpact } from '~/lib/user-deletion';
import { getAuthErrorMessage } from '~/lib/auth';
import { useAuthSession } from '~/lib/auth-client';

interface AdminUser {
  id: string;
  username: string;
  name: string;
  email: string;
  role: string;
  suspended: boolean;
}

const { t } = useI18n();
const localePath = useLocalePath();
const errorMessage = ref('');
const savingUserId = ref('');
const deletionImpact = ref<UserDeletionImpact | null>(null);

const { data: users, error, refresh } = await useFetch<AdminUser[]>('/api/admin/users', {
  default: () => [],
});
const { data: session, refresh: refreshSession } = await useAuthSession();

useHead({
  title: t('adminUsers.title'),
});

async function setSuspended(user: AdminUser, suspended: boolean) {
  errorMessage.value = '';
  savingUserId.value = user.id;
  try {
    await $fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
      method: 'PATCH',
      body: { suspended },
    });
    await refresh();
  } catch (error) {
    errorMessage.value = getAuthErrorMessage(error, t('adminUsers.saveError'));
  } finally {
    savingUserId.value = '';
  }
}

async function prepareDeletion(user: AdminUser) {
  errorMessage.value = '';
  savingUserId.value = user.id;
  try {
    deletionImpact.value = await $fetch<UserDeletionImpact>(
      `/api/admin/users/${encodeURIComponent(user.id)}/deletion-impact`,
    );
  } catch (error) {
    errorMessage.value = getAuthErrorMessage(error, t('adminUsers.loadError'));
  } finally {
    savingUserId.value = '';
  }
}

async function cancelDeletion() {
  deletionImpact.value = null;
}

async function deleteUser() {
  if (!deletionImpact.value)
    return;

  const userId = deletionImpact.value.user.id;
  const deletingSelf = userId === session.value?.user.id;
  errorMessage.value = '';
  savingUserId.value = userId;
  try {
    await $fetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
    deletionImpact.value = null;
    if (deletingSelf) {
      await refreshSession();
      await navigateTo(localePath('/login'));
    } else {
      await refresh();
    }
  } catch (error) {
    errorMessage.value = getAuthErrorMessage(error, t('adminUsers.deleteError'));
  } finally {
    savingUserId.value = '';
  }
}
</script>

<template>
  <main id="main-content" class="mx-auto max-w-5xl space-y-6 p-6">
    <NuxtLink :to="localePath('/admin')" class="btn btn-ghost btn-sm">
      {{ t('adminSettings.title') }}
    </NuxtLink>
    <h1 class="text-2xl font-bold">
      {{ t('adminUsers.title') }}
    </h1>
    <div v-if="error" role="alert" class="alert alert-error">
      {{ t('adminUsers.loadError') }}
    </div>
    <div v-if="errorMessage" role="alert" class="alert alert-error">
      {{ errorMessage }}
    </div>
    <div class="overflow-x-auto">
      <table class="table">
        <thead>
          <tr>
            <th>{{ t('adminUsers.user') }}</th>
            <th>{{ t('auth.email') }}</th>
            <th>{{ t('adminUsers.role') }}</th>
            <th>{{ t('adminUsers.status') }}</th>
            <th><span class="sr-only">{{ t('adminUsers.actions') }}</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="user in users" :key="user.id">
            <th>
              <span class="block">{{ user.name }}</span>
              <span class="text-sm font-normal text-base-content/70">@{{ user.username }}</span>
            </th>
            <td>{{ user.email }}</td>
            <td>{{ user.role }}</td>
            <td>{{ user.suspended ? t('adminUsers.suspended') : t('adminUsers.active') }}</td>
            <td>
              <button
                v-if="user.id !== session?.user.id"
                class="btn btn-sm"
                :disabled="savingUserId === user.id"
                @click="setSuspended(user, !user.suspended)"
              >
                {{ user.suspended ? t('adminUsers.reactivate') : t('adminUsers.suspend') }}
              </button>
              <button
                class="btn btn-error btn-sm"
                :disabled="Boolean(savingUserId)"
                @click="prepareDeletion(user)"
              >
                {{ t('adminUsers.deleteAccount') }}
              </button>
            </td>
          </tr>
        </tbody>
      </table>
      <p v-if="!error && users.length === 0" class="py-4 text-base-content/70">
        {{ t('adminUsers.empty') }}
      </p>
    </div>
    <UserDeletionImpactWarning
      v-if="deletionImpact"
      :impact="deletionImpact"
      :title="t('adminUsers.deleteWarningTitle', { name: deletionImpact.user.name })"
      :warning="t('adminUsers.deleteWarning')"
      :confirm-label="t('adminUsers.confirmDelete')"
      :is-disabled="Boolean(savingUserId)"
      @cancel="cancelDeletion"
      @confirm="deleteUser"
    />
  </main>
</template>
