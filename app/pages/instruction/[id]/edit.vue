<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import IconArrowLeft from '~icons/tabler/arrow-left';
import IconDeviceFloppy from '~icons/tabler/device-floppy';
import IconFileText from '~icons/tabler/file-text';
import IconWand from '~icons/tabler/wand';
import { useEditor } from '~/composables/use-editor';

definePageMeta({ layout: false });

const route = useRoute();
const router = useRouter();
const id = computed(() => route.params.id as string);

const loading = ref(true);
const fetchError = ref<string | null>(null);

const editor = useEditor();

onMounted(async () => {
  try {
    const record = await $fetch<{ id: string; yaml: string }>(`/api/instructions/${id.value}`);
    editor.updateYamlText(record.yaml);
    editor.switchToWizard();
  } catch (e) {
    fetchError.value = e instanceof Error ? e.message : 'Failed to load instruction';
  } finally {
    loading.value = false;
  }
});

async function handleSave() {
  const result = await editor.save(id.value);
  if (result.ok)
    router.push(`/instruction/${id.value}`);
}

useHead({ title: computed(() => `Edit: ${id.value}`) });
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
          Edit Instruction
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
      <!-- Loading -->
      <div v-if="loading" class="flex items-center justify-center">
        <span class="loading loading-spinner loading-lg" />
      </div>

      <!-- Error -->
      <div v-else-if="fetchError" class="max-w-md">
        <div class="alert alert-error">
          <span>{{ fetchError }}</span>
        </div>
      </div>

      <!-- Editor -->
      <div v-else class="w-full max-w-2xl space-y-4">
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
          :is-new="false"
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
