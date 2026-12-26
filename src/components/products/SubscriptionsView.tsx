import React, { useMemo, useState } from 'react';
import {
  FileText,
  MailCheck,
  Monitor,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  XCircle,
} from 'lucide-react';
import { formatCurrency } from '../../domain/calculations';
import { CHANNEL_LABELS, INDIAN_STATES } from '../../domain/constants';
import { formatDateDisplay } from '../../domain/id';
import { calculateSubscriptionMetrics } from '../../domain/subscriptionEngine';
import type { ProductCode, PurchaseChannel } from '../../domain/types';
import { useApp } from '../../store/AppContext';
import {
  EmptyState,
  FieldLabel,
  Modal,
  StreamBadge,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../ui/Primitives';

export const SubscriptionsView: React.FC = () => {
  const {
    db,
    triggerSubscriptionPurchase,
    renewSubscription,
    setSubscriptionStatus,
    openDocumentEditor,
    setActiveNav,
  } = useApp();

  const [filterProduct, setFilterProduct] = useState<'all' | ProductCode>('all');
  const [search, setSearch] = useState('');
  const [newSubOpen, setNewSubOpen] = useState(false);

  // New Subscription Form State
  const defaultProduct = db.products[0];
  const [productId, setProductId] = useState(defaultProduct?.id || 'prod_vakxo');
  const [planId, setPlanId] = useState(defaultProduct?.plans[1]?.id || defaultProduct?.plans[0]?.id || '');
  const [subscriberName, setSubscriberName] = useState('');
  const [subscriberEmail, setSubscriberEmail] = useState('');
  const [subscriberPhone, setSubscriberPhone] = useState('');
  const [gstin, setGstin] = useState('');
  const [isInternational, setIsInternational] = useState(false);
  const [stateCode, setStateCode] = useState('07');
  const [country, setCountry] = useState('India');
  const [channel, setChannel] = useState<PurchaseChannel>('website');
  const [txnId, setTxnId] = useState('');

  const selectedProduct = db.products.find((p) => p.id === productId) ?? db.products[0];
  const selectedPlan =
    selectedProduct?.plans.find((pl) => pl.id === planId) ?? selectedProduct?.plans[0];

  const metrics = useMemo(() => calculateSubscriptionMetrics(db.subscriptions), [db.subscriptions]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.subscriptions.filter((s) => {
      if (filterProduct !== 'all' && s.productCode !== filterProduct) return false;
      if (!q) return true;
      return (
        s.subscriberName.toLowerCase().includes(q) ||
        s.subscriberEmail.toLowerCase().includes(q) ||
        s.planName.toLowerCase().includes(q) ||
        s.externalTransactionId.toLowerCase().includes(q)
      );
    });
  }, [db.subscriptions, filterProduct, search]);

  const handleProductChange = (nextId: string) => {
    setProductId(nextId);
    const prod = db.products.find((p) => p.id === nextId);
    if (prod) {
      setPlanId(prod.plans[0]?.id || '');
      setChannel(prod.defaultChannel);
    }
  };

  const handleCreateSubscription = (e: React.FormEvent) => {
    e.preventDefault();
    if (!subscriberName.trim() || !subscriberEmail.trim() || !selectedProduct || !selectedPlan) return;
    const st = INDIAN_STATES.find((s) => s.code === stateCode);
    triggerSubscriptionPurchase({
      productId: selectedProduct.id,
      planId: selectedPlan.id,
      subscriberName,
      subscriberEmail,
      subscriberPhone,
      gstin,
      stateCode: isInternational ? '96' : stateCode,
      stateName: isInternational ? 'Outside India (Export)' : st?.name || 'Delhi',
      country: isInternational ? country : 'India',
      isInternational,
      currencyCode: isInternational ? 'USD' : 'INR',
      channel,
      externalTransactionId: txnId,
    });
    setNewSubOpen(false);
    setSubscriberName('');
    setSubscriberEmail('');
    setSubscriberPhone('');
    setGstin('');
    setTxnId('');
  };

  return (
    <div className="animate-fade-in space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0E1424]">
          <p className="text-[10.5px] font-bold tracking-wider text-slate-500 uppercase">
            Combined MRR (INR)
          </p>
          <p className="tabular-nums mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {formatCurrency(metrics.mrrInr, 'INR')}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            ARR: {formatCurrency(metrics.arrInr, 'INR')}
            {metrics.mrrUsd > 0 && ` • +$${metrics.mrrUsd}/mo USD`}
          </p>
        </div>

        <div className="rounded-2xl border border-violet-200/70 bg-white p-5 shadow-xs dark:border-violet-900/40 dark:bg-[#0E1424]">
          <div className="flex items-center justify-between">
            <p className="text-[10.5px] font-bold tracking-wider text-violet-600 uppercase dark:text-violet-400">
              VAKXO Subscribers
            </p>
            <Monitor className="h-4 w-4 text-violet-500" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {metrics.vakxoActive}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            MRR: {formatCurrency(metrics.vakxoMrrInr, 'INR')} (Website)
          </p>
        </div>

        <div className="rounded-2xl border border-orange-200/70 bg-white p-5 shadow-xs dark:border-orange-900/40 dark:bg-[#0E1424]">
          <div className="flex items-center justify-between">
            <p className="text-[10.5px] font-bold tracking-wider text-orange-600 uppercase dark:text-orange-400">
              KrocPDF Subscribers
            </p>
            <Smartphone className="h-4 w-4 text-orange-500" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {metrics.krocpdfActive}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            MRR: {formatCurrency(metrics.krocpdfMrrInr, 'INR')} (Mobile App)
          </p>
        </div>

        <div className="rounded-2xl border border-emerald-200/70 bg-white p-5 shadow-xs dark:border-emerald-900/40 dark:bg-[#0E1424]">
          <div className="flex items-center justify-between">
            <p className="text-[10.5px] font-bold tracking-wider text-emerald-600 uppercase dark:text-emerald-400">
              Auto-Invoices Sent
            </p>
            <MailCheck className="h-4 w-4 text-emerald-500" />
          </div>
          <p className="tabular-nums mt-2 text-2xl font-extrabold text-slate-900 dark:text-white">
            {db.emailLogs.length}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Instant receipt delivery log</p>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center dark:border-slate-800 dark:bg-[#0E1424]">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subscriber, email, txn ID..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#008b94] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>
          <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-900">
            {(
              [
                ['all', 'All'],
                ['vakxo', 'VAKXO'],
                ['krocpdf', 'KrocPDF'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilterProduct(id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  filterProduct === id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-700 dark:text-white'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <button type="button" onClick={() => setNewSubOpen(true)} className={primaryBtnCls}>
          <Plus className="h-3.5 w-3.5" />
          New Subscription Sale
        </button>
      </div>

      {/* Table */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<RefreshCw className="h-6 w-6" />}
          title="No subscribers match your filter"
          description="Record a VAKXO website purchase or KrocPDF mobile app purchase to auto-generate and email the tax invoice."
          action={
            <button type="button" onClick={() => setNewSubOpen(true)} className={primaryBtnCls}>
              <Plus className="h-3.5 w-3.5" />
              Record Subscription
            </button>
          }
        />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0E1424]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-900/50">
                  <th className="px-5 py-3.5">Subscriber</th>
                  <th className="px-4 py-3.5">Product &amp; Plan</th>
                  <th className="px-4 py-3.5">Channel / Ref</th>
                  <th className="px-4 py-3.5">Renewal</th>
                  <th className="px-4 py-3.5 text-right">Amount</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filtered.map((s) => (
                  <tr key={s.id} className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/35">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-slate-900 dark:text-white">{s.subscriberName}</p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {s.subscriberEmail}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <StreamBadge stream={s.productCode} compact />
                        <span className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                          {s.planName}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-[11px] font-medium text-slate-700 dark:text-slate-200">
                        {CHANNEL_LABELS[s.channel] || s.channel}
                      </p>
                      <p className="font-mono text-[10px] text-slate-400">
                        {s.externalTransactionId}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <p className="font-medium text-slate-700 dark:text-slate-200">
                        {formatDateDisplay(s.nextRenewalDate)}
                      </p>
                      <p className="text-[10.5px] text-slate-400">
                        {s.invoicesGeneratedCount} invoice{s.invoicesGeneratedCount === 1 ? '' : 's'}
                      </p>
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-right font-bold text-slate-900 dark:text-white">
                      {formatCurrency(s.amount, s.currencyCode)}
                      <span className="block text-[10px] font-normal text-slate-400">
                        /{s.billingCycle === 'yearly' ? 'yr' : 'mo'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase ${
                          s.status === 'active'
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            s.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'
                          }`}
                        />
                        {s.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => renewSubscription(s.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2.5 py-1.5 text-[11px] font-bold text-teal-700 transition hover:bg-teal-100 dark:bg-teal-950/60 dark:text-teal-300"
                          title="Generate next cycle invoice & auto-email"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Renew &amp; Email
                        </button>
                        {s.lastInvoiceId && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveNav('invoices');
                              openDocumentEditor(s.lastInvoiceId!);
                            }}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                            title={`Open ${s.lastInvoiceNumber}`}
                          >
                            <FileText className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {s.status === 'active' && (
                          <button
                            type="button"
                            onClick={() => setSubscriptionStatus(s.id, 'cancelled')}
                            className="rounded-lg border border-slate-200 p-1.5 text-rose-400 hover:bg-rose-50 hover:text-rose-600 dark:border-slate-700 dark:hover:bg-rose-950/40"
                            title="Cancel subscription"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Subscription Checkout Modal */}
      <Modal
        open={newSubOpen}
        onClose={() => setNewSubOpen(false)}
        title="Record Product Subscription"
        subtitle="Automatically generates a paid GST/Export tax invoice and emails it to the subscriber."
        size="lg"
        footer={
          <>
            <button type="button" onClick={() => setNewSubOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" form="new-sub-form" className={primaryBtnCls}>
              <MailCheck className="h-3.5 w-3.5" />
              Create &amp; Auto-Email Invoice
            </button>
          </>
        }
      >
        <form id="new-sub-form" onSubmit={handleCreateSubscription} className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
            <div>
              <FieldLabel required>Product</FieldLabel>
              <select
                value={productId}
                onChange={(e) => handleProductChange(e.target.value)}
                className={selectCls}
              >
                {db.products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.platform})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel required>Subscription Plan</FieldLabel>
              <select
                value={planId}
                onChange={(e) => setPlanId(e.target.value)}
                className={selectCls}
              >
                {selectedProduct?.plans.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.name} — {isInternational ? `$${pl.priceUsd}` : `₹${pl.priceInr}`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Purchase Channel</FieldLabel>
              <select
                value={channel}
                onChange={(e) => setChannel(e.target.value as PurchaseChannel)}
                className={selectCls}
              >
                <option value="website">Website Checkout (VAKXO)</option>
                <option value="google_play">Google Play Billing (KrocPDF)</option>
                <option value="app_store">App Store iOS (KrocPDF)</option>
                <option value="api_webhook">Payment Webhook API</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <FieldLabel required>Subscriber / Company Name</FieldLabel>
              <input
                required
                value={subscriberName}
                onChange={(e) => setSubscriberName(e.target.value)}
                placeholder="e.g., Arjun Kapoor"
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel required hint="Invoice auto-sent here">
                Subscriber Email
              </FieldLabel>
              <input
                required
                type="email"
                value={subscriberEmail}
                onChange={(e) => setSubscriberEmail(e.target.value)}
                placeholder="arjun@example.com"
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Phone (Optional)</FieldLabel>
              <input
                value={subscriberPhone}
                onChange={(e) => setSubscriberPhone(e.target.value)}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel hint="Razorpay / GPA Order ID">Transaction Reference</FieldLabel>
              <input
                value={txnId}
                onChange={(e) => setTxnId(e.target.value)}
                placeholder="Auto-generated if blank"
                className={`${inputCls} font-mono text-xs`}
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
            <input
              type="checkbox"
              checked={isInternational}
              onChange={(e) => setIsInternational(e.target.checked)}
              className="h-4 w-4 rounded accent-[#008b94]"
            />
            International customer (bills in USD, 0% zero-rated Export GST)
          </label>

          {!isInternational ? (
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <FieldLabel>Place of Supply (State)</FieldLabel>
                <select
                  value={stateCode}
                  onChange={(e) => setStateCode(e.target.value)}
                  className={selectCls}
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.code} — {st.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <FieldLabel hint="For B2B ITC claim">Customer GSTIN (Optional)</FieldLabel>
                <input
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="07AAACV1234F1Z5"
                  className={`${inputCls} font-mono text-xs uppercase`}
                />
              </div>
            </div>
          ) : (
            <div>
              <FieldLabel>Country</FieldLabel>
              <input
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                placeholder="United States"
                className={inputCls}
              />
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
};
