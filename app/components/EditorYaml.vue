<script setup lang="ts">
import IconCheck from '~icons/tabler/check';

defineProps<{
  modelValue: string;
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'validate': [];
}>();

const { t } = useI18n();
</script>

<template>
  <div class="space-y-3">
    <label for="instruction-yaml" class="sr-only">
      {{ t('editor.yaml') }}
    </label>
    <textarea
      id="instruction-yaml"
      name="yaml"
      autocomplete="off"
      spellcheck="false"
      class="textarea h-96 font-mono text-sm w-full"
      :placeholder="t('editor.yamlPlaceholder')"
      :value="modelValue"
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />

    <button class="btn btn-sm btn-outline" @click="emit('validate')">
      <IconCheck class="h-4 w-4" />
      {{ t('editor.validate') }}
    </button>
  </div>
</template>
