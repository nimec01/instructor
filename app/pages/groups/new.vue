<script setup lang="ts">
import { getSharingGroupErrorMessage } from '~/lib/sharing-groups';

definePageMeta({
  layout: 'app-shell',
  layoutProps: { title: 'sharingGroups.createTitle' },
});

const { t } = useI18n();
const localePath = useLocalePath();

useHead({
  title: t('sharingGroups.createTitle'),
});

const name = ref('');
const description = ref('');
const errorMessage = ref('');
const submitting = ref(false);

async function createGroup() {
  submitting.value = true;
  errorMessage.value = '';

  try {
    const group = await $fetch<{ id: string }>('/api/groups', {
      method: 'POST',
      body: {
        name: name.value,
        description: description.value,
      },
    });
    await navigateTo(localePath(`/groups/${group.id}`));
  } catch (error) {
    errorMessage.value = getSharingGroupErrorMessage(error, t('sharingGroups.saveError'));
  } finally {
    submitting.value = false;
  }
}
</script>

<template>
  <main id="main-content" class="flex justify-center p-6">
    <div class="w-full max-w-2xl space-y-6">
      <NuxtLink :to="localePath('/groups')" class="btn btn-ghost btn-sm">
        {{ t('sharingGroups.backToDirectory') }}
      </NuxtLink>
      <section class="card card-border bg-base-200">
        <div class="card-body">
          <h2 class="card-title">
            {{ t('sharingGroups.createTitle') }}
          </h2>

          <div v-if="errorMessage" role="alert" class="alert alert-error">
            {{ errorMessage }}
          </div>

          <form class="space-y-4" @submit.prevent="createGroup">
            <fieldset class="fieldset">
              <label for="group-name" class="fieldset-legend">{{ t('sharingGroups.groupName') }}</label>
              <input
                id="group-name"
                v-model="name"
                name="name"
                autocomplete="off"
                class="input w-full"
                maxlength="100"
                required
              >
            </fieldset>
            <fieldset class="fieldset">
              <label for="group-description" class="fieldset-legend">{{ t('sharingGroups.description') }}</label>
              <textarea
                id="group-description"
                v-model="description"
                name="description"
                autocomplete="off"
                class="textarea w-full"
                maxlength="500"
                rows="4"
              />
            </fieldset>
            <button type="submit" class="btn" :disabled="submitting">
              {{ t('sharingGroups.createButton') }}
            </button>
          </form>
        </div>
      </section>
    </div>
  </main>
</template>
