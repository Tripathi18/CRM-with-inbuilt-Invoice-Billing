import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  Building2,
  CreditCard,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  Globe2,
  History,
  KanbanSquare,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { buildAccount360 } from '../../domain/account360';
import { calculateDocumentTotals, formatCurrency, resolveEffectiveStatus } from '../../domain/calculations';
import { CURRENCIES, INDIAN_STATES } from '../../domain/constants';
import { DEAL_STAGES } from '../../domain/crm';
import { formatDateDisplay } from '../../domain/id';
import type { Client, RevenueStream } from '../../domain/types';
import {
  downloadTextFile,
  isValidEmail,
  isValidGstin,
  parseCsvLine,
  toCsv,
} from '../../domain/validation';
import { useApp } from '../../store/AppContext';
import {
  ConfirmDialog,
  EmptyState,
  FieldLabel,
  Modal,
  StatusBadge,
  StreamBadge,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../ui/Primitives';

const EMPTY_CLIENT: Omit<Client, 'id' | 'createdAt' | 'updatedAt'> = {
  name: '',
  contactPerson: '',
  email: '',
  phone: '',
  gstin: '',
  pan: '',
  addressLine1: '',
  addressLine2: '',
  city: '',
  stateName: 'Delhi',
  stateCode: '07',
  postalCode: '',
  country: 'India',
  isInternational: false,
  defaultCurrency: 'INR',
  paymentTermsDays: 15,
  notes: '',
  domain: '',
  industry: '',
  employeeBand: '',
};

const TIMELINE_META: Record<
  'deal' | 'quote' | 'invoice' | 'payment' | 'email' | 'subscription',
  { label: string; dotCls: string; badgeCls: string }
> = {
  deal: {
    label: 'CRM Deal',
    dotCls: 'bg-indigo-500',
    badgeCls: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300',
  },
  quote: {
    label: 'Quote',
    dotCls: 'bg-violet-500',
    badgeCls: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300',
  },
  invoice: {
    label: 'Invoice',
    dotCls: 'bg-blue-500',
    badgeCls: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300',
  },
  payment: {
    label: 'Payment',
    dotCls: 'bg-emerald-500',
    badgeCls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300',
  },
  email: {
    label: 'Email',
    dotCls: 'bg-teal-500',
    badgeCls: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300',
  },
  subscription: {
    label: 'SaaS Sub',
    dotCls: 'bg-amber-500',
    badgeCls: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300',
  },
};

export const ClientsView: React.FC = () => {
  const {
    db,
    saveClient,
    importClients,
    deleteClient,
    createDocument,
    createDeal,
    openDocumentEditor,
    setActiveNav,
    pushToast,
  } = useApp();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState(EMPTY_CLIENT);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [quickDealOpen, setQuickDealOpen] = useState(false);
  const [quickDeal, setQuickDeal] = useState({
    title: '',
    valueInr: 120000,
    revenueStream: 'services' as RevenueStream,
  });
  const [drawerTab, setDrawerTab] = useState<'overview' | 'deals' | 'billing' | 'timeline'>('overview');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const clientStats = useMemo(() => {
    const map = new Map<string, { count: number; totalInr: number; currencyMap: Record<string, number>; dealsCount: number }>();
    for (const c of db.clients) {
      const snap = buildAccount360(c, db.documents, db.deals, db.subscriptions, db.emailLogs);
      const currencyMap: Record<string, number> = {};
      if (snap.lifetimeValueInr > 0) currencyMap.INR = snap.lifetimeValueInr;
      if (snap.lifetimeValueUsd > 0) currencyMap.USD = snap.lifetimeValueUsd;
      map.set(c.id, {
        count: snap.invoices.filter((d) => d.status !== 'cancelled').length,
        totalInr: snap.lifetimeValueInr,
        currencyMap,
        dealsCount: snap.deals.length,
      });
    }
    return map;
  }, [db.clients, db.deals, db.documents, db.emailLogs, db.subscriptions]);

  const selectedClient = useMemo(
    () => db.clients.find((c) => c.id === selectedClientId) ?? null,
    [db.clients, selectedClientId],
  );

  const selected360 = useMemo(() => {
    if (!selectedClient) return null;
    return buildAccount360(
      selectedClient,
      db.documents,
      db.deals,
      db.subscriptions,
      db.emailLogs,
    );
  }, [selectedClient, db.documents, db.deals, db.subscriptions, db.emailLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.clients.filter(
      (c) =>
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.contactPerson.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.gstin.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q) ||
        (c.industry || '').toLowerCase().includes(q) ||
        (c.domain || '').toLowerCase().includes(q),
    );
  }, [db.clients, search]);

  const open360 = (clientId: string) => {
    setSelectedClientId(clientId);
    setDrawerTab('overview');
    setQuickDealOpen(false);
  };

  const handleQuickCreateDeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !quickDeal.title.trim()) return;
    createDeal({
      title: quickDeal.title.trim(),
      clientId: selectedClient.id,
      accountName: selectedClient.name,
      contactName: selectedClient.contactPerson || selectedClient.name,
      contactEmail: selectedClient.email,
      revenueStream: quickDeal.revenueStream,
      valueInr: Number(quickDeal.valueInr) || 0,
      stage: 'qualified',
    });
    setQuickDealOpen(false);
    setQuickDeal({ title: '', valueInr: 120000, revenueStream: 'services' });
    setDrawerTab('deals');
  };

  const openCreate = () => {
    setEditingId(undefined);
    setForm(EMPTY_CLIENT);
    setModalOpen(true);
  };

  const openEdit = (client: Client) => {
    setEditingId(client.id);
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = client;
    void _id;
    void _c;
    void _u;
    setForm(rest);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    if (!isValidEmail(form.email)) {
      pushToast({ type: 'error', title: 'Invalid email address' });
      return;
    }
    if (!isValidGstin(form.gstin)) {
      pushToast({ type: 'error', title: 'Invalid GSTIN format', description: 'Expected 15-character GSTIN.' });
      return;
    }
    saveClient({ ...form, id: editingId, gstin: form.gstin.toUpperCase(), pan: form.pan.toUpperCase() });
    setModalOpen(false);
  };

  const handleExportCsv = () => {
    const headers = [
      'Name',
      'ContactPerson',
      'Email',
      'Phone',
      'GSTIN',
      'PAN',
      'AddressLine1',
      'City',
      'State',
      'StateCode',
      'PostalCode',
      'Country',
      'International',
      'Currency',
      'PaymentTermsDays',
    ];
    const rows = db.clients.map((c) => [
      c.name,
      c.contactPerson,
      c.email,
      c.phone,
      c.gstin,
      c.pan,
      c.addressLine1,
      c.city,
      c.stateName,
      c.stateCode,
      c.postalCode,
      c.country,
      c.isInternational ? 'true' : 'false',
      c.defaultCurrency,
      c.paymentTermsDays,
    ]);
    downloadTextFile('pathixo_clients.csv', toCsv(headers, rows), 'text/csv;charset=utf-8');
    pushToast({ type: 'success', title: `Exported ${db.clients.length} clients to CSV` });
  };

  const handleImportCsv = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '').trim();
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (lines.length < 2) {
        pushToast({ type: 'warning', title: 'CSV file appears empty' });
        return;
      }
      const imported: Omit<Client, 'id' | 'createdAt' | 'updatedAt'>[] = [];
      for (let i = 1; i < lines.length; i++) {
        const cols = parseCsvLine(lines[i]);
        if (!cols[0]) continue;
        imported.push({
          name: cols[0],
          contactPerson: cols[1] || '',
          email: cols[2] || '',
          phone: cols[3] || '',
          gstin: (cols[4] || '').toUpperCase(),
          pan: (cols[5] || '').toUpperCase(),
          addressLine1: cols[6] || '',
          addressLine2: '',
          city: cols[7] || '',
          stateName: cols[8] || '',
          stateCode: cols[9] || '',
          postalCode: cols[10] || '',
          country: cols[11] || 'India',
          isInternational: cols[12] === 'true',
          defaultCurrency: cols[13] || 'INR',
          paymentTermsDays: Number(cols[14]) || 15,
          notes: '',
        });
      }
      if (imported.length > 0) importClients(imported);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:flex-row sm:items-center dark:border-slate-800 dark:bg-[#0E1522]">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search clients, GSTIN, city or country..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#008b94] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={fileRef} type="file" accept=".csv" className="hidden" onChange={handleImportCsv} />
          <button type="button" onClick={() => fileRef.current?.click()} className={secondaryBtnCls}>
            <Upload className="h-3.5 w-3.5" />
            Import CSV
          </button>
          <button type="button" onClick={handleExportCsv} className={secondaryBtnCls}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button type="button" onClick={openCreate} className={primaryBtnCls}>
            <Plus className="h-3.5 w-3.5" />
            Add Client
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Building2 className="h-6 w-6" />}
          title="No clients found"
          description="Add your domestic and international client accounts for instant 1-click invoicing."
          action={
            <button type="button" onClick={openCreate} className={primaryBtnCls}>
              <Plus className="h-3.5 w-3.5" />
              Add First Client
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((client) => {
            const st = clientStats.get(client.id);
            const revSummary = st
              ? Object.entries(st.currencyMap)
                  .map(([code, amt]) => formatCurrency(amt, code))
                  .join(' · ')
              : 'No invoices yet';

            return (
              <div
                key={client.id}
                onClick={() => open360(client.id)}
                className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-[#008b94]/50 hover:shadow-md dark:border-slate-800 dark:bg-[#0E1522] dark:hover:border-[#00A39B]/50"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <h3 className="truncate text-sm font-bold text-slate-900 group-hover:text-[#008b94] dark:text-white dark:group-hover:text-[#00A39B]">
                          {client.name}
                        </h3>
                        <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:text-[#008b94]" />
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {client.contactPerson || 'Primary Contact'}
                      </p>
                    </div>
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        client.isInternational
                          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                          : 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300'
                      }`}
                    >
                      {client.isInternational && <Globe2 className="h-3 w-3" />}
                      {client.defaultCurrency}
                    </span>
                  </div>

                  {(client.industry || client.domain || client.gmbRating) && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {client.industry && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {client.industry}
                        </span>
                      )}
                      {client.domain && (
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          {client.domain}
                        </span>
                      )}
                      {client.gmbRating && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-950/50 dark:text-amber-300">
                          <Star className="h-2.5 w-2.5 fill-amber-500 text-amber-500" />
                          {client.gmbRating.toFixed(1)}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-3.5 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {client.email && (
                      <p className="flex items-center gap-2 truncate">
                        <Mail className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        {client.email}
                      </p>
                    )}
                    {client.phone && (
                      <p className="flex items-center gap-2">
                        <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        {client.phone}
                      </p>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {[client.city, client.stateName, client.country].filter(Boolean).join(', ')}
                    </p>
                    {client.gstin && (
                      <p className="font-mono text-[10.5px] font-medium text-slate-500 dark:text-slate-400">
                        GSTIN: {client.gstin}
                      </p>
                    )}
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                  <div className="mb-3 flex items-center justify-between text-[11px]">
                    <span className="text-slate-500 dark:text-slate-400">
                      {st?.count || 0} inv · {st?.dealsCount || 0} deal{st?.dealsCount === 1 ? '' : 's'}
                    </span>
                    <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                      {revSummary}
                    </span>
                  </div>
                  <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => open360(client.id)}
                      className={`${secondaryBtnCls} flex-1 py-1.5 text-[11px]`}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-[#008b94]" />
                      360° View
                    </button>
                    <button
                      type="button"
                      onClick={() => createDocument('invoice', client.id)}
                      className={`${primaryBtnCls} flex-1 py-1.5 text-[11px]`}
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Bill
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(client)}
                      className="rounded-xl border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-50 hover:text-slate-900 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                      title="Edit client"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(client)}
                      className="rounded-xl border border-slate-200 p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:hover:bg-rose-950/40"
                      title="Delete client"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Client Create/Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Client' : 'Add New Client'}
        subtitle="Existing issued invoices retain their original snapshot safely."
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" form="client-form" className={primaryBtnCls}>
              {editingId ? 'Save Changes' : 'Create Client'}
            </button>
          </>
        }
      >
        <form id="client-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <FieldLabel required>Company / Client Name</FieldLabel>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Acme Technologies Pvt. Ltd."
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Contact Person</FieldLabel>
              <input
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Email</FieldLabel>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="accounts@client.com"
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Phone</FieldLabel>
              <input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <FieldLabel>Domain / Website</FieldLabel>
              <input
                value={form.domain || ''}
                onChange={(e) => setForm({ ...form, domain: e.target.value })}
                placeholder="acme.com"
                className={`${inputCls} font-mono text-xs`}
              />
            </div>
            <div>
              <FieldLabel>Industry</FieldLabel>
              <input
                value={form.industry || ''}
                onChange={(e) => setForm({ ...form, industry: e.target.value })}
                placeholder="SaaS / FinTech"
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Company Size</FieldLabel>
              <input
                value={form.employeeBand || ''}
                onChange={(e) => setForm({ ...form, employeeBand: e.target.value })}
                placeholder="51-200"
                className={inputCls}
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <input
              type="checkbox"
              checked={form.isInternational}
              onChange={(e) =>
                setForm({
                  ...form,
                  isInternational: e.target.checked,
                  defaultCurrency: e.target.checked ? 'USD' : 'INR',
                  country: e.target.checked ? '' : 'India',
                  stateCode: e.target.checked ? '' : '07',
                  stateName: e.target.checked ? '' : 'Delhi',
                })
              }
              className="h-4 w-4 rounded accent-[#008b94]"
            />
            International / Export Client (Zero-rated 0% GST)
          </label>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <FieldLabel>Default Currency</FieldLabel>
              <select
                value={form.defaultCurrency}
                onChange={(e) => setForm({ ...form, defaultCurrency: e.target.value })}
                className={selectCls}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol.trim()})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Payment Terms (Days)</FieldLabel>
              <input
                type="number"
                min="0"
                value={form.paymentTermsDays}
                onChange={(e) =>
                  setForm({ ...form, paymentTermsDays: Math.max(0, Number(e.target.value) || 0) })
                }
                className={inputCls}
              />
            </div>
            {!form.isInternational ? (
              <div>
                <FieldLabel>GSTIN</FieldLabel>
                <input
                  value={form.gstin}
                  onChange={(e) => setForm({ ...form, gstin: e.target.value.toUpperCase() })}
                  placeholder="07AAACV1234F1Z5"
                  className={`${inputCls} font-mono text-xs uppercase`}
                />
              </div>
            ) : (
              <div>
                <FieldLabel>Country</FieldLabel>
                <input
                  value={form.country}
                  onChange={(e) => setForm({ ...form, country: e.target.value })}
                  placeholder="United States"
                  className={inputCls}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <FieldLabel>Address Line 1</FieldLabel>
              <input
                value={form.addressLine1}
                onChange={(e) => setForm({ ...form, addressLine1: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Address Line 2</FieldLabel>
              <input
                value={form.addressLine2}
                onChange={(e) => setForm({ ...form, addressLine2: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>City</FieldLabel>
              <input
                value={form.city}
                onChange={(e) => setForm({ ...form, city: e.target.value })}
                className={inputCls}
              />
            </div>
            {!form.isInternational ? (
              <div>
                <FieldLabel>State &amp; GST Code</FieldLabel>
                <select
                  value={form.stateCode}
                  onChange={(e) => {
                    const st = INDIAN_STATES.find((s) => s.code === e.target.value);
                    if (st) setForm({ ...form, stateCode: st.code, stateName: st.name });
                  }}
                  className={selectCls}
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.code} — {st.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div>
                <FieldLabel>Postal / ZIP Code</FieldLabel>
                <input
                  value={form.postalCode}
                  onChange={(e) => setForm({ ...form, postalCode: e.target.value })}
                  className={inputCls}
                />
              </div>
            )}
          </div>
        </form>
      </Modal>

      {/* 360° Account Profile Slide-Over Drawer */}
      {selectedClient && selected360 && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedClientId(null);
          }}
        >
          <div className="flex h-full w-full max-w-2xl flex-col bg-white shadow-2xl dark:bg-[#0E1522]">
            {/* Drawer Header */}
            <div className="border-b border-slate-200/80 p-5 dark:border-slate-800">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-teal-700 uppercase dark:bg-teal-950/60 dark:text-teal-300">
                      <Sparkles className="h-3 w-3" />
                      360° Account Profile
                    </span>
                    {selectedClient.industry && (
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {selectedClient.industry}
                      </span>
                    )}
                    {selectedClient.missingWebsite && (
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        Missing Website
                      </span>
                    )}
                  </div>
                  <h3 className="mt-2 truncate font-display text-xl font-extrabold text-slate-900 dark:text-white">
                    {selectedClient.name}
                  </h3>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span>{selectedClient.contactPerson || 'Primary Contact'}</span>
                    {selectedClient.domain && (
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#008b94] dark:text-[#00A39B]">
                        <ExternalLink className="h-3 w-3" />
                        {selectedClient.domain}
                      </span>
                    )}
                    {selectedClient.employeeBand && (
                      <span>{selectedClient.employeeBand} employees</span>
                    )}
                    {selectedClient.gmbRating && (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-600">
                        <Star className="h-3 w-3 fill-amber-500 text-amber-500" />
                        {selectedClient.gmbRating.toFixed(1)}
                        {selectedClient.gmbReviewCount ? ` (${selectedClient.gmbReviewCount} reviews)` : ''}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedClientId(null)}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
                >
                  <X className="h-4.5 w-4.5" />
                </button>
              </div>

              {/* KPI Strip */}
              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <p className="font-mono text-[9.5px] font-bold tracking-wider text-slate-400 uppercase">LTV (Billed)</p>
                  <p className="tabular-nums mt-1 text-sm font-extrabold text-slate-900 dark:text-white">
                    {selected360.lifetimeValueInr > 0
                      ? formatCurrency(selected360.lifetimeValueInr, 'INR').replace('.00', '')
                      : selected360.lifetimeValueUsd > 0
                        ? formatCurrency(selected360.lifetimeValueUsd, 'USD').replace('.00', '')
                        : '₹0'}
                  </p>
                  {selected360.lifetimeValueInr > 0 && selected360.lifetimeValueUsd > 0 && (
                    <p className="tabular-nums text-[10px] text-slate-500">
                      + {formatCurrency(selected360.lifetimeValueUsd, 'USD')}
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <p className="font-mono text-[9.5px] font-bold tracking-wider text-slate-400 uppercase">Outstanding</p>
                  <p
                    className={`tabular-nums mt-1 text-sm font-extrabold ${
                      selected360.overdueCount > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {selected360.outstandingInr > 0
                      ? formatCurrency(selected360.outstandingInr, 'INR').replace('.00', '')
                      : selected360.outstandingUsd > 0
                        ? formatCurrency(selected360.outstandingUsd, 'USD').replace('.00', '')
                        : '₹0'}
                  </p>
                  {selected360.overdueCount > 0 && (
                    <p className="flex items-center gap-1 text-[10px] font-semibold text-rose-600">
                      <AlertTriangle className="h-2.5 w-2.5" />
                      {selected360.overdueCount} overdue
                    </p>
                  )}
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <p className="font-mono text-[9.5px] font-bold tracking-wider text-slate-400 uppercase">Active Pipeline</p>
                  <p className="tabular-nums mt-1 text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
                    {formatCurrency(selected360.activePipelineInr, 'INR').replace('.00', '')}
                  </p>
                  <p className="text-[10px] text-slate-500">{selected360.deals.length} deal(s)</p>
                </div>
                <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-900/60">
                  <p className="font-mono text-[9.5px] font-bold tracking-wider text-slate-400 uppercase">Subscriptions</p>
                  <p className="tabular-nums mt-1 text-sm font-extrabold text-violet-600 dark:text-violet-400">
                    {selected360.subscriptions.length} Active
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {selected360.quotes.length} quote(s) · {selected360.invoices.length} inv
                  </p>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClientId(null);
                    createDocument('quote', selectedClient.id);
                  }}
                  className={`${secondaryBtnCls} py-1.5 text-[11px]`}
                >
                  <FileText className="h-3.5 w-3.5 text-[#008b94]" />
                  + Quote
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedClientId(null);
                    createDocument('invoice', selectedClient.id);
                  }}
                  className={`${primaryBtnCls} py-1.5 text-[11px]`}
                >
                  <FilePlus2 className="h-3.5 w-3.5" />
                  + Invoice
                </button>
                <button
                  type="button"
                  onClick={() => setQuickDealOpen((v) => !v)}
                  className={`${secondaryBtnCls} py-1.5 text-[11px]`}
                >
                  <Briefcase className="h-3.5 w-3.5 text-indigo-500" />
                  + New Deal
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(selectedClient)}
                  className={`${secondaryBtnCls} ml-auto py-1.5 text-[11px]`}
                >
                  <Pencil className="h-3 w-3" />
                  Edit Account
                </button>
              </div>

              {/* Quick Inline Deal Form */}
              {quickDealOpen && (
                <form
                  onSubmit={handleQuickCreateDeal}
                  className="mt-3 grid grid-cols-1 gap-2 rounded-xl border border-indigo-200 bg-indigo-50/60 p-3 sm:grid-cols-4 dark:border-indigo-900/50 dark:bg-indigo-950/30"
                >
                  <input
                    required
                    value={quickDeal.title}
                    onChange={(e) => setQuickDeal({ ...quickDeal, title: e.target.value })}
                    placeholder="Deal title..."
                    className={`${inputCls} text-xs sm:col-span-2`}
                  />
                  <input
                    type="number"
                    min={0}
                    value={quickDeal.valueInr}
                    onChange={(e) => setQuickDeal({ ...quickDeal, valueInr: Number(e.target.value) || 0 })}
                    placeholder="INR"
                    className={`${inputCls} tabular-nums text-xs`}
                  />
                  <button type="submit" className={`${primaryBtnCls} py-1.5 text-xs`}>
                    Create Deal
                  </button>
                </form>
              )}

              {/* Tabs */}
              <div className="mt-4 flex gap-1 border-b border-slate-100 dark:border-slate-800">
                {(
                  [
                    { id: 'overview', label: 'Overview' },
                    { id: 'deals', label: `Deals (${selected360.deals.length})` },
                    { id: 'billing', label: `Billing (${selected360.quotes.length + selected360.invoices.length})` },
                    { id: 'timeline', label: `Timeline (${selected360.timeline.length})` },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDrawerTab(t.id)}
                    className={`border-b-2 px-3 py-2 text-xs font-bold transition ${
                      drawerTab === t.id
                        ? 'border-[#008b94] text-[#008b94] dark:border-[#00A39B] dark:text-[#00A39B]'
                        : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {drawerTab === 'overview' && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/40">
                      <p className="font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        Contact &amp; Billing Address
                      </p>
                      <div className="mt-2.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                        <p className="flex items-center gap-2">
                          <Mail className="h-3.5 w-3.5 text-slate-400" />
                          {selectedClient.email || '—'}
                        </p>
                        <p className="flex items-center gap-2">
                          <Phone className="h-3.5 w-3.5 text-slate-400" />
                          {selectedClient.phone || '—'}
                        </p>
                        <p className="pt-1 text-[11.5px] leading-relaxed text-slate-500 dark:text-slate-400">
                          {[
                            selectedClient.addressLine1,
                            selectedClient.addressLine2,
                            selectedClient.city,
                            selectedClient.stateName,
                            selectedClient.postalCode,
                            selectedClient.country,
                          ]
                            .filter(Boolean)
                            .join(', ') || 'No address saved'}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/40">
                      <p className="font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        Tax &amp; Terms
                      </p>
                      <div className="mt-2.5 space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                        <p>
                          <span className="text-slate-400">GSTIN:</span>{' '}
                          <span className="font-mono font-semibold">{selectedClient.gstin || 'Unregistered / Export'}</span>
                        </p>
                        <p>
                          <span className="text-slate-400">PAN:</span>{' '}
                          <span className="font-mono font-semibold">{selectedClient.pan || '—'}</span>
                        </p>
                        <p>
                          <span className="text-slate-400">Currency:</span>{' '}
                          <span className="font-semibold">{selectedClient.defaultCurrency}</span>
                        </p>
                        <p>
                          <span className="text-slate-400">Terms:</span>{' '}
                          <span className="font-semibold">Net {selectedClient.paymentTermsDays} days</span>
                        </p>
                      </div>
                    </div>
                  </div>

                  {selectedClient.techStack && selectedClient.techStack.length > 0 && (
                    <div>
                      <p className="mb-2 font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        Detected Tech Stack
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedClient.techStack.map((tech) => (
                          <span
                            key={tech}
                            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-[10.5px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                          >
                            {tech}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {selected360.subscriptions.length > 0 && (
                    <div>
                      <p className="mb-2 font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        Product Subscriptions (VAKXO / KrocPDF)
                      </p>
                      <div className="space-y-2">
                        {selected360.subscriptions.map((sub) => (
                          <div
                            key={sub.id}
                            className="flex items-center justify-between rounded-xl border border-slate-200/80 bg-white p-3 dark:border-slate-800 dark:bg-slate-900/60"
                          >
                            <div className="flex items-center gap-2.5">
                              <CreditCard className="h-4 w-4 text-violet-500" />
                              <div>
                                <p className="text-xs font-bold text-slate-900 dark:text-white">
                                  {sub.productCode.toUpperCase()} — {sub.planName}
                                </p>
                                <p className="text-[10.5px] text-slate-500">
                                  {sub.channel} · Renews {formatDateDisplay(sub.nextRenewalDate)}
                                </p>
                              </div>
                            </div>
                            <span className="tabular-nums text-xs font-extrabold text-slate-900 dark:text-white">
                              {formatCurrency(sub.amount, sub.currencyCode)}/{sub.billingCycle === 'yearly' ? 'yr' : 'mo'}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {selectedClient.notes && (
                    <div className="rounded-xl border border-slate-100 bg-amber-50/40 p-3.5 text-xs text-slate-700 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-300">
                      <p className="mb-1 font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">Notes</p>
                      {selectedClient.notes}
                    </div>
                  )}
                </>
              )}

              {drawerTab === 'deals' && (
                <div className="space-y-3">
                  {selected360.deals.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400 dark:border-slate-800">
                      No linked CRM deals yet. Click &ldquo;+ New Deal&rdquo; above to create one.
                    </p>
                  ) : (
                    selected360.deals.map((dl) => {
                      const stage = DEAL_STAGES.find((s) => s.id === dl.stage);
                      return (
                        <div
                          key={dl.id}
                          className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900/50"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2">
                                <StreamBadge stream={dl.revenueStream} compact />
                                <span
                                  className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                                  style={{ backgroundColor: stage?.color || '#64748B' }}
                                >
                                  {stage?.label || dl.stage}
                                </span>
                              </div>
                              <p className="mt-2 text-sm font-bold text-slate-900 dark:text-white">
                                {dl.title}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Owner: {dl.ownerName} · Close: {formatDateDisplay(dl.expectedCloseDate)}
                              </p>
                            </div>
                            <span className="tabular-nums text-sm font-extrabold text-slate-900 dark:text-white">
                              {formatCurrency(dl.valueInr, dl.currencyCode)}
                            </span>
                          </div>
                          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 text-[11px] dark:border-slate-800">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedClientId(null);
                                setActiveNav('pipeline');
                              }}
                              className="inline-flex items-center gap-1 font-bold text-[#008b94] hover:underline"
                            >
                              <KanbanSquare className="h-3.5 w-3.5" />
                              Open in Pipeline
                            </button>
                            {dl.linkedQuoteNumber && (
                              <span className="rounded bg-violet-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-violet-700 dark:bg-violet-950/60 dark:text-violet-300">
                                Quote: {dl.linkedQuoteNumber}
                              </span>
                            )}
                            {dl.linkedInvoiceNumber && (
                              <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                                Inv: {dl.linkedInvoiceNumber}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {drawerTab === 'billing' && (
                <div className="space-y-4">
                  {[
                    { heading: 'Invoices', docs: selected360.invoices },
                    { heading: 'Quotations', docs: selected360.quotes },
                  ].map((section) => (
                    <div key={section.heading}>
                      <p className="mb-2 font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                        {section.heading} ({section.docs.length})
                      </p>
                      {section.docs.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-400 dark:border-slate-800">
                          No {section.heading.toLowerCase()} yet.
                        </p>
                      ) : (
                        <div className="space-y-2">
                          {section.docs.map((d) => {
                            const t = calculateDocumentTotals(d);
                            const eff = resolveEffectiveStatus(d);
                            return (
                              <button
                                key={d.id}
                                type="button"
                                onClick={() => {
                                  setSelectedClientId(null);
                                  setActiveNav(d.type === 'invoice' ? 'invoices' : 'quotes');
                                  openDocumentEditor(d.id);
                                }}
                                className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white p-3.5 text-left transition hover:border-[#008b94] dark:border-slate-800 dark:bg-slate-900/50"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                                      {d.number}
                                    </span>
                                    <StatusBadge status={eff} />
                                  </div>
                                  <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                    {d.projectTitle || 'Untitled'} · {formatDateDisplay(d.issueDate)}
                                  </p>
                                </div>
                                <div className="text-right">
                                  <p className="tabular-nums text-xs font-extrabold text-slate-900 dark:text-white">
                                    {formatCurrency(t.grandTotal, d.currencyCode)}
                                  </p>
                                  {d.type === 'invoice' && t.balanceDue > 0 && (
                                    <p className="tabular-nums text-[10px] font-semibold text-amber-600">
                                      Due: {formatCurrency(t.balanceDue, d.currencyCode)}
                                    </p>
                                  )}
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {drawerTab === 'timeline' && (
                <div className="space-y-3">
                  {selected360.timeline.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400 dark:border-slate-800">
                      No activity recorded for this account yet.
                    </p>
                  ) : (
                    <div className="relative space-y-3 border-l-2 border-slate-200 pl-4 dark:border-slate-800">
                      {selected360.timeline.map((item) => {
                        const meta = TIMELINE_META[item.kind];
                        return (
                          <div key={item.id} className="relative rounded-xl border border-slate-100 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/40">
                            <span
                              className={`absolute top-4 -left-[22px] h-2.5 w-2.5 rounded-full ring-4 ring-white dark:ring-[#0E1522] ${meta.dotCls}`}
                            />
                            <div className="flex items-center justify-between gap-2">
                              <span className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${meta.badgeCls}`}>
                                {meta.label}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                                <History className="h-2.5 w-2.5" />
                                {formatDateDisplay(item.timestamp.slice(0, 10))}
                              </span>
                            </div>
                            <p className="mt-1.5 text-xs font-bold text-slate-900 dark:text-white">
                              {item.title}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {item.detail}
                              {item.actor ? ` · by ${item.actor}` : ''}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteClient(deleteTarget.id);
        }}
        title={`Remove "${deleteTarget?.name}"?`}
        description="Existing invoices issued to this client remain intact because they store immutable client snapshots."
        confirmLabel="Remove Client"
      />
    </div>
  );
};
