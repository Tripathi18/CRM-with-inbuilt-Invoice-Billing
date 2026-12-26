import React, { useState } from 'react';
import {
  CheckCircle2,
  Code2,
  Copy,
  Eye,
  FileText,
  Mail,
  MailCheck,
  Monitor,
  Play,
  Save,
  Smartphone,
  Webhook,
} from 'lucide-react';
import { formatCurrency } from '../../domain/calculations';
import { CHANNEL_LABELS, INDIAN_STATES } from '../../domain/constants';
import type { EmailDeliveryLog } from '../../domain/types';
import { useApp } from '../../store/AppContext';
import {
  FieldLabel,
  Modal,
  StreamBadge,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../ui/Primitives';

const WEBHOOK_SNIPPET = `// Production Webhook Handler (Node.js / Express or Supabase Edge Function)
// Handles BOTH:
//   1. POST /webhooks/vakxo/subscription  (Website Checkout: Razorpay / Stripe)
//   2. POST /webhooks/krocpdf/play-billing (Mobile App: Google Play RTDN / App Store)

import { Resend } from 'resend';
const resend = new Resend(process.env.RESEND_API_KEY);

export async function handleSubscriptionPaid(event) {
  // 1. Verify webhook signature (Razorpay HMAC / Google Play JWT)
  verifyWebhookSignature(event);

  // 2. Atomically allocate next FY invoice number in PostgreSQL
  //    e.g., PX/2026-27/0010 (prevents duplicate numbers!)
  const invoice = await createPaidGstInvoice({
    product: event.product,          // 'VAKXO' | 'KrocPDF'
    planName: event.planName,        // 'Pro Monthly'
    customerName: event.customer.name,
    customerEmail: event.customer.email,
    amount: event.amount,
    currency: event.currency,        // 'INR' | 'USD'
    hsnSac: '998434',
    gstRate: event.isExport ? 0 : 18,
    transactionRef: event.paymentId,
  });

  // 3. Render vector PDF buffer & auto-email directly to customer's email ID
  const pdfBuffer = await renderInvoicePdfBuffer(invoice);
  await resend.emails.send({
    from: 'Pathixo Billing <billing@pathixo.com>',
    to: [event.customer.email],
    bcc: ['accounts@pathixo.com'],
    subject: \`Your \${event.product} Invoice #\${invoice.number} — Pathixo Private Limited\`,
    html: buildInvoiceEmailHtml(invoice),
    attachments: [{ filename: \`\${invoice.number.replace(/\\//g, '-')}.pdf\`, content: pdfBuffer }],
  });

  return { ok: true, invoiceNumber: invoice.number };
}`;

export const AutomationsView: React.FC = () => {
  const {
    db,
    triggerSubscriptionPurchase,
    updateAutomation,
    openDocumentEditor,
    setActiveNav,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<'logs' | 'simulate' | 'config' | 'webhooks'>('logs');
  const [previewEmail, setPreviewEmail] = useState<EmailDeliveryLog | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // Simulator state
  const [simProductCode, setSimProductCode] = useState<'vakxo' | 'krocpdf'>('vakxo');
  const [simName, setSimName] = useState('Riya Deshmukh');
  const [simEmail, setSimEmail] = useState('riya.deshmukh@example.com');
  const [simStateCode, setSimStateCode] = useState('27');
  const [simInternational, setSimInternational] = useState(false);
  const simProduct = db.products.find((p) => p.code === simProductCode) ?? db.products[0];
  const [simPlanId, setSimPlanId] = useState(simProduct?.plans[1]?.id || simProduct?.plans[0]?.id || '');

  // Config draft
  const [autoDraft, setAutoDraft] = useState(db.automation);

  const handleRunSimulation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!simProduct || !simEmail.trim()) return;
    const plan = simProduct.plans.find((pl) => pl.id === simPlanId) ?? simProduct.plans[0];
    const st = INDIAN_STATES.find((s) => s.code === simStateCode);
    triggerSubscriptionPurchase({
      productId: simProduct.id,
      planId: plan.id,
      subscriberName: simName || 'Customer',
      subscriberEmail: simEmail,
      stateCode: simInternational ? '96' : simStateCode,
      stateName: simInternational ? 'Outside India (Export)' : st?.name || 'Delhi',
      country: simInternational ? 'United States' : 'India',
      isInternational: simInternational,
      currencyCode: simInternational ? 'USD' : 'INR',
      channel: simProduct.code === 'vakxo' ? 'website' : 'google_play',
    });
    setTab('logs');
  };

  const handleCopySnippet = async () => {
    await navigator.clipboard.writeText(WEBHOOK_SNIPPET);
    setCopiedCode(true);
    pushToast({ type: 'success', title: 'Webhook handler code copied!' });
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  return (
    <div className="animate-fade-in space-y-5">
      {/* Architecture Status Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50/90 via-teal-50/60 to-white p-5 sm:flex-row sm:items-center dark:border-emerald-900/50 dark:from-emerald-950/35 dark:via-teal-950/20 dark:to-[#0E1424]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/20">
            <MailCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Automated Subscription Invoice &amp; Email Pipeline
            </h2>
            <p className="mt-0.5 max-w-2xl text-xs text-slate-600 dark:text-slate-300">
              <strong>Local Sandbox Mode:</strong> Simulating a VAKXO or KrocPDF purchase creates a
              real GST invoice, marks it paid, and logs the email preview here. To send live emails
              to customers&apos; inboxes, deploy the webhook blueprint under the{' '}
              <strong>Webhook Code</strong> tab with your Resend/SMTP API key.
            </p>
          </div>
        </div>
        <button type="button" onClick={() => setTab('simulate')} className={primaryBtnCls}>
          <Play className="h-3.5 w-3.5" />
          Simulate Purchase
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs dark:border-slate-800 dark:bg-[#0E1424]">
        {(
          [
            { id: 'logs', label: `Email Delivery Log (${db.emailLogs.length})`, icon: <Mail className="h-3.5 w-3.5" /> },
            { id: 'simulate', label: 'Test Purchase Trigger', icon: <Play className="h-3.5 w-3.5" /> },
            { id: 'config', label: 'Email & Rules Config', icon: <MailCheck className="h-3.5 w-3.5" /> },
            { id: 'webhooks', label: 'Webhook Code (Live Prod)', icon: <Code2 className="h-3.5 w-3.5" /> },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === t.id
                ? 'bg-[#08223A] text-white shadow-xs dark:bg-[#00b6be] dark:text-[#041827]'
                : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Delivery Logs */}
      {tab === 'logs' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0E1424]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-900/50">
                  <th className="px-5 py-3.5">Recipient Email</th>
                  <th className="px-4 py-3.5">Invoice / Subject</th>
                  <th className="px-4 py-3.5">Stream &amp; Channel</th>
                  <th className="px-4 py-3.5 text-right">Amount</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-5 py-3.5 text-right">Preview</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {db.emailLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/35">
                    <td className="px-5 py-3.5">
                      <p className="font-bold text-slate-900 dark:text-white">{log.recipientEmail}</p>
                      <p className="text-[11px] text-slate-400">{log.recipientName}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-mono text-[11px] font-bold text-[#083254] dark:text-[#5ce1e6]">
                        {log.invoiceNumber}
                      </p>
                      <p className="max-w-xs truncate text-[11px] text-slate-500 dark:text-slate-400">
                        {log.subject}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <StreamBadge stream={log.productCode || 'services'} compact />
                        <span className="text-[10.5px] text-slate-400">
                          {CHANNEL_LABELS[log.channel] || log.channel}
                        </span>
                      </div>
                    </td>
                    <td className="tabular-nums px-4 py-3.5 text-right font-bold text-slate-900 dark:text-white">
                      {formatCurrency(log.amount, log.currencyCode)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[10.5px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" />
                        {log.status === 'sent' ? 'Auto-Sent' : log.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewEmail(log)}
                          className={secondaryBtnCls}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Email
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveNav('invoices');
                            openDocumentEditor(log.invoiceId);
                          }}
                          className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
                          title="Open attached Invoice PDF"
                        >
                          <FileText className="h-3.5 w-3.5" />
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

      {/* TAB 2: Interactive Purchase Webhook Simulator */}
      {tab === 'simulate' && (
        <form
          onSubmit={handleRunSimulation}
          className="grid grid-cols-1 gap-6 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs lg:grid-cols-2 dark:border-slate-800 dark:bg-[#0E1424]"
        >
          <div className="space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Simulate Incoming Checkout Event
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  setSimProductCode('vakxo');
                  const p = db.products.find((pr) => pr.code === 'vakxo');
                  if (p) setSimPlanId(p.plans[1]?.id || p.plans[0].id);
                }}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
                  simProductCode === 'vakxo'
                    ? 'border-violet-500 bg-violet-50/70 ring-1 ring-violet-300 dark:bg-violet-950/30'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <Monitor className="h-5 w-5 text-violet-600" />
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">VAKXO</p>
                  <p className="text-[10.5px] text-slate-500">Website Checkout</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSimProductCode('krocpdf');
                  const p = db.products.find((pr) => pr.code === 'krocpdf');
                  if (p) setSimPlanId(p.plans[1]?.id || p.plans[0].id);
                }}
                className={`flex items-center gap-3 rounded-2xl border p-4 text-left transition ${
                  simProductCode === 'krocpdf'
                    ? 'border-orange-500 bg-orange-50/70 ring-1 ring-orange-300 dark:bg-orange-950/30'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <Smartphone className="h-5 w-5 text-orange-500" />
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">KrocPDF</p>
                  <p className="text-[10.5px] text-slate-500">Mobile App Purchase</p>
                </div>
              </button>
            </div>

            <div>
              <FieldLabel required>Select Plan</FieldLabel>
              <select
                value={simPlanId}
                onChange={(e) => setSimPlanId(e.target.value)}
                className={selectCls}
              >
                {simProduct?.plans.map((pl) => (
                  <option key={pl.id} value={pl.id}>
                    {pl.name} — {simInternational ? `$${pl.priceUsd}` : `₹${pl.priceInr}`} ({pl.billingCycle})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel required>Customer Name</FieldLabel>
                <input
                  required
                  value={simName}
                  onChange={(e) => setSimName(e.target.value)}
                  className={inputCls}
                />
              </div>
              <div>
                <FieldLabel required>Customer Email ID</FieldLabel>
                <input
                  required
                  type="email"
                  value={simEmail}
                  onChange={(e) => setSimEmail(e.target.value)}
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <FieldLabel>Buyer State</FieldLabel>
                <select
                  disabled={simInternational}
                  value={simStateCode}
                  onChange={(e) => setSimStateCode(e.target.value)}
                  className={selectCls}
                >
                  {INDIAN_STATES.map((st) => (
                    <option key={st.code} value={st.code}>
                      {st.code} — {st.name}
                    </option>
                  ))}
                </select>
              </div>
              <label className="mt-6 flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={simInternational}
                  onChange={(e) => setSimInternational(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#008b94]"
                />
                International buyer (USD / 0% GST)
              </label>
            </div>

            <button type="submit" className={`${primaryBtnCls} w-full py-2.5`}>
              <Play className="h-4 w-4" />
              Trigger Purchase → Auto-Create Invoice &amp; Email
            </button>
          </div>

          <div className="flex flex-col justify-between rounded-2xl border border-slate-200/80 bg-slate-50 p-5 dark:border-slate-700 dark:bg-slate-900/60">
            <div>
              <p className="text-[10.5px] font-bold tracking-wider text-slate-500 uppercase">
                What happens automatically
              </p>
              <ol className="mt-3 space-y-3 text-xs text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#083254] text-[10px] font-bold text-white dark:bg-[#00b6be] dark:text-slate-950">
                    1
                  </span>
                  <span>
                    Receives verified payment event from{' '}
                    <strong>{simProductCode === 'vakxo' ? 'VAKXO Website Checkout' : 'KrocPDF Mobile App (Google Play)'}</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#083254] text-[10px] font-bold text-white dark:bg-[#00b6be] dark:text-slate-950">
                    2
                  </span>
                  <span>
                    Registers the subscriber under <strong>Subscriptions</strong> with automatic +30d / +365d renewal date.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#083254] text-[10px] font-bold text-white dark:bg-[#00b6be] dark:text-slate-950">
                    3
                  </span>
                  <span>
                    Generates a paid sequential FY <strong>GST Tax Invoice</strong> (CGST+SGST for Delhi, IGST for other states, or 0% Export for USD).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                    4
                  </span>
                  <span>
                    Dispatches the invoice email &amp; PDF receipt to <strong>{simEmail || 'customer@email.com'}</strong> and logs it in delivery history.
                  </span>
                </li>
              </ol>
            </div>
            <p className="mt-5 rounded-xl bg-white p-3 font-mono text-[10.5px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              POST {simProductCode === 'vakxo' ? db.automation.vakxoWebhookUrl : db.automation.krocpdfWebhookUrl}
            </p>
          </div>
        </form>
      )}

      {/* TAB 3: Automation Configuration */}
      {tab === 'config' && (
        <div className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0E1424]">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Auto-Email &amp; Sender Settings
              </h3>
              <p className="text-xs text-slate-500">
                Customize template variables: {'{{product}}, {{plan}}, {{invoiceNumber}}, {{amount}}'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateAutomation(autoDraft)}
              className={primaryBtnCls}
            >
              <Save className="h-3.5 w-3.5" />
              Save Rules
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <FieldLabel>Email Provider</FieldLabel>
              <select
                value={autoDraft.emailProvider}
                onChange={(e) =>
                  setAutoDraft({
                    ...autoDraft,
                    emailProvider: e.target.value as 'resend' | 'sendgrid' | 'ses' | 'smtp',
                  })
                }
                className={selectCls}
              >
                <option value="resend">Resend (Recommended)</option>
                <option value="ses">Amazon SES</option>
                <option value="sendgrid">SendGrid</option>
                <option value="smtp">Custom SMTP (Zoho / Workspace)</option>
              </select>
            </div>
            <div>
              <FieldLabel>Sender Email (From)</FieldLabel>
              <input
                value={autoDraft.senderEmail}
                onChange={(e) => setAutoDraft({ ...autoDraft, senderEmail: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>BCC Accounts Copy</FieldLabel>
              <input
                value={autoDraft.bccAccountsEmail}
                onChange={(e) => setAutoDraft({ ...autoDraft, bccAccountsEmail: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          <div>
            <FieldLabel>Email Subject Template</FieldLabel>
            <input
              value={autoDraft.emailSubjectTemplate}
              onChange={(e) =>
                setAutoDraft({ ...autoDraft, emailSubjectTemplate: e.target.value })
              }
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel>VAKXO Webhook Endpoint</FieldLabel>
              <input
                value={autoDraft.vakxoWebhookUrl}
                onChange={(e) => setAutoDraft({ ...autoDraft, vakxoWebhookUrl: e.target.value })}
                className={`${inputCls} font-mono text-xs`}
              />
            </div>
            <div>
              <FieldLabel>KrocPDF Mobile Billing Webhook</FieldLabel>
              <input
                value={autoDraft.krocpdfWebhookUrl}
                onChange={(e) => setAutoDraft({ ...autoDraft, krocpdfWebhookUrl: e.target.value })}
                className={`${inputCls} font-mono text-xs`}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={autoDraft.autoGenerateOnPurchase}
                onChange={(e) =>
                  setAutoDraft({ ...autoDraft, autoGenerateOnPurchase: e.target.checked })
                }
                className="h-4 w-4 rounded accent-[#008b94]"
              />
              Auto-generate invoice on purchase
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={autoDraft.autoEmailInvoice}
                onChange={(e) =>
                  setAutoDraft({ ...autoDraft, autoEmailInvoice: e.target.checked })
                }
                className="h-4 w-4 rounded accent-[#008b94]"
              />
              Auto-email subscriber immediately
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={autoDraft.attachPdf}
                onChange={(e) => setAutoDraft({ ...autoDraft, attachPdf: e.target.checked })}
                className="h-4 w-4 rounded accent-[#008b94]"
              />
              Attach vector PDF invoice
            </label>
          </div>
        </div>
      )}

      {/* TAB 4: Production Webhook Blueprint */}
      {tab === 'webhooks' && (
        <div className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#0E1424]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                <Webhook className="h-4.5 w-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Live Server Webhook Blueprint (VAKXO + KrocPDF)
                </h3>
                <p className="text-xs text-slate-500">
                  Deploy this handler on Node/Express or Supabase Edge Functions with your Resend API key
                </p>
              </div>
            </div>
            <button type="button" onClick={handleCopySnippet} className={secondaryBtnCls}>
              <Copy className="h-3.5 w-3.5" />
              {copiedCode ? 'Copied!' : 'Copy Code'}
            </button>
          </div>

          <pre className="overflow-x-auto rounded-2xl bg-[#07111F] p-5 font-mono text-[11.5px] leading-relaxed text-slate-200">
            <code>{WEBHOOK_SNIPPET}</code>
          </pre>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            <strong>Security tip:</strong> Never put payment gateway secrets or Resend/SMTP API keys
            in the React frontend. Always verify Razorpay HMAC / Google Play RTDN signatures on
            your backend before issuing an invoice and sending email.
          </p>
        </div>
      )}

      {/* Email Preview Modal */}
      <Modal
        open={Boolean(previewEmail)}
        onClose={() => setPreviewEmail(null)}
        title="Auto-Dispatched Email Preview"
        subtitle={previewEmail?.subject}
        size="md"
        footer={
          previewEmail && (
            <>
              <button type="button" onClick={() => setPreviewEmail(null)} className={secondaryBtnCls}>
                Close
              </button>
              <button
                type="button"
                onClick={() => {
                  const invId = previewEmail.invoiceId;
                  setPreviewEmail(null);
                  setActiveNav('invoices');
                  openDocumentEditor(invId);
                }}
                className={primaryBtnCls}
              >
                <FileText className="h-3.5 w-3.5" />
                Open Attached Invoice
              </button>
            </>
          )
        }
      >
        {previewEmail && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3.5 text-xs dark:bg-slate-900/60">
              <p>
                <span className="text-slate-400">From:</span>{' '}
                <strong>{db.company.legalName}</strong> &lt;{db.automation.senderEmail}&gt;
              </p>
              <p className="mt-1">
                <span className="text-slate-400">To:</span>{' '}
                <strong>{previewEmail.recipientEmail}</strong>
              </p>
              <p className="mt-1">
                <span className="text-slate-400">Attachment:</span>{' '}
                <span className="font-mono text-[#008b94] dark:text-[#00d4dd]">
                  {previewEmail.invoiceNumber.replace(/\//g, '-')}.pdf
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 text-xs leading-relaxed whitespace-pre-line text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              {previewEmail.bodyText}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
