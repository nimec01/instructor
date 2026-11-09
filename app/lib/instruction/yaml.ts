import type { ZodError } from 'zod';
import type { Instruction } from './schema';
import { dump as dumpYaml, load as loadYaml } from 'js-yaml';
import {
  InstructionBaseSchema,
  RecipeInstructionSchema,
} from './schema';

export interface ValidationError {
  path: string;
  message: string;
}

export type InstructionResult
  = | { ok: true; data: Instruction }
    | { ok: false; errors: ValidationError[] };

function mapZodErrors(zodError: ZodError): ValidationError[] {
  return zodError.issues.map(issue => ({
    path: issue.path.join('.') || '(root)',
    message: issue.message,
  }));
}

function validateInstruction(instruction: Instruction): InstructionResult {
  const seenStepIds = new Set<string>();
  const seenGroupIds = new Set<string>();
  const errors: ValidationError[] = [];
  let previousGroupId: string | undefined;

  instruction.steps.forEach((step, index) => {
    if (step.id !== undefined && seenStepIds.has(step.id)) {
      errors.push({
        path: `steps.${index}.id`,
        message: `Step ID "${step.id}" must be unique within an instruction.`,
      });
    } else if (step.id !== undefined) {
      seenStepIds.add(step.id);
    }

    if (step.group !== undefined && step.group !== previousGroupId) {
      if (seenGroupIds.has(step.group)) {
        errors.push({
          path: `steps.${index}.group`,
          message: `Concurrent group "${step.group}" must be contiguous within an instruction.`,
        });
      } else {
        seenGroupIds.add(step.group);
      }
    }

    previousGroupId = step.group;
  });

  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, data: instruction };
}

export function serializeInstruction(instruction: Instruction): string {
  return dumpYaml(instruction, { lineWidth: -1, noRefs: true });
}

export function parseInstruction(yamlText: string): InstructionResult {
  let raw: unknown;

  try {
    raw = loadYaml(yamlText);
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : String(error);
    return {
      ok: false,
      errors: [
        { path: '(yaml)', message },
      ],
    };
  }

  if (raw === null || raw === undefined || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      ok: false,
      errors: [
        { path: '(root)', message: 'Instruction must be a YAML mapping, not a scalar or sequence.' },
      ],
    };
  }

  try {
    const record = raw as Record<string, unknown>;

    if (record.type === 'recipe') {
      const validated = RecipeInstructionSchema.parse(record);
      return validateInstruction(validated);
    }

    // Generic instruction: reject non-recipe type values
    if (record.type !== undefined && record.type !== null) {
      return {
        ok: false,
        errors: [
          { path: 'type', message: `Unrecognized instruction type "${record.type}". The "type" field is optional; omit it for a generic instruction, or use "recipe" for recipe-specific fields.` },
        ],
      };
    }

    const validated = InstructionBaseSchema.strict().parse(record);
    return validateInstruction(validated as Instruction);
  } catch (error) {
    if (error && typeof error === 'object' && 'issues' in error) {
      return {
        ok: false,
        errors: mapZodErrors(error as ZodError),
      };
    }
    throw error;
  }
}
