import React, { useMemo, useState } from 'react';
import { Download, Package, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { formatCurrency } from '../../domain/calculations';
import { GST_RATE_PRESETS } from '../../domain/constants';
import type { CatalogItem } from '../../domain/types';
import { downloadTextFile, toCsv } from '../../domain/validation';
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

const EMPTY_ITEM: Omit<CatalogItem, 'id' | 'createdAt' | 'updatedAt'> = {
  name: '',
  description: '',
  category: 'Web Development',
  sku: '',
  hsnSac: '998314',
  unit: 'Sprint',
  defaultRate: 100000,
  defaultTaxRate: 18,
};

export const CatalogView: React.FC = () => {
  const { db, saveCatalogItem, deleteCatalogItem, pushToast } = useApp();
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState(EMPTY_ITEM);
  const [deleteTarget, setDeleteTarget] = useState<CatalogItem | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.catalog.filter(
      (i) =>
        !q ||
        i.name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q) ||
        i.hsnSac.toLowerCase().includes(q) ||
        i.sku.toLowerCase().includes(q),
    );
  }, [db.catalog, search]);

  const openCreate = () => {
    setEditingId(undefined);
    setForm(EMPTY_ITEM);
    setModalOpen(true);
  };

  const openEdit = (item: CatalogItem) => {
    setEditingId(item.id);
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = item;
    void _id;
    void _c;
    void _u;
    setForm(rest);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    saveCatalogItem({ ...form, id: editingId });
    setModalOpen(false);
  };

  const handleExport = () => {
    const headers = ['SKU', 'Name', 'Category', 'SAC_HSN', 'Unit', 'DefaultRateINR', 'GSTRate', 'Description'];
    const rows = db.catalog.map((i) => [
      i.sku,
      i.name,
      i.category,
      i.hsnSac,
      i.unit,
      i.defaultRate,
      i.defaultTaxRate,
      i.description,
    ]);
    downloadTextFile('pathixo_services_catalog.csv', toCsv(headers, rows), 'text/csv;charset=utf-8');
    pushToast({ type: 'success', title: `Exported ${db.catalog.length} catalog items` });
  };

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:flex-row sm:items-center dark:border-slate-800 dark:bg-[#0E1522]">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search services, SAC codes, SKU..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#008b94] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={handleExport} className={secondaryBtnCls}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button type="button" onClick={openCreate} className={primaryBtnCls}>
            <Plus className="h-3.5 w-3.5" />
            Add Service
          </button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="No catalog items found"
          description="Save reusable engineering deliverables, sprints, retainers, and SAC codes."
          action={
            <button type="button" onClick={openCreate} className={primaryBtnCls}>
              <Plus className="h-3.5 w-3.5" />
              Add Service Item
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0E1522]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[10.5px] font-semibold tracking-wider text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                  <th className="px-5 py-3.5">Service / Item</th>
                  <th className="px-4 py-3.5">Category</th>
                  <th className="px-4 py-3.5">SAC / HSN</th>
                  <th className="px-4 py-3.5 text-right">Default Rate</th>
                  <th className="px-4 py-3.5 text-center">GST</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filtered.map((item) => (
                  <tr key={item.id} className="transition hover:bg-slate-50 dark:hover:bg-slate-800/35">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-slate-900 dark:text-white">{item.name}</p>
                      <p className="mt-0.5 max-w-md truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {item.description}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {item.category}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                      {item.hsnSac || '—'}
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-right font-bold text-slate-900 dark:text-white">
                      {formatCurrency(item.defaultRate, 'INR')}
                      <span className="ml-1 text-[10.5px] font-normal text-slate-400">
                        / {item.unit}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 text-center font-semibold text-teal-700 dark:text-teal-300">
                      {item.defaultTaxRate}%
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(item)}
                          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(item)}
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Service Item' : 'Add Service Item'}
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" form="catalog-form" className={primaryBtnCls}>
              {editingId ? 'Save Changes' : 'Add to Catalog'}
            </button>
          </>
        }
      >
        <form id="catalog-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <FieldLabel required>Service Name</FieldLabel>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>SKU Code</FieldLabel>
              <input
                value={form.sku}
                onChange={(e) => setForm({ ...form, sku: e.target.value })}
                placeholder="PX-WEB-02"
                className={`${inputCls} font-mono text-xs`}
              />
            </div>
          </div>

          <div>
            <FieldLabel>Default Description</FieldLabel>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-2 gap-3.5">
            <div>
              <FieldLabel>Category</FieldLabel>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className={selectCls}
              >
                {db.preferences.categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel hint="IT services: 998314">SAC / HSN Code</FieldLabel>
              <input
                value={form.hsnSac}
                onChange={(e) => setForm({ ...form, hsnSac: e.target.value })}
                className={`${inputCls} font-mono text-xs`}
              />
            </div>
            <div>
              <FieldLabel>Default Rate (INR)</FieldLabel>
              <input
                type="number"
                min="0"
                step="any"
                value={form.defaultRate}
                onChange={(e) => setForm({ ...form, defaultRate: Number(e.target.value) || 0 })}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <FieldLabel>Unit</FieldLabel>
                <select
                  value={form.unit}
                  onChange={(e) => setForm({ ...form, unit: e.target.value })}
                  className={selectCls}
                >
                  {db.preferences.units.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel>GST %</FieldLabel>
                <select
                  value={form.defaultTaxRate}
                  onChange={(e) => setForm({ ...form, defaultTaxRate: Number(e.target.value) })}
                  className={selectCls}
                >
                  {GST_RATE_PRESETS.map((r) => (
                    <option key={r} value={r}>
                      {r}%
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteCatalogItem(deleteTarget.id);
        }}
        title={`Delete "${deleteTarget?.name}"?`}
        description="This removes the item from your reusable catalog. Invoices that already include it are unaffected."
        confirmLabel="Delete Item"
      />
    </div>
  );
};
