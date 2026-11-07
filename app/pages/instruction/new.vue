<script setup lang="ts">
import { computed, ref } from 'vue';
import IconArrowLeft from '~icons/tabler/arrow-left';
import IconDeviceFloppy from '~icons/tabler/device-floppy';
import IconFileText from '~icons/tabler/file-text';
import IconWand from '~icons/tabler/wand';
import { useEditor } from '~/composables/use-editor';

definePageMeta({ layout: false });

const router = useRouter();
const editor = useEditor();
const { t } = useI18n();
const localePath = useLocalePath();

const saveError = ref<string | null>(null);

async function handleSave() {
  saveError.value = null;
  const result = await editor.save(null);
  if (result.ok)
    router.push(localePath(`/instruction/${result.data.id}`));
  else if (result.error.code === 'invalid_yaml')
    saveError.value = t('editor.saveErrorInvalidYaml');
  else
    saveError.value = t('editor.saveErrorUnexpected');
}

useHead({
  title: computed(() => t('app.newInstruction')),
});
</script>

<template>
  <div class="min-h-screen bg-base-100">
    <div class="navbar grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-1 bg-base-200 px-3 py-2 md:flex md:px-4">
      <div class="navbar-start col-start-1 row-start-1 w-auto md:w-1/2">
        <button class="btn btn-ghost" @click="router.back()">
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

    <div class="flex justify-center p-6">
      <div class="w-full max-w-2xl space-y-4">
        <!-- View toggle -->
        <div role="tablist" class="tabs tabs-box">
          <button
            role="tab"
            class="tab"
            :class="{ 'tab-active': editor.mode.value === 'wizard' }"
            @click="editor.switchToWizard()"
          >
            <IconWand class="h-4 w-4" />
            {{ t('editor.wizard') }}
          </button>
          <button
            role="tab"
            class="tab"
            :class="{ 'tab-active': editor.mode.value === 'yaml' }"
            @click="editor.switchToYaml()"
          >
            <IconFileText class="h-4 w-4" />
            {{ t('editor.yaml') }}
          </button>
        </div>

        <!-- Save error -->
        <div v-if="saveError" class="alert alert-error">
          <span>{{ saveError }}</span>
        </div>

        <!-- Validation errors -->
        <div v-if="editor.hasErrors.value" class="alert alert-error">
          <ul class="list-disc list-inside">
            <li v-for="(error, index) in editor.errors.value" :key="index" class="text-sm">
              {{ error }}
            </li>
          </ul>
        </div>

        <!-- Wizard view -->
        <EditorWizard
          v-if="editor.mode.value === 'wizard'"
          :state="editor.wizardState.value"
          :is-new="true"
          :draft-id="editor.draftId.value"
          :preview-urls="editor.mediaPreviewUrls.value"
          @update:state="editor.updateWizardState($event)"
          @update:preview-urls="editor.mediaPreviewUrls.value = $event"
          @add-step="editor.addWizardStep()"
          @remove-step="editor.removeWizardStep($event)"
          @apply-template="editor.applyWizardTemplate($event)"
        />

        <!-- YAML view -->
        <EditorYaml
          v-else
          :model-value="editor.yamlText.value"
          :errors="editor.errors.value"
          @update:model-value="editor.updateYamlText($event)"
          @validate="editor.validateYaml()"
        />
      </div>
    </div>
  </div>
</template>
