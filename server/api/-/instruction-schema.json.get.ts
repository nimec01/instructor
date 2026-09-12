import { getInstructionYamlJsonSchema } from '~/lib/instruction/json-schema';

export default defineEventHandler((event) => {
  setResponseHeaders(event, {
    'content-type': 'application/schema+json; charset=utf-8',
  });

  return getInstructionYamlJsonSchema();
});
