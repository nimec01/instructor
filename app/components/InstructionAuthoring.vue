<script setup lang="ts">
import type { useEditor } from '~/composables/use-editor';
import { ref, useId } from 'vue';
import IconFileText from '~icons/tabler/file-text';
import IconWand from '~icons/tabler/wand';

const props = defineProps<{
  editor: ReturnType<typeof useEditor>;
  isNew: boolean;
  excludeId?: string;
  allowReference: boolean;
  canManageReferencePermission: boolean;
}>();

const emit = defineEmits<{
  'update:previewUrls': [urls: Record<string, string>];
  'update:allowReference': [allowed: boolean];
}>();

const { t } = useI18n();
const tabsId = useId();
const wizardTab = ref<HTMLButtonElement | null>(null);
const yamlTab = ref<HTMLButtonElement | null>(null);

const wizardTabId = `${tabsId}-wizard-tab`;
const yamlTabId = `${tabsId}-yaml-tab`;
const panelId = `${tabsId}-panel`;

function handleTabKeydown(event: KeyboardEvent, currentMode: 'wizard' | 'yaml') {
  const nextMode = event.key === 'Home'
    ? 'wizard'
    : event.key === 'End'
      ? 'yaml'
      : event.key === 'ArrowRight'
        ? currentMode === 'wizard'
          ? 'yaml'
          : 'wizard'
        : event.key === 'ArrowLeft'
          ? currentMode === 'wizard'
            ? 'yaml'
            : 'wizard'
          : null;

  if (!nextMode)
    return;

  event.preventDefault();
  const activated = nextMode === 'wizard'
    ? props.editor.switchToWizard()
    : props.editor.switchToYaml();
  if (activated) {
    (nextMode === 'wizard'
      ? wizardTab
      : yamlTab).value?.focus();
  }
}
</script>

<template>
  <div class="w-full max-w-2xl space-y-4">
    <fieldset v-if="props.canManageReferencePermission" class="fieldset rounded-box border border-base-300 p-4">
      <label class="label cursor-pointer justify-start gap-3">
        <input
          type="checkbox"
          class="checkbox"
          :checked="props.allowReference"
          @change="emit('update:allowReference', ($event.target as HTMLInputElement).checked)"
        >
        <span>{{ t('editor.allowReference') }}</span>
      </label>
      <p class="text-sm text-base-content/70">
        {{ t('editor.allowReferenceDescription') }}
      </p>
    </fieldset>

    <div role="tablist" class="tabs tabs-box" :aria-label="t('editor.editorModeLabel')">
      <button
        :id="wizardTabId"
        ref="wizardTab"
        role="tab"
        class="tab"
        :class="{ 'tab-active': props.editor.mode.value === 'wizard' }"
        :aria-selected="props.editor.mode.value === 'wizard'"
        :aria-controls="panelId"
        :tabindex="props.editor.mode.value === 'wizard' ? 0 : -1"
        @click="props.editor.switchToWizard()"
        @keydown="handleTabKeydown($event, 'wizard')"
      >
        <IconWand class="h-4 w-4" />
        {{ t('editor.wizard') }}
      </button>
      <button
        :id="yamlTabId"
        ref="yamlTab"
        role="tab"
        class="tab"
        :class="{ 'tab-active': props.editor.mode.value === 'yaml' }"
        :aria-selected="props.editor.mode.value === 'yaml'"
        :aria-controls="panelId"
        :tabindex="props.editor.mode.value === 'yaml' ? 0 : -1"
        @click="props.editor.switchToYaml()"
        @keydown="handleTabKeydown($event, 'yaml')"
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

    <div
      :id="panelId"
      role="tabpanel"
      :aria-labelledby="props.editor.mode.value === 'wizard' ? wizardTabId : yamlTabId"
    >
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
  </div>
</template>
