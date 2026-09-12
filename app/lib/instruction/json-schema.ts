import { z } from 'zod';

import { InstructionYamlSchema } from './schema';

let cachedSchema: Record<string, unknown> | undefined;

export function getInstructionYamlJsonSchema(): Record<string, unknown> {
  // The generated schema is static, so compute it once per process.
  cachedSchema ??= z.toJSONSchema(InstructionYamlSchema);
  return cachedSchema;
}
