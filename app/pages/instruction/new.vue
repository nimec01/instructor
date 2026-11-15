<script setup lang="ts">
import { computed, ref } from 'vue';
import IconArrowLeft from '~icons/tabler/arrow-left';
import IconDeviceFloppy from '~icons/tabler/device-floppy';
import { useEditor } from '~/composables/use-editor';
import { saveErrorMessageKey } from '~/lib/editor/save-feedback';

definePageMeta({
  layout: 'app-shell',
  navigationSection: 'instructions',
  shellTitle: 'newInstruction',
});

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
  <div v-if="requiresSignIn">
    <main id="main-content" class="flex justify-center p-6">
      <div role="alert" class="alert alert-info max-w-md">
        <span>{{ t('auth.signInRequiredToCreateInstruction') }}</span>
        <NuxtLink :to="localePath('/login')" class="link">
          {{ t('auth.signIn') }}
        </NuxtLink>
      </div>
    </main>
  </div>
  <div v-else>
    <main id="main-content" class="flex justify-center p-6">
      <div class="w-full max-w-2xl space-y-4">
        <header class="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0">
            <button class="btn btn-ghost btn-sm -ml-3" @click="handleBack">
              <IconArrowLeft class="h-4 w-4" />
              {{ t('app.back') }}
            </button>
          </div>
          <div class="flex flex-wrap gap-2 sm:justify-end">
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
        </header>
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
