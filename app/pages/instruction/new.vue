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

const saveError = ref<string | null>(null);

async function handleSave() {
  saveError.value = null;
  const result = await editor.save(null);
  if (result.ok)
    router.push(`/instruction/${editor.wizardState.value.id}`);
  else if (result.error.code === 'conflict')
    saveError.value = 'An instruction with this ID already exists.';
  else
    saveError.value = 'Failed to save instruction.';
}

useHead({ title: computed(() => 'New Instruction') });
</script>

<template>
  <div class="min-h-screen bg-base-100">
    <div class="navbar bg-base-200">
      <div class="navbar-start">
        <button class="btn btn-ghost" @click="router.back()">
          <IconArrowLeft class="h-4 w-4" />
          Back
        </button>
      </div>
      <div class="navbar-center">
        <h1 class="text-xl font-bold">
          New Instruction
        </h1>
      </div>
      <div class="navbar-end">
        <button
          class="btn btn-primary btn-sm"
          :disabled="editor.saving.value"
          @click="handleSave"
        >
          <span v-if="editor.saving.value" class="loading loading-spinner loading-xs" />
          <IconDeviceFloppy v-else class="h-4 w-4" />
          Save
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
            Wizard
          </button>
          <button
            role="tab"
            class="tab"
            :class="{ 'tab-active': editor.mode.value === 'yaml' }"
            @click="editor.switchToYaml()"
          >
            <IconFileText class="h-4 w-4" />
            YAML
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
          @update:state="editor.updateWizardState($event)"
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
