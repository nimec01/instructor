import type { EditorMode, EditorSaveResult, WizardState } from '~/lib/editor/types';
import { $fetch } from 'ofetch';
import { v7 as uuidv7 } from 'uuid';
import { computed, ref } from 'vue';
import { addStep, applyTemplate, createEmptyWizardState, removeStep, wizardToYaml, yamlToWizard } from '~/lib/editor/conversion';
import { parseInstruction } from '~/lib/instruction/yaml';

export function useEditor(existingYaml?: string) {
  const mode = ref<EditorMode>('wizard');
  const wizardState = ref<WizardState>(createEmptyWizardState());
  const yamlText = ref('');
  const errors = ref<string[]>([]);
  const saving = ref(false);
  const saved = ref(false);
  const hasUnsavedInstructionChanges = ref(false);
  const hasUnsavedReferencePermissionChanges = ref(false);
  const hasUnsavedChanges = computed(() => (
    hasUnsavedInstructionChanges.value || hasUnsavedReferencePermissionChanges.value
  ));
  const allowReference = ref(false);
  const draftId = ref(uuidv7());
  const mediaPreviewUrls = ref<Record<string, string>>({});

  if (existingYaml) {
    const result = yamlToWizard(existingYaml);
    if (result.ok) {
      wizardState.value = result.data;
      yamlText.value = existingYaml;
    }
  }

  const hasErrors = computed(() => errors.value.length > 0);

  function applyWizardTemplate(template: 'recipe' | 'chore') {
    wizardState.value = applyTemplate(template);
    errors.value = [];
    hasUnsavedInstructionChanges.value = true;
  }

  function switchToYaml() {
    yamlText.value = wizardToYaml(wizardState.value);
    errors.value = [];
    mode.value = 'yaml';
    return true;
  }

  function switchToWizard() {
    if (yamlText.value === wizardToYaml(wizardState.value)) {
      errors.value = [];
      mode.value = 'wizard';
      return true;
    }

    const result = yamlToWizard(yamlText.value);

    if (!result.ok) {
      errors.value = result.errors;
      mode.value = 'yaml';
      return false;
    }

    wizardState.value = result.data;
    errors.value = [];
    mode.value = 'wizard';
    return true;
  }

  function updateWizardState(updater: (state: WizardState) => void): void;
  function updateWizardState(nextState: WizardState): void;
  function updateWizardState(input: WizardState | ((state: WizardState) => void)): void {
    if (typeof input === 'function') {
      const copy = {
        ...wizardState.value,
        steps: wizardState.value.steps.map(s => ({ ...s })),
      };
      input(copy);
      wizardState.value = copy;
    } else {
      wizardState.value = input;
    }
    errors.value = [];
    hasUnsavedInstructionChanges.value = true;
  }

  function addWizardStep() {
    updateWizardState((state) => {
      const updated = addStep(state);
      state.steps = updated.steps;
    });
  }

  function removeWizardStep(index: number) {
    updateWizardState((state) => {
      const updated = removeStep(state, index);
      state.steps = updated.steps;
    });
  }

  function updateYamlText(text: string) {
    yamlText.value = text;
    errors.value = [];
    hasUnsavedInstructionChanges.value = true;
  }

  function updateAllowReference(allowed: boolean) {
    allowReference.value = allowed;
    hasUnsavedReferencePermissionChanges.value = true;
  }

  function markReferencePermissionClean() {
    hasUnsavedReferencePermissionChanges.value = false;
  }

  function markClean() {
    hasUnsavedInstructionChanges.value = false;
    markReferencePermissionClean();
  }

  function validateYaml() {
    const result = parseInstructionForValidation(yamlText.value);

    if (!result.ok) {
      errors.value = result.errors;
      return false;
    }

    errors.value = [];
    return true;
  }

  function clearErrors() {
    errors.value = [];
  }

  function getCurrentYaml(): string {
    if (mode.value === 'yaml')
      return yamlText.value;
    return wizardToYaml(wizardState.value);
  }

  async function save(instructionId: string | null, canBeReferenced?: boolean): Promise<EditorSaveResult> {
    const yaml = getCurrentYaml();
    const parsed = parseInstruction(yaml);

    if (!parsed.ok) {
      errors.value = formatValidationErrors(parsed.errors);
      return {
        ok: false,
        error: { code: 'validation_failed' },
      };
    }

    saving.value = true;
    saved.value = false;

    try {
      let result: EditorSaveResult;

      if (instructionId) {
        result = await updateInstructionApi(instructionId, yaml, draftId.value, canBeReferenced);
      } else {
        result = await createInstructionApi(yaml, draftId.value, canBeReferenced ?? false);
      }

      if (result.ok) {
        saved.value = true;
        markClean();
      }

      return result;
    } finally {
      saving.value = false;
    }
  }

  return {
    mode,
    wizardState,
    yamlText,
    errors,
    saving,
    saved,
    hasUnsavedChanges,
    allowReference,
    draftId,
    mediaPreviewUrls,
    hasErrors,
    applyWizardTemplate,
    switchToYaml,
    switchToWizard,
    updateWizardState,
    addWizardStep,
    removeWizardStep,
    updateYamlText,
    updateAllowReference,
    markReferencePermissionClean,
    validateYaml,
    clearErrors,
    markClean,
    getCurrentYaml,
    save,
  };
}

function formatValidationErrors(errors: { path: string; message: string }[]): string[] {
  return errors.map(e => `${e.path}: ${e.message}`);
}

function parseInstructionForValidation(yamlText: string): { ok: true } | { ok: false; errors: string[] } {
  const result = parseInstruction(yamlText);
  if (result.ok)
    return { ok: true };
  return {
    ok: false,
    errors: formatValidationErrors(result.errors),
  };
}

function errorCodeFromError(error: unknown): string {
  if (typeof error !== 'object' || error === null)
    return 'unknown';

  const responseError = error as {
    data?: { data?: { code?: unknown } };
    status?: number;
  };
  if (typeof responseError.data?.data?.code === 'string')
    return responseError.data.data.code;

  return responseError.status === 404
    ? 'not_found'
    : 'unknown';
}

async function createInstructionApi(yaml: string, draftId: string, allowReference: boolean): Promise<EditorSaveResult> {
  try {
    const record = await $fetch<{ id: string }>('/api/instructions', {
      method: 'POST',
      body: { yaml, draftId, allowReference },
    });
    return {
      ok: true,
      data: { id: record.id },
    };
  } catch (e: unknown) {
    return {
      ok: false,
      error: {
        code: errorCodeFromError(e),
      },
    };
  }
}

async function updateInstructionApi(
  id: string,
  yaml: string,
  draftId: string,
  allowReference?: boolean,
): Promise<EditorSaveResult> {
  try {
    await $fetch(`/api/instructions/${id}`, {
      method: 'PUT',
      body: {
        yaml,
        draftId,
        ...(allowReference !== undefined
          ? { allowReference }
          : {}),
      },
    });
    return {
      ok: true,
      data: { id },
    };
  } catch (e: unknown) {
    return {
      ok: false,
      error: {
        code: errorCodeFromError(e),
      },
    };
  }
}
