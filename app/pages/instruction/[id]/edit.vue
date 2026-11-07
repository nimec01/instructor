<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import IconArrowLeft from '~icons/tabler/arrow-left';
import IconCopy from '~icons/tabler/copy';
import IconDeviceFloppy from '~icons/tabler/device-floppy';
import IconFileText from '~icons/tabler/file-text';
import IconTrash from '~icons/tabler/trash';
import IconWand from '~icons/tabler/wand';
import { useEditor } from '~/composables/use-editor';

definePageMeta({ layout: false });

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const localePath = useLocalePath();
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
    fetchError.value = e instanceof Error
      ? e.message
      : t('editor.loadErrorUnexpected');
  } finally {
    loading.value = false;
  }
});

async function handleSave() {
  const result = await editor.save(id.value);
  if (result.ok)
    router.push(localePath(`/instruction/${id.value}`));
}

const duplicating = ref(false);
const duplicateError = ref<string | null>(null);

async function handleDuplicate() {
  duplicateError.value = null;
  duplicating.value = true;

  try {
    const record = await $fetch<{ id: string }>(`/api/instructions/${id.value}/duplicate`, {
      method: 'POST',
    });
    await router.push(localePath(`/instruction/${record.id}/edit`));
  } catch (e) {
    duplicateError.value = e instanceof Error
      ? e.message
      : t('editor.duplicateErrorUnexpected');
  } finally {
    duplicating.value = false;
  }
}

const deleteModal = ref<HTMLDialogElement | null>(null);
const deleting = ref(false);
const deleteError = ref<string | null>(null);

function openDeleteModal() {
  deleteError.value = null;
  deleteModal.value?.showModal();
}

async function handleDelete() {
  deleting.value = true;
  deleteError.value = null;

  try {
    await $fetch(`/api/instructions/${id.value}`, { method: 'DELETE' });
    deleteModal.value?.close();
    router.push(localePath('/'));
  } catch (e) {
    deleteError.value = e instanceof Error
      ? e.message
      : t('editor.deleteErrorUnexpected');
  } finally {
    deleting.value = false;
  }
}

useHead({
  title: computed(() => t('app.editTitle', { id: id.value })),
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
          {{ t('app.editInstruction') }}
        </h1>
      </div>
      <div class="navbar-end col-span-2 row-start-2 w-full justify-end gap-1 md:w-1/2 md:gap-2">
        <LocaleSwitcher />
        <button
          class="btn btn-ghost btn-sm"
          :disabled="duplicating"
          :aria-label="t('app.duplicate')"
          :title="t('app.duplicate')"
          @click="handleDuplicate"
        >
          <span v-if="duplicating" class="loading loading-spinner loading-xs" />
          <IconCopy v-else class="h-4 w-4" />
          <span class="hidden md:inline">{{ t('app.duplicate') }}</span>
        </button>
        <button
          class="btn btn-ghost btn-sm mr-0 md:mr-2"
          :aria-label="t('app.delete')"
          :title="t('app.delete')"
          @click="openDeleteModal"
        >
          <IconTrash class="h-4 w-4" />
          <span class="hidden md:inline">{{ t('app.delete') }}</span>
        </button>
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
        <div v-if="duplicateError" class="alert alert-error">
          <span>{{ duplicateError }}</span>
        </div>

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
          :exclude-id="id"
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

    <!-- Delete confirmation -->
    <dialog ref="deleteModal" class="modal">
      <div class="modal-box">
        <h3 class="text-lg font-bold">
          {{ t('app.deleteDialogTitle') }}
        </h3>
        <p class="py-4">
          {{ t('app.deleteDialogDescription') }}
        </p>

        <div v-if="deleteError" class="alert alert-error mb-4">
          <span>{{ deleteError }}</span>
        </div>

        <div class="modal-action">
          <form method="dialog">
            <button class="btn" :disabled="deleting">
              {{ t('app.cancel') }}
            </button>
          </form>
          <button
            class="btn btn-error"
            :disabled="deleting"
            @click="handleDelete"
          >
            <span v-if="deleting" class="loading loading-spinner loading-xs" />
            <IconTrash v-else class="h-4 w-4" />
            {{ t('app.delete') }}
          </button>
        </div>
      </div>
      <form method="dialog" class="modal-backdrop">
        <button>close</button>
      </form>
    </dialog>
  </div>
</template>
