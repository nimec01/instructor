export type SaveErrorMessageKey
  = | 'editor.saveErrorInvalidYaml'
    | 'editor.saveErrorUnresolvedReference'
    | 'editor.saveErrorReferencePermissionDenied'
    | 'editor.saveErrorCyclicReference'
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
    case 'reference_permission_denied':
      return 'editor.saveErrorReferencePermissionDenied';
    case 'cyclic_reference':
      return 'editor.saveErrorCyclicReference';
    case 'invalid_nested_instruction':
      return 'editor.saveErrorInvalidNestedInstruction';
    default:
      return 'editor.saveErrorUnexpected';
  }
}
