import { CURRENCY_MAP } from './constants';
import type {
  BillingDocument,
  CalculatedLineItem,
  DocumentStatus,
  DocumentTotals,
  GstSupplyType,
  TaxRateBucket,
} from './types';
import { todayISO } from './id';

/** Round safely to 2 decimal places avoiding IEEE-754 float drift */
export function round2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function resolveGstSupplyType(
  sellerStateCode: string,
  placeOfSupplyStateCode: string,
  isInternational: boolean,
): GstSupplyType {
  if (isInternational) return 'export';
  if (!sellerStateCode || !placeOfSupplyStateCode) return 'inter_state';
  return sellerStateCode.padStart(2, '0') === placeOfSupplyStateCode.padStart(2, '0')
    ? 'intra_state'
    : 'inter_state';
}

export function calculateDocumentTotals(
  doc: Pick<
    BillingDocument,
    | 'items'
    | 'taxMode'
    | 'gstSupplyType'
    | 'discountType'
    | 'discountValue'
    | 'shippingAmount'
    | 'surchargeAmount'
    | 'applyRoundOff'
    | 'payments'
    | 'reverseCharge'
  >,
): DocumentTotals {
  const isTaxExemptSupply = doc.gstSupplyType === 'none' || doc.gstSupplyType === 'export';
  const isIntraState = doc.gstSupplyType === 'intra_state';

  // Step 1: Compute per-line gross, discount, and net-before-doc-discount amounts
  const prelim = doc.items.map((item) => {
    const qty = Math.max(0, Number(item.quantity) || 0);
    const rate = Math.max(0, Number(item.rate) || 0);
    const gross = round2(qty * rate);

    const rawDiscount = Math.max(0, Number(item.discountValue) || 0);
    const discountAmount =
      item.discountType === 'percent'
        ? round2(gross * (Math.min(rawDiscount, 100) / 100))
        : round2(Math.min(rawDiscount, gross));

    const netAfterLineDiscount = round2(Math.max(0, gross - discountAmount));
    const effectiveRate =
      doc.gstSupplyType === 'none' ? 0 : Math.max(0, Number(item.taxRate) || 0);

    return {
      item,
      gross,
      discountAmount,
      netAfterLineDiscount,
      effectiveRate,
    };
  });

  const itemsGrossTotal = round2(prelim.reduce((s, p) => s + p.gross, 0));
  const itemsDiscountTotal = round2(prelim.reduce((s, p) => s + p.discountAmount, 0));
  const subtotal = round2(prelim.reduce((s, p) => s + p.netAfterLineDiscount, 0));

  // Step 2: Document-level discount (allocated proportionally across lines for accurate GST taxable values)
  const rawDocDiscount = Math.max(0, Number(doc.discountValue) || 0);
  const docDiscountAmount =
    doc.discountType === 'percent'
      ? round2(subtotal * (Math.min(rawDocDiscount, 100) / 100))
      : round2(Math.min(rawDocDiscount, subtotal));

  const discountRatio = subtotal > 0 ? Math.max(0, (subtotal - docDiscountAmount) / subtotal) : 1;

  // Step 3: Per-line taxable & GST split
  let remainingDocDiscount = docDiscountAmount;
  const lines: CalculatedLineItem[] = prelim.map((p, idx) => {
    let allocatedLineNet: number;
    if (docDiscountAmount === 0) {
      allocatedLineNet = p.netAfterLineDiscount;
    } else if (idx === prelim.length - 1) {
      allocatedLineNet = round2(Math.max(0, p.netAfterLineDiscount - remainingDocDiscount));
    } else {
      const share = round2(p.netAfterLineDiscount * (1 - discountRatio));
      remainingDocDiscount = round2(remainingDocDiscount - share);
      allocatedLineNet = round2(Math.max(0, p.netAfterLineDiscount - share));
    }

    let taxableAmount: number;
    let taxAmount: number;
    let lineTotal: number;

    if (doc.taxMode === 'inclusive' && p.effectiveRate > 0) {
      taxableAmount = round2(allocatedLineNet / (1 + p.effectiveRate / 100));
      taxAmount = round2(allocatedLineNet - taxableAmount);
      lineTotal = allocatedLineNet;
    } else {
      taxableAmount = allocatedLineNet;
      taxAmount =
        isTaxExemptSupply && doc.gstSupplyType === 'none'
          ? 0
          : round2(taxableAmount * (p.effectiveRate / 100));
      lineTotal = doc.reverseCharge ? taxableAmount : round2(taxableAmount + taxAmount);
    }

    const cgstAmount = isIntraState ? round2(taxAmount / 2) : 0;
    const sgstAmount = isIntraState ? round2(taxAmount - cgstAmount) : 0;
    const igstAmount = !isIntraState && taxAmount > 0 ? taxAmount : 0;

    return {
      id: p.item.id,
      grossAmount: p.gross,
      discountAmount: p.discountAmount,
      taxableAmount,
      taxRate: p.effectiveRate,
      taxAmount,
      cgstAmount,
      sgstAmount,
      igstAmount,
      lineTotal,
    };
  });

  // Step 4: Tax rate buckets (for GST summary table)
  const bucketMap = new Map<number, TaxRateBucket>();
  for (const line of lines) {
    const existing = bucketMap.get(line.taxRate) ?? {
      rate: line.taxRate,
      taxableAmount: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalTax: 0,
    };
    existing.taxableAmount = round2(existing.taxableAmount + line.taxableAmount);
    existing.cgstAmount = round2(existing.cgstAmount + line.cgstAmount);
    existing.sgstAmount = round2(existing.sgstAmount + line.sgstAmount);
    existing.igstAmount = round2(existing.igstAmount + line.igstAmount);
    existing.totalTax = round2(existing.totalTax + line.taxAmount);
    bucketMap.set(line.taxRate, existing);
  }
  const taxBuckets = Array.from(bucketMap.values()).sort((a, b) => a.rate - b.rate);

  const taxableTotal = round2(lines.reduce((s, l) => s + l.taxableAmount, 0));
  const totalTax = round2(lines.reduce((s, l) => s + l.taxAmount, 0));
  const totalCgst = round2(lines.reduce((s, l) => s + l.cgstAmount, 0));
  const totalSgst = round2(lines.reduce((s, l) => s + l.sgstAmount, 0));
  const totalIgst = round2(lines.reduce((s, l) => s + l.igstAmount, 0));

  const shippingAmount = round2(Math.max(0, Number(doc.shippingAmount) || 0));
  const surchargeAmount = round2(Math.max(0, Number(doc.surchargeAmount) || 0));

  const linesTotal = round2(lines.reduce((s, l) => s + l.lineTotal, 0));
  const preRoundTotal = round2(linesTotal + shippingAmount + surchargeAmount);
  const grandTotal = doc.applyRoundOff ? Math.round(preRoundTotal) : preRoundTotal;
  const roundOffAmount = round2(grandTotal - preRoundTotal);

  const totalPaid = round2(
    (doc.payments || []).reduce((s, p) => s + Math.max(0, Number(p.amount) || 0), 0),
  );
  const balanceDue = round2(Math.max(0, grandTotal - totalPaid));

  return {
    lines,
    itemsGrossTotal,
    itemsDiscountTotal,
    subtotal,
    docDiscountAmount,
    taxableTotal,
    totalTax,
    totalCgst,
    totalSgst,
    totalIgst,
    taxBuckets,
    shippingAmount,
    surchargeAmount,
    preRoundTotal,
    roundOffAmount,
    grandTotal,
    totalPaid,
    balanceDue,
  };
}

/** Determine live operational status (auto-detects overdue invoices) */
export function resolveEffectiveStatus(doc: BillingDocument, referenceDate = todayISO()): DocumentStatus {
  if (doc.type === 'quote') return doc.status;
  if (doc.status === 'cancelled' || doc.status === 'draft') return doc.status;

  const totals = calculateDocumentTotals(doc);
  if (totals.grandTotal > 0 && totals.totalPaid >= totals.grandTotal - 0.009) {
    return 'paid';
  }
  if (totals.totalPaid > 0 && totals.balanceDue > 0.009) {
    if (doc.dueDate && doc.dueDate < referenceDate) return 'overdue';
    return 'partial';
  }
  if (doc.dueDate && doc.dueDate < referenceDate) {
    return 'overdue';
  }
  return doc.status === 'paid' || doc.status === 'partial' ? 'sent' : doc.status;
}

export function formatCurrency(amount: number, currencyCode = 'INR'): string {
  const cfg = CURRENCY_MAP[currencyCode] ?? CURRENCY_MAP.INR;
  const safe = Number.isFinite(amount) ? amount : 0;
  try {
    return new Intl.NumberFormat(cfg.locale, {
      style: 'currency',
      currency: cfg.code,
      minimumFractionDigits: cfg.decimals,
      maximumFractionDigits: cfg.decimals,
    }).format(safe);
  } catch {
    return `${cfg.symbol}${safe.toFixed(cfg.decimals)}`;
  }
}

export function formatNumber(amount: number, currencyCode = 'INR', decimals = 2): string {
  const cfg = CURRENCY_MAP[currencyCode] ?? CURRENCY_MAP.INR;
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat(cfg.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

const ONES = [
  '',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
  'Thirteen',
  'Fourteen',
  'Fifteen',
  'Sixteen',
  'Seventeen',
  'Eighteen',
  'Nineteen',
];

const TENS = [
  '',
  '',
  'Twenty',
  'Thirty',
  'Forty',
  'Fifty',
  'Sixty',
  'Seventy',
  'Eighty',
  'Ninety',
];

function convertBelowThousand(n: number): string {
  if (n === 0) return '';
  if (n < 20) return ONES[n];
  if (n < 100) {
    const t = TENS[Math.floor(n / 10)];
    const o = ONES[n % 10];
    return o ? `${t} ${o}` : t;
  }
  const h = `${ONES[Math.floor(n / 100)]} Hundred`;
  const rem = convertBelowThousand(n % 100);
  return rem ? `${h} ${rem}` : h;
}

function integerToWordsIndian(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];
  const crore = Math.floor(num / 10_000_000);
  num %= 10_000_000;
  const lakh = Math.floor(num / 100_000);
  num %= 100_000;
  const thousand = Math.floor(num / 1_000);
  const rest = num % 1_000;

  if (crore > 0) parts.push(`${integerToWordsIndian(crore)} Crore`);
  if (lakh > 0) parts.push(`${convertBelowThousand(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${convertBelowThousand(thousand)} Thousand`);
  if (rest > 0) parts.push(convertBelowThousand(rest));
  return parts.join(' ');
}

function integerToWordsInternational(num: number): string {
  if (num === 0) return 'Zero';
  const parts: string[] = [];
  const billion = Math.floor(num / 1_000_000_000);
  num %= 1_000_000_000;
  const million = Math.floor(num / 1_000_000);
  num %= 1_000_000;
  const thousand = Math.floor(num / 1_000);
  const rest = num % 1_000;

  if (billion > 0) parts.push(`${convertBelowThousand(billion)} Billion`);
  if (million > 0) parts.push(`${convertBelowThousand(million)} Million`);
  if (thousand > 0) parts.push(`${convertBelowThousand(thousand)} Thousand`);
  if (rest > 0) parts.push(convertBelowThousand(rest));
  return parts.join(' ');
}

export function amountToWords(amount: number, currencyCode = 'INR'): string {
  const cfg = CURRENCY_MAP[currencyCode] ?? CURRENCY_MAP.INR;
  const abs = round2(Math.abs(amount));
  const major = Math.floor(abs);
  const minor = Math.round((abs - major) * 100);

  const majorWords =
    cfg.numberSystem === 'indian'
      ? integerToWordsIndian(major)
      : integerToWordsInternational(major);

  const majorLabel = major === 1 ? cfg.majorUnit : cfg.majorUnitPlural;

  if (minor > 0) {
    const minorWords =
      cfg.numberSystem === 'indian'
        ? integerToWordsIndian(minor)
        : integerToWordsInternational(minor);
    const minorLabel = minor === 1 ? cfg.minorUnit : cfg.minorUnitPlural;
    return `${majorWords} ${majorLabel} and ${minorWords} ${minorLabel} Only`;
  }

  return `${majorWords} ${majorLabel} Only`;
}

/** Generate standard NPCI UPI payment URI for QR codes */
export function buildUpiUri(params: {
  upiId: string;
  payeeName: string;
  amount?: number;
  note?: string;
}): string {
  const q = new URLSearchParams();
  q.set('pa', params.upiId.trim());
  q.set('pn', params.payeeName.trim());
  if (params.amount && params.amount > 0) {
    q.set('am', params.amount.toFixed(2));
  }
  q.set('cu', 'INR');
  if (params.note) {
    q.set('tn', params.note.slice(0, 60));
  }
  return `upi://pay?${q.toString()}`;
}
