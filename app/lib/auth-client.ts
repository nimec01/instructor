import { adminClient, usernameClient } from 'better-auth/client/plugins';
import { createAuthClient } from 'better-auth/vue';

export const authClient = createAuthClient({
  plugins: [
    adminClient(),
    usernameClient(),
  ],
});

export async function useAuthSession(immediate = true) {
  let refreshSession: (() => Promise<void>) | undefined;
  const session = await authClient.useSession((url, options) => {
    const sessionFetch = useFetch(url, {
      ...options,
      immediate,
    });
    refreshSession = sessionFetch.refresh;
    return sessionFetch;
  });

  return {
    ...session,
    refresh: async () => {
      if (!refreshSession)
        throw new Error('The auth session fetch was not initialized.');
      await refreshSession();
    },
  };
}
