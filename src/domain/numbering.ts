import type { DocumentType, NumberingSettings } from './types';

/** Indian Financial Year runs April 1 to March 31 (e.g., Dec 2026 -> "2026-27") */
export function getIndianFinancialYear(dateIso?: string): string {
  const d = dateIso ? new Date(`${dateIso}T00:00:00`) : new Date();
  const year = d.getFullYear();
  const month = d.getMonth() + 1; // 1..12
  if (month >= 4) {
    return `${year}-${String((year + 1) % 100).padStart(2, '0')}`;
  }
  return `${year - 1}-${String(year % 100).padStart(2, '0')}`;
}

export function formatDocumentNumber(
  type: DocumentType,
  settings: NumberingSettings,
  sequence: number,
  dateIso?: string,
): string {
  const prefix = (type === 'invoice' ? settings.invoicePrefix : settings.quotePrefix).trim() || (type === 'invoice' ? 'PX' : 'PX-QT');
  const sep = settings.separator || '/';
  const padded = String(Math.max(1, sequence)).padStart(Math.max(2, settings.paddingDigits || 4), '0');
  if (settings.includeFinancialYear) {
    const fy = getIndianFinancialYear(dateIso);
    return `${prefix}${sep}${fy}${sep}${padded}`;
  }
  return `${prefix}${sep}${padded}`;
}
