// Multi-Format Lead Import (.xlsx, .xls, .csv, .json) & Formatted Excel Export Engine (SheetJS)

import * as XLSX from 'xlsx';
import {
  LEAD_SOURCE_META,
  computeDedupFingerprint,
  isValidEmailSyntax,
  normalizeDomain,
  scoreLeadDeterministic,
  type Deal,
  type Lead,
  type LeadSource,
} from './crm';

export type ImportFileType = 'xlsx' | 'xls' | 'csv' | 'json';

export type ImportableLeadField =
  | 'companyName'
  | 'contactName'
  | 'jobTitle'
  | 'industry'
  | 'employeeBand'
  | 'email'
  | 'phone'
  | 'website'
  | 'linkedinUrl'
  | 'city'
  | 'stateName'
  | 'country'
  | 'address'
  | 'gmbRating'
  | 'gmbReviewCount'
  | 'gmbPlaceId';

export const IMPORT_FIELD_OPTIONS: { value: ImportableLeadField | ''; label: string; required?: boolean }[] = [
  { value: '', label: '— Ignore Column —' },
  { value: 'companyName', label: 'Company / Business Name *', required: true },
  { value: 'contactName', label: 'Contact Name' },
  { value: 'jobTitle', label: 'Job Title / Role' },
  { value: 'industry', label: 'Industry / Category' },
  { value: 'employeeBand', label: 'Company Size' },
  { value: 'email', label: 'Work Email' },
  { value: 'phone', label: 'Phone / Mobile' },
  { value: 'website', label: 'Website URL' },
  { value: 'linkedinUrl', label: 'LinkedIn URL' },
  { value: 'city', label: 'City' },
  { value: 'stateName', label: 'State / Region' },
  { value: 'country', label: 'Country' },
  { value: 'address', label: 'Full Address' },
  { value: 'gmbRating', label: 'GMB Rating' },
  { value: 'gmbReviewCount', label: 'GMB Review Count' },
  { value: 'gmbPlaceId', label: 'Google Place ID' },
];

export interface ParsedLeadFile {
  fileName: string;
  fileType: ImportFileType;
  headers: string[];
  rows: Record<string, string>[];
}

export interface MappedPreviewRow {
  rowIndex: number;
  raw: Record<string, string>;
  companyName: string;
  contactName: string;
  jobTitle: string;
  industry: string;
  employeeBand: string;
  email: string;
  phone: string;
  website: string;
  linkedinUrl: string;
  city: string;
  stateName: string;
  country: string;
  address: string;
  gmbRating?: number;
  gmbReviewCount?: number;
  gmbPlaceId?: string;
  missingWebsite: boolean;
  emailValid: boolean;
  phoneValid: boolean;
  isDuplicate: boolean;
  duplicateReason?: string;
  predictedScore: number;
  errors: string[];
}

export function buildLeadExportRows(leads: Lead[], deals: Deal[] = []): Record<string, string | number>[] {
  const dealById = new Map(deals.map((d) => [d.id, d]));
  return leads.map((l) => {
    const deal = l.dealId ? dealById.get(l.dealId) : undefined;
    return {
      'Lead ID': l.id,
      'Source': LEAD_SOURCE_META[l.source]?.label || l.source,
      'Source Tag': l.sourceTag || LEAD_SOURCE_META[l.source]?.label || l.source,
      'Company / Business': l.companyName,
      'Contact Name': l.contactName || '',
      'Job Title': l.jobTitle || '',
      'Industry / Category': l.industry || '',
      'Company Size': l.employeeBand || '',
      'Email': l.email || '',
      'Email Status': l.emailStatus,
      'Phone': l.phone || '',
      'Phone Valid': l.phoneValid ? 'Yes' : 'No',
      'Website': l.website || '',
      'Missing Website': l.missingWebsite ? 'YES' : 'No',
      'LinkedIn': l.linkedinUrl || '',
      'City': l.city || '',
      'State': l.stateName || '',
      'Country': l.country || '',
      'Address': l.address || '',
      'GMB Rating': l.gmbRating ?? '',
      'GMB Reviews': l.gmbReviewCount ?? '',
      'Lead Score': l.leadScore,
      'Score Reasons': l.scoreReasons.join('; '),
      'Status': l.status,
      'Assigned Rep': l.ownerName || 'Unassigned',
      'Pipeline Stage': deal ? deal.stage.replace('_', ' ') : 'Not Converted',
      'Deal Value (INR)': deal ? deal.valueInr : '',
      'Created At': l.createdAt,
    };
  });
}

export function buildLeadsWorkbook(leads: Lead[], deals: Deal[] = []): XLSX.WorkBook {
  const rows = buildLeadExportRows(leads, deals);
  const ws = XLSX.utils.json_to_sheet(rows);

  // Auto-size columns cleanly based on header + cell content (clamped 12..42 chars)
  const keys = rows.length > 0 ? Object.keys(rows[0]) : ['Lead ID'];
  ws['!cols'] = keys.map((k) => {
    let maxLen = k.length;
    for (const r of rows) {
      const val = String(r[k] ?? '');
      if (val.length > maxLen) maxLen = val.length;
    }
    return { wch: Math.min(42, Math.max(12, maxLen + 3)) };
  });

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Pathixo Leads');
  return wb;
}

function triggerBrowserDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportLeadsToXlsx(leads: Lead[], deals: Deal[] = [], filename = 'pathixo_leads.xlsx'): void {
  const wb = buildLeadsWorkbook(leads, deals);
  XLSX.writeFile(wb, filename);
}

export function exportLeadsToCsv(leads: Lead[], deals: Deal[] = [], filename = 'pathixo_leads.csv'): void {
  const wb = buildLeadsWorkbook(leads, deals);
  const csv = XLSX.utils.sheet_to_csv(wb.Sheets['Pathixo Leads']);
  triggerBrowserDownload(new Blob([csv], { type: 'text/csv;charset=utf-8;' }), filename);
}

export function exportLeadsToJson(leads: Lead[], deals: Deal[] = [], filename = 'pathixo_leads.json'): void {
  const rows = buildLeadExportRows(leads, deals);
  triggerBrowserDownload(
    new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json;charset=utf-8;' }),
    filename,
  );
}

/** Detect file type from extension */
export function detectImportFileType(fileName: string): ImportFileType | null {
  const ext = fileName.toLowerCase().split('.').pop();
  if (ext === 'xlsx') return 'xlsx';
  if (ext === 'xls') return 'xls';
  if (ext === 'csv') return 'csv';
  if (ext === 'json') return 'json';
  return null;
}

/** Parse raw buffer/text from .xlsx, .xls, .csv, or .json (pure & testable) */
export function parseLeadBuffer(
  fileName: string,
  data: ArrayBuffer | string,
): ParsedLeadFile {
  const fileType = detectImportFileType(fileName);
  if (!fileType) {
    throw new Error('Unsupported file format. Please upload .xlsx, .xls, .csv, or .json.');
  }

  if (fileType === 'json') {
    const text = typeof data === 'string' ? data : new TextDecoder().decode(data);
    const parsed = JSON.parse(text);
    const arr = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.leads)
        ? parsed.leads
        : Array.isArray(parsed?.data)
          ? parsed.data
          : null;
    if (!arr || arr.length === 0) {
      throw new Error('JSON file must contain a non-empty array of lead objects.');
    }
    const headerSet = new Set<string>();
    const rows = arr.map((item: unknown) => {
      const flat: Record<string, string> = {};
      if (item && typeof item === 'object') {
        for (const [k, v] of Object.entries(item as Record<string, unknown>)) {
          headerSet.add(k);
          flat[k] = v === null || v === undefined ? '' : String(v).trim();
        }
      }
      return flat;
    });
    return { fileName, fileType, headers: Array.from(headerSet), rows };
  }

  const wb =
    typeof data === 'string'
      ? XLSX.read(data, { type: 'string' })
      : XLSX.read(new Uint8Array(data), { type: 'array' });

  const sheetName = wb.SheetNames[0];
  if (!sheetName) throw new Error('Uploaded file has no readable worksheets.');
  const ws = wb.Sheets[sheetName];
  const rawObjects = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
  if (rawObjects.length === 0) throw new Error('Uploaded file contains no data rows.');

  const headerSet = new Set<string>();
  const rows = rawObjects.map((obj) => {
    const rec: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj)) {
      const cleanKey = k.trim();
      if (!cleanKey) continue;
      headerSet.add(cleanKey);
      rec[cleanKey] = v === null || v === undefined ? '' : String(v).trim();
    }
    return rec;
  });

  return { fileName, fileType, headers: Array.from(headerSet), rows };
}

export async function parseLeadFile(file: File): Promise<ParsedLeadFile> {
  const fileType = detectImportFileType(file.name);
  if (fileType === 'csv' || fileType === 'json') {
    const text = await file.text();
    return parseLeadBuffer(file.name, text);
  }
  const buf = await file.arrayBuffer();
  return parseLeadBuffer(file.name, buf);
}

/** Fuzzy auto-mapper from arbitrary spreadsheet headers to CRM lead fields */
export function autoMapColumns(headers: string[]): Record<string, ImportableLeadField | ''> {
  const mapping: Record<string, ImportableLeadField | ''> = {};
  const used = new Set<ImportableLeadField>();

  const patterns: [ImportableLeadField, RegExp][] = [
    ['companyName', /^(company|business|organization|org|account|firm|clinic|store)(\s*name)?$/i],
    ['contactName', /^(contact|full\s*name|person|owner|lead\s*name|decision\s*maker|name)$/i],
    ['jobTitle', /^(title|job\s*title|role|designation|position)$/i],
    ['email', /(e-?mail|work\s*email)/i],
    ['phone', /(phone|mobile|tel|whatsapp|contact\s*no|number)/i],
    ['website', /(website|web|site|url|domain)/i],
    ['linkedinUrl', /linkedin/i],
    ['industry', /(industry|category|sector|niche|vertical)/i],
    ['employeeBand', /(employees|size|headcount|band)/i],
    ['gmbRating', /(rating|stars|gmb\s*rating)/i],
    ['gmbReviewCount', /(review|reviews|review\s*count)/i],
    ['gmbPlaceId', /(place\s*id|google\s*id)/i],
    ['city', /^(city|town|location)$/i],
    ['stateName', /^(state|region|province)$/i],
    ['country', /^country$/i],
    ['address', /(address|street)/i],
  ];

  for (const h of headers) {
    const normalized = h.trim().replace(/[_-]+/g, ' ');
    let matched: ImportableLeadField | '' = '';
    for (const [field, re] of patterns) {
      if (!used.has(field) && re.test(normalized)) {
        matched = field;
        used.add(field);
        break;
      }
    }
    mapping[h] = matched;
  }

  return mapping;
}

export function sourceForImportFile(fileType: ImportFileType): { source: LeadSource; tag: string } {
  if (fileType === 'csv') return { source: 'csv_import', tag: 'Local Reference / CSV Import' };
  if (fileType === 'json') return { source: 'json_import', tag: 'Local Reference / JSON Import' };
  return { source: 'excel_import', tag: 'Local Reference / Excel Import' };
}

/** Validate, score, and deduplicate mapped import rows against existing CRM leads */
export function buildImportPreview(
  rows: Record<string, string>[],
  mapping: Record<string, ImportableLeadField | ''>,
  existingLeads: Lead[],
): {
  preview: MappedPreviewRow[];
  readyCount: number;
  duplicateCount: number;
  invalidCount: number;
  missingCompanyCount: number;
} {
  const existingFp = new Set(existingLeads.map((l) => l.dedupFingerprint));
  const existingEmail = new Set(
    existingLeads.map((l) => l.email.trim().toLowerCase()).filter(Boolean),
  );
  const existingDomain = new Set(
    existingLeads.map((l) => l.domain.trim().toLowerCase()).filter(Boolean),
  );

  const seenBatchFp = new Set<string>();
  const seenBatchEmail = new Set<string>();

  const pick = (row: Record<string, string>, field: ImportableLeadField): string => {
    for (const [col, target] of Object.entries(mapping)) {
      if (target === field) return (row[col] || '').trim();
    }
    return '';
  };

  let readyCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;
  let missingCompanyCount = 0;

  const preview: MappedPreviewRow[] = rows.map((raw, idx) => {
    const companyName = pick(raw, 'companyName');
    const contactName = pick(raw, 'contactName');
    const jobTitle = pick(raw, 'jobTitle');
    const industry = pick(raw, 'industry');
    const employeeBand = pick(raw, 'employeeBand');
    const email = pick(raw, 'email');
    const phone = pick(raw, 'phone');
    const website = pick(raw, 'website');
    const linkedinUrl = pick(raw, 'linkedinUrl');
    const city = pick(raw, 'city');
    const stateName = pick(raw, 'stateName');
    const country = pick(raw, 'country') || 'India';
    const address = pick(raw, 'address');
    const gmbPlaceId = pick(raw, 'gmbPlaceId') || undefined;
    const rawRating = pick(raw, 'gmbRating');
    const rawReviews = pick(raw, 'gmbReviewCount');
    const gmbRating = rawRating && !Number.isNaN(Number(rawRating)) ? Number(rawRating) : undefined;
    const gmbReviewCount =
      rawReviews && !Number.isNaN(Number(rawReviews)) ? Number(rawReviews) : undefined;

    const missingWebsite =
      !website || /facebook\.com|instagram\.com|linktr\.ee/i.test(website);
    const emailValid = !email || isValidEmailSyntax(email);
    const phoneDigits = phone.replace(/\D/g, '');
    const phoneValid = phoneDigits.length >= 8;

    const errors: string[] = [];
    if (!companyName) {
      errors.push('Missing company name');
      missingCompanyCount += 1;
    }
    if (email && !emailValid) errors.push('Invalid email syntax');
    if (phone && !phoneValid) errors.push('Short/invalid phone');

    const domain = normalizeDomain(website);
    const fp = computeDedupFingerprint({ gmbPlaceId, email, domain, companyName, city });

    let isDuplicate = false;
    let duplicateReason: string | undefined;
    if (existingFp.has(fp) || (email && existingEmail.has(email.toLowerCase())) || (domain && existingDomain.has(domain))) {
      isDuplicate = true;
      duplicateReason = 'Already in CRM';
    } else if (seenBatchFp.has(fp) || (email && seenBatchEmail.has(email.toLowerCase()))) {
      isDuplicate = true;
      duplicateReason = 'Duplicate in file';
    }

    if (fp) seenBatchFp.add(fp);
    if (email) seenBatchEmail.add(email.toLowerCase());

    const scored = scoreLeadDeterministic({
      missingWebsite,
      gmbReviewCount,
      gmbRating,
      emailStatus: email && emailValid ? 'syntax_ok' : 'unverified',
      phoneValid,
      industry,
      jobTitle,
    });

    if (isDuplicate) duplicateCount += 1;
    else if (errors.length > 0) invalidCount += 1;
    if (companyName && !isDuplicate) readyCount += 1;

    return {
      rowIndex: idx + 1,
      raw,
      companyName,
      contactName,
      jobTitle,
      industry,
      employeeBand,
      email,
      phone,
      website,
      linkedinUrl,
      city,
      stateName,
      country,
      address,
      gmbRating,
      gmbReviewCount,
      gmbPlaceId,
      missingWebsite,
      emailValid,
      phoneValid,
      isDuplicate,
      duplicateReason,
      predictedScore: scored.score,
      errors,
    };
  });

  return { preview, readyCount, duplicateCount, invalidCount, missingCompanyCount };
}
