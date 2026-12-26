import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Boxes,
  Building2,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  KanbanSquare,
  Landmark,
  LayoutDashboard,
  MailCheck,
  Package,
  Radar,
  Repeat,
  Search,
  Settings,
  ShieldCheck,
  Users,
  Zap,
} from 'lucide-react';
import type { Permission } from '../../domain/auth';
import { calculateDocumentTotals, formatCurrency } from '../../domain/calculations';
import { useApp, type NavSection } from '../../store/AppContext';

export const CommandPalette: React.FC = () => {
  const {
    db,
    currentUser,
    can,
    commandPaletteOpen,
    setCommandPaletteOpen,
    setActiveNav,
    createDocument,
    openDocumentEditor,
  } = useApp();
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();

    const actions = [
      {
        id: 'act_inv',
        label: 'Create New Invoice',
        hint: 'Tax / Export Invoice',
        icon: <FilePlus2 className="h-4 w-4 text-[#008b94]" />,
        run: () => createDocument('invoice'),
      },
      {
        id: 'act_qt',
        label: 'Create New Quotation',
        hint: 'Proposal / Estimate',
        icon: <FileSpreadsheet className="h-4 w-4 text-indigo-500" />,
        run: () => createDocument('quote'),
      },
    ];

    const navItems: { id: NavSection; label: string; icon: React.ReactNode; perm: Permission }[] = [
      { id: 'dashboard', label: 'Go to Command Center', icon: <LayoutDashboard className="h-4 w-4" />, perm: 'view_dashboard' },
      { id: 'leads', label: 'Lead Finder & Scraper Hub', icon: <Radar className="h-4 w-4 text-orange-500" />, perm: 'view_clients' },
      { id: 'pipeline', label: 'CRM Pipeline (Kanban)', icon: <KanbanSquare className="h-4 w-4 text-violet-500" />, perm: 'view_quotes' },
      { id: 'automation_studio', label: 'Automation Studio & Outbox', icon: <Zap className="h-4 w-4 text-[#00A39B]" />, perm: 'view_dashboard' },
      { id: 'products', label: 'VAKXO & KrocPDF Plans', icon: <Boxes className="h-4 w-4 text-violet-500" />, perm: 'view_products' },
      { id: 'subscriptions', label: 'Subscriptions & Renewals', icon: <Repeat className="h-4 w-4 text-orange-500" />, perm: 'view_subscriptions' },
      { id: 'automations', label: 'Auto-Email & Webhooks', icon: <MailCheck className="h-4 w-4 text-emerald-500" />, perm: 'view_automations' },
      { id: 'invoices', label: 'Go to Invoices', icon: <FileText className="h-4 w-4" />, perm: 'view_invoices' },
      { id: 'quotes', label: 'Go to Quotations', icon: <FileSpreadsheet className="h-4 w-4" />, perm: 'view_quotes' },
      { id: 'clients', label: 'Go to Clients', icon: <Users className="h-4 w-4" />, perm: 'view_clients' },
      { id: 'catalog', label: 'Go to Services Catalog', icon: <Package className="h-4 w-4" />, perm: 'view_catalog' },
      { id: 'banks', label: 'Go to Banks & UPI', icon: <Landmark className="h-4 w-4" />, perm: 'view_banks' },
      { id: 'reports', label: 'Go to Reports & GST Summary', icon: <BarChart3 className="h-4 w-4" />, perm: 'view_reports' },
      { id: 'team', label: 'Team, Hierarchy & Roles', icon: <ShieldCheck className="h-4 w-4 text-[#00A39B]" />, perm: 'view_team' },
      { id: 'settings', label: 'My Profile & Settings', icon: <Settings className="h-4 w-4" />, perm: 'view_dashboard' },
    ];

    const matchingActions = actions.filter((a) => !q || a.label.toLowerCase().includes(q));
    const matchingNav = navItems.filter((n) => can(n.perm) && (!q || n.label.toLowerCase().includes(q)));
    const matchingDocs = db.documents
      .filter(
        (d) =>
          !q ||
          d.number.toLowerCase().includes(q) ||
          d.clientSnapshot.name.toLowerCase().includes(q) ||
          d.projectTitle.toLowerCase().includes(q),
      )
      .slice(0, 6);
    const matchingClients = q
      ? db.clients
          .filter(
            (c) =>
              c.name.toLowerCase().includes(q) ||
              c.email.toLowerCase().includes(q) ||
              c.gstin.toLowerCase().includes(q),
          )
          .slice(0, 4)
      : [];

    return { matchingActions, matchingNav, matchingDocs, matchingClients };
  }, [db.clients, db.documents, query, createDocument]);

  if (!commandPaletteOpen || !currentUser) return null;

  const closeAndRun = (fn: () => void) => {
    setCommandPaletteOpen(false);
    setQuery('');
    fn();
  };

  return (
    <div
      className="no-print fixed inset-0 z-[60] flex items-start justify-center bg-slate-950/55 px-4 pt-[12vh] backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          setCommandPaletteOpen(false);
          setQuery('');
        }
      }}
    >
      <div className="animate-modal-pop w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-[#0E1522]">
        <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search invoices, clients, or jump to an action..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
          />
          <kbd className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
            ESC
          </kbd>
        </div>

        <div className="max-h-[58vh] overflow-y-auto p-2">
          {results.matchingActions.length > 0 && (
            <div className="mb-2">
              <p className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                Quick Actions
              </p>
              {results.matchingActions.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => closeAndRun(a.run)}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition hover:bg-slate-100 dark:hover:bg-slate-800/80"
                >
                  <span className="flex items-center gap-2.5 font-medium text-slate-800 dark:text-slate-100">
                    {a.icon}
                    {a.label}
                  </span>
                  <span className="text-[11px] text-slate-400">{a.hint}</span>
                </button>
              ))}
            </div>
          )}

          {results.matchingDocs.length > 0 && (
            <div className="mb-2">
              <p className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                Documents
              </p>
              {results.matchingDocs.map((d) => {
                const totals = calculateDocumentTotals(d);
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() =>
                      closeAndRun(() => {
                        setActiveNav(d.type === 'invoice' ? 'invoices' : 'quotes');
                        openDocumentEditor(d.id);
                      })
                    }
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800/80"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800 dark:text-slate-100">
                          {d.number} · {d.clientSnapshot.name || 'Unnamed Client'}
                        </p>
                        <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {d.projectTitle || (d.type === 'quote' ? 'Quotation' : 'Tax Invoice')}
                        </p>
                      </div>
                    </div>
                    <span className="tabular-nums ml-3 text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {formatCurrency(totals.grandTotal, d.currencyCode)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {results.matchingClients.length > 0 && (
            <div className="mb-2">
              <p className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                Clients
              </p>
              {results.matchingClients.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => closeAndRun(() => setActiveNav('clients'))}
                  className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800/80"
                >
                  <span className="flex items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                    <Building2 className="h-4 w-4 text-slate-400" />
                    {c.name}
                  </span>
                  <span className="text-[11px] text-slate-400">{c.city || c.country}</span>
                </button>
              ))}
            </div>
          )}

          <div>
            <p className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-slate-400 uppercase">
              Navigate
            </p>
            <div className="grid grid-cols-2 gap-1">
              {results.matchingNav.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => closeAndRun(() => setActiveNav(n.id))}
                  className="flex items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                >
                  {n.icon}
                  {n.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
