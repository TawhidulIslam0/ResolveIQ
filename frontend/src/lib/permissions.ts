import type { OrganizationRole } from './types';

const roleRank: Record<OrganizationRole, number> = {
  viewer: 1,
  responder: 2,
  incident_manager: 3,
  admin: 4,
  owner: 5,
};

export function canManageIncidents(role: OrganizationRole | undefined): boolean {
  return role !== undefined && roleRank[role] >= roleRank.incident_manager;
}

export function canDeleteIncidents(role: OrganizationRole | undefined): boolean {
  return role === 'admin' || role === 'owner';
}
