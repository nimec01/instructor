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
      return { ok: true, data: validated };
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
    return { ok: true, data: validated as Instruction };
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
