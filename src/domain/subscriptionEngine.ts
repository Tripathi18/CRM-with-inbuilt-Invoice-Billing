import {
  calculateDocumentTotals,
  formatCurrency,
  resolveGstSupplyType,
} from './calculations';
import { CHANNEL_LABELS, DEFAULT_STYLE_CONFIG } from './constants';
import { addDaysISO, formatDateDisplay, generateId, todayISO } from './id';
import { formatDocumentNumber } from './numbering';
import type {
  AutomationSettings,
  BankAccount,
  BillingDocument,
  CompanyProfile,
  EmailDeliveryLog,
  NumberingSettings,
  PaymentMethod,
  SaaSProduct,
  Subscription,
} from './types';

export function buildSubscriptionInvoiceAndEmail(params: {
  subscription: Subscription;
  product: SaaSProduct;
  company: CompanyProfile;
  banks: BankAccount[];
  numbering: NumberingSettings;
  automation: AutomationSettings;
  issueDate?: string;
}): { invoice: BillingDocument; emailLog: EmailDeliveryLog; nextSeq: number } {
  const { subscription, product, company, banks, numbering, automation } = params;
  const issueDate = params.issueDate || todayISO();
  const nextSeq = numbering.nextInvoiceSeq + 1;
  const number = formatDocumentNumber('invoice', numbering, numbering.nextInvoiceSeq, issueDate);

  const supplyType = resolveGstSupplyType(
    company.stateCode,
    subscription.stateCode,
    subscription.isInternational,
  );
  const matchingBank =
    banks.find((b) => b.currencyCode === subscription.currencyCode) ??
    banks.find((b) => b.isDefault) ??
    banks[0] ??
    null;

  const taxRate = supplyType === 'export' ? 0 : subscription.gstRate;
  const taxMode = subscription.isInternational ? 'exclusive' : 'inclusive';

  const paymentMethod: PaymentMethod =
    subscription.channel === 'google_play' || subscription.channel === 'app_store'
      ? 'card'
      : subscription.currencyCode === 'INR'
        ? 'upi'
        : 'stripe';

  const periodEnd = addDaysISO(
    issueDate,
    subscription.billingCycle === 'yearly' ? 365 : 30,
  );

  const baseInvoice: BillingDocument = {
    id: generateId('inv'),
    type: 'invoice',
    number,
    status: 'paid',
    issueDate,
    dueDate: issueDate,
    poNumber: subscription.externalTransactionId || '',
    projectTitle: `${product.name} — ${subscription.planName} (${subscription.billingCycle === 'yearly' ? 'Annual' : 'Monthly'} Subscription)`,
    currencyCode: subscription.currencyCode,
    taxMode,
    gstSupplyType: supplyType,
    placeOfSupplyStateName: subscription.isInternational
      ? 'Outside India (Export)'
      : subscription.stateName || company.stateName,
    placeOfSupplyStateCode: subscription.isInternational
      ? '96'
      : subscription.stateCode || company.stateCode,
    reverseCharge: false,
    clientId: null,
    clientSnapshot: {
      name: subscription.subscriberName,
      contactPerson: subscription.subscriberName,
      email: subscription.subscriberEmail,
      phone: subscription.subscriberPhone,
      gstin: subscription.gstin,
      pan: '',
      addressLine1: '',
      addressLine2: '',
      city: '',
      stateName: subscription.stateName,
      stateCode: subscription.stateCode,
      postalCode: '',
      country: subscription.country,
      isInternational: subscription.isInternational,
      defaultCurrency: subscription.currencyCode,
      paymentTermsDays: 0,
    },
    sellerSnapshot: { ...company },
    bankId: matchingBank?.id ?? null,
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
      : null,
    items: [
      {
        id: generateId('li'),
        name: `${product.name} — ${subscription.planName}`,
        description: `${product.platform} • ${CHANNEL_LABELS[subscription.channel] || subscription.channel} • Billing period: ${formatDateDisplay(issueDate)} to ${formatDateDisplay(periodEnd)}`,
        hsnSac: product.hsnSac,
        quantity: 1,
        unit: subscription.billingCycle === 'yearly' ? 'Year' : 'Month',
        rate: subscription.amount,
        discountType: 'percent',
        discountValue: 0,
        taxRate,
      },
    ],
    discountType: 'percent',
    discountValue: 0,
    shippingAmount: 0,
    surchargeLabel: '',
    surchargeAmount: 0,
    applyRoundOff: false,
    payments: [],
    notes: `Auto-generated paid subscription receipt for ${product.name} (${product.platform}). Sent automatically to ${subscription.subscriberEmail}.`,
    terms:
      '1. This subscription invoice is auto-generated upon successful payment confirmation.\n2. Manage or cancel your plan anytime from your account settings prior to the next renewal date.\n3. All disputes are subject to New Delhi jurisdiction.',
    style: {
      ...DEFAULT_STYLE_CONFIG,
      templateId: product.code === 'vakxo' ? 'executive' : 'modern',
      accentColor: product.accentColor,
      showUpiQr: false,
    },
    revenueStream: product.code,
    purchaseChannel: subscription.channel,
    subscriptionId: subscription.id,
    productName: product.name,
    planName: subscription.planName,
    emailDeliveryStatus: automation.autoEmailInvoice && subscription.autoSendInvoice ? 'sent' : 'queued',
    lastEmailedAt:
      automation.autoEmailInvoice && subscription.autoSendInvoice
        ? new Date().toISOString()
        : undefined,
    lastEmailedTo: subscription.subscriberEmail,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const totals = calculateDocumentTotals(baseInvoice);
  baseInvoice.payments = [
    {
      id: generateId('pay'),
      date: issueDate,
      amount: totals.grandTotal,
      method: paymentMethod,
      reference: subscription.externalTransactionId || `${product.code.toUpperCase()}-AUTO`,
      note: `Auto-captured via ${CHANNEL_LABELS[subscription.channel] || subscription.channel}`,
    },
  ];

  const subject = renderEmailTemplate(automation.emailSubjectTemplate, {
    product: product.name,
    plan: subscription.planName,
    invoiceNumber: number,
    amount: formatCurrency(totals.grandTotal, subscription.currencyCode),
    subscriberName: subscription.subscriberName,
    nextRenewalDate: formatDateDisplay(periodEnd),
  });

  const bodyText = [
    `Hi ${subscription.subscriberName},`,
    '',
    `Thank you for subscribing to ${product.name} (${product.platform}) — ${subscription.planName}!`,
    `Your payment of ${formatCurrency(totals.grandTotal, subscription.currencyCode)} has been confirmed via ${CHANNEL_LABELS[subscription.channel] || subscription.channel}.`,
    '',
    `Invoice Number: ${number}`,
    `Transaction Ref: ${subscription.externalTransactionId || 'Auto-captured'}`,
    `Billing Period: ${formatDateDisplay(issueDate)} – ${formatDateDisplay(periodEnd)}`,
    `Amount Paid: ${formatCurrency(totals.grandTotal, subscription.currencyCode)}${supplyType === 'export' ? ' (Zero-rated Export)' : ' (Incl. GST)'}`,
    '',
    automation.attachPdf
      ? 'Your tax invoice PDF is attached to this email for your records.'
      : 'You can download your tax invoice PDF from your account billing page.',
    '',
    `Need help? Reply to ${automation.replyToEmail}.`,
    '',
    `Warm regards,`,
    company.legalName,
  ].join('\n');

  const emailLog: EmailDeliveryLog = {
    id: generateId('eml'),
    invoiceId: baseInvoice.id,
    invoiceNumber: number,
    recipientEmail: subscription.subscriberEmail,
    recipientName: subscription.subscriberName,
    productCode: product.code,
    planName: subscription.planName,
    subject,
    channel: subscription.channel,
    status: automation.autoEmailInvoice && subscription.autoSendInvoice ? 'sent' : 'queued',
    mode: 'local_preview',
    provider: automation.emailProvider,
    sentAt: new Date().toISOString(),
    amount: totals.grandTotal,
    currencyCode: subscription.currencyCode,
    bodyText,
  };

  return { invoice: baseInvoice, emailLog, nextSeq };
}

export function renderEmailTemplate(
  template: string,
  vars: Record<string, string>,
): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key: string) => vars[key] ?? `{{${key}}}`);
}

export function calculateSubscriptionMetrics(subscriptions: Subscription[]) {
  let mrrInr = 0;
  let mrrUsd = 0;
  let activeCount = 0;
  let vakxoActive = 0;
  let krocpdfActive = 0;
  let vakxoMrrInr = 0;
  let krocpdfMrrInr = 0;

  for (const s of subscriptions) {
    if (s.status !== 'active') continue;
    activeCount += 1;
    const monthly = s.billingCycle === 'yearly' ? s.amount / 12 : s.amount;
    if (s.currencyCode === 'INR') {
      mrrInr += monthly;
      if (s.productCode === 'vakxo') vakxoMrrInr += monthly;
      if (s.productCode === 'krocpdf') krocpdfMrrInr += monthly;
    } else if (s.currencyCode === 'USD') {
      mrrUsd += monthly;
    }
    if (s.productCode === 'vakxo') vakxoActive += 1;
    if (s.productCode === 'krocpdf') krocpdfActive += 1;
  }

  return {
    mrrInr: Math.round(mrrInr),
    arrInr: Math.round(mrrInr * 12),
    mrrUsd: Math.round(mrrUsd * 100) / 100,
    activeCount,
    vakxoActive,
    krocpdfActive,
    vakxoMrrInr: Math.round(vakxoMrrInr),
    krocpdfMrrInr: Math.round(krocpdfMrrInr),
  };
}
