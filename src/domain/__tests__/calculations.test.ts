import { describe, expect, it } from 'vitest';
import {
  amountToWords,
  buildUpiUri,
  calculateDocumentTotals,
  resolveGstSupplyType,
} from '../calculations';
import { formatDocumentNumber, getIndianFinancialYear } from '../numbering';
import { isValidGstin, isValidIfsc, isValidPan } from '../validation';

describe('Pathixo Billing Financial Engine', () => {
  it('resolves GST supply type accurately for intra-state, inter-state & export', () => {
    expect(resolveGstSupplyType('07', '07', false)).toBe('intra_state');
    expect(resolveGstSupplyType('07', '29', false)).toBe('inter_state');
    expect(resolveGstSupplyType('07', '96', true)).toBe('export');
  });

  it('splits intra-state GST evenly into CGST + SGST (exclusive)', () => {
    const totals = calculateDocumentTotals({
      taxMode: 'exclusive',
      gstSupplyType: 'intra_state',
      discountType: 'percent',
      discountValue: 0,
      shippingAmount: 0,
      surchargeAmount: 0,
      applyRoundOff: true,
      reverseCharge: false,
      payments: [],
      items: [
        {
          id: '1',
          name: 'Web Engineering',
          description: '',
          hsnSac: '998314',
          quantity: 1,
          unit: 'Sprint',
          rate: 100000,
          discountType: 'percent',
          discountValue: 0,
          taxRate: 18,
        },
      ],
    });
    expect(totals.taxableTotal).toBe(100000);
    expect(totals.totalCgst).toBe(9000);
    expect(totals.totalSgst).toBe(9000);
    expect(totals.totalIgst).toBe(0);
    expect(totals.grandTotal).toBe(118000);
    expect(totals.balanceDue).toBe(118000);
  });

  it('calculates inter-state IGST with line discount & document discount + partial payments', () => {
    const totals = calculateDocumentTotals({
      taxMode: 'exclusive',
      gstSupplyType: 'inter_state',
      discountType: 'fixed',
      discountValue: 10000,
      shippingAmount: 0,
      surchargeAmount: 0,
      applyRoundOff: false,
      reverseCharge: false,
      payments: [{ id: 'p1', date: '2026-12-01', amount: 50000, method: 'upi', reference: '', note: '' }],
      items: [
        {
          id: '1',
          name: 'Mobile App',
          description: '',
          hsnSac: '998314',
          quantity: 2,
          unit: 'Milestone',
          rate: 100000,
          discountType: 'percent',
          discountValue: 10, // 200000 -> 180000
          taxRate: 18,
        },
      ],
    });
    // 180000 - 10000 doc discount = 170000 taxable; 18% IGST = 30600; total = 200600
    expect(totals.subtotal).toBe(180000);
    expect(totals.taxableTotal).toBe(170000);
    expect(totals.totalIgst).toBe(30600);
    expect(totals.grandTotal).toBe(200600);
    expect(totals.totalPaid).toBe(50000);
    expect(totals.balanceDue).toBe(150600);
  });

  it('handles tax-inclusive pricing without double-taxing', () => {
    const totals = calculateDocumentTotals({
      taxMode: 'inclusive',
      gstSupplyType: 'intra_state',
      discountType: 'percent',
      discountValue: 0,
      shippingAmount: 0,
      surchargeAmount: 0,
      applyRoundOff: false,
      reverseCharge: false,
      payments: [],
      items: [
        {
          id: '1',
          name: 'Consulting',
          description: '',
          hsnSac: '998311',
          quantity: 1,
          unit: 'Project',
          rate: 11800,
          discountType: 'percent',
          discountValue: 0,
          taxRate: 18,
        },
      ],
    });
    expect(totals.taxableTotal).toBe(10000);
    expect(totals.totalTax).toBe(1800);
    expect(totals.grandTotal).toBe(11800);
  });

  it('handles zero-rated export supply cleanly', () => {
    const totals = calculateDocumentTotals({
      taxMode: 'exclusive',
      gstSupplyType: 'export',
      discountType: 'percent',
      discountValue: 0,
      shippingAmount: 0,
      surchargeAmount: 0,
      applyRoundOff: false,
      reverseCharge: false,
      payments: [],
      items: [
        {
          id: '1',
          name: 'AI Agent Pipeline',
          description: '',
          hsnSac: '998314',
          quantity: 2,
          unit: 'Sprint',
          rate: 3200,
          discountType: 'percent',
          discountValue: 0,
          taxRate: 0,
        },
      ],
    });
    expect(totals.totalTax).toBe(0);
    expect(totals.grandTotal).toBe(6400);
  });

  it('formats Indian and International amounts in words', () => {
    expect(amountToWords(125450, 'INR')).toBe(
      'One Lakh Twenty Five Thousand Four Hundred Fifty Rupees Only',
    );
    expect(amountToWords(6400.5, 'USD')).toBe(
      'Six Thousand Four Hundred Dollars and Fifty Cents Only',
    );
  });

  it('builds valid UPI URI with encoded params', () => {
    const uri = buildUpiUri({
      upiId: 'pathixo@hdfcbank',
      payeeName: 'Pathixo Private Limited',
      amount: 12500,
      note: 'Invoice PX/2026-27/0001',
    });
    expect(uri).toContain('upi://pay?');
    expect(uri).toContain('pa=pathixo%40hdfcbank');
    expect(uri).toContain('am=12500.00');
    expect(uri).toContain('cu=INR');
  });

  it('generates Indian Financial Year aware document numbers', () => {
    expect(getIndianFinancialYear('2026-12-24')).toBe('2026-27');
    expect(getIndianFinancialYear('2026-02-15')).toBe('2025-26');
    expect(
      formatDocumentNumber(
        'invoice',
        {
          invoicePrefix: 'PX',
          quotePrefix: 'PX-QT',
          separator: '/',
          includeFinancialYear: true,
          paddingDigits: 4,
          nextInvoiceSeq: 7,
          nextQuoteSeq: 1,
        },
        7,
        '2026-12-24',
      ),
    ).toBe('PX/2026-27/0007');
  });

  it('validates Indian tax/bank identifiers accurately', () => {
    expect(isValidGstin('07AAACV1234F1Z5')).toBe(true);
    expect(isValidGstin('INVALID')).toBe(false);
    expect(isValidPan('AAACV1234F')).toBe(true);
    expect(isValidPan('12345')).toBe(false);
    expect(isValidIfsc('HDFC0001234')).toBe(true);
    expect(isValidIfsc('HDFC1234567')).toBe(false);
  });
});
