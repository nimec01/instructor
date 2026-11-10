# User Identity and Account Lifecycle

The domain uses **User** for a person who owns Instructions and participates in Sharing Groups. Self-registration is disabled by default and controlled by the host; when enabled, both username/password and OIDC sign-up are subject to that policy. The first User becomes instance administrator exactly once, so the host must gate or privately expose first-account setup; administrators manage group-creation permissions but do not thereby gain access to private Instructions.

**Consequences**

- Users sign in with a unique username and have a verified email address and display name; the host controls email-verification policy.
- A User may link sign-in methods only through an authenticated flow; matching email addresses do not automatically merge identities.
- When registration is disabled, only existing Users can sign in; no separate invitation or provisioning flow is included.
- Reversible suspension blocks sign-in and membership-based access but preserves content and grants. Permanent account deletion removes the User's Instructions, grants, and memberships, and deletes Sharing Groups they own after showing the affected content and access consequences.
