# Optional Operator-Configured Authentication

Installations may remain account-free and deployment-wide, or enable account-based sharing. Account-enabled deployments use Better Auth with Drizzle and the existing libSQL database; the host configures username/password and generic OIDC providers through deployment settings, and may require authentication for all application content, overriding anonymous access to public Instructions. Since Better Auth documents its Drizzle adapter for SQLite but does not explicitly guarantee libSQL, the integration is conditional on a focused adapter and migration test using Drizzle tooling.

**Consequences**

- OIDC providers and authentication settings are changed through deployment configuration, not the application UI.
- Login, provider callbacks, and explicitly enabled signup or first-administrator setup remain reachable when the application requires authentication.
- Behind the authentication gate, public Instructions are available to all signed-in Users rather than anonymous visitors; external crawlers cannot access the gated application.
