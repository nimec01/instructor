export default defineNitroPlugin(() => {
  const configuration = useRuntimeConfig().auth;
  if (configuration.required && !configuration.enabled) {
    throw new Error('NUXT_AUTH_REQUIRED=true requires NUXT_AUTH_ENABLED=true.');
  }
});
