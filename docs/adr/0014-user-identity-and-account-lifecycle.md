# User Identity and Account Lifecycle

**User** means a person who owns Instructions and participates in Sharing
Groups. Self-registration is disabled by default and controlled by the host;
the first User is assigned instance administrator exactly once, through an
atomic database claim. The claim is not transferred automatically: deleting
even the sole administrator is allowed and leaves the installation without an
administrator.

**Consequences**

- A User has a unique username, email address, and display name. Email
  verification is an optional host policy, disabled by default.
- The first account always requires a private host-configured bootstrap token,
  independently of whether later self-registration is enabled.
- Deleting the initial administrator does not promote another User. The
  persistent initial-administrator claim remains, so any future recovery path
  is an explicit operator concern.
- The last active instance administrator cannot be suspended, because no
  administrator would remain to reactivate the account. Permanent deletion of
  the sole administrator is still allowed under the rule above.
- A User may link sign-in methods only through an authenticated flow; matching
  email addresses do not automatically merge identities.
- When registration is disabled, only existing Users can sign in; no separate
  invitation or provisioning flow is included.
- Instance-administrator privileges do not grant access to private
  Instructions.
- Reversible suspension blocks sign-in and membership-based access but
  preserves content and grants. Permanent account deletion removes the User's
  Instructions, grants, and memberships, and deletes Sharing Groups they own
  after showing the affected content and access consequences.
