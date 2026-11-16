<script setup lang="ts">
import { useAuthSession } from '~/lib/auth-client';

const { t } = useI18n();
const localePath = useLocalePath();

const { data: session, error } = await useAuthSession();
if (error.value)
  throw error.value;
if (session.value?.user.role !== 'admin')
  await navigateTo(localePath('/instructions'));

useHead({
  title: t('adminSettings.title'),
});
</script>

<template>
  <main id="main-content" class="mx-auto max-w-3xl space-y-6 p-6">
    <h1 class="text-2xl font-bold">
      {{ t('adminSettings.title') }}
    </h1>
    <div class="grid gap-4 sm:grid-cols-2">
      <NuxtLink :to="localePath('/admin/users')" class="card card-border bg-base-200 transition-colors hover:bg-base-300">
        <div class="card-body">
          <h2 class="card-title">
            {{ t('adminUsers.title') }}
          </h2>
          <p>{{ t('adminSettings.usersDescription') }}</p>
        </div>
      </NuxtLink>
      <NuxtLink :to="localePath('/admin/sharing-groups')" class="card card-border bg-base-200 transition-colors hover:bg-base-300">
        <div class="card-body">
          <h2 class="card-title">
            {{ t('sharingGroups.creationPolicy') }}
          </h2>
          <p>{{ t('adminSettings.sharingGroupsDescription') }}</p>
        </div>
      </NuxtLink>
    </div>
  </main>
</template>
