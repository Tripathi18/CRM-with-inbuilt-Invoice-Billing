import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Shield,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import {
  ORDERED_ROLES,
  ROLE_DEFINITIONS,
  canEditRolePermissions,
  canManageTargetRole,
  getEffectivePermissions,
  type Permission,
  type RoleId,
  type TeamUser,
} from '../../domain/auth';
import { useApp } from '../../store/AppContext';
import {
  ConfirmDialog,
  FieldLabel,
  Modal,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../ui/Primitives';

const MATRIX_ROWS: { group: string; label: string; perm: Permission }[] = [
  { group: 'Quotations & Invoices', label: 'Create Quotations', perm: 'create_quotes' },
  { group: 'Quotations & Invoices', label: 'Send Quotations to Clients', perm: 'send_quotes' },
  { group: 'Quotations & Invoices', label: 'Convert Quote → Invoice', perm: 'convert_quotes' },
  { group: 'Quotations & Invoices', label: 'Delete Quotations', perm: 'delete_quotes' },
  { group: 'Quotations & Invoices', label: 'Create Invoices', perm: 'create_invoices' },
  { group: 'Quotations & Invoices', label: 'Send Final Tax Invoices', perm: 'send_invoices' },
  { group: 'Quotations & Invoices', label: 'Record Payments', perm: 'record_payments' },
  { group: 'Quotations & Invoices', label: 'Delete Tax Invoices', perm: 'delete_invoices' },
  { group: 'Quotations & Invoices', label: 'Approve Team Discounts', perm: 'approve_discounts' },
  { group: 'SaaS Products', label: 'View VAKXO & KrocPDF Plans', perm: 'view_products' },
  { group: 'SaaS Products', label: 'Edit Plan Pricing', perm: 'edit_products' },
  { group: 'SaaS Products', label: 'Manage Subscriptions', perm: 'manage_subscriptions' },
  { group: 'SaaS Products', label: 'Configure Auto-Email & Hooks', perm: 'manage_automations' },
  { group: 'Operations & Finance', label: 'Assign Team Tasks', perm: 'manage_tasks' },
  { group: 'Operations & Finance', label: 'Manage Clients', perm: 'manage_clients' },
  { group: 'Operations & Finance', label: 'Manage Services Catalog', perm: 'manage_catalog' },
  { group: 'Operations & Finance', label: 'Edit Bank & UPI Accounts', perm: 'manage_banks' },
  { group: 'Operations & Finance', label: 'View Revenue KPIs & Reports', perm: 'view_reports' },
  { group: 'Operations & Finance', label: 'Export GST Reports (CSV)', perm: 'export_gst' },
  { group: 'Admin & Security', label: 'Manage Team Accounts', perm: 'manage_team' },
  { group: 'Admin & Security', label: 'Edit Company Profile & Tax IDs', perm: 'manage_settings' },
  { group: 'Admin & Security', label: 'Database Backup / Reset', perm: 'manage_database' },
];

export const TeamView: React.FC = () => {
  const {
    db,
    currentUser,
    can,
    saveTeamUser,
    toggleRolePermission,
    toggleTeamUserActive,
    deleteTeamUser,
    pushToast,
  } = useApp();

  const isAdmin = currentUser?.roleId === 'admin';
  const canViewVault = can('view_emergency_credentials'); // Strictly Admin only
  const canViewMatrix = can('view_permission_matrix'); // Strictly Admin & Sub Admin only
  const canManageTeam = can('manage_team');

  const [tab, setTab] = useState<'members' | 'matrix' | 'vault' | 'roles'>('members');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<TeamUser | null>(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    roleId: 'sales_executive' as RoleId,
    title: 'Sales Executive',
    phone: '',
    territory: '',
    monthlyQuotaInr: 200000,
    isActive: true,
    reportsToUserId: '',
  });

  // Strict hierarchy: Sub Admin NEVER sees Admin accounts in directory!
  const visibleUsers = [...db.users]
    .filter((u) => {
      if (isAdmin) return true;
      return u.roleId !== 'admin';
    })
    .sort(
      (a, b) =>
        (ROLE_DEFINITIONS[b.roleId]?.tierRank ?? 0) -
        (ROLE_DEFINITIONS[a.roleId]?.tierRank ?? 0),
    );

  const toggleReveal = (id: string) => {
    setRevealedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const copyCreds = async (u: TeamUser) => {
    await navigator.clipboard.writeText(
      `Pathixo OS Credentials\nName: ${u.name}\nRole: ${ROLE_DEFINITIONS[u.roleId].title}\nEmail: ${u.email}\nPassword: ${u.password}`,
    );
    pushToast({ type: 'success', title: `Copied credentials for ${u.name}` });
  };

  const openCreate = () => {
    setEditingId(undefined);
    setForm({
      name: '',
      email: '',
      password: `Pathixo@${Math.floor(1000 + Math.random() * 9000)}`,
      roleId: 'sales_executive',
      title: ROLE_DEFINITIONS.sales_executive.title,
      phone: '',
      territory: '',
      monthlyQuotaInr: 200000,
      isActive: true,
      reportsToUserId: currentUser?.id || '',
    });
    setModalOpen(true);
  };

  const openEdit = (u: TeamUser) => {
    setEditingId(u.id);
    setForm({
      name: u.name,
      email: u.email,
      password: u.password,
      roleId: u.roleId,
      title: u.title,
      phone: u.phone,
      territory: u.territory,
      monthlyQuotaInr: u.monthlyQuotaInr || 200000,
      isActive: u.isActive,
      reportsToUserId: u.reportsToUserId || '',
    });
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.password.trim()) return;
    saveTeamUser({ ...form, id: editingId });
    setModalOpen(false);
  };

  return (
    <div className="animate-fade-in space-y-5">
      {/* Top Tab Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center dark:border-zinc-800 dark:bg-[#111114]">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100/90 p-1 dark:bg-zinc-900">
          <button
            type="button"
            onClick={() => setTab('members')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'members'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400'
            }`}
          >
            Team Directory ({visibleUsers.length})
          </button>

          {canViewMatrix && (
            <button
              type="button"
              onClick={() => setTab('matrix')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === 'matrix'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#00A39B]" />
              Permission Matrix
            </button>
          )}

          {canViewVault && (
            <button
              type="button"
              onClick={() => setTab('vault')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === 'vault'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40'
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" />
              Emergency Credentials Vault
            </button>
          )}

          <button
            type="button"
            onClick={() => setTab('roles')}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              tab === 'roles'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400'
            }`}
          >
            Roles Guide
          </button>
        </div>

        {canManageTeam && (
          <button type="button" onClick={openCreate} className={primaryBtnCls}>
            <Plus className="h-3.5 w-3.5" />
            Add Member
          </button>
        )}
      </div>

      {/* TAB 1: Team Directory (passwords NOT shown here — strictly in Admin Emergency Vault) */}
      {tab === 'members' && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visibleUsers.map((u) => {
            const role = ROLE_DEFINITIONS[u.roleId];
            const manager = db.users.find((m) => m.id === u.reportsToUserId);
            const editable = canManageTargetRole(currentUser, u.roleId);

            return (
              <div
                key={u.id}
                className={`flex flex-col justify-between rounded-2xl border bg-white p-5 shadow-xs transition hover:shadow-md dark:bg-[#111114] ${
                  u.isActive
                    ? 'border-slate-200/90 dark:border-zinc-800'
                    : 'border-dashed border-slate-300 opacity-65 dark:border-zinc-700'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-3">
                      {u.avatarDataUrl ? (
                        <img
                          src={u.avatarDataUrl}
                          alt={u.name}
                          className="h-11 w-11 shrink-0 rounded-xl object-cover"
                        />
                      ) : (
                        <div
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold text-white shadow-sm"
                          style={{ backgroundColor: role.color }}
                        >
                          {u.avatarInitials}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                            {u.name}
                          </h3>
                          {u.id === currentUser?.id && (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
                              YOU
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                          {u.title}
                        </p>
                      </div>
                    </div>
                    <span className="font-mono text-[10px] font-bold text-slate-400">
                      Rank {role.tierRank}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${role.badgeClasses}`}
                    >
                      <ShieldCheck className="h-3 w-3" />
                      {role.shortTitle}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                      Disc Cap: {role.maxDiscountPercent}%
                    </span>
                  </div>

                  <div className="mt-4 space-y-1.5 rounded-xl bg-[#F6F7F4] p-3 text-[11px] dark:bg-zinc-900/70">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Email</span>
                      <span className="truncate font-mono font-semibold text-slate-800 dark:text-zinc-100">
                        {u.email}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-slate-400">Territory</span>
                      <span className="truncate text-slate-600 dark:text-zinc-300">
                        {u.territory || '—'}
                      </span>
                    </div>
                    {manager && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-400">Reports To</span>
                        <span className="truncate font-medium text-slate-700 dark:text-zinc-200">
                          {manager.name}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {editable && (
                  <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 dark:border-zinc-800">
                    <span
                      className={`text-[10.5px] font-semibold ${
                        u.isActive ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-500'
                      }`}
                    >
                      {u.isActive ? '● Active' : '● Suspended'}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(u)}
                        className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:hover:bg-zinc-800 dark:hover:text-white"
                        title="Edit user role or reset password"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {u.id !== currentUser?.id && (
                        <>
                          <button
                            type="button"
                            onClick={() => toggleTeamUserActive(u.id)}
                            className="rounded-lg p-1.5 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                            title={u.isActive ? 'Deactivate' : 'Activate'}
                          >
                            {u.isActive ? (
                              <UserX className="h-3.5 w-3.5" />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                            title="Delete user"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 2: Interactive Permission Matrix (Strictly Admin & Sub Admin ONLY) */}
      {tab === 'matrix' && canViewMatrix && (
        <div className="space-y-3">
          <div className="flex items-center justify-between rounded-xl border border-teal-200/80 bg-teal-50/70 px-4 py-3 text-xs text-teal-900 dark:border-teal-900/50 dark:bg-teal-950/30 dark:text-teal-200">
            <span className="flex items-center gap-2 font-medium">
              <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              {isAdmin
                ? 'Admin Mode: Click any checkbox to live-toggle permissions for roles below Admin.'
                : 'Sub Admin Mode: You can view the matrix and operationally edit roles strictly below Sub Admin. Admin & Sub Admin columns are locked.'}
            </span>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F6F7F4] dark:border-zinc-800 dark:bg-zinc-900/70">
                    <th className="sticky left-0 z-10 bg-[#F6F7F4] px-4 py-3.5 text-[10.5px] font-bold tracking-wider text-slate-600 uppercase dark:bg-zinc-900 dark:text-zinc-300">
                      Capability
                    </th>
                    {ORDERED_ROLES.map((r) => {
                      const canEditCol = canEditRolePermissions(currentUser, r.id);
                      return (
                        <th key={r.id} className="px-2.5 py-3.5 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${r.badgeClasses}`}
                          >
                            {!canEditCol && <Lock className="h-2.5 w-2.5 opacity-70" />}
                            {r.shortTitle}
                          </span>
                          <span className="mt-0.5 block font-mono text-[9px] text-slate-400">
                            Max {r.maxDiscountPercent}%
                          </span>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {MATRIX_ROWS.map((row) => (
                    <tr key={row.perm} className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/40">
                      <td className="sticky left-0 z-10 bg-white px-4 py-2.5 dark:bg-[#111114]">
                        <p className="font-semibold text-slate-800 dark:text-zinc-100">{row.label}</p>
                        <p className="text-[10px] text-slate-400">{row.group}</p>
                      </td>
                      {ORDERED_ROLES.map((r) => {
                        const effective = getEffectivePermissions(r.id, db.rolePermissionOverrides);
                        const allowed = effective.includes(row.perm);
                        const editable =
                          canEditRolePermissions(currentUser, r.id) &&
                          row.perm !== 'manage_database';

                        return (
                          <td key={r.id} className="px-2.5 py-2.5 text-center">
                            {editable ? (
                              <button
                                type="button"
                                onClick={() => toggleRolePermission(r.id, row.perm)}
                                className={`inline-flex h-6 w-6 items-center justify-center rounded-full border transition hover:scale-110 ${
                                  allowed
                                    ? 'border-emerald-300 bg-emerald-100 text-emerald-700 dark:border-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                    : 'border-slate-200 bg-slate-50 text-slate-300 hover:border-slate-400 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-600'
                                }`}
                                title={`Toggle "${row.label}" for ${r.title}`}
                              >
                                {allowed ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                              </button>
                            ) : (
                              <span
                                className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${
                                  allowed
                                    ? 'bg-emerald-100/70 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400'
                                    : 'bg-slate-100/70 text-slate-300 dark:bg-zinc-800/70 dark:text-zinc-600'
                                }`}
                              >
                                {allowed ? <Check className="h-3 w-3" /> : <X className="h-3 w-3" />}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: ADMIN-ONLY EMERGENCY CREDENTIALS VAULT */}
      {tab === 'vault' && canViewVault && (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-amber-300/80 bg-amber-50/90 p-4 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/35 dark:text-amber-200">
            <AlertTriangle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div>
              <p className="font-bold">Admin-Only Emergency Access &amp; Continuity Vault</p>
              <p className="mt-0.5 leading-relaxed opacity-90">
                Only the <strong>Admin</strong> role can view or reveal user passwords below for
                emergency task continuity. These credentials are completely hidden from the public
                login screen, Sub Admins, and all Sales roles.
              </p>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-[#F6F7F4] text-[10.5px] font-bold tracking-wider text-slate-500 uppercase dark:border-zinc-800 dark:bg-zinc-900/60">
                    <th className="px-5 py-3.5">Account Holder</th>
                    <th className="px-4 py-3.5">Role / Rank</th>
                    <th className="px-4 py-3.5">Login Email</th>
                    <th className="px-4 py-3.5">Password</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {[...db.users]
                    .sort(
                      (a, b) =>
                        (ROLE_DEFINITIONS[b.roleId]?.tierRank ?? 0) -
                        (ROLE_DEFINITIONS[a.roleId]?.tierRank ?? 0),
                    )
                    .map((u) => {
                      const role = ROLE_DEFINITIONS[u.roleId];
                      const revealed = Boolean(revealedIds[u.id]);
                      return (
                        <tr key={u.id} className="hover:bg-slate-50/70 dark:hover:bg-zinc-900/40">
                          <td className="px-5 py-3">
                            <p className="font-bold text-slate-900 dark:text-white">{u.name}</p>
                            <p className="text-[10.5px] text-slate-400">{u.title}</p>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-bold ${role.badgeClasses}`}
                            >
                              {role.shortTitle} · R{role.tierRank}
                            </span>
                          </td>
                          <td className="px-4 py-3 font-mono text-[11.5px] font-medium text-slate-700 dark:text-zinc-200">
                            {u.email}
                          </td>
                          <td className="px-4 py-3">
                            <div className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-800 dark:bg-zinc-800 dark:text-zinc-100">
                              <span>{revealed ? u.password : '••••••••••••'}</span>
                              <button
                                type="button"
                                onClick={() => toggleReveal(u.id)}
                                className="text-slate-400 hover:text-slate-800 dark:hover:text-white"
                                title={revealed ? 'Mask password' : 'Reveal password'}
                              >
                                {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                u.isActive
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                  : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                              }`}
                            >
                              {u.isActive ? 'Active' : 'Disabled'}
                            </span>
                          </td>
                          <td className="px-5 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => copyCreds(u)}
                              className={secondaryBtnCls}
                            >
                              <Copy className="h-3 w-3" />
                              Copy
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Roles & Responsibilities */}
      {tab === 'roles' && (
        <div className="space-y-3">
          {ORDERED_ROLES.map((role, idx) => (
            <div
              key={role.id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#111114]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-xs font-extrabold text-white"
                    style={{ backgroundColor: role.color }}
                  >
                    L{idx + 1}
                  </div>
                  <div>
                    <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {role.title}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-zinc-400">{role.summary}</p>
                  </div>
                </div>
                <span className="rounded-lg bg-teal-50 px-2.5 py-1 text-[11px] font-bold text-teal-700 dark:bg-teal-950/60 dark:text-teal-300">
                  Max Discount: {role.maxDiscountPercent}%
                </span>
              </div>
              <ul className="mt-3.5 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3.5 md:grid-cols-2 dark:border-zinc-800">
                {role.responsibilities.map((item) => (
                  <li key={item} className="flex items-start gap-2 text-xs text-slate-600 dark:text-zinc-300">
                    <Shield className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#00A39B]" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Member Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Team Account' : 'Create Team Account'}
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" form="team-form" className={primaryBtnCls}>
              {editingId ? 'Save Changes' : 'Create Account'}
            </button>
          </>
        }
      >
        <form id="team-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <FieldLabel required>Full Name</FieldLabel>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel required>Corporate Email</FieldLabel>
              <input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel required>Password</FieldLabel>
              <input
                required
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <FieldLabel required>Role</FieldLabel>
              <select
                value={form.roleId}
                onChange={(e) => {
                  const next = e.target.value as RoleId;
                  setForm({ ...form, roleId: next, title: ROLE_DEFINITIONS[next].title });
                }}
                className={selectCls}
              >
                {ORDERED_ROLES.filter((r) => canManageTargetRole(currentUser, r.id)).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Designation</FieldLabel>
              <input
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Monthly Quota (INR)</FieldLabel>
              <input
                type="number"
                min="0"
                value={form.monthlyQuotaInr}
                onChange={(e) => setForm({ ...form, monthlyQuotaInr: Number(e.target.value) || 0 })}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <FieldLabel>Territory</FieldLabel>
              <input
                value={form.territory}
                onChange={(e) => setForm({ ...form, territory: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Reports To</FieldLabel>
              <select
                value={form.reportsToUserId}
                onChange={(e) => setForm({ ...form, reportsToUserId: e.target.value })}
                className={selectCls}
              >
                <option value="">— Top Level —</option>
                {visibleUsers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({ROLE_DEFINITIONS[m.roleId].shortTitle})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteTeamUser(deleteTarget.id);
        }}
        title={`Remove ${deleteTarget?.name}?`}
        description="They will lose access immediately. Quotations and invoices they created remain preserved."
        confirmLabel="Remove Member"
      />
    </div>
  );
};
