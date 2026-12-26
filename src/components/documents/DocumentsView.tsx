import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Copy,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  MailCheck,
  Pencil,
  Search,
  Send,
  Trash2,
  Wallet,
} from 'lucide-react';
import { canAccessDocument } from '../../domain/auth';
import {
  calculateDocumentTotals,
  formatCurrency,
  resolveEffectiveStatus,
} from '../../domain/calculations';
import { formatDateDisplay } from '../../domain/id';
import { exportDocumentToPdf } from '../../domain/pdfExport';
import type { BillingDocument, DocumentStatus, DocumentType, RevenueStream } from '../../domain/types';
import { downloadTextFile, toCsv } from '../../domain/validation';
import { useApp } from '../../store/AppContext';
import {
  ConfirmDialog,
  EmptyState,
  StatusBadge,
  StreamBadge,
  primaryBtnCls,
  secondaryBtnCls,
} from '../ui/Primitives';
import { RecordPaymentModal } from './RecordPaymentModal';

interface DocumentsViewProps {
  docType: DocumentType;
}

export const DocumentsView: React.FC<DocumentsViewProps> = ({ docType }) => {
  const {
    db,
    currentUser,
    can,
    createDocument,
    openDocumentEditor,
    duplicateDocument,
    convertQuoteToInvoice,
    resendInvoiceEmail,
    approveDocument,
    deleteDocument,
    pushToast,
  } = useApp();

  const canCreate = can(docType === 'quote' ? 'create_quotes' : 'create_invoices');
  const canSend = can(docType === 'quote' ? 'send_quotes' : 'send_invoices');
  const canDelete = can(docType === 'quote' ? 'delete_quotes' : 'delete_invoices');
  const canRecordPay = can('record_payments');
  const canConvert = can('convert_quotes');
  const canApprove = can('approve_discounts');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DocumentStatus>('all');
  const [streamFilter, setStreamFilter] = useState<'all' | RevenueStream>('all');
  const [currencyFilter, setCurrencyFilter] = useState<string>('all');
  const [paymentTarget, setPaymentTarget] = useState<BillingDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BillingDocument | null>(null);

  const docs = useMemo(
    () => db.documents.filter((d) => d.type === docType && canAccessDocument(currentUser, d, db.users)),
    [db.documents, db.users, docType, currentUser],
  );

  const currencies = useMemo(() => {
    const s = new Set<string>();
    docs.forEach((d) => s.add(d.currencyCode));
    return Array.from(s);
  }, [docs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return docs
      .filter((d) => {
        const eff = resolveEffectiveStatus(d);
        if (statusFilter !== 'all' && eff !== statusFilter) return false;
        if (streamFilter !== 'all' && (d.revenueStream || 'services') !== streamFilter) return false;
        if (currencyFilter !== 'all' && d.currencyCode !== currencyFilter) return false;
        if (!q) return true;
        return (
          d.number.toLowerCase().includes(q) ||
          d.clientSnapshot.name.toLowerCase().includes(q) ||
          d.projectTitle.toLowerCase().includes(q) ||
          d.poNumber.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.updatedAt.localeCompare(a.updatedAt));
  }, [docs, search, statusFilter, streamFilter, currencyFilter]);

  const filterChips: ('all' | DocumentStatus)[] =
    docType === 'quote'
      ? ['all', 'draft', 'sent', 'accepted', 'declined']
      : ['all', 'draft', 'sent', 'partial', 'paid', 'overdue'];

  const handleExportCsv = () => {
    const headers = [
      'Number',
      'Type',
      'Status',
      'Client',
      'Issue Date',
      'Due Date',
      'Currency',
      'Taxable',
      'CGST',
      'SGST',
      'IGST',
      'Grand Total',
      'Paid',
      'Balance Due',
    ];
    const rows = filtered.map((d) => {
      const t = calculateDocumentTotals(d);
      return [
        d.number,
        d.type.toUpperCase(),
        resolveEffectiveStatus(d).toUpperCase(),
        d.clientSnapshot.name,
        d.issueDate,
        d.dueDate,
        d.currencyCode,
        t.taxableTotal,
        t.totalCgst,
        t.totalSgst,
        t.totalIgst,
        t.grandTotal,
        t.totalPaid,
        t.balanceDue,
      ];
    });
    downloadTextFile(
      `pathixo_${docType}s_${new Date().toISOString().slice(0, 10)}.csv`,
      toCsv(headers, rows),
      'text/csv;charset=utf-8',
    );
    pushToast({ type: 'success', title: `Exported ${filtered.length} records to CSV` });
  };

  return (
    <div className="animate-fade-in space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center dark:border-slate-800 dark:bg-[#0E1522]">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Search ${docType}s by number, client, project...`}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#008b94] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <select
            value={streamFilter}
            onChange={(e) => setStreamFilter(e.target.value as 'all' | RevenueStream)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <option value="all">All Streams</option>
            <option value="services">Studio Services</option>
            <option value="vakxo">VAKXO (Desktop)</option>
            <option value="krocpdf">KrocPDF (Mobile)</option>
          </select>
          {currencies.length > 1 && (
            <select
              value={currencyFilter}
              onChange={(e) => setCurrencyFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="all">All Currencies</option>
              {currencies.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button type="button" onClick={handleExportCsv} className={secondaryBtnCls}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          {canCreate && (
            <button
              type="button"
              onClick={() => createDocument(docType)}
              className={primaryBtnCls}
            >
              {docType === 'quote' ? (
                <FileSpreadsheet className="h-3.5 w-3.5" />
              ) : (
                <FilePlus2 className="h-3.5 w-3.5" />
              )}
              New {docType === 'quote' ? 'Quotation' : 'Invoice'}
            </button>
          )}
        </div>
      </div>

      {/* Status Chips */}
      <div className="flex flex-wrap items-center gap-2">
        {filterChips.map((chip) => {
          const active = statusFilter === chip;
          const count =
            chip === 'all'
              ? docs.length
              : docs.filter((d) => resolveEffectiveStatus(d) === chip).length;
          return (
            <button
              key={chip}
              type="button"
              onClick={() => setStatusFilter(chip)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                active
                  ? 'border-[#083254] bg-[#083254] text-white dark:border-[#00b6be] dark:bg-[#00b6be] dark:text-[#041827]'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#0E1522] dark:text-slate-300 dark:hover:bg-slate-800'
              }`}
            >
              <span className="capitalize">{chip}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                  active ? 'bg-white/20 text-inherit' : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<FileText className="h-6 w-6" />}
          title={`No ${docType}s found`}
          description={
            search || statusFilter !== 'all'
              ? 'Try clearing your search or status filter.'
              : `Create your first ${docType} for Pathixo Private Limited with live PDF preview.`
          }
          action={
            <button
              type="button"
              onClick={() => createDocument(docType)}
              className={primaryBtnCls}
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Create {docType === 'quote' ? 'Quotation' : 'Invoice'}
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0E1522]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[10.5px] font-semibold tracking-wider text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-400">
                  <th className="px-5 py-3.5">Number &amp; Project</th>
                  <th className="px-4 py-3.5">Client</th>
                  <th className="px-4 py-3.5">Issue / {docType === 'quote' ? 'Valid' : 'Due'}</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5 text-right">Total</th>
                  {docType === 'invoice' && <th className="px-4 py-3.5 text-right">Balance</th>}
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filtered.map((doc) => {
                  const totals = calculateDocumentTotals(doc);
                  const eff = resolveEffectiveStatus(doc);
                  return (
                    <tr
                      key={doc.id}
                      className="group transition hover:bg-slate-50/80 dark:hover:bg-slate-800/35"
                    >
                      <td
                        className="cursor-pointer px-5 py-3.5"
                        onClick={() => openDocumentEditor(doc.id)}
                      >
                        <div className="flex items-center gap-1.5">
                          <p className="font-mono text-xs font-bold text-[#083254] group-hover:underline dark:text-[#5CE1E6]">
                            {doc.number}
                          </p>
                          <StreamBadge stream={doc.revenueStream || 'services'} compact />
                          {doc.emailDeliveryStatus === 'sent' && (
                            <span title={`Emailed to ${doc.lastEmailedTo || doc.clientSnapshot.email}`}>
                              <MailCheck className="h-3.5 w-3.5 text-emerald-500" />
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 max-w-[230px] truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {doc.projectTitle || (doc.gstSupplyType === 'export' ? 'Export Supply' : 'GST Invoice')}
                        </p>
                      </td>
                      <td
                        className="cursor-pointer px-4 py-3.5"
                        onClick={() => openDocumentEditor(doc.id)}
                      >
                        <p className="font-semibold text-slate-800 dark:text-slate-100">
                          {doc.clientSnapshot.name || 'Unnamed Client'}
                        </p>
                        <p className="text-[11px] text-slate-400">
                          {doc.gstSupplyType === 'export'
                            ? `Export · ${doc.clientSnapshot.country}`
                            : doc.placeOfSupplyStateName || 'India'}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-slate-600 dark:text-slate-300">
                        <p>{formatDateDisplay(doc.issueDate)}</p>
                        <p className="text-[10.5px] text-slate-400">
                          {docType === 'quote' ? 'Valid' : 'Due'}: {formatDateDisplay(doc.dueDate)}
                        </p>
                      </td>
                      <td className="px-4 py-3.5">
                        <StatusBadge status={eff} />
                      </td>
                      <td className="tabular-nums px-4 py-3.5 text-right font-bold text-slate-900 dark:text-white">
                        {formatCurrency(totals.grandTotal, doc.currencyCode)}
                      </td>
                      {docType === 'invoice' && (
                        <td
                          className={`tabular-nums px-4 py-3.5 text-right font-semibold ${
                            totals.balanceDue > 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          }`}
                        >
                          {totals.balanceDue > 0
                            ? formatCurrency(totals.balanceDue, doc.currencyCode)
                            : 'Settled'}
                        </td>
                      )}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-1">
                          {doc.approvalStatus === 'pending_approval' && canApprove && (
                            <button
                              type="button"
                              onClick={() => approveDocument(doc.id)}
                              className="rounded-lg bg-amber-100 px-2 py-1 text-[10px] font-bold text-amber-800 hover:bg-amber-200 dark:bg-amber-950/70 dark:text-amber-300"
                              title="Approve draft for client sending"
                            >
                              Approve
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openDocumentEditor(doc.id)}
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white"
                            title="Edit & Live Preview"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          {docType === 'invoice' && totals.balanceDue > 0 && canRecordPay && (
                            <button
                              type="button"
                              onClick={() => setPaymentTarget(doc)}
                              className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-50 dark:hover:bg-emerald-950/50"
                              title="Record Payment"
                            >
                              <Wallet className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {docType === 'quote' && canConvert && (
                            <button
                              type="button"
                              onClick={() => convertQuoteToInvoice(doc.id)}
                              className="rounded-lg p-1.5 text-[#008b94] transition hover:bg-teal-50 dark:text-[#00d4dd] dark:hover:bg-teal-950/40"
                              title="Convert to Invoice"
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={async () => {
                              await exportDocumentToPdf(doc);
                              pushToast({ type: 'success', title: `Downloaded ${doc.number}.pdf` });
                            }}
                            className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white"
                            title="Download Vector PDF"
                          >
                            <Download className="h-3.5 w-3.5" />
                          </button>
                          {canSend && (
                            <button
                              type="button"
                              onClick={() => resendInvoiceEmail(doc.id)}
                              className="rounded-lg p-1.5 text-emerald-600 transition hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                              title={`Send email to ${doc.clientSnapshot.email || 'client'}`}
                            >
                              <Send className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canCreate && (
                            <button
                              type="button"
                              onClick={() => duplicateDocument(doc.id)}
                              className="rounded-lg p-1.5 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900 dark:hover:bg-slate-700 dark:hover:text-white"
                              title="Duplicate"
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(doc)}
                              className="rounded-lg p-1.5 text-rose-400 transition hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                              title="Delete"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <RecordPaymentModal doc={paymentTarget} onClose={() => setPaymentTarget(null)} />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteDocument(deleteTarget.id);
        }}
        title={`Delete ${deleteTarget?.number}?`}
        description="This permanently removes the document and its payment ledger entries from your local database. You can always export a JSON backup in Settings first."
        confirmLabel="Delete Permanently"
      />
    </div>
  );
};
