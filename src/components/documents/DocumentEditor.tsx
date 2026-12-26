import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUp,
  Check,
  Copy,
  Download,
  Eye,
  FileText,
  KanbanSquare,
  Palette,
  Plus,
  Printer,
  RefreshCw,
  Send,
  SlidersHorizontal,
  Trash2,
  Wallet,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  calculateDocumentTotals,
  formatCurrency,
  resolveEffectiveStatus,
  resolveGstSupplyType,
} from '../../domain/calculations';
import {
  ACCENT_SWATCHES,
  CURRENCIES,
  GST_RATE_PRESETS,
  INDIAN_STATES,
  PAYMENT_METHOD_LABELS,
} from '../../domain/constants';
import { addDaysISO, formatDateDisplay, generateId } from '../../domain/id';
import { exportDocumentToPdf } from '../../domain/pdfExport';
import type {
  BillingDocument,
  DocumentStatus,
  DocumentStyleConfig,
  GstSupplyType,
  LineItem,
  TemplateId,
} from '../../domain/types';
import { useApp } from '../../store/AppContext';
import {
  FieldLabel,
  StatusBadge,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../ui/Primitives';
import { InvoicePreview } from './InvoicePreview';
import { RecordPaymentModal } from './RecordPaymentModal';

type EditorTab = 'details' | 'items' | 'adjustments' | 'payments' | 'design';

interface DocumentEditorProps {
  docId: string;
}

export const DocumentEditor: React.FC<DocumentEditorProps> = ({ docId }) => {
  const {
    db,
    currentRole,
    can,
    closeDocumentEditor,
    setActiveNav,
    updateDocument,
    duplicateDocument,
    convertQuoteToInvoice,
    resendInvoiceEmail,
    deletePayment,
    pushToast,
  } = useApp();

  const doc = db.documents.find((d) => d.id === docId) ?? null;
  const linkedDeal = useMemo(() => {
    if (!doc) return null;
    if (doc.dealId) {
      const direct = db.deals.find((dl) => dl.id === doc.dealId);
      if (direct) return direct;
    }
    return (
      db.deals.find(
        (dl) =>
          dl.linkedQuoteId === doc.id ||
          dl.linkedInvoiceId === doc.id ||
          (Boolean(doc.convertedFromQuoteId) && dl.linkedQuoteId === doc.convertedFromQuoteId),
      ) ?? null
    );
  }, [db.deals, doc]);
  const [tab, setTab] = useState<EditorTab>('details');
  const [zoom, setZoom] = useState<number>(0.76);
  const [exporting, setExporting] = useState(false);
  const [mobilePane, setMobilePane] = useState<'edit' | 'preview'>('edit');
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [catalogPickerOpen, setCatalogPickerOpen] = useState(false);

  const totals = useMemo(() => (doc ? calculateDocumentTotals(doc) : null), [doc]);
  const effectiveStatus = useMemo(() => (doc ? resolveEffectiveStatus(doc) : 'draft'), [doc]);

  if (!doc || !totals) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-8 text-center">
        <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
          Document not found.
        </p>
        <button type="button" onClick={closeDocumentEditor} className={`${primaryBtnCls} mt-4`}>
          <ArrowLeft className="h-4 w-4" />
          Back to Documents
        </button>
      </div>
    );
  }

  const patchDoc = (partial: Partial<BillingDocument>) => {
    updateDocument({ ...doc, ...partial });
  };

  const patchStyle = (partial: Partial<DocumentStyleConfig>) => {
    updateDocument({ ...doc, style: { ...doc.style, ...partial } });
  };

  const handleClientSelect = (clientId: string) => {
    const client = db.clients.find((c) => c.id === clientId);
    if (!client) {
      patchDoc({ clientId: null });
      return;
    }
    const nextSupply = resolveGstSupplyType(
      doc.sellerSnapshot.stateCode,
      client.stateCode,
      client.isInternational,
    );
    const matchingBank =
      db.banks.find((b) => b.currencyCode === client.defaultCurrency) ??
      db.banks.find((b) => b.isDefault) ??
      null;
    const dueDays = doc.type === 'quote' ? 30 : client.paymentTermsDays || 15;

    patchDoc({
      clientId: client.id,
      clientSnapshot: {
        name: client.name,
        contactPerson: client.contactPerson,
        email: client.email,
        phone: client.phone,
        gstin: client.gstin,
        pan: client.pan,
        addressLine1: client.addressLine1,
        addressLine2: client.addressLine2,
        city: client.city,
        stateName: client.stateName,
        stateCode: client.stateCode,
        postalCode: client.postalCode,
        country: client.country,
        isInternational: client.isInternational,
        defaultCurrency: client.defaultCurrency,
        paymentTermsDays: client.paymentTermsDays,
      },
      currencyCode: client.defaultCurrency,
      dueDate: addDaysISO(doc.issueDate, dueDays),
      gstSupplyType: nextSupply,
      placeOfSupplyStateName: client.isInternational
        ? 'Outside India (Export)'
        : client.stateName || doc.sellerSnapshot.stateName,
      placeOfSupplyStateCode: client.isInternational
        ? '96'
        : client.stateCode || doc.sellerSnapshot.stateCode,
      bankId: matchingBank?.id ?? doc.bankId,
      bankSnapshot: matchingBank
        ? {
            label: matchingBank.label,
            accountHolder: matchingBank.accountHolder,
            bankName: matchingBank.bankName,
            branch: matchingBank.branch,
            accountNumber: matchingBank.accountNumber,
            ifscCode: matchingBank.ifscCode,
            swiftCode: matchingBank.swiftCode,
            accountType: matchingBank.accountType,
            upiId: matchingBank.upiId,
            currencyCode: matchingBank.currencyCode,
          }
        : doc.bankSnapshot,
      items:
        nextSupply === 'export'
          ? doc.items.map((it) => ({ ...it, taxRate: 0 }))
          : doc.items,
      style: {
        ...doc.style,
        showUpiQr: client.defaultCurrency === 'INR' && doc.type === 'invoice',
      },
    });
  };

  const handleBankSelect = (bankId: string) => {
    const bank = db.banks.find((b) => b.id === bankId);
    if (!bank) {
      patchDoc({ bankId: null, bankSnapshot: null });
      return;
    }
    patchDoc({
      bankId: bank.id,
      bankSnapshot: {
        label: bank.label,
        accountHolder: bank.accountHolder,
        bankName: bank.bankName,
        branch: bank.branch,
        accountNumber: bank.accountNumber,
        ifscCode: bank.ifscCode,
        swiftCode: bank.swiftCode,
        accountType: bank.accountType,
        upiId: bank.upiId,
        currencyCode: bank.currencyCode,
      },
    });
  };

  const handleRefreshSellerSnapshot = () => {
    patchDoc({ sellerSnapshot: { ...db.company } });
    pushToast({ type: 'success', title: 'Synced latest company profile into this document' });
  };

  const updateLine = (itemId: string, partial: Partial<LineItem>) => {
    patchDoc({
      items: doc.items.map((item) => (item.id === itemId ? { ...item, ...partial } : item)),
    });
  };

  const addBlankLine = () => {
    patchDoc({
      items: [
        ...doc.items,
        {
          id: generateId('li'),
          name: '',
          description: '',
          hsnSac: '998314',
          quantity: 1,
          unit: 'Unit',
          rate: 0,
          discountType: 'percent',
          discountValue: 0,
          taxRate: doc.gstSupplyType === 'export' || doc.gstSupplyType === 'none' ? 0 : 18,
        },
      ],
    });
  };

  const addFromCatalog = (catalogId: string) => {
    const item = db.catalog.find((c) => c.id === catalogId);
    if (!item) return;
    patchDoc({
      items: [
        ...doc.items,
        {
          id: generateId('li'),
          catalogItemId: item.id,
          name: item.name,
          description: item.description,
          hsnSac: item.hsnSac,
          quantity: 1,
          unit: item.unit,
          rate: item.defaultRate,
          discountType: 'percent',
          discountValue: 0,
          taxRate:
            doc.gstSupplyType === 'export' || doc.gstSupplyType === 'none'
              ? 0
              : item.defaultTaxRate,
        },
      ],
    });
    setCatalogPickerOpen(false);
    pushToast({ type: 'success', title: `Added "${item.name}"` });
  };

  const removeLine = (itemId: string) => {
    if (doc.items.length === 1) {
      pushToast({ type: 'warning', title: 'Keep at least one line item' });
      return;
    }
    patchDoc({ items: doc.items.filter((i) => i.id !== itemId) });
  };

  const moveLine = (idx: number, direction: -1 | 1) => {
    const target = idx + direction;
    if (target < 0 || target >= doc.items.length) return;
    const next = [...doc.items];
    const [moved] = next.splice(idx, 1);
    next.splice(target, 0, moved);
    patchDoc({ items: next });
  };

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      await exportDocumentToPdf(doc);
      pushToast({ type: 'success', title: 'PDF exported successfully' });
    } catch (err) {
      console.error(err);
      pushToast({ type: 'error', title: 'PDF export failed', description: 'Try using Print to PDF.' });
    } finally {
      setExporting(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const tabs: { id: EditorTab; label: string; icon: React.ReactNode }[] = [
    { id: 'details', label: 'Details', icon: <FileText className="h-3.5 w-3.5" /> },
    { id: 'items', label: `Items (${doc.items.length})`, icon: <Plus className="h-3.5 w-3.5" /> },
    { id: 'adjustments', label: 'Tax & Terms', icon: <SlidersHorizontal className="h-3.5 w-3.5" /> },
    ...(doc.type === 'invoice'
      ? [{ id: 'payments' as EditorTab, label: `Payments (${doc.payments.length})`, icon: <Wallet className="h-3.5 w-3.5" /> }]
      : []),
    { id: 'design', label: 'Design', icon: <Palette className="h-3.5 w-3.5" /> },
  ];

  const statusOptions: DocumentStatus[] =
    doc.type === 'quote'
      ? ['draft', 'sent', 'accepted', 'declined']
      : ['draft', 'sent', 'partial', 'paid', 'overdue', 'cancelled'];

  return (
    <div className="flex h-screen flex-col bg-[#EDF1F5] dark:bg-[#070B12]">
      {/* Top Studio Toolbar (Hidden when printing) */}
      <header className="no-print z-30 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-2.5 shadow-xs dark:border-slate-800 dark:bg-[#0D1422]">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={closeDocumentEditor}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate font-mono text-sm font-bold text-slate-900 dark:text-white">
                {doc.number}
              </span>
              <StatusBadge status={effectiveStatus} />
              {linkedDeal && (
                <button
                  type="button"
                  onClick={() => {
                    closeDocumentEditor();
                    setActiveNav('pipeline');
                  }}
                  title={`Open CRM Deal: ${linkedDeal.title}`}
                  className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[10px] font-bold text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                >
                  <KanbanSquare className="h-3 w-3" />
                  Deal: {linkedDeal.accountName}
                </button>
              )}
            </div>
            <p className="hidden items-center gap-1.5 text-[11px] text-emerald-600 sm:flex dark:text-emerald-400">
              <Check className="h-3 w-3" />
              Auto-saved locally · Grand Total:{' '}
              <strong className="tabular-nums font-bold text-slate-900 dark:text-white">
                {formatCurrency(totals.grandTotal, doc.currencyCode)}
              </strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mobile Pane Switcher */}
          <div className="flex rounded-xl border border-slate-200 bg-slate-100 p-0.5 lg:hidden dark:border-slate-700 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setMobilePane('edit')}
              className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                mobilePane === 'edit' ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white' : 'text-slate-500'
              }`}
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => setMobilePane('preview')}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                mobilePane === 'preview' ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white' : 'text-slate-500'
              }`}
            >
              <Eye className="h-3 w-3" />
              Preview
            </button>
          </div>

          {doc.type === 'quote' && can('convert_quotes') && (
            <button
              type="button"
              onClick={() => convertQuoteToInvoice(doc.id)}
              className={secondaryBtnCls}
            >
              <ArrowRightLeft className="h-3.5 w-3.5 text-[#008b94]" />
              Convert to Invoice
            </button>
          )}

          {doc.type === 'invoice' && totals.balanceDue > 0 && can('record_payments') && (
            <button
              type="button"
              onClick={() => setPaymentModalOpen(true)}
              className={secondaryBtnCls}
            >
              <Wallet className="h-3.5 w-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Record Payment</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => duplicateDocument(doc.id)}
            className="hidden items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 xl:inline-flex dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            title="Duplicate Document"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>

          {can(doc.type === 'quote' ? 'send_quotes' : 'send_invoices') && (
            <button
              type="button"
              onClick={() => resendInvoiceEmail(doc.id)}
              className="hidden items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-100 md:inline-flex dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              title={`Email ${doc.type} to ${doc.clientSnapshot.email || 'subscriber'}`}
            >
              <Send className="h-3.5 w-3.5" />
              Email {doc.type === 'quote' ? 'Quote' : 'Invoice'}
            </button>
          )}

          <button type="button" onClick={handlePrint} className={secondaryBtnCls}>
            <Printer className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Print</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={exporting}
            className={primaryBtnCls}
          >
            <Download className="h-3.5 w-3.5" />
            {exporting ? 'Exporting...' : 'Download PDF'}
          </button>
        </div>
      </header>

      {/* Split Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* LEFT: Structured Form Editor */}
        <div
          className={`no-print flex w-full flex-col border-r border-slate-200 bg-white lg:w-[49%] xl:w-[46%] dark:border-slate-800 dark:bg-[#0C1320] ${
            mobilePane === 'preview' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Editor Sub-Tabs */}
          <div className="flex gap-1 overflow-x-auto border-b border-slate-200 bg-slate-50/70 px-3 pt-2.5 dark:border-slate-800 dark:bg-slate-900/50">
            {tabs.map((t) => {
              const active = tab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-t-xl border-b-2 px-3.5 py-2 text-xs font-semibold transition ${
                    active
                      ? 'border-[#008b94] bg-white text-[#083254] dark:border-[#00b6be] dark:bg-[#0C1320] dark:text-[#00d4dd]'
                      : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                  }`}
                >
                  {t.icon}
                  {t.label}
                </button>
              );
            })}
          </div>

          {/* Editor Scrollable Body */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5">
            {tab === 'details' && (
              <>
                <section className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-900/40">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <FieldLabel required>Document Number</FieldLabel>
                      <input
                        value={doc.number}
                        onChange={(e) => patchDoc({ number: e.target.value })}
                        className={`${inputCls} font-mono font-semibold`}
                      />
                    </div>
                    <div>
                      <FieldLabel>Status</FieldLabel>
                      <select
                        value={doc.status}
                        onChange={(e) => patchDoc({ status: e.target.value as DocumentStatus })}
                        className={selectCls}
                      >
                        {statusOptions.map((s) => (
                          <option key={s} value={s}>
                            {s.charAt(0).toUpperCase() + s.slice(1)}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <FieldLabel required>Issue Date</FieldLabel>
                      <input
                        type="date"
                        value={doc.issueDate}
                        onChange={(e) => patchDoc({ issueDate: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <FieldLabel required>
                        {doc.type === 'quote' ? 'Valid Until' : 'Due Date'}
                      </FieldLabel>
                      <input
                        type="date"
                        value={doc.dueDate}
                        onChange={(e) => patchDoc({ dueDate: e.target.value })}
                        className={inputCls}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <FieldLabel hint="Optional">PO / Reference No.</FieldLabel>
                      <input
                        value={doc.poNumber}
                        onChange={(e) => patchDoc({ poNumber: e.target.value })}
                        placeholder="PO-2026-042"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <FieldLabel>Currency</FieldLabel>
                      <select
                        value={doc.currencyCode}
                        onChange={(e) =>
                          patchDoc({
                            currencyCode: e.target.value,
                            applyRoundOff: e.target.value === 'INR',
                            style: {
                              ...doc.style,
                              showUpiQr: e.target.value === 'INR' && doc.type === 'invoice',
                            },
                          })
                        }
                        className={selectCls}
                      >
                        {CURRENCIES.map((c) => (
                          <option key={c.code} value={c.code}>
                            {c.code} — {c.name} ({c.symbol.trim()})
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <FieldLabel hint="Shown as Subject line">Project / Engagement Title</FieldLabel>
                    <input
                      value={doc.projectTitle}
                      onChange={(e) => patchDoc({ projectTitle: e.target.value })}
                      placeholder="e.g., Web Platform Engineering — Sprint 1"
                      className={inputCls}
                    />
                  </div>
                </section>

                {/* Client & Place of Supply */}
                <section className="space-y-3.5 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/30">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold tracking-wide text-slate-800 uppercase dark:text-slate-100">
                      {doc.type === 'quote' ? 'Client / Prepared For' : 'Bill To (Client Snapshot)'}
                    </h4>
                  </div>

                  <div>
                    <FieldLabel>Select Saved Client</FieldLabel>
                    <select
                      value={doc.clientId || ''}
                      onChange={(e) => handleClientSelect(e.target.value)}
                      className={selectCls}
                    >
                      <option value="">— Custom / One-time Client —</option>
                      {db.clients.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} ({c.isInternational ? c.country : c.stateName || 'India'})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <FieldLabel required>Client / Company Name</FieldLabel>
                      <input
                        value={doc.clientSnapshot.name}
                        onChange={(e) =>
                          patchDoc({
                            clientSnapshot: { ...doc.clientSnapshot, name: e.target.value },
                          })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <FieldLabel>Contact Person</FieldLabel>
                      <input
                        value={doc.clientSnapshot.contactPerson}
                        onChange={(e) =>
                          patchDoc({
                            clientSnapshot: { ...doc.clientSnapshot, contactPerson: e.target.value },
                          })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <FieldLabel>Client Email</FieldLabel>
                      <input
                        type="email"
                        value={doc.clientSnapshot.email}
                        onChange={(e) =>
                          patchDoc({
                            clientSnapshot: { ...doc.clientSnapshot, email: e.target.value },
                          })
                        }
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <FieldLabel>Client GSTIN</FieldLabel>
                      <input
                        value={doc.clientSnapshot.gstin}
                        onChange={(e) =>
                          patchDoc({
                            clientSnapshot: {
                              ...doc.clientSnapshot,
                              gstin: e.target.value.toUpperCase(),
                            },
                          })
                        }
                        placeholder="07AAACV1234F1Z5"
                        className={`${inputCls} font-mono text-xs uppercase`}
                      />
                    </div>
                  </div>

                  <div>
                    <FieldLabel>Billing Address</FieldLabel>
                    <input
                      value={doc.clientSnapshot.addressLine1}
                      onChange={(e) =>
                        patchDoc({
                          clientSnapshot: { ...doc.clientSnapshot, addressLine1: e.target.value },
                        })
                      }
                      placeholder="Street address"
                      className={inputCls}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <FieldLabel>GST Supply Type</FieldLabel>
                      <select
                        value={doc.gstSupplyType}
                        onChange={(e) => {
                          const next = e.target.value as GstSupplyType;
                          patchDoc({
                            gstSupplyType: next,
                            placeOfSupplyStateName:
                              next === 'export'
                                ? 'Outside India (Export)'
                                : doc.placeOfSupplyStateName,
                            placeOfSupplyStateCode:
                              next === 'export' ? '96' : doc.placeOfSupplyStateCode,
                            items:
                              next === 'export' || next === 'none'
                                ? doc.items.map((it) => ({ ...it, taxRate: 0 }))
                                : doc.items,
                          });
                        }}
                        className={selectCls}
                      >
                        <option value="intra_state">Intra-State (CGST + SGST)</option>
                        <option value="inter_state">Inter-State (IGST)</option>
                        <option value="export">Export / Zero-Rated (0%)</option>
                        <option value="none">No Tax / Exempt</option>
                      </select>
                    </div>
                    <div>
                      <FieldLabel>Place of Supply</FieldLabel>
                      <select
                        value={doc.placeOfSupplyStateCode}
                        disabled={doc.gstSupplyType === 'export'}
                        onChange={(e) => {
                          const st = INDIAN_STATES.find((s) => s.code === e.target.value);
                          if (!st) return;
                          const supply = resolveGstSupplyType(
                            doc.sellerSnapshot.stateCode,
                            st.code,
                            false,
                          );
                          patchDoc({
                            placeOfSupplyStateCode: st.code,
                            placeOfSupplyStateName: st.name,
                            gstSupplyType: supply,
                          });
                        }}
                        className={selectCls}
                      >
                        <option value="96">Outside India (Export)</option>
                        {INDIAN_STATES.map((st) => (
                          <option key={st.code} value={st.code}>
                            {st.code} — {st.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </section>

                {/* Bank & Seller Snapshot */}
                <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/30">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold tracking-wide text-slate-800 uppercase dark:text-slate-100">
                      Seller &amp; Bank Account
                    </h4>
                    <button
                      type="button"
                      onClick={handleRefreshSellerSnapshot}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008b94] hover:underline dark:text-[#00d4dd]"
                    >
                      <RefreshCw className="h-3 w-3" />
                      Sync Company Info
                    </button>
                  </div>
                  <select
                    value={doc.bankId || ''}
                    onChange={(e) => handleBankSelect(e.target.value)}
                    className={selectCls}
                  >
                    <option value="">— No Bank Account Shown —</option>
                    {db.banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.label} ({b.currencyCode})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Historical snapshots ensure editing company or client records later never alters
                    already-issued invoices.
                  </p>
                </section>
              </>
            )}

            {tab === 'items' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold tracking-wide text-slate-800 uppercase dark:text-slate-100">
                      Line Items
                    </h4>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Add services from catalog or type custom deliverables
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setCatalogPickerOpen((o) => !o)}
                        className={secondaryBtnCls}
                      >
                        From Catalog
                      </button>
                      {catalogPickerOpen && (
                        <div className="absolute right-0 z-20 mt-1.5 w-72 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-[#111927]">
                          <div className="max-h-64 overflow-y-auto p-1.5">
                            {db.catalog.length === 0 ? (
                              <p className="p-3 text-xs text-slate-400">No catalog items yet.</p>
                            ) : (
                              db.catalog.map((c) => (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() => addFromCatalog(c.id)}
                                  className="flex w-full flex-col rounded-lg px-3 py-2 text-left transition hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
                                    {c.name}
                                  </span>
                                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400">
                                    SAC {c.hsnSac} · {formatCurrency(c.defaultRate, 'INR')} /{' '}
                                    {c.unit} · {c.defaultTaxRate}% GST
                                  </span>
                                </button>
                              ))
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                    <button type="button" onClick={addBlankLine} className={primaryBtnCls}>
                      <Plus className="h-3.5 w-3.5" />
                      Add Line
                    </button>
                  </div>
                </div>

                <div className="space-y-3">
                  {doc.items.map((item, idx) => {
                    const lineCalc = totals.lines[idx];
                    return (
                      <div
                        key={item.id}
                        className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 transition focus-within:border-[#008b94]/60 dark:border-slate-800 dark:bg-slate-900/40"
                      >
                        <div className="mb-3 flex items-center justify-between">
                          <span className="text-[10.5px] font-bold tracking-wider text-slate-500 uppercase">
                            Item #{idx + 1} ·{' '}
                            <span className="tabular-nums text-slate-900 dark:text-white">
                              {formatCurrency(lineCalc.lineTotal, doc.currencyCode)}
                            </span>
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveLine(idx, -1)}
                              disabled={idx === 0}
                              className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-800"
                              title="Move up"
                            >
                              <ArrowUp className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveLine(idx, 1)}
                              disabled={idx === doc.items.length - 1}
                              className="rounded-lg p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30 dark:hover:bg-slate-800"
                              title="Move down"
                            >
                              <ArrowDown className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeLine(item.id)}
                              className="rounded-lg p-1 text-rose-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/50"
                              title="Delete item"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="space-y-3">
                          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                            <div className="sm:col-span-2">
                              <FieldLabel required>Item / Service Name</FieldLabel>
                              <input
                                value={item.name}
                                onChange={(e) => updateLine(item.id, { name: e.target.value })}
                                placeholder="e.g., Full-Stack Web Application Engineering"
                                className={inputCls}
                              />
                            </div>
                            <div>
                              <FieldLabel>SAC / HSN</FieldLabel>
                              <input
                                value={item.hsnSac}
                                onChange={(e) => updateLine(item.id, { hsnSac: e.target.value })}
                                placeholder="998314"
                                className={`${inputCls} font-mono text-xs`}
                              />
                            </div>
                          </div>

                          <div>
                            <FieldLabel>Description</FieldLabel>
                            <textarea
                              rows={2}
                              value={item.description}
                              onChange={(e) => updateLine(item.id, { description: e.target.value })}
                              placeholder="Deliverables, sprint scope, milestone details..."
                              className={`${inputCls} text-xs`}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                            <div>
                              <FieldLabel>Qty</FieldLabel>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={item.quantity}
                                onChange={(e) =>
                                  updateLine(item.id, { quantity: Number(e.target.value) || 0 })
                                }
                                className={`${inputCls} tabular-nums`}
                              />
                            </div>
                            <div>
                              <FieldLabel>Unit</FieldLabel>
                              <select
                                value={item.unit}
                                onChange={(e) => updateLine(item.id, { unit: e.target.value })}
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
                              <FieldLabel>Rate ({doc.currencyCode})</FieldLabel>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={item.rate}
                                onChange={(e) =>
                                  updateLine(item.id, { rate: Number(e.target.value) || 0 })
                                }
                                className={`${inputCls} tabular-nums`}
                              />
                            </div>
                            <div>
                              <FieldLabel>GST %</FieldLabel>
                              <select
                                value={item.taxRate}
                                disabled={doc.gstSupplyType === 'none'}
                                onChange={(e) =>
                                  updateLine(item.id, { taxRate: Number(e.target.value) })
                                }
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

                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <span className="text-[10.5px] font-semibold text-slate-500">
                              Line Discount:
                            </span>
                            <select
                              value={item.discountType}
                              onChange={(e) =>
                                updateLine(item.id, {
                                  discountType: e.target.value as 'percent' | 'fixed',
                                })
                              }
                              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-[#0A101B]"
                            >
                              <option value="percent">%</option>
                              <option value="fixed">{doc.currencyCode}</option>
                            </select>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={item.discountValue}
                              onChange={(e) =>
                                updateLine(item.id, {
                                  discountValue: Number(e.target.value) || 0,
                                })
                              }
                              className="tabular-nums w-24 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-[#0A101B]"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'adjustments' && (
              <div className="space-y-4">
                <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/30">
                  <h4 className="text-xs font-bold tracking-wide text-slate-800 uppercase dark:text-slate-100">
                    Tax Mode &amp; Adjustments
                  </h4>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <FieldLabel>Tax Pricing Mode</FieldLabel>
                      <select
                        value={doc.taxMode}
                        onChange={(e) =>
                          patchDoc({ taxMode: e.target.value as 'exclusive' | 'inclusive' })
                        }
                        className={selectCls}
                      >
                        <option value="exclusive">Exclusive (GST added on top)</option>
                        <option value="inclusive">Inclusive (GST included in rate)</option>
                      </select>
                    </div>
                    <div>
                      <FieldLabel hint={`Max ${currentRole.maxDiscountPercent}% for ${currentRole.shortTitle}`}>
                        Document Discount
                      </FieldLabel>
                      <div className="flex gap-1.5">
                        <select
                          value={doc.discountType}
                          onChange={(e) =>
                            patchDoc({ discountType: e.target.value as 'percent' | 'fixed' })
                          }
                          className="w-20 rounded-xl border border-slate-200 bg-white px-2 py-2 text-xs dark:border-slate-700 dark:bg-[#0A101B]"
                        >
                          <option value="percent">%</option>
                          <option value="fixed">{doc.currencyCode}</option>
                        </select>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={doc.discountValue}
                          onChange={(e) => {
                            const val = Number(e.target.value) || 0;
                            if (doc.discountType === 'percent' && val > currentRole.maxDiscountPercent) {
                              pushToast({
                                type: 'warning',
                                title: `Discount exceeds ${currentRole.shortTitle} cap (${currentRole.maxDiscountPercent}%)`,
                                description: 'Capped to your role limit. Escalate to your manager for higher discounts.',
                              });
                              patchDoc({ discountValue: currentRole.maxDiscountPercent });
                              return;
                            }
                            patchDoc({ discountValue: val });
                          }}
                          className={`${inputCls} tabular-nums`}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <FieldLabel>Shipping / Handling</FieldLabel>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={doc.shippingAmount}
                        onChange={(e) =>
                          patchDoc({ shippingAmount: Number(e.target.value) || 0 })
                        }
                        className={`${inputCls} tabular-nums`}
                      />
                    </div>
                    <div>
                      <FieldLabel>Surcharge Label</FieldLabel>
                      <input
                        value={doc.surchargeLabel}
                        onChange={(e) => patchDoc({ surchargeLabel: e.target.value })}
                        placeholder="e.g., Rush Delivery"
                        className={inputCls}
                      />
                    </div>
                    <div>
                      <FieldLabel>Surcharge Amount</FieldLabel>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={doc.surchargeAmount}
                        onChange={(e) =>
                          patchDoc({ surchargeAmount: Number(e.target.value) || 0 })
                        }
                        className={`${inputCls} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-5 pt-1">
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={doc.applyRoundOff}
                        onChange={(e) => patchDoc({ applyRoundOff: e.target.checked })}
                        className="h-4 w-4 rounded accent-[#008b94]"
                      />
                      Auto round-off Grand Total
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <input
                        type="checkbox"
                        checked={doc.reverseCharge}
                        onChange={(e) => patchDoc({ reverseCharge: e.target.checked })}
                        className="h-4 w-4 rounded accent-[#008b94]"
                      />
                      Reverse Charge Mechanism (RCM)
                    </label>
                  </div>
                </section>

                <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/30">
                  <div>
                    <FieldLabel>Notes (Visible to Client)</FieldLabel>
                    <textarea
                      rows={3}
                      value={doc.notes}
                      onChange={(e) => patchDoc({ notes: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <FieldLabel>Terms &amp; Conditions</FieldLabel>
                    <textarea
                      rows={5}
                      value={doc.terms}
                      onChange={(e) => patchDoc({ terms: e.target.value })}
                      className={inputCls}
                    />
                  </div>
                </section>
              </div>
            )}

            {tab === 'payments' && doc.type === 'invoice' && (
              <div className="space-y-4">
                <div className="grid grid-cols-3 gap-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
                    <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                      Grand Total
                    </p>
                    <p className="tabular-nums mt-1 text-sm font-bold text-slate-900 dark:text-white">
                      {formatCurrency(totals.grandTotal, doc.currencyCode)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                    <p className="text-[10px] font-bold tracking-wider text-emerald-700 uppercase dark:text-emerald-400">
                      Paid
                    </p>
                    <p className="tabular-nums mt-1 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                      {formatCurrency(totals.totalPaid, doc.currencyCode)}
                    </p>
                  </div>
                  <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3 dark:border-rose-900/50 dark:bg-rose-950/30">
                    <p className="text-[10px] font-bold tracking-wider text-rose-700 uppercase dark:text-rose-400">
                      Balance Due
                    </p>
                    <p className="tabular-nums mt-1 text-sm font-bold text-rose-700 dark:text-rose-300">
                      {formatCurrency(totals.balanceDue, doc.currencyCode)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold tracking-wide text-slate-800 uppercase dark:text-slate-100">
                    Payment Ledger
                  </h4>
                  <button
                    type="button"
                    onClick={() => setPaymentModalOpen(true)}
                    className={primaryBtnCls}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Log Payment
                  </button>
                </div>

                {doc.payments.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500 dark:border-slate-700">
                    No payments recorded yet. Log full or partial settlements to update the invoice
                    status &amp; UPI QR balance automatically.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {doc.payments.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-slate-900/40"
                      >
                        <div>
                          <p className="tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400">
                            {formatCurrency(p.amount, doc.currencyCode)}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {formatDateDisplay(p.date)} · {PAYMENT_METHOD_LABELS[p.method] || p.method}
                          </p>
                          {(p.reference || p.note) && (
                            <p className="mt-0.5 font-mono text-[10.5px] text-slate-500">
                              {[p.reference, p.note].filter(Boolean).join(' — ')}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => deletePayment(doc.id, p.id)}
                          className="rounded-lg p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          title="Delete payment"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'design' && (
              <div className="space-y-5">
                <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/30">
                  <FieldLabel>Document Template</FieldLabel>
                  <div className="grid grid-cols-2 gap-2.5">
                    {(
                      [
                        { id: 'modern', name: 'Modern Studio', desc: 'Clean accent bar & soft tint' },
                        { id: 'executive', name: 'Executive Band', desc: 'Bold full-width header' },
                        { id: 'classic', name: 'Classic Corporate', desc: 'Traditional crisp rules' },
                        { id: 'minimal', name: 'Minimal Swiss', desc: 'Monochrome editorial grid' },
                      ] as { id: TemplateId; name: string; desc: string }[]
                    ).map((tpl) => {
                      const active = doc.style.templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => patchStyle({ templateId: tpl.id })}
                          className={`rounded-xl border p-3 text-left transition ${
                            active
                              ? 'border-[#008b94] bg-[#00b6be]/8 ring-1 ring-[#008b94]/40 dark:border-[#00b6be]'
                              : 'border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50'
                          }`}
                        >
                          <p className="text-xs font-bold text-slate-900 dark:text-white">
                            {tpl.name}
                          </p>
                          <p className="mt-0.5 text-[10.5px] text-slate-500 dark:text-slate-400">
                            {tpl.desc}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/30">
                  <FieldLabel>Brand Accent Color</FieldLabel>
                  <div className="flex flex-wrap items-center gap-2.5">
                    {ACCENT_SWATCHES.map((s) => (
                      <button
                        key={s.hex}
                        type="button"
                        onClick={() => patchStyle({ accentColor: s.hex })}
                        title={s.name}
                        className={`h-8 w-8 rounded-full border-2 transition hover:scale-110 ${
                          doc.style.accentColor.toLowerCase() === s.hex.toLowerCase()
                            ? 'border-slate-900 ring-2 ring-[#00b6be] dark:border-white'
                            : 'border-white shadow-sm dark:border-slate-700'
                        }`}
                        style={{ backgroundColor: s.hex }}
                      />
                    ))}
                    <input
                      type="color"
                      value={doc.style.accentColor}
                      onChange={(e) => patchStyle({ accentColor: e.target.value })}
                      className="h-8 w-10 cursor-pointer rounded-lg border border-slate-200 bg-transparent"
                      title="Custom hex color"
                    />
                  </div>

                  <div className="pt-2">
                    <FieldLabel>Page Size</FieldLabel>
                    <div className="flex gap-2">
                      {(['A4', 'LETTER'] as const).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => patchStyle({ pageSize: sz })}
                          className={`rounded-xl border px-4 py-1.5 text-xs font-semibold transition ${
                            doc.style.pageSize === sz
                              ? 'border-[#008b94] bg-[#083254] text-white dark:bg-[#00b6be] dark:text-slate-950'
                              : 'border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {sz === 'A4' ? 'A4 (210 × 297 mm)' : 'US Letter'}
                        </button>
                      ))}
                    </div>
                  </div>
                </section>

                <section className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900/30">
                  <FieldLabel>Visible Sections</FieldLabel>
                  <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {(
                      [
                        ['showLogo', 'Company Logo'],
                        ['showStatusStamp', 'Status Badge'],
                        ['showHsnSac', 'HSN / SAC Column'],
                        ['showDiscountColumn', 'Discount Column'],
                        ['showPlaceOfSupply', 'Place of Supply'],
                        ['showTaxBreakdown', 'GST Breakdown Table'],
                        ['showAmountInWords', 'Amount in Words'],
                        ['showBankDetails', 'Bank Details'],
                        ['showUpiQr', 'UPI Scan-to-Pay QR'],
                        ['showSignature', 'Authorized Signature'],
                        ['showNotesAndTerms', 'Notes & Terms'],
                      ] as [keyof DocumentStyleConfig, string][]
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-200"
                      >
                        <span>{label}</span>
                        <input
                          type="checkbox"
                          checked={Boolean(doc.style[key])}
                          onChange={(e) => patchStyle({ [key]: e.target.checked })}
                          className="h-4 w-4 rounded accent-[#008b94]"
                        />
                      </label>
                    ))}
                  </div>
                </section>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Live Printable Preview Canvas */}
        <div
          className={`print-only-container flex flex-1 flex-col overflow-hidden bg-[#DCE3EC] dark:bg-[#080E18] ${
            mobilePane === 'edit' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {/* Preview Controls */}
          <div className="no-print flex items-center justify-between border-b border-slate-300/60 bg-white/70 px-4 py-2 backdrop-blur-xs dark:border-slate-800 dark:bg-[#0B1220]/80">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
              Live Preview · {doc.style.pageSize} ·{' '}
              <span className="capitalize">{doc.style.templateId}</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.45, Number((z - 0.1).toFixed(2))))}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="tabular-nums w-11 text-center text-[11px] font-bold text-slate-700 dark:text-slate-200">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.15, Number((z + 0.1).toFixed(2))))}
                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800"
                title="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(0.76)}
                className="ml-1 rounded-lg border border-slate-200 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
              >
                Fit
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto p-6 sm:p-8 print:overflow-visible print:p-0">
            <div
              style={{
                transform: `scale(${zoom})`,
                transformOrigin: 'top center',
                marginBottom: `${Math.round((zoom - 1) * 100)}%`,
              }}
              className="transition-transform duration-150 print:!m-0 print:!transform-none"
            >
              <InvoicePreview doc={doc} />
            </div>
          </div>
        </div>
      </div>

      <RecordPaymentModal
        doc={paymentModalOpen ? doc : null}
        onClose={() => setPaymentModalOpen(false)}
      />
    </div>
  );
};
