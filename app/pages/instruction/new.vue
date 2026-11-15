<script setup lang="ts">
import { computed, ref } from 'vue';
import IconArrowLeft from '~icons/tabler/arrow-left';
import IconDeviceFloppy from '~icons/tabler/device-floppy';
import { useEditor } from '~/composables/use-editor';
import { saveErrorMessageKey } from '~/lib/editor/save-feedback';

definePageMeta({ layout: false });

const router = useRouter();
const editor = useEditor();
const { t } = useI18n();
const localePath = useLocalePath();

const { data: authConfig } = await useFetch('/api/auth/config', {
  key: 'auth-config',
});

const { data: session } = await useFetch<{ user: { id: string } } | null>('/api/auth/get-session', {
  key: 'auth-session',
  immediate: authConfig.value?.enabled ?? false,
});

const requiresSignIn = computed(
  () => Boolean(authConfig.value?.enabled && !session.value?.user),
);

useUnsavedChangesGuard(editor.hasUnsavedChanges, t('app.unsavedChangesWarning'));

const saveError = ref<string | null>(null);

function handleBack() {
  router.push(localePath('/instructions'));
}

async function handleSave() {
  saveError.value = null;
  const result = await editor.save(null, editor.allowReference.value);
  if (result.ok) {
    router.push(localePath(`/instruction/${result.data.id}`));
    return;
  }

  const messageKey = saveErrorMessageKey(result.error.code);
  if (messageKey)
    saveError.value = t(messageKey);
}

useHead({
  title: computed(() => t('app.newInstruction')),
});
</script>

<template>
  <div v-if="requiresSignIn" class="min-h-screen bg-base-100">
    <main id="main-content" class="flex justify-center p-6">
      <div role="alert" class="alert alert-info max-w-md">
        <span>{{ t('auth.signInRequiredToCreateInstruction') }}</span>
        <NuxtLink :to="localePath('/login')" class="link">
          {{ t('auth.signIn') }}
        </NuxtLink>
      </div>
    </main>
  </div>
  <div v-else class="min-h-screen bg-base-100">
    <div class="navbar grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 bg-base-200 px-3 py-2 md:flex md:px-4">
      <div class="navbar-start col-start-1 row-start-1 w-auto md:w-1/2">
        <button class="btn btn-ghost" @click="handleBack">
          <IconArrowLeft class="h-4 w-4" />
          {{ t('app.back') }}
        </button>
      </div>
      <div class="navbar-center col-start-2 row-start-1 static min-w-0 w-full justify-start md:w-auto md:justify-center">
        <h1 class="truncate text-lg font-bold md:text-xl">
          {{ t('app.newInstruction') }}
        </h1>
      </div>
      <div class="navbar-end col-span-2 row-start-2 w-full justify-end gap-1 md:w-1/2 md:gap-2">
        <LocaleSwitcher />
        <button
          class="btn btn-primary btn-sm"
          :disabled="editor.saving.value"
          @click="handleSave"
        >
          <span v-if="editor.saving.value" class="loading loading-spinner loading-xs" />
          <IconDeviceFloppy v-else class="h-4 w-4" />
          {{ t('app.save') }}
        </button>
      </div>
    </div>

    <main id="main-content" class="flex justify-center p-6">
      <div class="w-full max-w-2xl space-y-4">
        <div v-if="saveError" role="alert" class="alert alert-error">
          <span>{{ saveError }}</span>
        </div>
        <InstructionAuthoring
          :editor="editor"
          :is-new="true"
          :allow-reference="editor.allowReference.value"
          :can-manage-reference-permission="true"
          @update:allow-reference="editor.updateAllowReference($event)"
          @update:preview-urls="editor.mediaPreviewUrls.value = $event"
        />
      </div>
    </main>
  </div>
</template>
