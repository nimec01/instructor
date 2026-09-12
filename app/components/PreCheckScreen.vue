<script setup lang="ts">
import type { PreCheckState } from '~/lib/playback/precheck';
import IconArrowLeft from '~icons/tabler/arrow-left';

const props = defineProps<{
  instructionName: string;
  state: PreCheckState;
  canProceed: boolean;
}>();

const emit = defineEmits<{
  confirm: [name: string];
  acknowledge: [name: string];
  unconfirm: [name: string];
  unacknowledge: [name: string];
  start: [restart: boolean];
  exit: [];
}>();

const { t } = useI18n();
</script>

<template>
  <div class="flex flex-col items-center justify-center gap-6 p-6">
    <h2 class="text-2xl font-bold">
      {{ t('precheck.screenTitle', { name: props.instructionName }) }}
    </h2>
    <p class="text-base-content/70">
      {{ t('precheck.screenDescription') }}
    </p>

    <div v-if="props.state.items.length === 0" class="text-base-content/50">
      {{ t('precheck.noItemsRequired') }}
    </div>

    <div class="w-full max-w-md space-y-2">
      <div
        v-for="item in props.state.items"
        :key="item.name"
        class="flex items-center gap-3 rounded-box border border-base-300 p-3"
      >
        <label class="flex flex-1 cursor-pointer items-center gap-3">
          <input
            type="checkbox"
            class="checkbox checkbox-sm"
            :checked="props.state.confirmedItems.includes(item.name)"
            @change="
              props.state.confirmedItems.includes(item.name)
                ? emit('unconfirm', item.name)
                : emit('confirm', item.name)
            "
          >
          <span class="font-medium">{{ item.name }}</span>
          <span class="badge badge-sm badge-ghost ml-2">{{ item.type === 'tool' ? t('precheck.toolsLabel') : t('precheck.ingredientsLabel') }}</span>
        </label>
        <button
          class="btn btn-xs btn-ghost"
          :class="props.state.acknowledgedMissing.includes(item.name) ? 'btn-warning' : ''"
          @click="
            props.state.acknowledgedMissing.includes(item.name)
              ? emit('unacknowledge', item.name)
              : emit('acknowledge', item.name)
          "
        >
          {{ props.state.acknowledgedMissing.includes(item.name) ? t('precheck.missingAcknowledged') : t('precheck.markMissing') }}
        </button>
      </div>
    </div>

    <div class="flex gap-3">
      <button class="btn btn-ghost" @click="emit('exit')">
        <IconArrowLeft class="h-4 w-4" />
        {{ t('app.back') }}
      </button>
      <button class="btn btn-primary" :disabled="!props.canProceed" @click="emit('start', false)">
        {{ t('app.start') }}
      </button>
    </div>
  </div>
</template>
