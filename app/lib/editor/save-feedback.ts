export type SaveErrorMessageKey
  = | 'editor.saveErrorInvalidYaml'
    | 'editor.saveErrorUnresolvedReference'
    | 'editor.saveErrorInvalidNestedInstruction'
    | 'editor.saveErrorUnexpected';

export function saveErrorMessageKey(errorCode: string): SaveErrorMessageKey | null {
  switch (errorCode) {
    case 'validation_failed':
      return null;
    case 'invalid_yaml':
      return 'editor.saveErrorInvalidYaml';
    case 'unresolved_reference':
      return 'editor.saveErrorUnresolvedReference';
    case 'invalid_nested_instruction':
      return 'editor.saveErrorInvalidNestedInstruction';
    default:
      return 'editor.saveErrorUnexpected';
  }
}
