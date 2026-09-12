<script setup lang="ts">
import IconCheck from '~icons/tabler/check';

defineProps<{
  modelValue: string;
  errors: string[];
}>();

const emit = defineEmits<{
  'update:modelValue': [value: string];
  'validate': [];
}>();

const { t } = useI18n();
</script>

<template>
  <div class="space-y-3">
    <textarea
      class="textarea h-96 font-mono text-sm w-full"
      placeholder="{{ t('editor.yamlPlaceholder') }}"
      :value="modelValue"
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    />

    <button class="btn btn-sm btn-outline" @click="emit('validate')">
      <IconCheck class="h-4 w-4" />
      {{ t('editor.validate') }}
    </button>

    <div v-if="errors.length > 0" class="alert alert-error">
      <ul class="list-disc list-inside">
        <li v-for="(error, index) in errors" :key="index" class="text-sm">
          {{ error }}
        </li>
      </ul>
    </div>
  </div>
</template>
