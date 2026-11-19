<script setup lang="ts">
import type { SharingGroupDetails, SharingGroupMember, SharingGroupRole } from '~/lib/sharing-groups';
import { getSharingGroupErrorMessage } from '~/lib/sharing-groups';

definePageMeta({
  layout: 'app-shell',
  layoutProps: { title: 'sharingGroups.title' },
});

interface GroupDeletionImpact {
  group: { id: string; name: string };
  members: Array<{ username: string; name: string }>;
  instructions: Array<{ id: string; name: string }>;
}

const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();
const groupId = computed(() => encodeURIComponent(String(route.params.id)));

const { data: group, status, error, refresh } = await useFetch<SharingGroupDetails>(
  () => `/api/groups/${groupId.value}`,
);

useHead({
  title: computed(() => group.value?.name ?? t('sharingGroups.title')),
});

const name = ref('');
const description = ref('');
const directoryVisible = ref(true);
const joinRequestsEnabled = ref(false);
const username = ref('');
const newOwnerId = ref('');
const errorMessage = ref('');
const saving = ref(false);
const confirmDelete = ref(false);
const deletionImpact = ref<GroupDeletionImpact | null>(null);

watch(group, (value) => {
  if (!value)
    return;
  name.value = value.name;
  description.value = value.description;
  directoryVisible.value = value.settings?.directoryVisible ?? true;
  joinRequestsEnabled.value = value.settings?.joinRequestsEnabled ?? false;
}, { immediate: true });

function roleLabel(role: SharingGroupRole): string {
  const labels: Record<SharingGroupRole, string> = {
    owner: t('sharingGroups.roleOwner'),
    manager: t('sharingGroups.roleManager'),
    member: t('sharingGroups.roleMember'),
  };
  return labels[role];
}

async function withSaving(action: () => Promise<void>) {
  saving.value = true;
  errorMessage.value = '';
  try {
    await action();
    await refresh();
  } catch (error) {
    errorMessage.value = getSharingGroupErrorMessage(error, t('sharingGroups.saveError'));
  } finally {
    saving.value = false;
  }
}

async function saveSettings() {
  await withSaving(async () => {
    await $fetch(`/api/groups/${groupId.value}`, {
      method: 'PUT',
      body: {
        name: name.value,
        description: description.value,
        directoryVisible: directoryVisible.value,
        joinRequestsEnabled: joinRequestsEnabled.value,
      },
    });
  });
}

async function addMember() {
  await withSaving(async () => {
    await $fetch(`/api/groups/${groupId.value}/members`, {
      method: 'POST',
      body: { username: username.value },
    });
    username.value = '';
  });
}

async function removeMember(member: SharingGroupMember) {
  await withSaving(async () => {
    await $fetch(`/api/groups/${groupId.value}/members/${encodeURIComponent(member.userId)}`, {
      method: 'DELETE',
    });
  });
}

async function changeRole(member: SharingGroupMember, role: 'manager' | 'member') {
  await withSaving(async () => {
    await $fetch(`/api/groups/${groupId.value}/members/${encodeURIComponent(member.userId)}`, {
      method: 'PUT',
      body: { role },
    });
  });
}

async function decideRequest(requestId: string, decision: 'approve' | 'reject') {
  await withSaving(async () => {
    await $fetch(`/api/groups/${groupId.value}/requests/${encodeURIComponent(requestId)}`, {
      method: 'PUT',
      body: { decision },
    });
  });
}

async function requestToJoin() {
  await withSaving(async () => {
    await $fetch(`/api/groups/${groupId.value}/requests`, {
      method: 'POST',
      body: {},
    });
  });
}

async function leaveGroup() {
  saving.value = true;
  errorMessage.value = '';
  try {
    await $fetch(`/api/groups/${groupId.value}/leave`, { method: 'DELETE' });
    await navigateTo(localePath('/groups'));
  } catch (error) {
    errorMessage.value = getSharingGroupErrorMessage(error, t('sharingGroups.saveError'));
  } finally {
    saving.value = false;
  }
}

async function transferOwnership() {
  if (!newOwnerId.value)
    return;
  await withSaving(async () => {
    await $fetch(`/api/groups/${groupId.value}/ownership`, {
      method: 'POST',
      body: { userId: newOwnerId.value },
    });
  });
}

async function prepareGroupDeletion() {
  errorMessage.value = '';
  try {
    const url: string = `/api/groups/${groupId.value}/deletion-impact`;
    deletionImpact.value = await $fetch<GroupDeletionImpact>(url);
    confirmDelete.value = true;
  } catch (error) {
    errorMessage.value = getSharingGroupErrorMessage(error, t('sharingGroups.saveError'));
  }
}

async function deleteGroup() {
  saving.value = true;
  errorMessage.value = '';
  try {
    await $fetch(`/api/groups/${groupId.value}`, { method: 'DELETE' });
    await navigateTo(localePath('/groups'));
  } catch (error) {
    errorMessage.value = getSharingGroupErrorMessage(error, t('sharingGroups.saveError'));
  } finally {
    saving.value = false;
  }
}
</script>

<template>
  <main id="main-content" class="mx-auto max-w-5xl space-y-6 p-6">
    <NuxtLink :to="localePath('/groups')" class="btn btn-ghost btn-sm">
      {{ t('sharingGroups.backToDirectory') }}
    </NuxtLink>

    <div v-if="status === 'pending'" class="flex justify-center py-8 sm:flex-row">
      <span class="loading loading-spinner loading-lg" />
    </div>
    <div v-else-if="error" role="alert" class="alert alert-error">
      {{ t('sharingGroups.loadError') }}
    </div>
    <template v-else-if="group">
      <header class="space-y-2">
        <h2 class="text-2xl font-bold">
          {{ group.name }}
        </h2>
        <p class="text-base-content/70">
          {{ group.description }}
        </p>
        <span v-if="group.memberRole" class="badge badge-outline">
          {{ roleLabel(group.memberRole) }}
        </span>
      </header>

      <div v-if="errorMessage" role="alert" class="alert alert-error">
        {{ errorMessage }}
      </div>

      <section v-if="!group.isMember" class="card card-border bg-base-200">
        <div class="card-body">
          <button
            v-if="group.canRequestJoin && group.requestStatus !== 'pending'"
            class="btn"
            :disabled="saving"
            @click="requestToJoin"
          >
            {{ t('sharingGroups.requestJoin') }}
          </button>
          <p v-else-if="group.requestStatus === 'pending'">
            {{ t('sharingGroups.requestPending') }}
          </p>
          <p v-else>
            {{ t('sharingGroups.notAcceptingRequests') }}
          </p>
        </div>
      </section>

      <template v-else>
        <section v-if="group.members" class="card card-border bg-base-200">
          <div class="card-body">
            <h2 class="card-title">
              {{ t('sharingGroups.members') }}
            </h2>
            <ul class="space-y-3">
              <li v-for="member in group.members" :key="member.userId" class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <span class="font-medium">{{ member.name }}</span>
                  <span class="text-sm text-base-content/70"> · @{{ member.username }}</span>
                  <span class="badge badge-sm ml-2">{{ roleLabel(member.role) }}</span>
                </div>
                <div v-if="group.isOwner && member.role !== 'owner'" class="flex flex-col gap-2 sm:flex-row">
                  <button
                    v-if="member.role === 'member'"
                    class="btn btn-sm"
                    :disabled="saving"
                    @click="changeRole(member, 'manager')"
                  >
                    {{ t('sharingGroups.appointManager') }}
                  </button>
                  <button
                    v-else
                    class="btn btn-sm"
                    :disabled="saving"
                    @click="changeRole(member, 'member')"
                  >
                    {{ t('sharingGroups.removeManager') }}
                  </button>
                  <button class="btn btn-sm" :disabled="saving" @click="removeMember(member)">
                    {{ t('sharingGroups.removeMember') }}
                  </button>
                </div>
                <button
                  v-else-if="group.memberRole === 'manager' && member.role === 'member'"
                  class="btn btn-sm"
                  :disabled="saving"
                  @click="removeMember(member)"
                >
                  {{ t('sharingGroups.removeMember') }}
                </button>
              </li>
            </ul>

            <form v-if="group.memberRole === 'owner' || group.memberRole === 'manager'" class="flex flex-col gap-3 border-t border-base-300 pt-4 sm:flex-row sm:items-end" @submit.prevent="addMember">
              <fieldset class="fieldset min-w-56 flex-1 py-0">
                <label for="member-username" class="fieldset-legend">{{ t('sharingGroups.username') }}</label>
                <input id="member-username" v-model="username" name="username" type="text" autocomplete="off" class="input w-full" required>
              </fieldset>
              <button type="submit" class="btn" :disabled="saving">
                {{ t('sharingGroups.addMember') }}
              </button>
            </form>
          </div>
        </section>

        <section v-if="group.joinRequests?.length" class="card card-border bg-base-200">
          <div class="card-body">
            <h2 class="card-title">
              {{ t('sharingGroups.pendingRequests') }}
            </h2>
            <ul class="space-y-3">
              <li v-for="request in group.joinRequests" :key="request.id" class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <span>{{ request.name }} · @{{ request.username }}</span>
                <div class="flex flex-col gap-2 sm:flex-row">
                  <button class="btn btn-sm" :disabled="saving" @click="decideRequest(request.id, 'approve')">
                    {{ t('sharingGroups.approve') }}
                  </button>
                  <button class="btn btn-sm" :disabled="saving" @click="decideRequest(request.id, 'reject')">
                    {{ t('sharingGroups.reject') }}
                  </button>
                </div>
              </li>
            </ul>
          </div>
        </section>

        <section v-if="group.memberRole === 'owner' || group.memberRole === 'manager'" class="card card-border bg-base-200">
          <div class="card-body">
            <h2 class="card-title">
              {{ t('sharingGroups.settings') }}
            </h2>
            <form class="space-y-4" @submit.prevent="saveSettings">
              <fieldset class="fieldset">
                <label for="settings-name" class="fieldset-legend">{{ t('sharingGroups.groupName') }}</label>
                <input id="settings-name" v-model="name" name="name" autocomplete="off" class="input w-full" maxlength="100" required>
              </fieldset>
              <fieldset class="fieldset">
                <label for="settings-description" class="fieldset-legend">{{ t('sharingGroups.description') }}</label>
                <textarea id="settings-description" v-model="description" name="description" autocomplete="off" class="textarea w-full" maxlength="500" rows="3" />
              </fieldset>
              <label class="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input v-model="directoryVisible" name="directoryVisible" type="checkbox" class="checkbox">
                <span>{{ t('sharingGroups.directoryVisible') }}</span>
              </label>
              <label class="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input v-model="joinRequestsEnabled" name="joinRequestsEnabled" type="checkbox" class="checkbox">
                <span>{{ t('sharingGroups.joinRequestsEnabled') }}</span>
              </label>
              <button type="submit" class="btn" :disabled="saving">
                {{ t('sharingGroups.saveSettings') }}
              </button>
            </form>
          </div>
        </section>

        <section v-if="group.memberRole !== 'owner'" class="card card-border bg-base-200">
          <div class="card-body">
            <button class="btn" :disabled="saving" @click="leaveGroup">
              {{ t('sharingGroups.leaveGroup') }}
            </button>
          </div>
        </section>

        <section v-if="group.isOwner" class="card card-border bg-base-200">
          <div class="card-body">
            <h2 class="card-title">
              {{ t('sharingGroups.transferOwnership') }}
            </h2>
            <form class="flex flex-col gap-3 sm:flex-row sm:items-end" @submit.prevent="transferOwnership">
              <fieldset class="fieldset min-w-56 py-0 flex-1">
                <label for="new-owner" class="fieldset-legend">{{ t('sharingGroups.transferTo') }}</label>
                <select id="new-owner" v-model="newOwnerId" name="ownerUserId" autocomplete="off" class="select w-full" required>
                  <option value="" disabled>
                    {{ t('sharingGroups.transferTo') }}
                  </option>
                  <option v-for="member in group.members?.filter(item => item.role !== 'owner')" :key="member.userId" :value="member.userId">
                    {{ member.name }} (@{{ member.username }})
                  </option>
                </select>
              </fieldset>
              <button type="submit" class="btn" :disabled="saving || !newOwnerId">
                {{ t('sharingGroups.transferOwnership') }}
              </button>
            </form>
            <button class="btn btn-error mt-4" :disabled="saving" @click="prepareGroupDeletion">
              {{ t('sharingGroups.deleteGroup') }}
            </button>
            <p class="mt-3 text-sm text-base-content/70">
              {{ t('sharingGroups.ownerMustTransferToLeave') }}
            </p>
            <div v-if="confirmDelete && deletionImpact" role="alert" class="alert alert-warning alert-vertical mt-3">
              <div class="w-full space-y-3">
                <h3 class="font-semibold">
                  {{ t('sharingGroups.deleteConfirmation') }}
                </h3>
                <p>{{ t('sharingGroups.deleteWarning') }}</p>
                <p>
                  {{ t('sharingGroups.members') }}:
                  <span v-if="deletionImpact.members.length">
                    {{ deletionImpact.members.map(member => `${member.name} (@${member.username})`).join(', ') }}
                  </span>
                  <span v-else>{{ t('adminUsers.none') }}</span>
                </p>
                <div>
                  <span class="font-semibold">{{ t('sharingGroups.groupAccessLoss') }}:</span>
                  <ul class="list-inside list-disc">
                    <li v-for="instruction in deletionImpact.instructions" :key="instruction.id">
                      {{ instruction.name }}
                    </li>
                    <li v-if="deletionImpact.instructions.length === 0" class="list-none">
                      {{ t('adminUsers.none') }}
                    </li>
                  </ul>
                </div>
              </div>
              <button class="btn btn-sm" :disabled="saving" @click="confirmDelete = false; deletionImpact = null">
                {{ t('app.cancel') }}
              </button>
              <button class="btn btn-error btn-sm" :disabled="saving" @click="deleteGroup">
                {{ t('sharingGroups.deleteGroup') }}
              </button>
            </div>
          </div>
        </section>
      </template>
    </template>
  </main>
</template>
