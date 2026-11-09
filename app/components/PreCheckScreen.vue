<script setup lang="ts">
import type { PreCheckState } from '~/lib/playback/precheck';
import { computed, ref } from 'vue';
import IconArrowLeft from '~icons/tabler/arrow-left';
import { getUnresolvedPreCheckItemIds } from '~/lib/playback/precheck';

const props = defineProps<{
  instructionName: string;
  state: PreCheckState;
  canProceed: boolean;
}>();

const emit = defineEmits<{
  confirm: [itemId: string];
  skipOptional: [itemId: string];
  unskipOptional: [itemId: string];
  acknowledge: [itemId: string];
  unconfirm: [itemId: string];
  unacknowledge: [itemId: string];
  start: [restart: boolean];
  exit: [];
}>();

const { t } = useI18n();

const showError = ref(false);
const errorItems = ref<string[]>([]);

const unresolvedItemIds = computed(() => getUnresolvedPreCheckItemIds(props.state));

function handleStart() {
  if (unresolvedItemIds.value.length > 0) {
    showError.value = true;
    errorItems.value = unresolvedItemIds.value;
    return;
  }
  showError.value = false;
  emit('start', false);
}

function isHighlighted(itemId: string) {
  return showError.value && errorItems.value.includes(itemId);
}
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-6 p-6">
    <h2 class="text-2xl font-bold text-center">
      {{ t('precheck.screenTitle', { name: props.instructionName }) }}
    </h2>
    <p class="text-base-content/70 text-center">
      {{ t('precheck.screenDescription') }}
    </p>

    <div v-if="props.state.items.length === 0" class="text-base-content/50 text-center">
      {{ t('precheck.noItemsRequired') }}
    </div>

    <div v-if="showError" class="alert alert-error w-full max-w-md">
      <div class="flex flex-col gap-2">
        <span>{{ t('precheck.incompleteError') }}</span>
      </div>
    </div>

    <div class="w-full max-w-lg space-y-2 @container">
      <div
        v-for="item in props.state.items"
        :key="item.id"
        class="flex flex-col gap-2 rounded-box border p-3 @lg:flex-row @lg:items-center @lg:gap-3"
        :class="isHighlighted(item.id) ? 'border-error bg-error/10' : 'border-base-300'"
      >
        <label class="flex min-w-0 cursor-pointer items-center gap-3 @lg:flex-1">
          <input
            type="checkbox"
            class="checkbox checkbox-sm"
            :checked="props.state.confirmedItemIds.includes(item.id)"
            @change="
              props.state.confirmedItemIds.includes(item.id)
                ? emit('unconfirm', item.id)
                : emit('confirm', item.id)
            "
          >
          <span class="min-w-0 font-medium wrap-break-word">{{ item.name }}</span>
        </label>
        <div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 pl-9 @lg:justify-start @lg:pl-0">
          <span class="badge badge-sm badge-ghost">{{ item.type === 'tool' ? t('precheck.toolsLabel') : t('precheck.ingredientsLabel') }}</span>
          <span v-if="!item.required" class="badge badge-sm badge-soft badge-primary">{{ t('precheck.optionalLabel') }}</span>
          <span v-if="props.state.skippedItemIds.includes(item.id)" class="badge badge-sm badge-ghost">{{ t('precheck.optionalSkipped') }}</span>
          <button
            v-if="item.required"
            class="btn btn-xs btn-ghost shrink-0"
            :class="props.state.acknowledgedMissingItemIds.includes(item.id) ? 'btn-warning' : ''"
            @click="
              props.state.acknowledgedMissingItemIds.includes(item.id)
                ? emit('unacknowledge', item.id)
                : emit('acknowledge', item.id)
            "
          >
            {{ props.state.acknowledgedMissingItemIds.includes(item.id) ? t('precheck.missingAcknowledged') : t('precheck.markMissing') }}
          </button>
          <button
            v-else
            class="btn btn-xs btn-ghost shrink-0"
            @click="
              props.state.skippedItemIds.includes(item.id)
                ? emit('unskipOptional', item.id)
                : emit('skipOptional', item.id)
            "
          >
            {{ props.state.skippedItemIds.includes(item.id) ? t('precheck.undoSkip') : t('precheck.skipOptional') }}
          </button>
        </div>
      </div>
    </div>

    <div class="flex gap-3">
      <button class="btn btn-ghost" @click="emit('exit')">
        <IconArrowLeft class="h-4 w-4" />
        {{ t('app.back') }}
      </button>
      <button class="btn btn-primary" @click="handleStart">
        {{ t('app.start') }}
      </button>
    </div>
  </div>
</template>
