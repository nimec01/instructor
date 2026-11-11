# Owner-Controlled ABAC for Instruction Access

Instruction access is evaluated by application-defined attribute rules over the User, Instruction, audience membership, and requested action, rather than a user-authored policy language or per-User ACLs. Instructions are private by default; their owners can grant view, edit, and duplicate actions separately to multiple Sharing Groups, all registered Users, or the public audience, and matching grants combine. View is required for other actions, while deletion and changing access remain owner-only.

**Consequences**

- Anonymous visitors receive view-only access to public Instructions; public Instructions appear in anonymous in-app listings and may be indexed by external crawlers unless the installation-wide authentication gate is enabled.
- Media access follows the related Instruction, while nested Instructions are authorized independently and never inherit access from a parent.
- Sharing a parent with inaccessible nested Instructions warns the sharer and permits explicit view grants only for nested Instructions owned by the parent Owner; another Owner must grant access to their own Instruction. No child access is added automatically.
- Duplicating an Instruction creates a private copy owned by the duplicating User, with no inherited grants; nested references remain pointed at their originals and inaccessible children produce a warning.
- Existing deployment-wide Instructions remain ownerless and are not exposed in account-enabled installations; ownership is never inferred from the initial Instance Administrator.
- In account-enabled installations, only a signed-in User may create an Instruction. Signed-out visitors do not see create links, and direct navigation to the creation page prompts them to sign in; the server enforces the same rule.
- Account-free installations continue to allow anonymous creation and deployment-wide list, read, edit, and delete access.
