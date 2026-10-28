<script setup lang="ts">
import type { InstructionSummary } from '~/composables/use-instructions';
import type { WizardState, WizardStep } from '~/lib/editor/types';
import IconBrush from '~icons/tabler/brush';
import IconChefHat from '~icons/tabler/chef-hat';
import IconPlus from '~icons/tabler/plus';
import IconTrash from '~icons/tabler/trash';

type OptionalField = 'id' | 'duration' | 'group' | 'instruction' | 'optional' | 'sync_end' | 'media';

const props = defineProps<{
  state: WizardState;
  isNew: boolean;
  excludeId?: string;
}>();

const emit = defineEmits<{
  'update:state': [state: WizardState];
  'addStep': [];
  'removeStep': [index: number];
  'applyTemplate': [template: 'recipe' | 'chore'];
}>();

const { t } = useI18n();

const { data: availableInstructions } = useFetch<InstructionSummary[]>('/api/instructions');
const activeFields = ref<Record<number, Set<OptionalField>>>({});

const instructionOptions = computed(() => {
  const options = availableInstructions.value ?? [];
  return props.excludeId
    ? options.filter(instruction => instruction.id !== props.excludeId)
    : options;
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

  const dataUrl = await readFileAsDataUrl(file);
  const field = file.type.startsWith('video/')
    ? 'video'
    : 'image';
  updateStep(index, field, dataUrl);
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function removeStepMedia(index: number, field: 'image' | 'video') {
  updateStep(index, field, '');
}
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
          type="text"
          :placeholder="t('editor.toolsPlaceholder')"
          class="input w-full"
          :value="props.state.tools"
          @input="updateField('tools', ($event.target as HTMLInputElement).value)"
        >
        <span>{{ t('editor.toolsLabel') }}</span>
      </label>

      <label class="floating-label mt-3">
        <input
          type="text"
          :placeholder="t('editor.estimatedDurationPlaceholder')"
          class="input w-full"
          :value="props.state.estimated_duration"
          @input="updateField('estimated_duration', ($event.target as HTMLInputElement).value)"
        >
        <span>{{ t('editor.estimatedDurationLabel') }}</span>
      </label>
    </fieldset>

    <!-- Ingredients (recipe only) -->
    <fieldset v-if="props.state.type === 'recipe'" class="fieldset">
      <legend class="fieldset-legend">
        {{ t('editor.ingredientsLabel') }}
      </legend>

      <label class="floating-label">
        <input
          type="text"
          :placeholder="t('editor.ingredientsPlaceholder')"
          class="input w-full"
          :value="props.state.ingredients"
          @input="updateField('ingredients', ($event.target as HTMLInputElement).value)"
        >
        <span>{{ t('editor.ingredientsLabel') }}</span>
      </label>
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
              { key: 'media', label: t('editor.addImage') },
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
            class="select select-sm w-full"
            :value="step.instruction"
            @change="updateStep(index, 'instruction', ($event.target as HTMLSelectElement).value)"
          >
            <option value="">{{ t('editor.nestedInstructionNone') }}</option>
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
          <div v-if="step.image" class="relative">
            <img :src="step.image" :alt="t('editor.stepMediaAlt')" class="max-h-32 rounded-box">
            <button
              class="btn btn-xs btn-circle btn-error absolute -top-2 -right-2"
              @click="removeStepMedia(index, 'image')"
            >
              <IconTrash />
            </button>
          </div>

          <div v-if="step.video" class="relative">
            <video :src="step.video" controls class="max-h-32 rounded-box" />
            <button
              class="btn btn-xs btn-circle btn-error absolute -top-2 -right-2"
              @click="removeStepMedia(index, 'video')"
            >
              <IconTrash />
            </button>
          </div>

          <input
            type="file"
            accept="image/*,video/*"
            class="file-input file-input-sm w-full"
            @change="handleMediaUpload(index, $event)"
          >
          <button type="button" class="btn btn-xs btn-ghost" @click="removeField(index, 'media')">
            <IconTrash />
            {{ t('editor.removeImage') }}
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
