import React from 'react';
import { Lock } from 'lucide-react';
import { LoginView } from './components/auth/LoginView';
import { AutomationStudioView } from './components/crm/AutomationStudioView';
import { LeadFinderView } from './components/crm/LeadFinderView';
import { PipelineView } from './components/crm/PipelineView';
import { DashboardView } from './components/dashboard/DashboardView';
import { DocumentEditor } from './components/documents/DocumentEditor';
import { DocumentsView } from './components/documents/DocumentsView';
import { BanksView } from './components/entities/BanksView';
import { CatalogView } from './components/entities/CatalogView';
import { ClientsView } from './components/entities/ClientsView';
import { AppShell } from './components/layout/AppShell';
import { AutomationsView } from './components/products/AutomationsView';
import { ProductsView } from './components/products/ProductsView';
import { SubscriptionsView } from './components/products/SubscriptionsView';
import { ReportsView } from './components/reports/ReportsView';
import { SettingsView } from './components/settings/SettingsView';
import { SubordinatesView } from './components/team/SubordinatesView';
import { TeamView } from './components/team/TeamView';
import { CommandPalette } from './components/ui/CommandPalette';
import { ToastContainer } from './components/ui/Primitives';
import type { Permission } from './domain/auth';
import { AppProvider, useApp } from './store/AppContext';

const AccessDenied: React.FC<{ required: string }> = ({ required }) => {
  const { currentRole, setActiveNav } = useApp();
  return (
    <div className="mx-auto mt-16 max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
      <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
        <Lock className="h-5 w-5" />
      </div>
      <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
        Restricted Module
      </h2>
      <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-zinc-400">
        Your current role (<strong>{currentRole.title}</strong>) does not have permission to access{' '}
        <strong>{required}</strong>. Ask an Admin or Sub Admin if you need access.
      </p>
      <button
        type="button"
        onClick={() => setActiveNav('dashboard')}
        className="mt-5 rounded-xl bg-[#0D1117] px-4 py-2 text-xs font-bold text-white dark:bg-[#00A39B] dark:text-[#041817]"
      >
        Return to Command Center
      </button>
    </div>
  );
};

const Guard: React.FC<{ perm: Permission; label: string; children: React.ReactNode }> = ({
  perm,
  label,
  children,
}) => {
  const { can } = useApp();
  return can(perm) ? <>{children}</> : <AccessDenied required={label} />;
};

const WorkspaceRouter: React.FC = () => {
  const { currentUser, activeNav, editingDocId } = useApp();

  if (!currentUser) {
    return <LoginView />;
  }

  if (editingDocId) {
    return <DocumentEditor docId={editingDocId} />;
  }

  let view: React.ReactNode;
  switch (activeNav) {
    case 'dashboard':
      view = <DashboardView />;
      break;
    case 'subordinates':
      view = <SubordinatesView />;
      break;
    case 'leads':
      view = (
        <Guard perm="view_clients" label="Lead Finder & Scraper Hub">
          <LeadFinderView />
        </Guard>
      );
      break;
    case 'pipeline':
      view = (
        <Guard perm="view_quotes" label="CRM Pipeline">
          <PipelineView />
        </Guard>
      );
      break;
    case 'automation_studio':
      view = <AutomationStudioView />;
      break;
    case 'products':
      view = (
        <Guard perm="view_products" label="VAKXO & KrocPDF Plans">
          <ProductsView />
        </Guard>
      );
      break;
    case 'subscriptions':
      view = (
        <Guard perm="view_subscriptions" label="Subscriptions">
          <SubscriptionsView />
        </Guard>
      );
      break;
    case 'automations':
      view = (
        <Guard perm="view_automations" label="Auto-Email & Webhooks">
          <AutomationsView />
        </Guard>
      );
      break;
    case 'invoices':
      view = (
        <Guard perm="view_invoices" label="Invoices">
          <DocumentsView docType="invoice" />
        </Guard>
      );
      break;
    case 'quotes':
      view = (
        <Guard perm="view_quotes" label="Quotations">
          <DocumentsView docType="quote" />
        </Guard>
      );
      break;
    case 'clients':
      view = (
        <Guard perm="view_clients" label="Clients">
          <ClientsView />
        </Guard>
      );
      break;
    case 'catalog':
      view = (
        <Guard perm="view_catalog" label="Services Catalog">
          <CatalogView />
        </Guard>
      );
      break;
    case 'banks':
      view = (
        <Guard perm="view_banks" label="Banks & UPI">
          <BanksView />
        </Guard>
      );
      break;
    case 'reports':
      view = (
        <Guard perm="view_reports" label="Reports & GST Summary">
          <ReportsView />
        </Guard>
      );
      break;
    case 'team':
      view = (
        <Guard perm="view_team" label="Team & Roles">
          <TeamView />
        </Guard>
      );
      break;
    case 'settings':
      // Every logged-in user can access Settings -> My Profile & Personal Signature
      view = <SettingsView />;
      break;
    default:
      view = <DashboardView />;
  }

  return (
    <AppShell>
      {view}
    </AppShell>
  );
};

export function App() {
  return (
    <AppProvider>
      <WorkspaceRouter />
      <CommandPalette />
      <ToastContainer />
    </AppProvider>
  );
}

export default App;
