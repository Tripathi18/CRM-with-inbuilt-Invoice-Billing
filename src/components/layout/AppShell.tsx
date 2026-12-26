import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Boxes,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  KanbanSquare,
  Landmark,
  LayoutDashboard,
  LogOut,
  MailCheck,
  Menu,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Radar,
  Repeat,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type { Permission } from '../../domain/auth';
import { resolveEffectiveStatus } from '../../domain/calculations';
import { useApp, type NavSection } from '../../store/AppContext';

interface NavEntry {
  id: NavSection;
  label: string;
  icon: React.ReactNode;
  perm: Permission;
  requiresSubordinates?: boolean;
}

const NAV_GROUPS: { title: string; items: NavEntry[] }[] = [
  {
    title: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Command', icon: <LayoutDashboard className="h-[16px] w-[16px]" />, perm: 'view_dashboard' },
      { id: 'subordinates', label: 'Subordinates', icon: <Users className="h-[16px] w-[16px]" />, perm: 'view_dashboard', requiresSubordinates: true },
      { id: 'quotes', label: 'Quotations', icon: <FileSpreadsheet className="h-[16px] w-[16px]" />, perm: 'view_quotes' },
      { id: 'invoices', label: 'Invoices', icon: <FileText className="h-[16px] w-[16px]" />, perm: 'view_invoices' },
    ],
  },
  {
    title: 'Acquisition & CRM',
    items: [
      { id: 'leads', label: 'Lead Finder', icon: <Radar className="h-[16px] w-[16px]" />, perm: 'view_clients' },
      { id: 'pipeline', label: 'CRM Pipeline', icon: <KanbanSquare className="h-[16px] w-[16px]" />, perm: 'view_quotes' },
      { id: 'automation_studio', label: 'Automation Studio', icon: <Zap className="h-[16px] w-[16px]" />, perm: 'view_dashboard' },
    ],
  },
  {
    title: 'SaaS Products',
    items: [
      { id: 'products', label: 'VAKXO & KrocPDF', icon: <Boxes className="h-[16px] w-[16px]" />, perm: 'view_products' },
      { id: 'subscriptions', label: 'Subscriptions', icon: <Repeat className="h-[16px] w-[16px]" />, perm: 'view_subscriptions' },
      { id: 'automations', label: 'Auto-Email', icon: <MailCheck className="h-[16px] w-[16px]" />, perm: 'view_automations' },
    ],
  },
  {
    title: 'Organization',
    items: [
      { id: 'clients', label: 'Clients', icon: <Users className="h-[16px] w-[16px]" />, perm: 'view_clients' },
      { id: 'catalog', label: 'Catalog', icon: <Package className="h-[16px] w-[16px]" />, perm: 'view_catalog' },
      { id: 'banks', label: 'Banks & UPI', icon: <Landmark className="h-[16px] w-[16px]" />, perm: 'view_banks' },
      { id: 'reports', label: 'Reports & GST', icon: <BarChart3 className="h-[16px] w-[16px]" />, perm: 'view_reports' },
      { id: 'team', label: 'Team & Roles', icon: <ShieldCheck className="h-[16px] w-[16px]" />, perm: 'view_team' },
    ],
  },
];

const NAV_TITLES: Record<NavSection, string> = {
  dashboard: 'Command Center',
  subordinates: 'Subordinates & Team Progress',
  leads: 'Lead Finder & Scraper Hub',
  pipeline: 'CRM Pipeline (Kanban)',
  automation_studio: 'Automation Studio & Outbox',
  products: 'VAKXO & KrocPDF Plans',
  subscriptions: 'Recurring Subscriptions',
  automations: 'Auto-Email & Webhooks',
  invoices: 'Tax Invoices',
  quotes: 'Quotations & Proposals',
  clients: 'Client Directory',
  catalog: 'Services & SAC Catalog',
  banks: 'Bank Accounts & UPI',
  reports: 'Reports & GST Summary',
  team: 'Team, Matrix & Vault',
  settings: 'Profile & Settings',
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    db,
    currentUser,
    currentRole,
    subordinates,
    can,
    logout,
    activeNav,
    setActiveNav,
    editingDocId,
    createDocument,
    toggleTheme,
    setCommandPaletteOpen,
  } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const badges = useMemo(() => {
    const overdueCount = db.documents.filter(
      (d) => d.type === 'invoice' && resolveEffectiveStatus(d) === 'overdue',
    ).length;
    const pendingQuotes = db.documents.filter(
      (d) => d.type === 'quote' && d.approvalStatus === 'pending_approval',
    ).length;
    const activeSubsCount = db.subscriptions.filter((s) => s.status === 'active').length;
    const hotLeads = db.leads.filter((l) => l.leadScore >= 70 && !l.dealId).length;
    const pendingOutbox = db.outbox.filter((m) => m.status === 'pending_approval').length;
    return { overdueCount, pendingQuotes, activeSubsCount, hotLeads, pendingOutbox };
  }, [db.documents, db.leads, db.outbox, db.subscriptions]);

  if (editingDocId) {
    return <div className="min-h-screen">{children}</div>;
  }

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-slate-200/80 bg-white text-slate-700 dark:border-zinc-800/90 dark:bg-[#0D0D10] dark:text-zinc-300">
      {/* Brand Header */}
      <div className="flex items-center justify-between px-4 pt-5 pb-4">
        <button
          type="button"
          onClick={() => {
            setActiveNav('dashboard');
            setMobileMenuOpen(false);
          }}
          className="flex items-center gap-2.5 text-left"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-xs">
            <img
              src={db.company.logoDataUrl || '/pathixo-logo.png'}
              alt="Pathixo"
              className="h-full w-full object-contain"
            />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate font-display text-[15px] font-extrabold tracking-tight text-slate-900 dark:text-white">
                Pathixo OS
              </p>
              <p className="truncate font-mono text-[9.5px] font-semibold tracking-wider text-[#008b84] uppercase dark:text-[#2dd4bf]">
                CRM · Billing
              </p>
            </div>
          )}
        </button>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 lg:inline-flex dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 lg:hidden dark:hover:bg-zinc-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Primary Quick Action (Respects RBAC!) */}
      <div className="px-3 pb-3">
        {can('create_invoices') ? (
          <button
            type="button"
            onClick={() => {
              createDocument('invoice');
              setMobileMenuOpen(false);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D1117] px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 active:scale-[0.98] dark:bg-[#00A39B] dark:text-[#041817] dark:hover:bg-[#17beb5]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            New Invoice
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              createDocument('quote');
              setMobileMenuOpen(false);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D1117] px-3.5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 dark:bg-[#00A39B] dark:text-[#041817]"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Draft Quote
          </button>
        )}
      </div>

      {/* Role-Filtered Navigation Rail */}
      <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-1">
        {NAV_GROUPS.map((group) => {
          const visibleItems = group.items.filter(
            (i) => can(i.perm) && (!i.requiresSubordinates || subordinates.length > 0),
          );
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title}>
              <p className="mb-1 px-2.5 font-mono text-[9.5px] font-semibold tracking-widest text-slate-400 uppercase dark:text-zinc-500">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const isActive = activeNav === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveNav(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`group flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[12.5px] font-medium transition ${
                        isActive
                          ? 'bg-[#F0F2EE] font-bold text-slate-950 dark:bg-zinc-800/90 dark:text-white'
                          : 'text-slate-600 hover:bg-[#F6F7F4] hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
              <span
                className={
                  isActive
                    ? 'text-[#00A39B] dark:text-[#2dd4bf]'
                    : 'text-slate-400 group-hover:text-slate-700 dark:group-hover:text-zinc-200'
                }
              >
                {item.icon}
                        </span>
                        {!collapsed && item.label}
                      </span>
                      {!collapsed && item.id === 'leads' && badges.hotLeads > 0 && (
                        <span className="rounded-md bg-orange-100 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-orange-700 dark:bg-orange-950/70 dark:text-orange-300">
                          {badges.hotLeads}
                        </span>
                      )}
                      {!collapsed && item.id === 'automation_studio' && badges.pendingOutbox > 0 && (
                        <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                          {badges.pendingOutbox}
                        </span>
                      )}
                      {!collapsed && item.id === 'invoices' && badges.overdueCount > 0 && can('view_revenue_kpis') && (
                        <span className="rounded-md bg-rose-100 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-rose-700 dark:bg-rose-950/70 dark:text-rose-300">
                          {badges.overdueCount}
                        </span>
                      )}
                      {!collapsed && item.id === 'quotes' && badges.pendingQuotes > 0 && can('approve_discounts') && (
                        <span className="rounded-md bg-amber-100 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-700 dark:bg-amber-950/70 dark:text-amber-300">
                          {badges.pendingQuotes}
                        </span>
                      )}
                      {!collapsed && item.id === 'subscriptions' && badges.activeSubsCount > 0 && (
                        <span className="rounded-md bg-violet-100 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-violet-700 dark:bg-violet-950/70 dark:text-violet-300">
                          {badges.activeSubsCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      {/* Pinned Bottom Settings + Logged-in User Card (ALWAYS Visible for ALL users) */}
      <div className="space-y-2 border-t border-slate-200/80 bg-[#FAFAF8] p-3 dark:border-zinc-800 dark:bg-[#0A0A0C]">
        <button
          type="button"
          onClick={() => {
            setActiveNav('settings');
            setMobileMenuOpen(false);
          }}
          className={`group flex w-full items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition ${
            activeNav === 'settings'
              ? 'border-[#00A39B] bg-teal-50 text-teal-900 dark:bg-teal-950/40 dark:text-teal-200'
              : 'border-slate-200/80 bg-white text-slate-700 hover:border-slate-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200'
          }`}
        >
          <span className="flex items-center gap-2">
            <Settings
              className={`h-4 w-4 transition duration-300 group-hover:rotate-45 ${
                activeNav === 'settings' ? 'text-[#00A39B]' : 'text-slate-500'
              }`}
            />
            Settings
          </span>
          <span className="font-mono text-[9.5px] text-slate-400">
            {can('manage_settings') ? 'Profile & Sys' : 'My Profile'}
          </span>
        </button>

        {currentUser && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/70 bg-white p-2 dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex min-w-0 items-center gap-2">
              {currentUser.avatarDataUrl ? (
                <img
                  src={currentUser.avatarDataUrl}
                  alt={currentUser.name}
                  className="h-8 w-8 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <div
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[10.5px] font-extrabold text-white"
                  style={{ backgroundColor: currentRole.color }}
                >
                  {currentUser.avatarInitials}
                </div>
              )}
              <div className="min-w-0">
                <p className="truncate text-[11.5px] font-bold text-slate-900 dark:text-white">
                  {currentUser.name}
                </p>
                <p className="truncate text-[10px] font-medium text-slate-500 dark:text-zinc-400">
                  {currentRole.shortTitle} · {currentRole.maxDiscountPercent}% max
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={logout}
              className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50 dark:hover:text-rose-400"
              title="Sign out"
              aria-label="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="no-print flex min-h-screen w-full">
      {/* Desktop Fixed Sidebar Rail */}
      <aside
        className={`hidden transition-all duration-200 lg:fixed lg:inset-y-0 lg:left-0 lg:z-40 lg:block ${
          collapsed ? 'lg:w-[76px]' : 'lg:w-[244px]'
        }`}
      >
        <div className="h-full">{sidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full w-[256px] shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Area */}
      <div
        className={`flex min-w-0 flex-1 flex-col transition-all duration-200 ${
          collapsed ? 'lg:pl-[76px]' : 'lg:pl-[244px]'
        }`}
      >
        {/* Minimal Editorial Top Dock */}
        <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-slate-200/70 bg-[#F6F7F4]/88 px-4 py-3 backdrop-blur-xl sm:px-7 dark:border-zinc-800/80 dark:bg-[#09090B]/88">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 lg:hidden dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="hidden font-mono text-[11px] font-medium text-slate-400 sm:inline">
                pathixo /
              </span>
              <h1 className="truncate font-display text-base font-extrabold tracking-tight text-slate-900 sm:text-lg dark:text-white">
                {NAV_TITLES[activeNav]}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Active Role Pill */}
            <button
              type="button"
              onClick={() => (can('view_team') ? setActiveNav('team') : undefined)}
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-bold sm:inline-flex ${currentRole.badgeClasses}`}
              title={currentRole.summary}
            >
              <ShieldCheck className="h-3 w-3" />
              {currentRole.shortTitle}
              <span className="opacity-70">· {currentRole.maxDiscountPercent}% disc</span>
            </button>

            <button
              type="button"
              onClick={() => setCommandPaletteOpen(true)}
              className="hidden items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-500 shadow-xs transition hover:border-slate-300 md:flex dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Search</span>
              <kbd className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
                ⌘K
              </kbd>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 shadow-xs transition hover:bg-slate-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-amber-300"
              aria-label="Toggle theme"
            >
              {db.preferences.theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={logout}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-rose-950/40 dark:hover:text-rose-300"
              title="Sign out"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 sm:p-7">{children}</main>
      </div>
    </div>
  );
};
