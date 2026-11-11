import { verifySMTPForAuthentication } from '../utils/auth-email';

export default defineNitroPlugin(async () => {
  const configuration = useRuntimeConfig().auth;
  await verifySMTPForAuthentication(configuration);
});
