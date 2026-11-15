<script setup lang="ts">
import type { GroupCreationPolicy } from '~/lib/sharing-groups';
import { getSharingGroupErrorMessage } from '~/lib/sharing-groups';

const { t } = useI18n();
const localePath = useLocalePath();
const policy = ref<GroupCreationPolicy>('any-user');
const errorMessage = ref('');
const saved = ref(false);

useHead({
  title: t('sharingGroups.creationPolicy'),
});

const { data: settings, error } = await useFetch<{ groupCreationPolicy: GroupCreationPolicy }>(
  '/api/admin/sharing-groups/settings',
);

watch(settings, (value) => {
  if (value)
    policy.value = value.groupCreationPolicy;
}, { immediate: true });

async function savePolicy() {
  saved.value = false;
  errorMessage.value = '';
  try {
    const result = await $fetch<{ groupCreationPolicy: GroupCreationPolicy }>(
      '/api/admin/sharing-groups/settings',
      {
        method: 'PUT',
        body: { groupCreationPolicy: policy.value },
      },
    );
    policy.value = result.groupCreationPolicy;
    saved.value = true;
  } catch (error) {
    errorMessage.value = getSharingGroupErrorMessage(error, t('sharingGroups.saveError'));
  }
}
</script>

<template>
  <main id="main-content" class="mx-auto max-w-2xl space-y-6 p-6">
    <NuxtLink :to="localePath('/instructions')" class="btn btn-ghost btn-sm">
      {{ t('app.backToInstructions') }}
    </NuxtLink>
    <h1 class="text-2xl font-bold">
      {{ t('sharingGroups.creationPolicy') }}
    </h1>
    <div v-if="error" role="alert" class="alert alert-error">
      {{ t('sharingGroups.loadError') }}
    </div>
    <div v-if="errorMessage" role="alert" class="alert alert-error">
      {{ errorMessage }}
    </div>
    <div v-if="saved" role="status" class="alert alert-success">
      {{ t('app.save') }}
    </div>
    <form class="card card-border bg-base-200" @submit.prevent="savePolicy">
      <div class="card-body space-y-4">
        <label class="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input v-model="policy" type="radio" class="radio" name="group-creation-policy" value="any-user">
          <span>{{ t('sharingGroups.anyUserCanCreate') }}</span>
        </label>
        <label class="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input v-model="policy" type="radio" class="radio" name="group-creation-policy" value="admins-only">
          <span>{{ t('sharingGroups.adminsOnlyCanCreate') }}</span>
        </label>
        <button type="submit" class="btn">
          {{ t('sharingGroups.savePolicy') }}
        </button>
      </div>
    </form>
  </main>
</template>
