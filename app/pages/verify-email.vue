<script setup lang="ts">
const { t } = useI18n();
const localePath = useLocalePath();
const route = useRoute();

useHead({
  title: t('auth.emailVerificationTitle'),
});

const verificationFailed = computed(() => typeof route.query.error === 'string');
const verificationSucceeded = computed(() => !verificationFailed.value && route.query.verified === '1');
</script>

<template>
  <main id="main-content" class="grid min-h-screen place-items-center p-4">
    <section class="card card-border w-full max-w-md bg-base-200">
      <div class="card-body">
        <h1 class="card-title">
          {{ t('auth.emailVerificationTitle') }}
        </h1>

        <div v-if="verificationFailed" role="alert" class="alert alert-error">
          {{ t('auth.verificationFailed') }}
        </div>
        <div v-else-if="verificationSucceeded" role="status" class="alert alert-success">
          {{ t('auth.verificationSucceeded') }}
        </div>
        <div v-else role="status" class="alert alert-info">
          {{ t('auth.verificationInstructions') }}
        </div>

        <NuxtLink :to="localePath('/login')" class="btn">
          {{ t('auth.signIn') }}
        </NuxtLink>
      </div>
    </section>
  </main>
</template>
