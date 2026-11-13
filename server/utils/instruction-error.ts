import type { StoreErrorCode } from '~/lib/instruction-store/service';

const INSTRUCTION_ERROR_MESSAGES: Record<StoreErrorCode, string> = {
  missing_yaml: 'Instruction YAML is required',
  invalid_yaml: 'Instruction YAML is not valid',
  not_found: 'Instruction not found',
  media_invalid: 'One or more media assets are unavailable or not staged for this draft',
  unresolved_reference: 'A referenced instruction ID does not exist',
  invalid_nested_instruction: 'A referenced instruction contains invalid YAML',
  reference_permission_denied: 'A nested instruction is no longer available for reference',
  cyclic_reference: 'Nested instruction references cannot form a cycle',
  in_use: 'This instruction is in use',
};

export function instructionErrorMessage(code: StoreErrorCode): string {
  return INSTRUCTION_ERROR_MESSAGES[code];
}
