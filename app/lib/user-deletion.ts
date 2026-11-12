export interface UserDeletionImpact {
  user: {
    id: string;
    username: string;
    name: string;
  };
  instructions: Array<{
    id: string;
    name: string;
    audiences: Array<'registered-users' | 'public'>;
    groups: Array<{ id: string; name: string }>;
  }>;
  ownedGroups: Array<{
    id: string;
    name: string;
    members: Array<{ username: string; name: string }>;
    grantedInstructions: Array<{ id: string; name: string }>;
  }>;
  memberships: Array<{
    id: string;
    name: string;
    grantedInstructions: Array<{ id: string; name: string }>;
  }>;
}
