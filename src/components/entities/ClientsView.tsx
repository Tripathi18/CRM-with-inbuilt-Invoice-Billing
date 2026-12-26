import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  Download,
  FilePlus2,
  Globe2,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { calculateDocumentTotals, formatCurrency } from '../../domain/calculations';
import { CURRENCIES, INDIAN_STATES } from '../../domain/constants';
import type { Client } from '../../domain/types';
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
};

export const ClientsView: React.FC = () => {
  const { db, saveClient, importClients, deleteClient, createDocument, pushToast } = useApp();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState(EMPTY_CLIENT);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const clientStats = useMemo(() => {
    const map = new Map<string, { count: number; totalInr: number; currencyMap: Record<string, number> }>();
    for (const doc of db.documents) {
      if (doc.type !== 'invoice' || !doc.clientId || doc.status === 'cancelled') continue;
      const t = calculateDocumentTotals(doc);
      const entry = map.get(doc.clientId) ?? { count: 0, totalInr: 0, currencyMap: {} };
      entry.count += 1;
      entry.currencyMap[doc.currencyCode] = (entry.currencyMap[doc.currencyCode] || 0) + t.grandTotal;
      map.set(doc.clientId, entry);
    }
    return map;
  }, [db.documents]);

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
        c.country.toLowerCase().includes(q),
    );
  }, [db.clients, search]);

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
                className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md dark:border-slate-800 dark:bg-[#0E1522]"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {client.name}
                      </h3>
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

                  <div className="mt-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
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
                      {st?.count || 0} invoice{st?.count === 1 ? '' : 's'}
                    </span>
                    <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                      {revSummary}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => createDocument('invoice', client.id)}
                      className={`${primaryBtnCls} flex-1 py-1.5`}
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                      Bill Client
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
