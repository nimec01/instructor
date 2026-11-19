<script setup lang="ts">
import type { InstructionRecord } from '~/lib/instruction-store/types';
import type { SharingGroupSummary } from '~/lib/sharing-groups';
import { computed, onMounted, ref, watch } from 'vue';
import IconArrowLeft from '~icons/tabler/arrow-left';
import IconCopy from '~icons/tabler/copy';
import IconDeviceFloppy from '~icons/tabler/device-floppy';
import IconTrash from '~icons/tabler/trash';
import { useEditor } from '~/composables/use-editor';
import { saveErrorMessageKey } from '~/lib/editor/save-feedback';

type EditInstructionRecord = Pick<InstructionRecord, 'instruction' | 'yaml' | 'allowReference' | 'permissions'> & {
  inUse?: boolean;
};

definePageMeta({
  layout: 'app-shell',
  layoutProps: { title: 'app.editInstruction', navigationSection: 'instructions' },
});

const route = useRoute();
const router = useRouter();
const { t } = useI18n();
const localePath = useLocalePath();
const id = computed(() => route.params.id as string);
const duplicateNestedWarningCount = computed(() => {
  const rawCount = Array.isArray(route.query.nestedWarning)
    ? route.query.nestedWarning[0]
    : route.query.nestedWarning;
  const count = Number(rawCount);
  return Number.isSafeInteger(count) && count > 0
    ? count
    : 0;
});

const loading = ref(true);
const instructionName = ref('');
const fetchError = ref<string | null>(null);
const saveError = ref<string | null>(null);
const canEdit = ref(true);
const canDuplicate = ref(true);
const canDelete = ref(true);
const instructionInUse = ref(false);
const canManageSharing = ref(false);
const canManageReferencePermission = ref(true);
const sharingVisible = ref(false);

interface AudienceActions {
  view: boolean;
  edit: boolean;
  duplicate: boolean;
}

interface InstructionAudienceGrants {
  public: AudienceActions;
  registeredUsers: AudienceActions;
  groups: Record<string, AudienceActions>;
}

interface InstructionSharingPatch extends Partial<InstructionAudienceGrants> {
  allowReference?: boolean;
}

interface SavedInstructionSharing extends InstructionAudienceGrants {
  allowReference: boolean;
}

function emptySharing(): InstructionAudienceGrants {
  return {
    public: { view: false, edit: false, duplicate: false },
    registeredUsers: { view: false, edit: false, duplicate: false },
    groups: {},
  };
}

const sharing = ref<InstructionAudienceGrants>(emptySharing());
const originalSharing = ref<InstructionAudienceGrants>(emptySharing());
const sharingGroups = ref<SharingGroupSummary[]>([]);
const sharingError = ref<string | null>(null);
const savingSharing = ref(false);
const pendingSharingPatch = ref<InstructionSharingPatch | null>(null);
const sharingNestedWarningCount = ref(0);
const grantableNestedInstructionCount = ref(0);
const ungrantableNestedInstructionCount = ref(0);
const originalAllowReference = ref(false);

const editor = useEditor();
useUnsavedChangesGuard(editor.hasUnsavedChanges, t('app.unsavedChangesWarning'));

watch(sharing, () => {
  pendingSharingPatch.value = null;
  sharingNestedWarningCount.value = 0;
  grantableNestedInstructionCount.value = 0;
  ungrantableNestedInstructionCount.value = 0;
}, { deep: true });

function handleBack() {
  router.push(localePath(`/instructions`));
}

onMounted(async () => {
  try {
    const record = await $fetch<EditInstructionRecord>(`/api/instructions/${id.value}`);
    instructionName.value = record.instruction.name;
    instructionInUse.value = record.inUse ?? record.permissions?.inUse ?? false;
    if (record.permissions) {
      canEdit.value = record.permissions.edit;
      canDuplicate.value = record.permissions.duplicate;
      canDelete.value = record.permissions.delete;
      canManageSharing.value = record.permissions.manageSharing;
      canManageReferencePermission.value = record.permissions.manageSharing;
    }
    originalAllowReference.value = record.allowReference ?? false;
    editor.allowReference.value = originalAllowReference.value;
    if (!canEdit.value) {
      fetchError.value = t('editor.noEditPermission');
      return;
    }

    editor.updateYamlText(record.yaml);
    editor.switchToWizard();
    editor.markClean();
    if (canManageSharing.value) {
      const [currentSharing, groups] = await Promise.all([
        $fetch<InstructionAudienceGrants>(`/api/instructions/${id.value}/sharing`),
        $fetch<SharingGroupSummary[]>('/api/groups'),
      ]);
      sharingGroups.value = groups;
      for (const group of groups) {
        currentSharing.groups[group.id] ??= { view: false, edit: false, duplicate: false };
      }
      sharing.value = structuredClone(currentSharing);
      originalSharing.value = structuredClone(currentSharing);
    }
  } catch (e) {
    fetchError.value = e instanceof Error
      ? e.message
      : t('editor.loadErrorUnexpected');
  } finally {
    loading.value = false;
  }
});

function normalizeAudience(audience: 'public' | 'registeredUsers') {
  if (!sharing.value[audience].view) {
    sharing.value[audience].edit = false;
    sharing.value[audience].duplicate = false;
  }
}

function groupActions(groupId: string): AudienceActions {
  const existing = sharing.value.groups[groupId];
  if (existing)
    return existing;

  const actions = { view: false, edit: false, duplicate: false };
  sharing.value.groups[groupId] = actions;
  return actions;
}

function normalizeGroup(groupId: string) {
  const actions = groupActions(groupId);
  if (!actions.view) {
    actions.edit = false;
    actions.duplicate = false;
  }
}

function changedAudienceGrants(): Partial<InstructionAudienceGrants> {
  const changed: Partial<InstructionAudienceGrants> = {};
  for (const audience of ['public', 'registeredUsers'] as const) {
    if (JSON.stringify(sharing.value[audience]) !== JSON.stringify(originalSharing.value[audience]))
      changed[audience] = { ...sharing.value[audience] };
  }
  const changedGroups: Record<string, AudienceActions> = {};
  for (const group of sharingGroups.value) {
    const actions = groupActions(group.id);
    if (JSON.stringify(actions) !== JSON.stringify(originalSharing.value.groups[group.id] ?? emptySharing().groups[group.id]))
      changedGroups[group.id] = { ...actions };
  }
  if (Object.keys(changedGroups).length > 0)
    changed.groups = changedGroups;
  return changed;
}

function changedSharingPatch(): InstructionSharingPatch {
  const changed: InstructionSharingPatch = changedAudienceGrants();
  if (editor.allowReference.value !== originalAllowReference.value)
    changed.allowReference = editor.allowReference.value;
  return changed;
}

async function applySharing(patch: InstructionSharingPatch, includeNestedInstructions: boolean) {
  sharingError.value = null;
  savingSharing.value = true;
  try {
    const saved = await $fetch<SavedInstructionSharing>(`/api/instructions/${id.value}/sharing`, {
      method: 'PATCH',
      body: {
        ...patch,
        ...(includeNestedInstructions
          ? { includeNestedInstructions: true }
          : {}),
      },
    });
    sharing.value = structuredClone(saved);
    originalSharing.value = structuredClone(saved);
    originalAllowReference.value = saved.allowReference;
    editor.allowReference.value = saved.allowReference;
    editor.markReferencePermissionClean();
    pendingSharingPatch.value = null;
    sharingNestedWarningCount.value = 0;
    grantableNestedInstructionCount.value = 0;
    ungrantableNestedInstructionCount.value = 0;
  } catch (e) {
    sharingError.value = e instanceof Error
      ? e.message
      : t('editor.sharingSaveError');
  } finally {
    savingSharing.value = false;
  }
}

async function confirmSharing(includeNestedInstructions: boolean) {
  if (pendingSharingPatch.value)
    await applySharing(pendingSharingPatch.value, includeNestedInstructions);
}

async function saveSharing() {
  sharingError.value = null;
  pendingSharingPatch.value = null;
  sharingNestedWarningCount.value = 0;
  grantableNestedInstructionCount.value = 0;
  ungrantableNestedInstructionCount.value = 0;
  const changed = changedSharingPatch();
  if (Object.keys(changed).length === 0)
    return;

  const changedGrants = changedAudienceGrants();
  if (Object.keys(changedGrants).length === 0) {
    await applySharing(changed, false);
    return;
  }

  savingSharing.value = true;
  try {
    const preview = await $fetch<{
      inaccessibleNestedInstructionCount: number;
      grantableNestedInstructionCount: number;
      ungrantableNestedInstructionCount: number;
    }>(`/api/instructions/${id.value}/sharing-check`, {
      method: 'POST',
      body: changedGrants,
    });
    if (preview.inaccessibleNestedInstructionCount > 0) {
      pendingSharingPatch.value = changed;
      sharingNestedWarningCount.value = preview.inaccessibleNestedInstructionCount;
      grantableNestedInstructionCount.value = preview.grantableNestedInstructionCount;
      ungrantableNestedInstructionCount.value = preview.ungrantableNestedInstructionCount;
      return;
    }

    await applySharing(changed, false);
  } catch (e) {
    sharingError.value = e instanceof Error
      ? e.message
      : t('editor.sharingSaveError');
  } finally {
    savingSharing.value = false;
  }
}

async function handleSave() {
  saveError.value = null;
  const result = await editor.save(
    id.value,
    canManageReferencePermission.value
      ? editor.allowReference.value
      : undefined,
  );
  if (result.ok) {
    router.push(localePath(`/instruction/${id.value}`));
    return;
  }

  const messageKey = saveErrorMessageKey(result.error.code);
  if (messageKey)
    saveError.value = t(messageKey);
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
    editor.markClean();
    router.push(localePath('/instructions'));
  } catch (e) {
    deleteError.value = e instanceof Error
      ? e.message
      : t('editor.deleteErrorUnexpected');
  } finally {
    deleting.value = false;
  }
}

useHead({
  title: computed(() => t('app.editTitle', { name: instructionName.value || id.value })),
});
</script>

<template>
  <div>
    <main id="main-content" class="flex flex-col items-center gap-4 p-6">
      <div class="w-full max-w-2xl space-y-4">
        <header class="flex flex-col gap-3 pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div class="min-w-0">
            <button class="btn btn-ghost btn-sm -ml-3" @click="handleBack">
              <IconArrowLeft class="h-4 w-4" />
              {{ t('app.back') }}
            </button>
          </div>
          <div class="flex flex-wrap gap-2 sm:justify-end">
            <button
              v-if="canDuplicate"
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
              v-if="canDelete"
              class="btn btn-ghost btn-sm"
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
        </header>
      </div>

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
        <div v-if="saveError" role="alert" class="alert alert-error">
          <span>{{ saveError }}</span>
        </div>
        <div v-if="duplicateNestedWarningCount" role="status" class="alert alert-warning">
          <span>{{ t('editor.duplicateNestedAccessWarning', { count: duplicateNestedWarningCount }) }}</span>
        </div>
        <div v-if="duplicateError" role="status" aria-live="polite" class="alert alert-error">
          <span>{{ duplicateError }}</span>
        </div>
        <button
          v-if="canManageSharing"
          type="button"
          class="btn justify-start"
          aria-controls="instruction-sharing-controls"
          :aria-expanded="sharingVisible"
          @click="sharingVisible = !sharingVisible"
        >
          {{ t('editor.sharingOptions') }}
        </button>
        <section
          v-if="canManageSharing && sharingVisible"
          id="instruction-sharing-controls"
          class="card card-border bg-base-200"
        >
          <div class="card-body">
            <h2 class="card-title">
              {{ t('editor.sharingTitle') }}
            </h2>
            <p class="text-sm text-base-content/70">
              {{ t('editor.sharingDescription') }}
            </p>
            <fieldset v-if="canManageReferencePermission" class="fieldset rounded-box border border-base-300 p-4 bg-base-100">
              <label class="label cursor-pointer justify-start gap-3">
                <input
                  type="checkbox"
                  class="checkbox"
                  :checked="editor.allowReference.value"
                  @change="editor.updateAllowReference(($event.target as HTMLInputElement).checked)"
                >
                <span class="whitespace-normal">{{ t('editor.allowReference') }}</span>
              </label>
              <p class="text-sm text-base-content/70">
                {{ t('editor.allowReferenceDescription') }}
              </p>
            </fieldset>

            <div class="grid gap-4 sm:grid-cols-2">
              <fieldset class="fieldset rounded-box border border-base-300 p-4 bg-base-100">
                <legend class="fieldset-legend">
                  {{ t('editor.publicAudience') }}
                </legend>
                <label class="label cursor-pointer justify-start gap-3">
                  <input v-model="sharing.public.view" type="checkbox" class="checkbox" @change="normalizeAudience('public')">
                  <span>{{ t('editor.shareView') }}</span>
                </label>
                <label class="label cursor-pointer justify-start gap-3">
                  <input v-model="sharing.public.edit" type="checkbox" class="checkbox" :disabled="!sharing.public.view">
                  <span>{{ t('editor.shareEdit') }}</span>
                </label>
                <label class="label cursor-pointer justify-start gap-3">
                  <input v-model="sharing.public.duplicate" type="checkbox" class="checkbox" :disabled="!sharing.public.view">
                  <span>{{ t('editor.shareDuplicate') }}</span>
                </label>
              </fieldset>

              <fieldset class="fieldset rounded-box border border-base-300 p-4 bg-base-100">
                <legend class="fieldset-legend">
                  {{ t('editor.registeredUsersAudience') }}
                </legend>
                <label class="label cursor-pointer justify-start gap-3">
                  <input v-model="sharing.registeredUsers.view" type="checkbox" class="checkbox" @change="normalizeAudience('registeredUsers')">
                  <span>{{ t('editor.shareView') }}</span>
                </label>
                <label class="label cursor-pointer justify-start gap-3">
                  <input v-model="sharing.registeredUsers.edit" type="checkbox" class="checkbox" :disabled="!sharing.registeredUsers.view">
                  <span>{{ t('editor.shareEdit') }}</span>
                </label>
                <label class="label cursor-pointer justify-start gap-3">
                  <input v-model="sharing.registeredUsers.duplicate" type="checkbox" class="checkbox" :disabled="!sharing.registeredUsers.view">
                  <span>{{ t('editor.shareDuplicate') }}</span>
                </label>
              </fieldset>

              <h3 class="col-span-full font-semibold">
                {{ t('editor.sharingGroupsAudience') }}
              </h3>
              <p v-if="sharingGroups.length === 0" class="col-span-full text-sm text-base-content/70">
                {{ t('editor.noSharingGroups') }}
              </p>
              <fieldset
                v-for="group in sharingGroups"
                :key="group.id"
                class="fieldset rounded-box border border-base-300 p-4 bg-base-100"
              >
                <legend class="fieldset-legend">
                  {{ group.name }}
                </legend>
                <label class="label cursor-pointer justify-start gap-3">
                  <input v-model="groupActions(group.id).view" type="checkbox" class="checkbox" @change="normalizeGroup(group.id)">
                  <span>{{ t('editor.shareView') }}</span>
                </label>
                <label class="label cursor-pointer justify-start gap-3">
                  <input v-model="groupActions(group.id).edit" type="checkbox" class="checkbox" :disabled="!groupActions(group.id).view">
                  <span>{{ t('editor.shareEdit') }}</span>
                </label>
                <label class="label cursor-pointer justify-start gap-3">
                  <input v-model="groupActions(group.id).duplicate" type="checkbox" class="checkbox" :disabled="!groupActions(group.id).view">
                  <span>{{ t('editor.shareDuplicate') }}</span>
                </label>
              </fieldset>
            </div>

            <div v-if="sharingError" role="alert" class="alert alert-error">
              <span>{{ sharingError }}</span>
            </div>
            <div v-if="sharingNestedWarningCount" role="alert" class="alert alert-warning">
              <span>{{ t('editor.nestedSharingWarning', { count: sharingNestedWarningCount }) }}</span>
              <span v-if="ungrantableNestedInstructionCount">
                {{ t('editor.nestedSharingOwnerRequired', { count: ungrantableNestedInstructionCount }) }}
              </span>
              <div class="flex flex-wrap gap-2">
                <button class="btn btn-sm" :disabled="savingSharing" @click="confirmSharing(false)">
                  {{ t('editor.applySharingOnly') }}
                </button>
                <button
                  v-if="grantableNestedInstructionCount"
                  class="btn btn-sm btn-primary"
                  :disabled="savingSharing"
                  @click="confirmSharing(true)"
                >
                  {{ t('editor.applySharingWithNested', { count: grantableNestedInstructionCount }) }}
                </button>
              </div>
            </div>
            <div class="card-actions justify-end">
              <button class="btn" :disabled="savingSharing || Boolean(pendingSharingPatch) || Object.keys(changedSharingPatch()).length === 0" @click="saveSharing">
                <span v-if="savingSharing" class="loading loading-spinner loading-xs" />
                {{ t('editor.saveSharing') }}
              </button>
            </div>
          </div>
        </section>
        <InstructionAuthoring
          :editor="editor"
          :is-new="false"
          :exclude-id="id"
          @update:preview-urls="editor.mediaPreviewUrls.value = $event"
        />
      </div>
    </main>

    <!-- Delete confirmation -->
    <dialog ref="deleteModal" aria-labelledby="delete-instruction-title" class="modal">
      <div class="modal-box">
        <h3 id="delete-instruction-title" class="text-lg font-bold">
          {{ t('app.deleteDialogTitle') }}
        </h3>
        <p class="py-4">
          {{ t('app.deleteDialogDescription') }}
        </p>
        <p v-if="instructionInUse" class="alert alert-warning mb-4">
          {{ t('app.deleteReferencedWarning') }}
        </p>

        <div v-if="deleteError" class="alert alert-error mb-4">
          <span>{{ deleteError }}</span>
        </div>

        <div class="modal-action">
          <form method="dialog">
            <button class="btn" :disabled="deleting" autofocus>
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
