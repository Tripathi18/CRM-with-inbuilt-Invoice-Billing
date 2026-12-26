import { describe, expect, it } from 'vitest';
import { buildAccount360 } from '../account360';
import { DEAL_STAGES, type Deal } from '../crm';
import { createSeedDatabase } from '../seed';
import type { BillingDocument, Client, EmailDeliveryLog, Subscription } from '../types';

describe('Phase 2: 360° Account Profiles & Bidirectional Lifecycle', () => {
  it('includes lost stage in DEAL_STAGES with 0% probability', () => {
    const lost = DEAL_STAGES.find((s) => s.id === 'lost');
    expect(lost).toBeDefined();
    expect(lost?.prob).toBe(0);
  });

  it('aggregates deals, quotes, invoices, subscriptions, LTV, and unified timeline by clientId and name/email fallback', () => {
    const db = createSeedDatabase();
    const verve = db.clients.find((c) => c.name.toLowerCase().includes('verve'))!;
    expect(verve).toBeDefined();

    const snap = buildAccount360(verve, db.documents, db.deals, db.subscriptions, db.emailLogs);
    expect(snap.invoices.length).toBeGreaterThanOrEqual(1);
    expect(snap.deals.length).toBeGreaterThanOrEqual(1);
    expect(snap.lifetimeValueInr).toBeGreaterThan(0);
    expect(snap.timeline.length).toBeGreaterThan(0);

    // Reverse chronological order check
    for (let i = 1; i < snap.timeline.length; i++) {
      expect(snap.timeline[i - 1].timestamp.localeCompare(snap.timeline[i].timestamp)).toBeGreaterThanOrEqual(0);
    }
  });

  it('excludes cancelled and draft invoices from LTV, outstanding, and overdue count', () => {
    const db = createSeedDatabase();
    const client: Client = {
      id: 'cli_test_360',
      name: 'Delta Labs Pvt Ltd',
      contactPerson: 'Asha Mehta',
      email: 'billing@deltalabs.test',
      phone: '+91 98111 00000',
      gstin: '',
      pan: '',
      addressLine1: 'MG Road',
      addressLine2: '',
      city: 'Bengaluru',
      stateName: 'Karnataka',
      stateCode: '29',
      postalCode: '560001',
      country: 'India',
      isInternational: false,
      defaultCurrency: 'INR',
      paymentTermsDays: 15,
      notes: '',
      domain: 'deltalabs.test',
      industry: 'SaaS',
      employeeBand: '51-200',
      createdAt: '2026-01-01T00:00:00Z',
      updatedAt: '2026-01-01T00:00:00Z',
    };

    const template = db.documents.find((d) => d.type === 'invoice')!;
    const mkInv = (over: Partial<BillingDocument>): BillingDocument => ({
      ...template,
      clientId: client.id,
      clientSnapshot: {
        name: client.name,
        contactPerson: client.contactPerson,
        email: client.email,
        phone: client.phone,
        gstin: '',
        pan: '',
        addressLine1: client.addressLine1,
        addressLine2: '',
        city: client.city,
        stateName: client.stateName,
        stateCode: client.stateCode,
        postalCode: client.postalCode,
        country: client.country,
        isInternational: false,
        defaultCurrency: 'INR',
        paymentTermsDays: 15,
      },
      payments: [],
      currencyCode: 'INR',
      taxMode: 'exclusive',
      gstSupplyType: 'inter_state',
      items: [
        {
          id: 'it_1',
          name: 'Platform Retainer',
          description: '',
          hsnSac: '998314',
          quantity: 1,
          unit: 'Unit',
          rate: 10000,
          discountType: 'percent',
          discountValue: 0,
          taxRate: 18,
        },
      ],
      discountType: 'percent',
      discountValue: 0,
      shippingAmount: 0,
      surchargeLabel: '',
      surchargeAmount: 0,
      applyRoundOff: false,
      ...over,
    });

    const overdueInv = mkInv({
      id: 'inv_overdue',
      number: 'PX/2026-27/9001',
      status: 'sent',
      issueDate: '2025-01-01',
      dueDate: '2025-01-15',
      createdAt: '2025-01-01T10:00:00Z',
    });
    const draftInv = mkInv({
      id: 'inv_draft',
      number: 'PX/2026-27/9002',
      status: 'draft',
      issueDate: '2026-12-20',
      dueDate: '2027-01-05',
      createdAt: '2026-12-20T10:00:00Z',
    });
    const cancelledInv = mkInv({
      id: 'inv_cancel',
      number: 'PX/2026-27/9003',
      status: 'cancelled',
      issueDate: '2026-11-01',
      dueDate: '2026-11-15',
      createdAt: '2026-11-01T10:00:00Z',
    });

    const dealActive: Deal = {
      id: 'dl_active',
      title: 'Delta VAKXO Expansion',
      accountName: 'delta labs pvt ltd', // intentional case-insensitive fallback match
      contactName: 'Asha Mehta',
      contactEmail: client.email,
      revenueStream: 'vakxo',
      stage: 'proposal',
      valueInr: 50000,
      currencyCode: 'INR',
      probabilityPct: 50,
      ownerUserId: 'usr_admin',
      ownerName: 'Admin',
      expectedCloseDate: '2027-01-15',
      activities: [
        {
          id: 'act_1',
          type: 'note',
          message: 'Proposal shared with CTO',
          actorName: 'Admin',
          timestamp: '2026-12-22T09:00:00Z',
        },
      ],
      createdAt: '2026-12-20T09:00:00Z',
      updatedAt: '2026-12-22T09:00:00Z',
    };

    const dealLost: Deal = {
      ...dealActive,
      id: 'dl_lost',
      title: 'Delta Old Deal',
      stage: 'lost',
      valueInr: 99999,
      lostReason: 'Budget freeze',
      activities: [],
    };

    const sub: Subscription = {
      id: 'sub_delta',
      productId: 'prod_vakxo',
      productCode: 'vakxo',
      planId: 'vakxo_pro_mo',
      planName: 'Pro Monthly',
      subscriberName: 'Asha Mehta',
      subscriberEmail: client.email, // email fallback match
      subscriberPhone: client.phone,
      gstin: '',
      stateCode: '29',
      stateName: 'Karnataka',
      country: 'India',
      isInternational: false,
      currencyCode: 'INR',
      amount: 1499,
      gstRate: 18,
      billingCycle: 'monthly',
      channel: 'website',
      externalTransactionId: 'txn_test_001',
      status: 'active',
      startDate: '2026-11-01',
      nextRenewalDate: '2027-01-01',
      autoSendInvoice: true,
      invoicesGeneratedCount: 2,
      createdAt: '2026-11-01T08:00:00Z',
    };

    const emailLog: EmailDeliveryLog = {
      id: 'em_delta',
      invoiceId: overdueInv.id,
      invoiceNumber: overdueInv.number,
      recipientEmail: client.email,
      recipientName: client.contactPerson,
      subject: 'Invoice PX/2026-27/9001 from Pathixo',
      bodyText: 'Please find attached invoice.',
      sentAt: '2025-01-01T11:00:00Z',
      status: 'sent',
      mode: 'local_preview',
      provider: 'resend',
      amount: 11800,
      currencyCode: 'INR',
      channel: 'website',
    };

    const snap = buildAccount360(
      client,
      [overdueInv, draftInv, cancelledInv],
      [dealActive, dealLost],
      [sub],
      [emailLog],
    );

    expect(snap.lifetimeValueInr).toBe(11800); // 10,000 + 18% GST from overdueInv only
    expect(snap.outstandingInr).toBe(11800);
    expect(snap.overdueCount).toBe(1);
    expect(snap.activePipelineInr).toBe(50000); // excludes lost deal
    expect(snap.deals).toHaveLength(2);
    expect(snap.subscriptions).toHaveLength(1);
    expect(snap.timeline.some((e) => e.kind === 'email')).toBe(true);
    expect(snap.timeline.some((e) => e.kind === 'subscription')).toBe(true);
    expect(snap.timeline[0].title).toBe('Delta VAKXO Expansion'); // newest event first
  });

  it('links seeded invoices and quotes back to CRM deals via dealId', () => {
    const db = createSeedDatabase();
    const inv = db.documents.find((d) => d.id === 'doc_inv_001');
    const qt = db.documents.find((d) => d.id === 'doc_qt_001');
    expect(inv?.dealId).toBe('dl_005');
    expect(qt?.dealId).toBe('dl_004');
  });
});
