// Strict 7-Tier Hierarchical RBAC for Pathixo Private Limited
// Admin (100) > Sub Admin (85) > VP Sales (70) > Sales Manager (55) > Senior Sales (40) > Sales Exec (25) > Junior Sales (10)

export type RoleId =
  | 'admin'
  | 'sub_admin'
  | 'vp_sales'
  | 'sales_manager'
  | 'senior_sales'
  | 'sales_executive'
  | 'sales_intern';

export type DataScope = 'all' | 'subordinates' | 'own';

export type Permission =
  | 'view_dashboard'
  | 'view_revenue_kpis'
  | 'view_products'
  | 'edit_products'
  | 'view_subscriptions'
  | 'manage_subscriptions'
  | 'view_automations'
  | 'manage_automations'
  | 'view_invoices'
  | 'create_invoices'
  | 'send_invoices'
  | 'delete_invoices'
  | 'record_payments'
  | 'view_quotes'
  | 'create_quotes'
  | 'send_quotes'
  | 'convert_quotes'
  | 'delete_quotes'
  | 'approve_discounts'
  | 'view_clients'
  | 'manage_clients'
  | 'view_catalog'
  | 'manage_catalog'
  | 'view_banks'
  | 'manage_banks'
  | 'view_reports'
  | 'export_gst'
  | 'view_team'
  | 'manage_team'
  | 'view_permission_matrix'
  | 'manage_permission_matrix'
  | 'view_emergency_credentials'
  | 'manage_tasks'
  | 'view_settings'
  | 'manage_settings'
  | 'manage_database';

export type RolePermissionOverrides = Partial<Record<RoleId, Permission[]>>;

export interface RoleDefinition {
  id: RoleId;
  title: string;
  shortTitle: string;
  tierRank: number; // Strictly descending: 100 > 85 > 70 > 55 > 40 > 25 > 10
  department: 'Executive' | 'Operations' | 'Sales';
  color: string;
  accentGradient: string;
  badgeClasses: string;
  maxDiscountPercent: number;
  dataScope: DataScope;
  summary: string;
  responsibilities: string[];
  permissions: Permission[];
}

export interface TeamUser {
  id: string;
  name: string;
  email: string;
  password: string; // Local vault credential — replace with bcrypt/Supabase Auth in production
  roleId: RoleId;
  title: string;
  phone: string;
  territory: string;
  avatarInitials: string;
  avatarDataUrl?: string;
  signatureDataUrl?: string;
  monthlyQuotaInr?: number;
  isActive: boolean;
  reportsToUserId?: string;
  lastLoginAt?: string;
  createdAt: string;
}

export const ROLE_DEFINITIONS: Record<RoleId, RoleDefinition> = {
  admin: {
    id: 'admin',
    title: 'Admin (Super Admin)',
    shortTitle: 'Admin',
    tierRank: 100,
    department: 'Executive',
    color: '#0F172A',
    accentGradient: 'from-slate-900 to-slate-700',
    badgeClasses:
      'bg-slate-900 text-white border-slate-700 dark:bg-white dark:text-slate-950 dark:border-white',
    maxDiscountPercent: 100,
    dataScope: 'all',
    summary: 'System-wide control over permissions, credentials, company tax profile, and global analytics.',
    responsibilities: [
      'Full Permission Matrix editing & Emergency Credentials Vault access',
      'Create/manage Sub Admins, Sales leadership, and reset passwords',
      'Approve any discount, manage bank accounts, GSTIN/PAN/LUT & backups',
      'Configure VAKXO & KrocPDF plans, webhooks, and global revenue analytics',
    ],
    permissions: [
      'view_dashboard',
      'view_revenue_kpis',
      'view_products',
      'edit_products',
      'view_subscriptions',
      'manage_subscriptions',
      'view_automations',
      'manage_automations',
      'view_invoices',
      'create_invoices',
      'send_invoices',
      'delete_invoices',
      'record_payments',
      'view_quotes',
      'create_quotes',
      'send_quotes',
      'convert_quotes',
      'delete_quotes',
      'approve_discounts',
      'view_clients',
      'manage_clients',
      'view_catalog',
      'manage_catalog',
      'view_banks',
      'manage_banks',
      'view_reports',
      'export_gst',
      'view_team',
      'manage_team',
      'view_permission_matrix',
      'manage_permission_matrix',
      'view_emergency_credentials',
      'manage_tasks',
      'view_settings',
      'manage_settings',
      'manage_database',
    ],
  },
  sub_admin: {
    id: 'sub_admin',
    title: 'Sub Admin (Operations Lead)',
    shortTitle: 'Sub Admin',
    tierRank: 85,
    department: 'Operations',
    color: '#0D9488',
    accentGradient: 'from-teal-600 to-emerald-600',
    badgeClasses:
      'bg-teal-50 text-teal-800 border-teal-200 dark:bg-teal-950/70 dark:text-teal-300 dark:border-teal-800',
    maxDiscountPercent: 50,
    dataScope: 'subordinates',
    summary: 'Operational administration across billing, finance, subordinate teams & limited permission governance.',
    responsibilities: [
      'Oversee Sales hierarchy, invoices, payment settlements & GST exports',
      'View & operationally update Permission Matrix for roles strictly below Sub Admin',
      'Manage VAKXO/KrocPDF plans, subscribers, bank accounts & auto-email rules',
      'Cannot view Admin credentials, modify Admin privileges, or reset database',
    ],
    permissions: [
      'view_dashboard',
      'view_revenue_kpis',
      'view_products',
      'edit_products',
      'view_subscriptions',
      'manage_subscriptions',
      'view_automations',
      'manage_automations',
      'view_invoices',
      'create_invoices',
      'send_invoices',
      'delete_invoices',
      'record_payments',
      'view_quotes',
      'create_quotes',
      'send_quotes',
      'convert_quotes',
      'delete_quotes',
      'approve_discounts',
      'view_clients',
      'manage_clients',
      'view_catalog',
      'manage_catalog',
      'view_banks',
      'manage_banks',
      'view_reports',
      'export_gst',
      'view_team',
      'manage_team',
      'view_permission_matrix',
      'manage_permission_matrix',
      'manage_tasks',
      'view_settings',
    ],
  },
  vp_sales: {
    id: 'vp_sales',
    title: 'VP / Head of Sales',
    shortTitle: 'VP Sales',
    tierRank: 70,
    department: 'Sales',
    color: '#7C3AED',
    accentGradient: 'from-violet-600 to-indigo-600',
    badgeClasses:
      'bg-violet-50 text-violet-800 border-violet-200 dark:bg-violet-950/70 dark:text-violet-300 dark:border-violet-800',
    maxDiscountPercent: 30,
    dataScope: 'subordinates',
    summary: 'Strategic executive overseeing multi-team forecasting, manager rollups & high-value approvals.',
    responsibilities: [
      'View all subordinate Sales Managers, Executives & Associates data',
      'Compare manager performance, forecast multi-team revenue & assign tasks',
      'Approve discounts up to 30% & convert high-value proposals into invoices',
      'No access to Permission Matrix, Admin/Sub Admin data, banks, or DB settings',
    ],
    permissions: [
      'view_dashboard',
      'view_revenue_kpis',
      'view_products',
      'view_subscriptions',
      'view_invoices',
      'create_invoices',
      'send_invoices',
      'record_payments',
      'view_quotes',
      'create_quotes',
      'send_quotes',
      'convert_quotes',
      'approve_discounts',
      'view_clients',
      'manage_clients',
      'view_catalog',
      'view_reports',
      'manage_tasks',
    ],
  },
  sales_manager: {
    id: 'sales_manager',
    title: 'Sales Manager',
    shortTitle: 'Sales Mgr',
    tierRank: 55,
    department: 'Sales',
    color: '#2563EB',
    accentGradient: 'from-blue-600 to-sky-600',
    badgeClasses:
      'bg-blue-50 text-blue-800 border-blue-200 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800',
    maxDiscountPercent: 20,
    dataScope: 'subordinates',
    summary: 'Tactical leader running team pipeline, quota attainment, lead assignment & deal reviews.',
    responsibilities: [
      'Track direct-report & junior sales reps’ quotes, invoices, tasks & quotas',
      'Assign tasks/leads to subordinates & approve discounts up to 20%',
      'Review and convert team quotations into client tax invoices',
      'Cannot view peer/senior VP/Admin data, banks, or Permission Matrix',
    ],
    permissions: [
      'view_dashboard',
      'view_revenue_kpis',
      'view_products',
      'view_subscriptions',
      'view_invoices',
      'create_invoices',
      'send_invoices',
      'view_quotes',
      'create_quotes',
      'send_quotes',
      'convert_quotes',
      'approve_discounts',
      'view_clients',
      'manage_clients',
      'view_catalog',
      'view_reports',
      'manage_tasks',
    ],
  },
  senior_sales: {
    id: 'senior_sales',
    title: 'Senior Sales Executive',
    shortTitle: 'Sr. Sales',
    tierRank: 40,
    department: 'Sales',
    color: '#059669',
    accentGradient: 'from-emerald-600 to-green-600',
    badgeClasses:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-800',
    maxDiscountPercent: 15,
    dataScope: 'subordinates',
    summary: 'Enterprise closer managing personal accounts while mentoring Sales Executives & Juniors.',
    responsibilities: [
      'View & manage own pipeline plus strictly junior reps beneath you',
      'Create, send & email quotations/invoices with up to 15% discount',
      'Convert accepted proposals into invoices & manage assigned clients',
      'Cannot view peers, Sales Manager, VP, reports, banks, or Permission Matrix',
    ],
    permissions: [
      'view_dashboard',
      'view_products',
      'view_invoices',
      'create_invoices',
      'send_invoices',
      'view_quotes',
      'create_quotes',
      'send_quotes',
      'convert_quotes',
      'view_clients',
      'manage_clients',
      'view_catalog',
      'manage_tasks',
    ],
  },
  sales_executive: {
    id: 'sales_executive',
    title: 'Sales Executive',
    shortTitle: 'Sales Exec',
    tierRank: 25,
    department: 'Sales',
    color: '#D97706',
    accentGradient: 'from-amber-500 to-orange-500',
    badgeClasses:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800',
    maxDiscountPercent: 10,
    dataScope: 'subordinates',
    summary: 'Frontline rep closing outbound deals, managing assigned tasks & guiding Junior Associates.',
    responsibilities: [
      'Create & email own quotations (up to 10% discount) & draft invoices',
      'Monitor Junior Sales Associates’ draft quotes beneath you',
      'Complete assigned deal tasks & update own target attainment',
      'Cannot send final invoices, record payments, delete records, or see reports',
    ],
    permissions: [
      'view_dashboard',
      'view_products',
      'view_invoices',
      'create_invoices',
      'view_quotes',
      'create_quotes',
      'send_quotes',
      'view_clients',
      'manage_clients',
      'view_catalog',
    ],
  },
  sales_intern: {
    id: 'sales_intern',
    title: 'Junior Sales Associate (SDR)',
    shortTitle: 'Jr. Sales',
    tierRank: 10,
    department: 'Sales',
    color: '#64748B',
    accentGradient: 'from-slate-600 to-zinc-600',
    badgeClasses:
      'bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
    maxDiscountPercent: 5,
    dataScope: 'own',
    summary: 'Focused execution role drafting quotations and completing assigned prospecting tasks.',
    responsibilities: [
      'Draft quotations only (max 5% discount) for manager approval',
      'Execute assigned tasks & track personal monthly target progress',
      'Browse client directory & service/product pricing catalog',
      'Cannot view any other team member’s data, send invoices, or view reports',
    ],
    permissions: [
      'view_dashboard',
      'view_products',
      'view_quotes',
      'create_quotes',
      'view_clients',
      'view_catalog',
    ],
  },
};

export const ORDERED_ROLES: RoleDefinition[] = Object.values(ROLE_DEFINITIONS).sort(
  (a, b) => b.tierRank - a.tierRank,
);

export const SEED_TEAM_USERS: TeamUser[] = [
  {
    id: 'usr_admin_01',
    name: 'Ayush Tripathi',
    email: 'admin@pathixo.com',
    password: 'Pathixo@Admin2026',
    roleId: 'admin',
    title: 'Founder & Director',
    phone: '+91 97110 15569',
    territory: 'Global HQ — New Delhi',
    avatarInitials: 'AT',
    monthlyQuotaInr: 1500000,
    isActive: true,
    createdAt: '2026-02-05T10:00:00Z',
  },
  {
    id: 'usr_subadmin_01',
    name: 'Vijay Kumar Jha',
    email: 'subadmin@pathixo.com',
    password: 'Pathixo@Sub2026',
    roleId: 'sub_admin',
    title: 'Co-Founder & Operations Lead',
    phone: '+91 98110 12004',
    territory: 'Operations & Finance',
    avatarInitials: 'VJ',
    monthlyQuotaInr: 1200000,
    isActive: true,
    reportsToUserId: 'usr_admin_01',
    createdAt: '2026-02-05T10:00:00Z',
  },
  {
    id: 'usr_vpsales_01',
    name: 'Meera Kulkarni',
    email: 'vp.sales@pathixo.com',
    password: 'Pathixo@VP2026',
    roleId: 'vp_sales',
    title: 'VP of Sales & Partnerships',
    phone: '+91 98200 55412',
    territory: 'Pan-India & Global SaaS',
    avatarInitials: 'MK',
    monthlyQuotaInr: 1000000,
    isActive: true,
    reportsToUserId: 'usr_subadmin_01',
    createdAt: '2026-04-10T10:00:00Z',
  },
  {
    id: 'usr_mgr_01',
    name: 'Raghav Malhotra',
    email: 'manager@pathixo.com',
    password: 'Pathixo@Mgr2026',
    roleId: 'sales_manager',
    title: 'Regional Sales Manager',
    phone: '+91 99100 33198',
    territory: 'North & West India',
    avatarInitials: 'RM',
    monthlyQuotaInr: 600000,
    isActive: true,
    reportsToUserId: 'usr_vpsales_01',
    createdAt: '2026-05-01T10:00:00Z',
  },
  {
    id: 'usr_srsales_01',
    name: 'Neha Singhania',
    email: 'sr.sales@pathixo.com',
    password: 'Pathixo@Sr2026',
    roleId: 'senior_sales',
    title: 'Senior Sales Executive',
    phone: '+91 98730 44219',
    territory: 'Enterprise Accounts',
    avatarInitials: 'NS',
    monthlyQuotaInr: 350000,
    isActive: true,
    reportsToUserId: 'usr_mgr_01',
    createdAt: '2026-06-15T10:00:00Z',
  },
  {
    id: 'usr_exec_01',
    name: 'Aditya Verma',
    email: 'sales@pathixo.com',
    password: 'Pathixo@Exec2026',
    roleId: 'sales_executive',
    title: 'Sales Executive',
    phone: '+91 98180 77621',
    territory: 'SMB & VAKXO Web Leads',
    avatarInitials: 'AV',
    monthlyQuotaInr: 200000,
    isActive: true,
    reportsToUserId: 'usr_mgr_01',
    createdAt: '2026-08-01T10:00:00Z',
  },
  {
    id: 'usr_jr_01',
    name: 'Tanya Kapoor',
    email: 'junior.sales@pathixo.com',
    password: 'Pathixo@Jr2026',
    roleId: 'sales_intern',
    title: 'Junior Sales Associate (SDR)',
    phone: '+91 99580 12945',
    territory: 'Inbound Leads & Draft Quotes',
    avatarInitials: 'TK',
    monthlyQuotaInr: 100000,
    isActive: true,
    reportsToUserId: 'usr_srsales_01',
    createdAt: '2026-09-20T10:00:00Z',
  },
];

export function getEffectivePermissions(
  roleId: RoleId,
  overrides?: RolePermissionOverrides,
): Permission[] {
  if (roleId === 'admin') {
    return ROLE_DEFINITIONS.admin.permissions;
  }
  if (overrides && Array.isArray(overrides[roleId])) {
    return overrides[roleId]!;
  }
  return ROLE_DEFINITIONS[roleId]?.permissions ?? [];
}

export function hasPermission(
  user: TeamUser | null | undefined,
  perm: Permission,
  overrides?: RolePermissionOverrides,
): boolean {
  if (!user || !user.isActive) return false;
  // Security guardrail: Permission Matrix is strictly Admin & Sub Admin ONLY
  if (perm === 'view_permission_matrix' || perm === 'manage_permission_matrix') {
    return user.roleId === 'admin' || user.roleId === 'sub_admin';
  }
  // Emergency credentials vault is strictly Admin ONLY
  if (perm === 'view_emergency_credentials') {
    return user.roleId === 'admin';
  }
  return getEffectivePermissions(user.roleId, overrides).includes(perm);
}

export function getRole(user: TeamUser | null | undefined): RoleDefinition {
  if (!user) return ROLE_DEFINITIONS.sales_intern;
  return ROLE_DEFINITIONS[user.roleId] ?? ROLE_DEFINITIONS.sales_intern;
}

/** Strict cascading subordinate visibility: returns ALL users whose role tierRank is strictly BELOW actor's tierRank */
export function getSubordinateUsers(
  actor: TeamUser | null | undefined,
  allUsers: TeamUser[],
): TeamUser[] {
  if (!actor) return [];
  const actorRank = getRole(actor).tierRank;
  return allUsers
    .filter((u) => u.id !== actor.id && getRole(u).tierRank < actorRank)
    .sort((a, b) => getRole(b).tierRank - getRole(a).tierRank);
}

/** Check if actor is allowed to view a specific user's records (self OR strictly subordinate) */
export function canViewUserData(
  actor: TeamUser | null | undefined,
  targetUserId: string | undefined,
  allUsers: TeamUser[],
): boolean {
  if (!actor) return false;
  if (actor.roleId === 'admin') return true;
  if (!targetUserId) {
    // Unassigned legacy/automated records visible to Admin, Sub Admin, VP Sales, Sales Manager
    return getRole(actor).tierRank >= 55;
  }
  if (targetUserId === actor.id) return true;
  const target = allUsers.find((u) => u.id === targetUserId);
  if (!target) return false;
  // Strictly subordinate only — NEVER peer (same rank) or senior (higher rank)
  return getRole(target).tierRank < getRole(actor).tierRank;
}

/** Strict hierarchical document visibility check */
export function canAccessDocument(
  actor: TeamUser | null | undefined,
  doc: { createdByUserId?: string; revenueStream?: string },
  allUsers?: TeamUser[],
): boolean {
  if (!actor) return false;
  if (actor.roleId === 'admin') return true;
  if (!doc.createdByUserId) {
    // System/automated SaaS invoices (VAKXO/KrocPDF) visible to Sub Admin, VP & Sales Manager
    return getRole(actor).tierRank >= 55;
  }
  if (doc.createdByUserId === actor.id) return true;
  if (!allUsers) {
    // Fallback when user directory isn't passed (e.g. legacy tests)
    return actor.roleId === 'sub_admin' || actor.roleId === 'vp_sales';
  }
  return canViewUserData(actor, doc.createdByUserId, allUsers);
}

export function canManageTargetRole(actor: TeamUser | null, targetRoleId: RoleId): boolean {
  if (!actor) return false;
  if (actor.roleId === 'admin') return true;
  if (actor.roleId !== 'sub_admin') return false;
  return ROLE_DEFINITIONS[targetRoleId].tierRank < ROLE_DEFINITIONS.sub_admin.tierRank;
}

export function canEditRolePermissions(
  actor: TeamUser | null | undefined,
  targetRoleId: RoleId,
): boolean {
  if (!actor) return false;
  if (actor.roleId === 'admin') return targetRoleId !== 'admin';
  if (actor.roleId === 'sub_admin') {
    // Sub Admin can ONLY operationally tune roles strictly below Sub Admin
    return ROLE_DEFINITIONS[targetRoleId].tierRank < ROLE_DEFINITIONS.sub_admin.tierRank;
  }
  return false;
}
