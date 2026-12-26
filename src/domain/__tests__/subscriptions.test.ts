import { describe, expect, it } from 'vitest';
import { PATHIXO_COMPANY, SEED_AUTOMATION, SEED_BANKS, SEED_PRODUCTS, SEED_SUBSCRIPTIONS } from '../seed';
import {
  buildSubscriptionInvoiceAndEmail,
  calculateSubscriptionMetrics,
  renderEmailTemplate,
} from '../subscriptionEngine';

describe('Subscription & Auto-Email Engine (VAKXO & KrocPDF)', () => {
  it('auto-generates paid GST invoice and email log for VAKXO website purchase', () => {
    const product = SEED_PRODUCTS[0]; // VAKXO
    const sub = SEED_SUBSCRIPTIONS[0];
    const { invoice, emailLog, nextSeq } = buildSubscriptionInvoiceAndEmail({
      subscription: sub,
      product,
      company: PATHIXO_COMPANY,
      banks: SEED_BANKS,
      numbering: {
        invoicePrefix: 'PX',
        quotePrefix: 'PX-QT',
        separator: '/',
        includeFinancialYear: true,
        paddingDigits: 4,
        nextInvoiceSeq: 12,
        nextQuoteSeq: 1,
      },
      automation: SEED_AUTOMATION,
      issueDate: '2026-12-24',
    });

    expect(invoice.number).toBe('PX/2026-27/0012');
    expect(nextSeq).toBe(13);
    expect(invoice.status).toBe('paid');
    expect(invoice.revenueStream).toBe('vakxo');
    expect(invoice.emailDeliveryStatus).toBe('sent');
    expect(emailLog.recipientEmail).toBe(sub.subscriberEmail);
    expect(emailLog.subject).toContain('VAKXO');
    expect(emailLog.subject).toContain('PX/2026-27/0012');
  });

  it('auto-generates zero-rated export USD invoice for international KrocPDF purchase', () => {
    const product = SEED_PRODUCTS[1]; // KrocPDF
    const sub = SEED_SUBSCRIPTIONS[3]; // Daniel Carter (US, USD)
    const { invoice, emailLog } = buildSubscriptionInvoiceAndEmail({
      subscription: sub,
      product,
      company: PATHIXO_COMPANY,
      banks: SEED_BANKS,
      numbering: {
        invoicePrefix: 'PX',
        quotePrefix: 'PX-QT',
        separator: '/',
        includeFinancialYear: true,
        paddingDigits: 4,
        nextInvoiceSeq: 15,
        nextQuoteSeq: 1,
      },
      automation: SEED_AUTOMATION,
      issueDate: '2026-12-24',
    });

    expect(invoice.gstSupplyType).toBe('export');
    expect(invoice.currencyCode).toBe('USD');
    expect(invoice.items[0].taxRate).toBe(0);
    expect(emailLog.productCode).toBe('krocpdf');
    expect(emailLog.amount).toBe(39.99);
  });

  it('computes MRR and active subscriber counts across VAKXO and KrocPDF', () => {
    const m = calculateSubscriptionMetrics(SEED_SUBSCRIPTIONS);
    expect(m.activeCount).toBe(4);
    expect(m.vakxoActive).toBe(2);
    expect(m.krocpdfActive).toBe(2);
    expect(m.vakxoMrrInr).toBe(1299 + 3499);
    expect(m.krocpdfMrrInr).toBe(299);
    expect(m.mrrUsd).toBeCloseTo(39.99 / 12, 2);
  });

  it('renders email subject templates safely', () => {
    expect(
      renderEmailTemplate('Invoice {{invoiceNumber}} for {{product}}', {
        invoiceNumber: 'PX/2026-27/0010',
        product: 'VAKXO',
      }),
    ).toBe('Invoice PX/2026-27/0010 for VAKXO');
  });
});
