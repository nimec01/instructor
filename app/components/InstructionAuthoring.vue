<script setup lang="ts">
import type { useEditor } from '~/composables/use-editor';
import IconFileText from '~icons/tabler/file-text';
import IconWand from '~icons/tabler/wand';

const props = defineProps<{
  editor: ReturnType<typeof useEditor>;
  isNew: boolean;
  excludeId?: string;
}>();

const emit = defineEmits<{
  'update:previewUrls': [urls: Record<string, string>];
}>();

const { t } = useI18n();
</script>

<template>
  <div class="w-full max-w-2xl space-y-4">
    <div role="tablist" class="tabs tabs-box">
      <button
        role="tab"
        class="tab"
        :class="{ 'tab-active': props.editor.mode.value === 'wizard' }"
        @click="props.editor.switchToWizard()"
      >
        <IconWand class="h-4 w-4" />
        {{ t('editor.wizard') }}
      </button>
      <button
        role="tab"
        class="tab"
        :class="{ 'tab-active': props.editor.mode.value === 'yaml' }"
        @click="props.editor.switchToYaml()"
      >
        <IconFileText class="h-4 w-4" />
        {{ t('editor.yaml') }}
      </button>
    </div>

    <div v-if="props.editor.hasErrors.value" role="alert" class="alert alert-error">
      <ul class="list-disc list-inside">
        <li v-for="(error, index) in props.editor.errors.value" :key="index" class="text-sm">
          {{ error }}
        </li>
      </ul>
    </div>

    <EditorWizard
      v-if="props.editor.mode.value === 'wizard'"
      :state="props.editor.wizardState.value"
      :is-new="props.isNew"
      :exclude-id="props.excludeId"
      :draft-id="props.editor.draftId.value"
      :preview-urls="props.editor.mediaPreviewUrls.value"
      @update:state="props.editor.updateWizardState($event)"
      @update:preview-urls="emit('update:previewUrls', $event)"
      @add-step="props.editor.addWizardStep()"
      @remove-step="props.editor.removeWizardStep($event)"
      @apply-template="props.editor.applyWizardTemplate($event)"
    />

    <EditorYaml
      v-else
      :model-value="props.editor.yamlText.value"
      @update:model-value="props.editor.updateYamlText($event)"
      @validate="props.editor.validateYaml()"
    />
  </div>
</template>
