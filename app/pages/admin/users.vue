<script setup lang="ts">
import { getAuthErrorMessage } from '~/lib/auth';

interface AdminUser {
  id: string;
  username: string;
  name: string;
  email: string;
  role: string;
  suspended: boolean;
}

interface UserDeletionImpact {
  user: {
    id: string;
    username: string;
    name: string;
  };
  instructions: Array<{
    id: string;
    name: string;
    audiences: Array<'registered-users' | 'public'>;
    groups: Array<{ id: string; name: string }>;
  }>;
  ownedGroups: Array<{
    id: string;
    name: string;
    members: Array<{ username: string; name: string }>;
    grantedInstructions: Array<{ id: string; name: string }>;
  }>;
  memberships: Array<{
    id: string;
    name: string;
    grantedInstructions: Array<{ id: string; name: string }>;
  }>;
}

const { t } = useI18n();
const localePath = useLocalePath();
const errorMessage = ref('');
const savingUserId = ref('');
const deletionImpact = ref<UserDeletionImpact | null>(null);

const { data: users, error, refresh } = await useFetch<AdminUser[]>('/api/admin/users', {
  default: () => [],
});
const { data: session } = await useFetch<{ user: { id: string } } | null>('/api/auth/get-session');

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
      await refreshNuxtData('auth-session');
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
    <NuxtLink :to="localePath('/')" class="btn btn-ghost btn-sm">
      {{ t('app.backToInstructions') }}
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
    <section v-if="deletionImpact" role="alert" class="alert alert-warning alert-vertical">
      <div class="w-full space-y-3">
        <h2 class="font-bold">
          {{ t('adminUsers.deleteWarningTitle', { name: deletionImpact.user.name }) }}
        </h2>
        <p>{{ t('adminUsers.deleteWarning') }}</p>
        <div>
          <h3 class="font-semibold">
            {{ t('adminUsers.ownedInstructions') }}
          </h3>
          <ul class="list-inside list-disc">
            <li v-for="instruction in deletionImpact.instructions" :key="instruction.id">
              {{ instruction.name }}
              <span v-if="instruction.audiences.length || instruction.groups.length" class="block">
                {{ t('adminUsers.instructionAccessLoss') }}
                <span v-if="instruction.audiences.includes('public')">{{ t('adminUsers.publicAudience') }}</span>
                <span v-if="instruction.audiences.includes('registered-users')">{{ t('adminUsers.registeredAudience') }}</span>
                <span v-if="instruction.groups.length">{{ instruction.groups.map(group => group.name).join(', ') }}</span>
              </span>
            </li>
            <li v-if="deletionImpact.instructions.length === 0" class="list-none">
              {{ t('adminUsers.none') }}
            </li>
          </ul>
        </div>
        <div>
          <h3 class="font-semibold">
            {{ t('adminUsers.ownedGroups') }}
          </h3>
          <ul class="list-inside list-disc">
            <li v-for="group in deletionImpact.ownedGroups" :key="group.id">
              <strong>{{ group.name }}</strong>
              <span v-if="group.members.length">
                {{ t('adminUsers.membersRemoved') }}:
                {{ group.members.map(member => `${member.name} (@${member.username})`).join(', ') }}
              </span>
              <span v-else>{{ t('adminUsers.noMembers') }}</span>
              <span v-if="group.grantedInstructions.length" class="block">
                {{ t('adminUsers.groupAccessLoss') }}
                {{ group.grantedInstructions.map(instruction => instruction.name).join(', ') }}
              </span>
            </li>
            <li v-if="deletionImpact.ownedGroups.length === 0" class="list-none">
              {{ t('adminUsers.none') }}
            </li>
          </ul>
        </div>
        <div v-if="deletionImpact.memberships.length">
          <h3 class="font-semibold">
            {{ t('adminUsers.groupsLeaving') }}
          </h3>
          <ul class="list-inside list-disc">
            <li v-for="group in deletionImpact.memberships" :key="group.id">
              {{ group.name }}
              <span v-if="group.grantedInstructions.length">
                — {{ t('adminUsers.accessLoss') }}:
                {{ group.grantedInstructions.map(instruction => instruction.name).join(', ') }}
              </span>
            </li>
          </ul>
        </div>
      </div>
      <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button class="btn btn-sm" :disabled="Boolean(savingUserId)" @click="cancelDeletion">
          {{ t('app.cancel') }}
        </button>
        <button class="btn btn-error btn-sm" :disabled="Boolean(savingUserId)" @click="deleteUser">
          {{ t('adminUsers.confirmDelete') }}
        </button>
      </div>
    </section>
  </main>
</template>
