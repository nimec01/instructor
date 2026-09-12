<script setup lang="ts">
import type { WizardState, WizardStep } from '~/lib/editor/types';
import IconBrush from '~icons/tabler/brush';
import IconChefHat from '~icons/tabler/chef-hat';
import IconPlus from '~icons/tabler/plus';
import IconTrash from '~icons/tabler/trash';
import IconX from '~icons/tabler/x';

const props = defineProps<{
  state: WizardState;
  isNew: boolean;
}>();

const emit = defineEmits<{
  'update:state': [state: WizardState];
  'addStep': [];
  'removeStep': [index: number];
  'applyTemplate': [template: 'recipe' | 'chore'];
}>();

function updateField<K extends keyof WizardState>(field: K, value: WizardState[K]) {
  emit('update:state', { ...props.state, [field]: value });
}

function updateStep(index: number, field: keyof WizardStep, value: string | boolean) {
  const steps = props.state.steps.map((step, i) =>
    i === index ? { ...step, [field]: value } : step,
  );
  emit('update:state', { ...props.state, steps });
}

async function handleMediaUpload(index: number, event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file)
    return;

  const dataUrl = await readFileAsDataUrl(file);
  const field = file.type.startsWith('video/') ? 'video' : 'image';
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
        Recipe template
      </button>
      <button class="btn btn-sm btn-outline" @click="emit('applyTemplate', 'chore')">
        <IconBrush class="h-4 w-4" />
        Chore template
      </button>
    </div>

    <!-- Basic fields -->
    <fieldset class="fieldset">
      <legend class="fieldset-legend">
        Basic information
      </legend>

      <label class="floating-label">
        <input
          type="text"
          placeholder="Instruction ID"
          class="input w-full"
          :value="props.state.id"
          :disabled="!props.isNew"
          @input="updateField('id', ($event.target as HTMLInputElement).value)"
        >
        <span>ID</span>
      </label>

      <label class="floating-label mt-3">
        <input
          type="text"
          placeholder="Instruction name"
          class="input w-full"
          :value="props.state.name"
          @input="updateField('name', ($event.target as HTMLInputElement).value)"
        >
        <span>Name</span>
      </label>

      <label class="floating-label mt-3">
        <select
          class="select w-full"
          :value="props.state.type"
          @change="updateField('type', ($event.target as HTMLSelectElement).value)"
        >
          <option value="">Generic (no type)</option>
          <option value="recipe">Recipe</option>
        </select>
        <span>Type</span>
      </label>

      <label class="floating-label mt-3">
        <input
          type="text"
          placeholder="Comma-separated tags"
          class="input w-full"
          :value="props.state.tags"
          @input="updateField('tags', ($event.target as HTMLInputElement).value)"
        >
        <span>Tags</span>
      </label>

      <label class="floating-label mt-3">
        <input
          type="text"
          placeholder="Comma-separated tools"
          class="input w-full"
          :value="props.state.tools"
          @input="updateField('tools', ($event.target as HTMLInputElement).value)"
        >
        <span>Tools</span>
      </label>

      <label class="floating-label mt-3">
        <input
          type="text"
          placeholder="e.g. 10m, 1h30m"
          class="input w-full"
          :value="props.state.estimated_duration"
          @input="updateField('estimated_duration', ($event.target as HTMLInputElement).value)"
        >
        <span>Estimated duration</span>
      </label>
    </fieldset>

    <!-- Ingredients (recipe only) -->
    <fieldset v-if="props.state.type === 'recipe'" class="fieldset">
      <legend class="fieldset-legend">
        Ingredients
      </legend>

      <label class="floating-label">
        <input
          type="text"
          placeholder="Comma-separated ingredients"
          class="input w-full"
          :value="props.state.ingredients"
          @input="updateField('ingredients', ($event.target as HTMLInputElement).value)"
        >
        <span>Ingredients</span>
      </label>
    </fieldset>

    <!-- Steps -->
    <fieldset class="fieldset">
      <legend class="fieldset-legend">
        Steps
      </legend>

      <div
        v-for="(step, index) in props.state.steps"
        :key="index"
        class="rounded-box border border-base-300 p-4 space-y-3"
      >
        <div class="flex items-center justify-between">
          <span class="font-medium">Step {{ index + 1 }}</span>
          <button
            v-if="props.state.steps.length > 1"
            class="btn btn-xs btn-ghost btn-error"
            @click="emit('removeStep', index)"
          >
            <IconTrash class="h-4 w-4" />
            Remove
          </button>
        </div>

        <label class="floating-label">
          <input
            type="text"
            placeholder="Step ID"
            class="input input-sm w-full"
            :value="step.id"
            @input="updateStep(index, 'id', ($event.target as HTMLInputElement).value)"
          >
          <span>ID</span>
        </label>

        <label class="floating-label">
          <input
            type="text"
            placeholder="Step text"
            class="input input-sm w-full"
            :value="step.text"
            @input="updateStep(index, 'text', ($event.target as HTMLInputElement).value)"
          >
          <span>Text</span>
        </label>

        <div class="flex flex-wrap gap-3">
          <label class="floating-label flex-1 min-w-30">
            <input
              type="text"
              placeholder="Duration (e.g. 5m)"
              class="input input-sm w-full"
              :value="step.duration"
              @input="updateStep(index, 'duration', ($event.target as HTMLInputElement).value)"
            >
            <span>Duration</span>
          </label>

          <label class="floating-label flex-1 min-w-30">
            <input
              type="text"
              placeholder="Group name"
              class="input input-sm w-full"
              :value="step.group"
              @input="updateStep(index, 'group', ($event.target as HTMLInputElement).value)"
            >
            <span>Group</span>
          </label>

          <label class="floating-label flex-1 min-w-30">
            <input
              type="text"
              placeholder="Nested instruction ID"
              class="input input-sm w-full"
              :value="step.instruction"
              @input="updateStep(index, 'instruction', ($event.target as HTMLInputElement).value)"
            >
            <span>Nested instruction</span>
          </label>
        </div>

        <div class="flex flex-wrap gap-4">
          <label class="flex items-center gap-2">
            <input
              type="checkbox"
              class="checkbox checkbox-sm"
              :checked="step.optional"
              @change="updateStep(index, 'optional', ($event.target as HTMLInputElement).checked)"
            >
            <span class="text-sm">Optional</span>
          </label>

          <label class="flex items-center gap-2">
            <input
              type="checkbox"
              class="checkbox checkbox-sm"
              :checked="step.sync_end"
              @change="updateStep(index, 'sync_end', ($event.target as HTMLInputElement).checked)"
            >
            <span class="text-sm">Sync end</span>
          </label>
        </div>

        <!-- Media -->
        <div class="space-y-2">
          <div v-if="step.image" class="relative">
            <img :src="step.image" alt="Step media" class="max-h-32 rounded-box">
            <button
              class="btn btn-xs btn-circle btn-error absolute -top-2 -right-2"
              @click="removeStepMedia(index, 'image')"
            >
              <IconX class="h-3 w-3" />
            </button>
          </div>

          <div v-if="step.video" class="relative">
            <video :src="step.video" controls class="max-h-32 rounded-box" />
            <button
              class="btn btn-xs btn-circle btn-error absolute -top-2 -right-2"
              @click="removeStepMedia(index, 'video')"
            >
              <IconX class="h-3 w-3" />
            </button>
          </div>

          <input
            type="file"
            accept="image/*,video/*"
            class="file-input file-input-sm w-full"
            @change="handleMediaUpload(index, $event)"
          >
        </div>
      </div>

      <button class="btn btn-sm btn-outline" @click="emit('addStep')">
        <IconPlus class="h-4 w-4" />
        Add step
      </button>
    </fieldset>
  </div>
</template>
