export type SharingGroupRole = 'owner' | 'manager' | 'member';
export type GroupCreationPolicy = 'any-user' | 'admins-only';

export function getSharingGroupErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error
    ? error.message
    : fallback;
}

export interface SharingGroupSummary {
  id: string;
  name: string;
  description: string;
  isMember: boolean;
  memberRole: SharingGroupRole | null;
  canRequestJoin: boolean;
}

export interface SharingGroupMember {
  userId: string;
  username: string;
  name: string;
  role: SharingGroupRole;
}

export interface SharingGroupJoinRequest {
  id: string;
  userId: string;
  username: string;
  name: string;
  createdAt: string;
}

export interface SharingGroupDetails extends SharingGroupSummary {
  isOwner?: boolean;
  requestStatus?: 'pending' | 'approved' | 'rejected' | null;
  settings?: {
    directoryVisible: boolean;
    joinRequestsEnabled: boolean;
  };
  members?: SharingGroupMember[];
  joinRequests?: SharingGroupJoinRequest[];
}
