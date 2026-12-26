import { describe, expect, it } from 'vitest';
import {
  ORDERED_ROLES,
  SEED_TEAM_USERS,
  canAccessDocument,
  canEditRolePermissions,
  canManageTargetRole,
  canViewUserData,
  getRole,
  getSubordinateUsers,
  hasPermission,
} from '../auth';

describe('Pathixo Strict Hierarchical RBAC', () => {
  const byRole = (roleId: string) => SEED_TEAM_USERS.find((u) => u.roleId === roleId)!;

  it('orders all 7 roles strictly descending by tier rank', () => {
    expect(ORDERED_ROLES.map((r) => r.id)).toEqual([
      'admin',
      'sub_admin',
      'vp_sales',
      'sales_manager',
      'senior_sales',
      'sales_executive',
      'sales_intern',
    ]);
    for (let i = 0; i < ORDERED_ROLES.length - 1; i++) {
      expect(ORDERED_ROLES[i].tierRank).toBeGreaterThan(ORDERED_ROLES[i + 1].tierRank);
    }
  });

  it('enforces strict Permission Matrix & Emergency Vault access', () => {
    const admin = byRole('admin');
    const subAdmin = byRole('sub_admin');
    const vp = byRole('vp_sales');
    const mgr = byRole('sales_manager');
    const intern = byRole('sales_intern');

    // Permission Matrix: ONLY Admin & Sub Admin
    expect(hasPermission(admin, 'view_permission_matrix')).toBe(true);
    expect(hasPermission(subAdmin, 'view_permission_matrix')).toBe(true);
    expect(hasPermission(vp, 'view_permission_matrix')).toBe(false);
    expect(hasPermission(mgr, 'view_permission_matrix')).toBe(false);
    expect(hasPermission(intern, 'view_permission_matrix')).toBe(false);

    // Emergency Credentials Vault: STRICTLY Admin ONLY
    expect(hasPermission(admin, 'view_emergency_credentials')).toBe(true);
    expect(hasPermission(subAdmin, 'view_emergency_credentials')).toBe(false);
    expect(hasPermission(vp, 'view_emergency_credentials')).toBe(false);

    // Matrix edit guards
    expect(canEditRolePermissions(admin, 'sub_admin')).toBe(true);
    expect(canEditRolePermissions(admin, 'admin')).toBe(false);
    expect(canEditRolePermissions(subAdmin, 'sub_admin')).toBe(false);
    expect(canEditRolePermissions(subAdmin, 'admin')).toBe(false);
    expect(canEditRolePermissions(subAdmin, 'vp_sales')).toBe(true);
    expect(canEditRolePermissions(vp, 'sales_manager')).toBe(false);
  });

  it('enforces cascading subordinate visibility (never peers or seniors)', () => {
    const admin = byRole('admin');
    const vp = byRole('vp_sales');
    const mgr = byRole('sales_manager');
    const sr = byRole('senior_sales');
    const exec = byRole('sales_executive');
    const jr = byRole('sales_intern');

    expect(getSubordinateUsers(admin, SEED_TEAM_USERS)).toHaveLength(6);
    expect(getSubordinateUsers(vp, SEED_TEAM_USERS).map((u) => u.roleId)).toEqual([
      'sales_manager',
      'senior_sales',
      'sales_executive',
      'sales_intern',
    ]);
    expect(getSubordinateUsers(sr, SEED_TEAM_USERS).map((u) => u.roleId)).toEqual([
      'sales_executive',
      'sales_intern',
    ]);
    expect(getSubordinateUsers(jr, SEED_TEAM_USERS)).toHaveLength(0);

    // Peer & senior data MUST be blocked
    const peerSr = { ...sr, id: 'usr_peer_sr' };
    const usersWithPeer = [...SEED_TEAM_USERS, peerSr];
    expect(canViewUserData(sr, peerSr.id, usersWithPeer)).toBe(false);
    expect(canViewUserData(sr, mgr.id, usersWithPeer)).toBe(false);
    expect(canViewUserData(sr, vp.id, usersWithPeer)).toBe(false);
    expect(canViewUserData(sr, exec.id, usersWithPeer)).toBe(true);
    expect(canViewUserData(sr, jr.id, usersWithPeer)).toBe(true);
    expect(canViewUserData(sr, sr.id, usersWithPeer)).toBe(true);

    // Documents follow the exact same strict rule
    expect(canAccessDocument(mgr, { createdByUserId: vp.id }, usersWithPeer)).toBe(false);
    expect(canAccessDocument(mgr, { createdByUserId: jr.id }, usersWithPeer)).toBe(true);
    expect(canAccessDocument(jr, { createdByUserId: exec.id }, usersWithPeer)).toBe(false);
    expect(canAccessDocument(jr, { createdByUserId: jr.id }, usersWithPeer)).toBe(true);
    expect(canManageTargetRole(byRole('sub_admin'), 'admin')).toBe(false);
    expect(getRole(jr).maxDiscountPercent).toBe(5);
  });
});
