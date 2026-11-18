import { describe, expect, it } from 'vitest';
import { useEditor } from '~/composables/use-editor';

describe('useEditor', () => {
  it('marks reference permission changes as unsaved', () => {
    const editor = useEditor();

    expect(editor.allowReference.value).toBe(false);
    editor.updateAllowReference(true);

    expect(editor.allowReference.value).toBe(true);
    expect(editor.hasUnsavedChanges.value).toBe(true);
  });

  it('cleans saved reference permission without clearing unsaved instruction changes', () => {
    const editor = useEditor();

    editor.updateAllowReference(true);
    editor.markReferencePermissionClean();
    expect(editor.hasUnsavedChanges.value).toBe(false);

    editor.updateYamlText('name: Draft\nsteps:\n  - text: Draft step\n');
    editor.updateAllowReference(false);
    editor.markReferencePermissionClean();
    expect(editor.hasUnsavedChanges.value).toBe(true);
  });

  it('switches a recipe template to YAML without an ingredients validation error', () => {
    const editor = useEditor();
    editor.applyWizardTemplate('recipe');

    expect(editor.switchToYaml()).toBe(true);
    expect(editor.mode.value).toBe('yaml');
    expect(editor.errors.value).toEqual([]);
    expect(editor.validateYaml()).toBe(false);
    expect(editor.errors.value).toEqual([
      'ingredients: Invalid input: expected array, received undefined',
    ]);
  });

  it('switches to YAML when a recipe template has an ingredient', () => {
    const editor = useEditor();
    editor.applyWizardTemplate('recipe');
    editor.updateWizardState((state) => {
      state.ingredients.push({ name: 'Flour', optional: false });
    });

    expect(editor.switchToYaml()).toBe(true);
    expect(editor.yamlText.value).toContain('ingredients:');
  });

  it('switches an incomplete recipe draft back to the wizard', () => {
    const editor = useEditor();
    editor.applyWizardTemplate('recipe');
    editor.switchToYaml();

    expect(editor.switchToWizard()).toBe(true);
    expect(editor.mode.value).toBe('wizard');
    expect(editor.errors.value).toEqual([]);
  });

  it('applies edited valid YAML when switching back to the wizard', () => {
    const editor = useEditor();
    editor.applyWizardTemplate('recipe');
    editor.switchToYaml();
    editor.updateYamlText(`name: Pancakes
type: recipe
ingredients:
  - Flour
steps:
  - text: Mix the batter
`);

    expect(editor.switchToWizard()).toBe(true);
    expect(editor.wizardState.value.name).toBe('Pancakes');
    expect(editor.wizardState.value.ingredients).toEqual([
      { name: 'Flour', optional: false },
    ]);
  });
});
