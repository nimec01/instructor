<script setup lang="ts">
import type { InstructionSummary } from '~/composables/use-instructions';
import type { WizardItem, WizardState, WizardStep } from '~/lib/editor/types';
import { computed, ref, watch } from 'vue';
import IconBrush from '~icons/tabler/brush';
import IconChefHat from '~icons/tabler/chef-hat';
import IconPlus from '~icons/tabler/plus';
import IconTrash from '~icons/tabler/trash';

type OptionalField = 'id' | 'duration' | 'group' | 'instruction' | 'optional' | 'sync_end' | 'media';

const props = defineProps<{
  state: WizardState;
  isNew: boolean;
  excludeId?: string;
  draftId: string;
  previewUrls: Record<string, string>;
}>();

const emit = defineEmits<{
  'update:state': [state: WizardState];
  'update:previewUrls': [urls: Record<string, string>];
  'addStep': [];
  'removeStep': [index: number];
  'applyTemplate': [template: 'recipe' | 'chore'];
}>();

const { t } = useI18n();

const { data: availableInstructions } = useFetch<InstructionSummary[]>('/api/instructions');
const activeFields = ref<Record<number, Set<OptionalField>>>({});
const uploadErrors = ref<Record<number, string>>({});
const previewError = ref<string | null>(null);
const uploadingSteps = ref(new Set<number>());
let previewRequestId = 0;

const referencedAssetIds = computed(() => [
  ...new Set(props.state.steps.flatMap(step => [step.image, step.video].filter(Boolean))),
]);

const instructionOptions = computed(() => {
  const options = availableInstructions.value ?? [];
  return options.filter(instruction =>
    instruction.id !== props.excludeId && instruction.permissions?.canReference !== false,
  );
});

function updateField<K extends keyof WizardState>(field: K, value: WizardState[K]) {
  emit('update:state', { ...props.state, [field]: value });
}

function updateStep(index: number, field: keyof WizardStep, value: string | boolean) {
  const steps = props.state.steps.map((step, i) =>
    i === index
      ? { ...step, [field]: value }
      : step,
  );
  emit('update:state', { ...props.state, steps });
}

function addItem(field: 'tools' | 'ingredients') {
  updateField(field, [
    ...props.state[field],
    { name: '', optional: false },
  ]);
}

function updateItem(field: 'tools' | 'ingredients', index: number, item: Partial<WizardItem>) {
  const entries = props.state[field].map((entry, entryIndex) =>
    entryIndex === index
      ? {
          ...entry,
          ...item,
        }
      : entry,
  );
  updateField(field, entries);
}

function removeItem(field: 'tools' | 'ingredients', index: number) {
  updateField(field, props.state[field].filter((_, itemIndex) => itemIndex !== index));
}

function hasField(index: number, field: OptionalField, step: WizardStep): boolean {
  if (activeFields.value[index]?.has(field))
    return true;

  switch (field) {
    case 'id':
      return Boolean(step.id);
    case 'duration':
      return Boolean(step.duration);
    case 'group':
      return Boolean(step.group);
    case 'instruction':
      return Boolean(step.instruction);
    case 'optional':
      return step.optional;
    case 'sync_end':
      return step.sync_end;
    case 'media':
      return Boolean(step.image || step.video);
  }
}

function addField(index: number, field: OptionalField) {
  const fields = new Set(activeFields.value[index] ?? []);
  fields.add(field);
  activeFields.value = { ...activeFields.value, [index]: fields };

  if (field === 'optional' || field === 'sync_end')
    updateStep(index, field, true);
}

function removeField(index: number, field: OptionalField) {
  const fields = new Set(activeFields.value[index] ?? []);
  fields.delete(field);
  activeFields.value = { ...activeFields.value, [index]: fields };

  if (field === 'media') {
    const steps = props.state.steps.map((step, stepIndex) =>
      stepIndex === index
        ? { ...step, image: '', video: '' }
        : step,
    );
    emit('update:state', { ...props.state, steps });
  } else if (field === 'optional' || field === 'sync_end') {
    updateStep(index, field, false);
  } else if (field === 'instruction') {
    updateStep(index, field, '');
  } else {
    updateStep(index, field, '');
  }
}

async function handleMediaUpload(index: number, event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file)
    return;

  uploadErrors.value = { ...uploadErrors.value, [index]: '' };
  const maximumSize = file.type.startsWith('video/')
    ? 200 * 1024 * 1024
    : 20 * 1024 * 1024;
  const acceptedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/gif',
    'video/mp4',
    'video/webm',
  ];

  if (!acceptedTypes.includes(file.type)) {
    uploadErrors.value[index] = t('editor.mediaTypeUnsupported');
    input.value = '';
    return;
  }
  if (file.size < 1 || file.size > maximumSize) {
    uploadErrors.value[index] = t('editor.mediaSizeExceeded');
    input.value = '';
    return;
  }

  const uploading = new Set(uploadingSteps.value);
  uploading.add(index);
  uploadingSteps.value = uploading;

  try {
    const intent = await $fetch<{
      assetId: string;
      uploadUrl: string;
      requiredHeaders: Record<string, string>;
    }>('/api/media/upload-intents', {
      method: 'POST',
      body: {
        filename: file.name,
        contentType: file.type,
        size: file.size,
        draftId: props.draftId,
        ...(props.excludeId
          ? { instructionId: props.excludeId }
          : {}),
      },
    });

    const uploadResult = await fetch(intent.uploadUrl, {
      method: 'PUT',
      headers: intent.requiredHeaders,
      body: file,
    });
    if (!uploadResult.ok)
      throw new Error(t('editor.mediaUploadFailed'));

    const completed = await $fetch<{ assetId: string; previewUrl: string }>(`/api/media/${intent.assetId}/complete`, {
      method: 'POST',
      body: { draftId: props.draftId },
    });

    const field = file.type.startsWith('video/')
      ? 'video'
      : 'image';
    updateStep(index, field, completed.assetId);
    emit('update:previewUrls', {
      ...props.previewUrls,
      [completed.assetId]: completed.previewUrl,
    });
  } catch (error) {
    uploadErrors.value[index] = error instanceof Error
      ? error.message
      : t('editor.mediaUploadFailed');
  } finally {
    const nextUploading = new Set(uploadingSteps.value);
    nextUploading.delete(index);
    uploadingSteps.value = nextUploading;
    input.value = '';
  }
}

function removeStepMedia(index: number, field: 'image' | 'video') {
  updateStep(index, field, '');
}

function mediaPreview(assetId: string): string | undefined {
  return props.previewUrls[assetId];
}

watch(referencedAssetIds, async (assetIds) => {
  if (!import.meta.client)
    return;

  const requestId = ++previewRequestId;
  const retainedPreviews = Object.fromEntries(
    Object.entries(props.previewUrls).filter(([assetId]) => assetIds.includes(assetId)),
  );
  if (Object.keys(retainedPreviews).length !== Object.keys(props.previewUrls).length)
    emit('update:previewUrls', retainedPreviews);

  const missingIds = assetIds.filter(assetId => !retainedPreviews[assetId]);
  if (!props.excludeId || missingIds.length === 0) {
    previewError.value = null;
    return;
  }

  try {
    const urls: Record<string, string> = {};
    for (let index = 0; index < missingIds.length; index += 4) {
      const batch = missingIds.slice(index, index + 4);
      const signedUrls = await $fetch<Record<string, string>>(`/api/instructions/${props.excludeId}/media-urls`, {
        method: 'POST',
        body: {
          media: batch.map(assetId => ({
            instructionId: props.excludeId,
            assetId,
          })),
        },
      });
      for (const assetId of batch) {
        const signedUrl = signedUrls[`${props.excludeId}:${assetId}`];
        if (signedUrl)
          urls[assetId] = signedUrl;
      }
      if (requestId !== previewRequestId)
        return;
    }
    previewError.value = null;
    emit('update:previewUrls', {
      ...retainedPreviews,
      ...urls,
    });
  } catch (error) {
    if (requestId === previewRequestId) {
      previewError.value = error instanceof Error
        ? error.message
        : t('editor.mediaPreviewFailed');
    }
  }
}, { immediate: true });
</script>

<template>
  <div class="space-y-6">
    <!-- Template selector (new instructions only) -->
    <div v-if="props.isNew" class="flex gap-3">
      <button class="btn btn-sm btn-outline" @click="emit('applyTemplate', 'recipe')">
        <IconChefHat class="h-4 w-4" />
        {{ t('editor.templateRecipe') }}
      </button>
      <button class="btn btn-sm btn-outline" @click="emit('applyTemplate', 'chore')">
        <IconBrush class="h-4 w-4" />
        {{ t('editor.templateChore') }}
      </button>
    </div>

    <!-- Basic fields -->
    <fieldset class="fieldset">
      <legend class="fieldset-legend">
        {{ t('editor.basicInformation') }}
      </legend>

      <label class="floating-label">
        <input
          name="name"
          autocomplete="off"
          type="text"
          :placeholder="t('editor.namePlaceholder')"
          class="input w-full"
          :value="props.state.name"
          @input="updateField('name', ($event.target as HTMLInputElement).value)"
        >
        <span>{{ t('editor.nameLabel') }}</span>
      </label>

      <label class="floating-label mt-3">
        <select
          name="type"
          autocomplete="off"
          class="select w-full"
          :value="props.state.type"
          @change="updateField('type', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">{{ t('editor.typeGeneric') }}</option>
          <option value="recipe">{{ t('editor.typeRecipe') }}</option>
        </select>
        <span>{{ t('editor.typeLabel') }}</span>
      </label>

      <label class="floating-label mt-3">
        <input
          name="tags"
          autocomplete="off"
          type="text"
          :placeholder="t('editor.tagsPlaceholder')"
          class="input w-full"
          :value="props.state.tags"
          @input="updateField('tags', ($event.target as HTMLInputElement).value)"
        >
        <span>{{ t('editor.tagsLabel') }}</span>
      </label>

      <label class="floating-label mt-3">
        <input
          name="estimated_duration"
          autocomplete="off"
          type="text"
          :placeholder="t('editor.estimatedDurationPlaceholder')"
          class="input w-full"
          :value="props.state.estimated_duration"
          @input="updateField('estimated_duration', ($event.target as HTMLInputElement).value)"
        >
        <span>{{ t('editor.estimatedDurationLabel') }}</span>
      </label>
    </fieldset>

    <!-- Tools -->
    <fieldset class="fieldset">
      <legend class="fieldset-legend">
        {{ t('editor.toolsLabel') }}
      </legend>

      <div
        v-for="(tool, index) in props.state.tools"
        :key="index"
        class="flex flex-wrap items-center gap-3"
      >
        <label class="floating-label min-w-48 flex-1">
          <input
            :name="`tool-${index}`"
            autocomplete="off"
            type="text"
            :placeholder="t('editor.itemNamePlaceholder')"
            class="input w-full"
            :aria-label="t('editor.toolNameLabel', { index: index + 1 })"
            :value="tool.name"
            @input="updateItem('tools', index, { name: ($event.target as HTMLInputElement).value })"
          >
          <span>{{ t('editor.toolNameLabel', { index: index + 1 }) }}</span>
        </label>
        <label class="label cursor-pointer gap-2">
          <input
            type="checkbox"
            class="checkbox"
            :aria-label="t('editor.optionalToolLabel', { index: index + 1 })"
            :checked="tool.optional"
            @change="updateItem('tools', index, { optional: ($event.target as HTMLInputElement).checked })"
          >
          <span>{{ t('editor.optionalLabel') }}</span>
        </label>
        <button
          type="button"
          class="btn btn-ghost"
          :aria-label="t('editor.removeTool', { index: index + 1 })"
          @click="removeItem('tools', index)"
        >
          <IconTrash class="h-4 w-4" />
          {{ t('editor.removeStep') }}
        </button>
      </div>

      <button type="button" class="btn btn-sm btn-outline" @click="addItem('tools')">
        <IconPlus class="h-4 w-4" />
        {{ t('editor.addTool') }}
      </button>
    </fieldset>

    <!-- Ingredients (recipe only) -->
    <fieldset v-if="props.state.type === 'recipe'" class="fieldset">
      <legend class="fieldset-legend">
        {{ t('editor.ingredientsLabel') }}
      </legend>

      <div
        v-for="(ingredient, index) in props.state.ingredients"
        :key="index"
        class="flex flex-wrap items-end gap-3"
      >
        <label class="floating-label min-w-48 flex-1">
          <input
            :name="`ingredient-${index}`"
            autocomplete="off"
            type="text"
            :placeholder="t('editor.itemNamePlaceholder')"
            class="input w-full"
            :aria-label="t('editor.ingredientNameLabel', { index: index + 1 })"
            :value="ingredient.name"
            @input="updateItem('ingredients', index, { name: ($event.target as HTMLInputElement).value })"
          >
          <span>{{ t('editor.ingredientNameLabel', { index: index + 1 }) }}</span>
        </label>
        <label class="label cursor-pointer gap-2">
          <input
            type="checkbox"
            class="checkbox checkbox-sm"
            :aria-label="t('editor.optionalIngredientLabel', { index: index + 1 })"
            :checked="ingredient.optional"
            @change="updateItem('ingredients', index, { optional: ($event.target as HTMLInputElement).checked })"
          >
          <span>{{ t('editor.optionalLabel') }}</span>
        </label>
        <button
          type="button"
          class="btn btn-ghost btn-sm"
          :aria-label="t('editor.removeIngredient', { index: index + 1 })"
          @click="removeItem('ingredients', index)"
        >
          <IconTrash class="h-4 w-4" />
          {{ t('editor.removeStep') }}
        </button>
      </div>

      <button type="button" class="btn btn-sm btn-outline" @click="addItem('ingredients')">
        <IconPlus class="h-4 w-4" />
        {{ t('editor.addIngredient') }}
      </button>
    </fieldset>

    <!-- Steps -->
    <fieldset class="fieldset">
      <legend class="fieldset-legend">
        {{ t('editor.stepsLabel') }}
      </legend>

      <div
        v-for="(step, index) in props.state.steps"
        :key="index"
        class="rounded-box border border-base-300 p-4 space-y-3"
      >
        <div class="flex items-center justify-between">
          <span class="font-medium">{{ t('editor.stepLabel', { index: index + 1 }) }}</span>
          <button
            v-if="props.state.steps.length > 1"
            class="btn btn-xs btn-ghost btn-error"
            @click="emit('removeStep', index)"
          >
            <IconTrash class="h-4 w-4" />
            {{ t('editor.removeStep') }}
          </button>
        </div>

        <label class="floating-label">
          <input
            :name="`step-text-${index}`"
            autocomplete="off"
            type="text"
            :placeholder="t('editor.stepTextPlaceholder')"
            class="input input-sm w-full"
            :value="step.text"
            @input="updateStep(index, 'text', ($event.target as HTMLInputElement).value)"
          >
          <span>{{ t('editor.textLabel') }}</span>
        </label>

        <div class="flex flex-wrap gap-2">
          <button
            v-for="field in ([
              { key: 'id', label: t('editor.addId') },
              { key: 'duration', label: t('editor.addDuration') },
              { key: 'group', label: t('editor.addGroup') },
              { key: 'instruction', label: t('editor.addNestedInstruction') },
              { key: 'optional', label: t('editor.addOptional') },
              { key: 'sync_end', label: t('editor.addSyncEnd') },
              { key: 'media', label: t('editor.addMedia') },
            ] as { key: OptionalField; label: string }[])"
            v-show="!hasField(index, field.key, step)"
            :key="field.key"
            type="button"
            class="btn btn-xs btn-outline"
            @click="addField(index, field.key)"
          >
            <IconPlus class="h-3 w-3" />
            {{ field.label }}
          </button>
        </div>

        <label v-if="hasField(index, 'id', step)" class="floating-label gap-1 h-8">
          <input
            :name="`step-id-${index}`"
            autocomplete="off"
            type="text"
            :placeholder="t('editor.stepIdPlaceholder')"
            class="input input-sm w-full"
            :value="step.id"
            @input="updateStep(index, 'id', ($event.target as HTMLInputElement).value)"
          >
          <span>{{ t('editor.idLabel') }}</span>
          <button type="button" class="btn btn-xs btn-ghost h-full" @click="removeField(index, 'id')">
            <IconTrash />
          </button>
        </label>

        <label v-if="hasField(index, 'duration', step)" class="floating-label gap-1 h-8">
          <input
            :name="`step-duration-${index}`"
            autocomplete="off"
            type="text"
            :placeholder="t('editor.durationPlaceholder')"
            class="input input-sm w-full"
            :value="step.duration"
            @input="updateStep(index, 'duration', ($event.target as HTMLInputElement).value)"
          >
          <span>{{ t('editor.durationLabel') }}</span>
          <button type="button" class="btn btn-xs btn-ghost h-full" @click="removeField(index, 'duration')">
            <IconTrash />
          </button>
        </label>

        <label v-if="hasField(index, 'group', step)" class="floating-label gap-1 h-8">
          <input
            :name="`step-group-${index}`"
            autocomplete="off"
            type="text"
            :placeholder="t('editor.groupPlaceholder')"
            class="input input-sm w-full"
            :value="step.group"
            @input="updateStep(index, 'group', ($event.target as HTMLInputElement).value)"
          >
          <span>{{ t('editor.groupLabel') }}</span>
          <button type="button" class="btn btn-xs btn-ghost h-full" @click="removeField(index, 'group')">
            <IconTrash />
          </button>
        </label>

        <label v-if="hasField(index, 'instruction', step)" class="floating-label gap-1 h-8">
          <select
            :name="`step-instruction-${index}`"
            autocomplete="off"
            class="select select-sm w-full"
            :value="step.instruction"
            @change="updateStep(index, 'instruction', ($event.target as HTMLSelectElement).value)"
          >
            <option value="">{{ t('editor.nestedInstructionNone') }}</option>
            <option
              v-if="step.instruction && !instructionOptions.some(instruction => instruction.id === step.instruction)"
              :value="step.instruction"
            >
              {{ t('editor.nestedInstructionUnavailable') }}
            </option>
            <option
              v-for="instruction in instructionOptions"
              :key="instruction.id"
              :value="instruction.id"
            >
              {{ instruction.name }}
            </option>
          </select>
          <span>{{ t('editor.nestedInstructionLabel') }}</span>
          <button type="button" class="btn btn-xs btn-ghost h-full" @click="removeField(index, 'instruction')">
            <IconTrash />
          </button>
        </label>

        <div class="flex flex-wrap gap-4">
          <div v-if="hasField(index, 'optional', step)" class="flex items-center gap-2">
            <span class="badge badge-soft badge-primary">{{ t('editor.optionalLabel') }}</span>
            <button
              type="button"
              class="btn btn-xs btn-ghost"
              :aria-label="t('editor.removeOptional')"
              @click="removeField(index, 'optional')"
            >
              <IconTrash />
              {{ t('editor.removeOptional') }}
            </button>
          </div>

          <div v-if="hasField(index, 'sync_end', step)" class="flex items-center gap-2">
            <span class="badge badge-soft badge-primary">{{ t('editor.syncEndLabel') }}</span>
            <button
              type="button"
              class="btn btn-xs btn-ghost"
              :aria-label="t('editor.removeSyncEnd')"
              @click="removeField(index, 'sync_end')"
            >
              <IconTrash />
              {{ t('editor.removeSyncEnd') }}
            </button>
          </div>
        </div>

        <!-- Media -->
        <div v-if="hasField(index, 'media', step)" class="space-y-2">
          <div v-if="step.image && mediaPreview(step.image)" class="relative">
            <img
              :src="mediaPreview(step.image)"
              :alt="t('editor.stepMediaAlt')"
              width="128"
              height="128"
              class="max-h-32 rounded-box"
            >
            <button
              class="btn btn-xs btn-circle btn-error absolute -top-2 -right-2"
              :aria-label="t('editor.removeMedia')"
              @click="removeStepMedia(index, 'image')"
            >
              <IconTrash />
            </button>
          </div>

          <div v-if="step.video && mediaPreview(step.video)" class="relative">
            <video :src="mediaPreview(step.video)" controls class="max-h-32 rounded-box" />
            <button
              class="btn btn-xs btn-circle btn-error absolute -top-2 -right-2"
              :aria-label="t('editor.removeMedia')"
              @click="removeStepMedia(index, 'video')"
            >
              <IconTrash />
            </button>
          </div>

          <label class="sr-only" :for="`step-media-${index}`">
            {{ t('editor.addMedia') }}
          </label>
          <input
            :id="`step-media-${index}`"
            :name="`step-media-${index}`"
            autocomplete="off"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
            class="file-input file-input-sm w-full"
            :disabled="uploadingSteps.has(index)"
            @change="handleMediaUpload(index, $event)"
          >
          <span v-if="uploadingSteps.has(index)" class="loading loading-spinner loading-sm" />
          <div v-if="uploadErrors[index] || previewError" role="alert" class="alert alert-error">
            <span>{{ uploadErrors[index] || previewError }}</span>
          </div>
          <button type="button" class="btn btn-xs btn-ghost" @click="removeField(index, 'media')">
            <IconTrash />
            {{ t('editor.removeMedia') }}
          </button>
        </div>
      </div>

      <button class="btn btn-sm btn-outline" @click="emit('addStep')">
        <IconPlus class="h-4 w-4" />
        {{ t('editor.addStep') }}
      </button>
    </fieldset>
  </div>
</template>
