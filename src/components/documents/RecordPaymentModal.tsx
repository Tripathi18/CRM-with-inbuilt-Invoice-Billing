import React, { useEffect, useState } from 'react';
import { calculateDocumentTotals, formatCurrency } from '../../domain/calculations';
import { PAYMENT_METHOD_LABELS } from '../../domain/constants';
import { todayISO } from '../../domain/id';
import type { BillingDocument, PaymentMethod } from '../../domain/types';
import { useApp } from '../../store/AppContext';
import { FieldLabel, Modal, inputCls, primaryBtnCls, secondaryBtnCls, selectCls } from '../ui/Primitives';

interface RecordPaymentModalProps {
  doc: BillingDocument | null;
  onClose: () => void;
}

export const RecordPaymentModal: React.FC<RecordPaymentModalProps> = ({ doc, onClose }) => {
  const { recordPayment } = useApp();
  const [date, setDate] = useState(todayISO());
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<PaymentMethod>('bank_transfer');
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (doc) {
      const t = calculateDocumentTotals(doc);
      setDate(todayISO());
      setAmount(t.balanceDue > 0 ? t.balanceDue.toFixed(2) : '');
      setMethod(doc.currencyCode === 'INR' ? 'bank_transfer' : 'wise');
      setReference('');
      setNote('');
    }
  }, [doc]);

  if (!doc) return null;
  const totals = calculateDocumentTotals(doc);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) return;
    recordPayment(doc.id, {
      date,
      amount: num,
      method,
      reference: reference.trim(),
      note: note.trim(),
    });
    onClose();
  };

  return (
    <Modal
      open={Boolean(doc)}
      onClose={onClose}
      title={`Record Payment · ${doc.number}`}
      subtitle={`Balance due: ${formatCurrency(totals.balanceDue, doc.currencyCode)} of ${formatCurrency(totals.grandTotal, doc.currencyCode)}`}
      size="sm"
      footer={
        <>
          <button type="button" onClick={onClose} className={secondaryBtnCls}>
            Cancel
          </button>
          <button
            type="submit"
            form="record-payment-form"
            className={primaryBtnCls}
            disabled={!amount || Number(amount) <= 0}
          >
            Save Payment
          </button>
        </>
      }
    >
      <form id="record-payment-form" onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <FieldLabel required>Payment Date</FieldLabel>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <FieldLabel required>Amount ({doc.currencyCode})</FieldLabel>
            <input
              type="number"
              required
              min="0.01"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={`${inputCls} tabular-nums font-semibold`}
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setAmount(totals.balanceDue.toFixed(2))}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            Full Balance ({formatCurrency(totals.balanceDue, doc.currencyCode)})
          </button>
          <button
            type="button"
            onClick={() => setAmount((totals.balanceDue / 2).toFixed(2))}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            50% Partial
          </button>
        </div>

        <div>
          <FieldLabel required>Payment Method</FieldLabel>
          <select
            value={method}
            onChange={(e) => setMethod(e.target.value as PaymentMethod)}
            className={selectCls}
          >
            {Object.entries(PAYMENT_METHOD_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>

        <div>
          <FieldLabel hint="UTR / Txn ID">Reference Number</FieldLabel>
          <input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g., UTR/HDFCR62610189442"
            className={`${inputCls} font-mono text-xs`}
          />
        </div>

        <div>
          <FieldLabel>Note</FieldLabel>
          <textarea
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Optional payment remark..."
            className={inputCls}
          />
        </div>
      </form>
    </Modal>
  );
};
