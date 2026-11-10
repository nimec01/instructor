# Optional Operator-Configured Authentication

Installations remain account-free by default, or enable account authentication
through host configuration using Better Auth, Drizzle, and the existing
libSQL database. The adapter and migrations have been validated against
file-backed libSQL; enabling account authentication is distinct from requiring
authentication across the application, which remains a separate follow-up.

**Consequences**

- Username/password sign-in is separately configurable. OIDC is a follow-up
  provider and must use the same registration policy and one-time initial
  administrator assignment.
- The first account always requires a private host-configured bootstrap token;
  later self-registration is disabled by default and controlled by the host.
- SQLite triggers enforce the registration policy and initial-administrator
  claim atomically across concurrent signups.
- Email verification is optional and disabled by default. Requiring it also
  requires host-configured SMTP delivery.
- Provider settings and authentication policy are configured by the host, not
  through the application UI.
- If an application-wide authentication gate is added, sign-in, provider
  callbacks, and explicitly enabled account setup must remain reachable.
