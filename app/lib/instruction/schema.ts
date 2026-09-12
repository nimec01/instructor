import { z } from 'zod';

import { DURATION_PATTERN } from './duration';

export const DurationString = z
  .string()
  .min(1, 'Duration must not be empty')
  .regex(DURATION_PATTERN, 'Duration must be in format like "10m", "1h30m", "45s", or "1h30m45s"')
  .brand<'DurationString'>();

// eslint-disable-next-line ts/no-redeclare
export type DurationString = z.infer<typeof DurationString>;

export const StepSchema = z
  .object({
    id: z.string(),
    text: z.string(),
    duration: DurationString.optional(),
    image: z.string().optional(),
    video: z.string().optional(),
    instruction: z.string().optional(),
    sync_end: z.boolean().optional(),
    group: z.string().optional(),
    optional: z.boolean().optional(),
  })
  .strict();

export type Step = z.infer<typeof StepSchema>;

export const MediaAssetSchema = z
  .object({
    image: z.string().optional(),
    video: z.string().optional(),
  })
  .strict();

export type MediaAsset = z.infer<typeof MediaAssetSchema>;

export const NestedInstructionRefSchema = z
  .object({
    path: z.string().optional(),
  })
  .strict();

export type NestedInstructionRef = z.infer<typeof NestedInstructionRefSchema>;

export const InstructionBaseSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.string().optional(),
  tags: z.array(z.string()).optional(),
  tools: z.array(z.string()).optional(),
  estimated_duration: DurationString.optional(),
  steps: z.array(StepSchema).min(1),
  media: z.record(z.string(), MediaAssetSchema).optional(),
  instructions: z.record(z.string(), NestedInstructionRefSchema).optional(),
});

export type InstructionBase = z.infer<typeof InstructionBaseSchema>;

// A generic instruction carries no `type` key. The parser rejects any
// non-`recipe` type value, so the schema forbids the key outright instead of
// mirroring the permissive `type: z.string().optional()` of the base schema.
export const GenericInstructionSchema = InstructionBaseSchema.omit({ type: true }).strict();

export type GenericInstruction = InstructionBase & { type?: undefined };

export const RecipeInstructionSchema = InstructionBaseSchema.extend({
  type: z.literal('recipe'),
  ingredients: z.array(z.string()).min(1),
}).strict();

export type RecipeInstruction = z.infer<typeof RecipeInstructionSchema>;

export type Instruction = GenericInstruction | RecipeInstruction;

// The set of documents that `parseInstruction` accepts as an instruction YAML
// file. The recipe branch and the generic branch are mutually exclusive.
export const InstructionYamlSchema = z.union([RecipeInstructionSchema, GenericInstructionSchema]);

export type InstructionYaml = z.infer<typeof InstructionYamlSchema>;

export const InstructionMapSchema = z.record(z.string(), InstructionBaseSchema);
