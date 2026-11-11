# Sharing Groups as Instruction Audiences

A Sharing Group is an audience for Instructions, not their owner: membership and Manager status alone do not grant Instruction access; access requires an explicit grant to the Group. Its creator is the sole Group Owner, is also a member with Manager capabilities, and may appoint or remove additional Group Managers; Managers administer membership, join requests, and settings but receive no additional Instruction access. Only the Owner can transfer ownership or delete the Group. An Owner who wants to leave while keeping their account must first transfer ownership or delete the Group.

**Consequences**

- Users may belong to multiple Sharing Groups, and Group membership changes immediately affect Group-derived access.
- All Users may create Groups by default; instance administrators may restrict creation to administrators.
- Directory visibility and join requests are separate per-Group settings; non-members see only basic Group information.
- The Instruction-sharing picker must not reveal directory-hidden Groups to non-members; it offers directory-visible Groups and Groups the Instruction Owner belongs to, preserving Group discovery privacy.
- Deleting a Group removes its memberships and Instruction grants but preserves the Instructions and any other grants. Before confirmation, warn the Owner about affected members and Group-derived Instruction access.
- Deleting a User also deletes Sharing Groups they own, so account deletion must warn about affected Groups and access. Ownership transfer is not required for account deletion.
