import React, { useState } from 'react';
import { Landmark, Pencil, Plus, Star, Trash2 } from 'lucide-react';
import { CURRENCIES } from '../../domain/constants';
import type { BankAccount } from '../../domain/types';
import { isValidIfsc } from '../../domain/validation';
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

const EMPTY_BANK: Omit<BankAccount, 'id'> = {
  label: '',
  accountHolder: 'Pathixo Private Limited',
  bankName: '',
  branch: '',
  accountNumber: '',
  ifscCode: '',
  swiftCode: '',
  accountType: 'Current',
  upiId: '',
  currencyCode: 'INR',
  isDefault: false,
};

export const BanksView: React.FC = () => {
  const { db, saveBankAccount, setDefaultBank, deleteBankAccount, pushToast } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState(EMPTY_BANK);
  const [deleteTarget, setDeleteTarget] = useState<BankAccount | null>(null);

  const openCreate = () => {
    setEditingId(undefined);
    setForm({ ...EMPTY_BANK, accountHolder: db.company.legalName });
    setModalOpen(true);
  };

  const openEdit = (bank: BankAccount) => {
    setEditingId(bank.id);
    const { id: _id, ...rest } = bank;
    void _id;
    setForm(rest);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.label.trim() || !form.bankName.trim() || !form.accountNumber.trim()) return;
    if (form.ifscCode && !isValidIfsc(form.ifscCode)) {
      pushToast({
        type: 'warning',
        title: 'IFSC format check',
        description: 'Standard Indian IFSC is 11 chars (e.g., HDFC0001234). Saving anyway.',
      });
    }
    saveBankAccount({
      ...form,
      id: editingId,
      ifscCode: form.ifscCode.toUpperCase(),
      swiftCode: form.swiftCode.toUpperCase(),
    });
    setModalOpen(false);
  };

  return (
    <div className="animate-fade-in space-y-5">
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:flex-row sm:items-center dark:border-slate-800 dark:bg-[#0E1522]">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Add your INR corporate account with UPI ID (for instant QR codes) and USD/SWIFT wire
          accounts for export invoices.
        </p>
        <button type="button" onClick={openCreate} className={primaryBtnCls}>
          <Plus className="h-3.5 w-3.5" />
          Add Bank Account
        </button>
      </div>

      {db.banks.length === 0 ? (
        <EmptyState
          icon={<Landmark className="h-6 w-6" />}
          title="No bank accounts configured"
          description="Add a corporate account so clients can pay via NEFT/RTGS, SWIFT, or UPI QR."
          action={
            <button type="button" onClick={openCreate} className={primaryBtnCls}>
              <Plus className="h-3.5 w-3.5" />
              Add Account
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {db.banks.map((bank) => (
            <div
              key={bank.id}
              className={`rounded-2xl border bg-white p-5 shadow-xs transition hover:shadow-md dark:bg-[#0E1522] ${
                bank.isDefault
                  ? 'border-[#008b94]/60 ring-1 ring-[#00b6be]/25 dark:border-[#00b6be]/60'
                  : 'border-slate-200/80 dark:border-slate-800'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#083254]/8 text-[#083254] dark:bg-[#00b6be]/15 dark:text-[#00d4dd]">
                    <Landmark className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{bank.label}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {bank.bankName} {bank.branch ? `· ${bank.branch}` : ''}
                    </p>
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10.5px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                  {bank.currencyCode}
                </span>
              </div>

              <dl className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-900/50">
                <div>
                  <dt className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                    Account Holder
                  </dt>
                  <dd className="mt-0.5 font-semibold text-slate-800 dark:text-slate-100">
                    {bank.accountHolder}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                    Account Number
                  </dt>
                  <dd className="mt-0.5 font-mono font-semibold text-slate-800 dark:text-slate-100">
                    {bank.accountNumber}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                    IFSC Code
                  </dt>
                  <dd className="mt-0.5 font-mono text-slate-700 dark:text-slate-200">
                    {bank.ifscCode || '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                    SWIFT / BIC
                  </dt>
                  <dd className="mt-0.5 font-mono text-slate-700 dark:text-slate-200">
                    {bank.swiftCode || '—'}
                  </dd>
                </div>
                {bank.upiId && (
                  <div className="col-span-2">
                    <dt className="text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                      UPI ID (Auto QR Code)
                    </dt>
                    <dd className="mt-0.5 font-mono font-semibold text-[#008b94] dark:text-[#00d4dd]">
                      {bank.upiId}
                    </dd>
                  </div>
                )}
              </dl>

              <div className="mt-4 flex items-center justify-between">
                {bank.isDefault ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#008b94] dark:text-[#00d4dd]">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    Default Account
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setDefaultBank(bank.id)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white"
                  >
                    <Star className="h-3.5 w-3.5" />
                    Set as Default
                  </button>
                )}

                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => openEdit(bank)} className={secondaryBtnCls}>
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(bank)}
                    className="rounded-xl border border-slate-200 p-2 text-rose-400 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Bank Account' : 'Add Bank Account'}
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setModalOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" form="bank-form" className={primaryBtnCls}>
              {editingId ? 'Save Changes' : 'Add Account'}
            </button>
          </>
        }
      >
        <form id="bank-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <FieldLabel required>Account Label</FieldLabel>
              <input
                required
                value={form.label}
                onChange={(e) => setForm({ ...form, label: e.target.value })}
                placeholder="HDFC Primary Current A/C"
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Currency</FieldLabel>
              <select
                value={form.currencyCode}
                onChange={(e) => setForm({ ...form, currencyCode: e.target.value })}
                className={selectCls}
              >
                {CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} — {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel required>Account Holder Name</FieldLabel>
              <input
                required
                value={form.accountHolder}
                onChange={(e) => setForm({ ...form, accountHolder: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel required>Bank Name</FieldLabel>
              <input
                required
                value={form.bankName}
                onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                placeholder="HDFC Bank Ltd."
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Branch</FieldLabel>
              <input
                value={form.branch}
                onChange={(e) => setForm({ ...form, branch: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel required>Account Number</FieldLabel>
              <input
                required
                value={form.accountNumber}
                onChange={(e) => setForm({ ...form, accountNumber: e.target.value })}
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <FieldLabel>IFSC Code</FieldLabel>
              <input
                value={form.ifscCode}
                onChange={(e) => setForm({ ...form, ifscCode: e.target.value.toUpperCase() })}
                placeholder="HDFC0001234"
                className={`${inputCls} font-mono uppercase`}
              />
            </div>
            <div>
              <FieldLabel>SWIFT / BIC Code</FieldLabel>
              <input
                value={form.swiftCode}
                onChange={(e) => setForm({ ...form, swiftCode: e.target.value.toUpperCase() })}
                placeholder="HDFCINBB"
                className={`${inputCls} font-mono uppercase`}
              />
            </div>
          </div>

          <div>
            <FieldLabel hint="Generates scan-to-pay QR on INR invoices">UPI ID</FieldLabel>
            <input
              value={form.upiId}
              onChange={(e) => setForm({ ...form, upiId: e.target.value })}
              placeholder="pathixo@hdfcbank"
              className={`${inputCls} font-mono`}
            />
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={form.isDefault}
              onChange={(e) => setForm({ ...form, isDefault: e.target.checked })}
              className="h-4 w-4 rounded accent-[#008b94]"
            />
            Set as default bank account for new documents
          </label>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteBankAccount(deleteTarget.id);
        }}
        title={`Delete "${deleteTarget?.label}"?`}
        description="Already-issued invoices keep their saved bank snapshot intact."
        confirmLabel="Delete Account"
      />
    </div>
  );
};
