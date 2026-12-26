import { calculateDocumentTotals, resolveEffectiveStatus } from './calculations';
import type { Deal } from './crm';
import type { BillingDocument, Client, EmailDeliveryLog, Subscription } from './types';

export interface AccountTimelineEntry {
  id: string;
  kind: 'deal' | 'quote' | 'invoice' | 'payment' | 'email' | 'subscription';
  title: string;
  detail: string;
  timestamp: string;
  actor?: string;
}

export interface Account360Snapshot {
  client: Client;
  deals: Deal[];
  quotes: BillingDocument[];
  invoices: BillingDocument[];
  subscriptions: Subscription[];
  lifetimeValueInr: number;
  lifetimeValueUsd: number;
  outstandingInr: number;
  outstandingUsd: number;
  activePipelineInr: number;
  overdueCount: number;
  timeline: AccountTimelineEntry[];
}

export function buildAccount360(
  client: Client,
  allDocs: BillingDocument[],
  allDeals: Deal[],
  allSubs: Subscription[],
  allEmailLogs: EmailDeliveryLog[],
): Account360Snapshot {
  const normName = client.name.trim().toLowerCase();
  const normEmail = client.email.trim().toLowerCase();

  const matchDoc = (d: BillingDocument) =>
    d.clientId === client.id ||
    (normName.length > 0 && d.clientSnapshot.name.trim().toLowerCase() === normName);

  const docs = allDocs.filter(matchDoc);
  const quotes = docs.filter((d) => d.type === 'quote');
  const invoices = docs.filter((d) => d.type === 'invoice');

  const deals = allDeals.filter(
    (dl) =>
      dl.clientId === client.id ||
      (normName.length > 0 && dl.accountName.trim().toLowerCase() === normName),
  );

  const subscriptions = allSubs.filter(
    (s) =>
      (normEmail.length > 0 && s.subscriberEmail.trim().toLowerCase() === normEmail) ||
      (normName.length > 0 && s.subscriberName.trim().toLowerCase() === normName),
  );

  let lifetimeValueInr = 0;
  let lifetimeValueUsd = 0;
  let outstandingInr = 0;
  let outstandingUsd = 0;
  let overdueCount = 0;

  for (const inv of invoices) {
    if (inv.status === 'cancelled') continue;
    const t = calculateDocumentTotals(inv);
    const eff = resolveEffectiveStatus(inv);
    if (eff === 'draft') continue;
    if (inv.currencyCode === 'INR') {
      lifetimeValueInr += t.grandTotal;
      outstandingInr += t.balanceDue;
    } else if (inv.currencyCode === 'USD') {
      lifetimeValueUsd += t.grandTotal;
      outstandingUsd += t.balanceDue;
    }
    if (eff === 'overdue') overdueCount += 1;
  }

  const activePipelineInr = deals
    .filter((d) => d.stage !== 'won' && d.stage !== 'lost')
    .reduce((s, d) => s + d.valueInr, 0);

  const timeline: AccountTimelineEntry[] = [];

  for (const dl of deals) {
    for (const act of dl.activities) {
      timeline.push({
        id: `dl_${act.id}`,
        kind: 'deal',
        title: dl.title,
        detail: act.message,
        timestamp: act.timestamp,
        actor: act.actorName,
      });
    }
  }

  for (const q of quotes) {
    const t = calculateDocumentTotals(q);
    timeline.push({
      id: `qt_${q.id}`,
      kind: 'quote',
      title: `Quotation ${q.number} (${q.status.toUpperCase()})`,
      detail: `${q.projectTitle || 'Proposal'} · ${q.currencyCode} ${t.grandTotal.toLocaleString('en-IN')}`,
      timestamp: q.createdAt,
      actor: q.senderSnapshot?.name || q.createdByName,
    });
  }

  for (const inv of invoices) {
    const t = calculateDocumentTotals(inv);
    timeline.push({
      id: `inv_${inv.id}`,
      kind: 'invoice',
      title: `Invoice ${inv.number} (${resolveEffectiveStatus(inv).toUpperCase()})`,
      detail: `${inv.projectTitle || 'Billing'} · ${inv.currencyCode} ${t.grandTotal.toLocaleString('en-IN')}`,
      timestamp: inv.createdAt,
      actor: inv.senderSnapshot?.name || inv.createdByName,
    });
    for (const p of inv.payments || []) {
      timeline.push({
        id: `pay_${p.id}`,
        kind: 'payment',
        title: `Payment Received (${inv.number})`,
        detail: `${inv.currencyCode} ${p.amount.toLocaleString('en-IN')} via ${p.method}${p.reference ? ` · ${p.reference}` : ''}`,
        timestamp: `${p.date}T12:00:00Z`,
      });
    }
  }

  const invIds = new Set(docs.map((d) => d.id));
  for (const em of allEmailLogs) {
    if (invIds.has(em.invoiceId) || (normEmail && em.recipientEmail.toLowerCase() === normEmail)) {
      timeline.push({
        id: `em_${em.id}`,
        kind: 'email',
        title: `Email Sent: ${em.invoiceNumber}`,
        detail: em.subject,
        timestamp: em.sentAt,
      });
    }
  }

  for (const sub of subscriptions) {
    timeline.push({
      id: `sub_${sub.id}`,
      kind: 'subscription',
      title: `${sub.productCode.toUpperCase()} Subscription (${sub.planName})`,
      detail: `${sub.currencyCode} ${sub.amount} / ${sub.billingCycle} · ${sub.status.toUpperCase()}`,
      timestamp: sub.createdAt,
    });
  }

  timeline.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return {
    client,
    deals,
    quotes,
    invoices,
    subscriptions,
    lifetimeValueInr,
    lifetimeValueUsd,
    outstandingInr,
    outstandingUsd,
    activePipelineInr,
    overdueCount,
    timeline,
  };
}
