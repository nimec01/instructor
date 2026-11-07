export type SaveErrorMessageKey
  = | 'editor.saveErrorInvalidYaml'
    | 'editor.saveErrorUnexpected';

export function saveErrorMessageKey(errorCode: string): SaveErrorMessageKey | null {
  switch (errorCode) {
    case 'validation_failed':
      return null;
    case 'invalid_yaml':
      return 'editor.saveErrorInvalidYaml';
    default:
      return 'editor.saveErrorUnexpected';
  }
}
