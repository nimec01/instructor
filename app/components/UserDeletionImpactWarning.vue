<script setup lang="ts">
import type { UserDeletionImpact } from '~/lib/user-deletion';

defineProps<{
  impact: UserDeletionImpact;
  title: string;
  warning: string;
  confirmLabel: string;
  isDisabled: boolean;
}>();

const emit = defineEmits<{
  cancel: [];
  confirm: [];
}>();

const { t } = useI18n();
</script>

<template>
  <section role="alert" class="alert alert-warning alert-vertical">
    <div class="w-full space-y-3">
      <h2 class="font-bold">
        {{ title }}
      </h2>
      <p>{{ warning }}</p>
      <div>
        <h3 class="font-semibold">
          {{ t('adminUsers.ownedInstructions') }}
        </h3>
        <ul class="list-inside list-disc">
          <li v-for="instruction in impact.instructions" :key="instruction.id">
            {{ instruction.name }}
            <span v-if="instruction.audiences.length || instruction.groups.length" class="block">
              {{ t('adminUsers.instructionAccessLoss') }}
              <span v-if="instruction.audiences.includes('public')">{{ t('adminUsers.publicAudience') }}</span>
              <span v-if="instruction.audiences.includes('registered-users')">{{ t('adminUsers.registeredAudience') }}</span>
              <span v-if="instruction.groups.length">{{ instruction.groups.map(group => group.name).join(', ') }}</span>
            </span>
          </li>
          <li v-if="impact.instructions.length === 0" class="list-none">
            {{ t('adminUsers.none') }}
          </li>
        </ul>
      </div>
      <div>
        <h3 class="font-semibold">
          {{ t('adminUsers.ownedGroups') }}
        </h3>
        <ul class="list-inside list-disc">
          <li v-for="group in impact.ownedGroups" :key="group.id">
            <strong>{{ group.name }}</strong>
            <span v-if="group.members.length">
              {{ t('adminUsers.membersRemoved') }}:
              {{ group.members.map(member => `${member.name} (@${member.username})`).join(', ') }}
            </span>
            <span v-else>{{ t('adminUsers.noMembers') }}</span>
            <span v-if="group.grantedInstructions.length" class="block">
              {{ t('adminUsers.groupAccessLoss') }}
              {{ group.grantedInstructions.map(instruction => instruction.name).join(', ') }}
            </span>
          </li>
          <li v-if="impact.ownedGroups.length === 0" class="list-none">
            {{ t('adminUsers.none') }}
          </li>
        </ul>
      </div>
      <div v-if="impact.memberships.length">
        <h3 class="font-semibold">
          {{ t('adminUsers.groupsLeaving') }}
        </h3>
        <ul class="list-inside list-disc">
          <li v-for="group in impact.memberships" :key="group.id">
            {{ group.name }}
            <span v-if="group.grantedInstructions.length">
              - {{ t('adminUsers.accessLoss') }}:
              {{ group.grantedInstructions.map(instruction => instruction.name).join(', ') }}
            </span>
          </li>
        </ul>
      </div>
    </div>
    <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <button class="btn btn-sm" :disabled="isDisabled" @click="emit('cancel')">
        {{ t('app.cancel') }}
      </button>
      <button class="btn btn-error btn-sm" :disabled="isDisabled" @click="emit('confirm')">
        {{ confirmLabel }}
      </button>
    </div>
  </section>
</template>
