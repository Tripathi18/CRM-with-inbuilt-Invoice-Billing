import * as XLSX from 'xlsx';
import { describe, expect, it } from 'vitest';
import { computeDedupFingerprint, type Lead } from '../crm';
import {
  autoMapColumns,
  buildImportPreview,
  buildLeadsWorkbook,
  parseLeadBuffer,
  sourceForImportFile,
} from '../leadPortability';

const EXISTING_LEAD: Lead = {
  id: 'ld_existing_1',
  source: 'gmb_extension',
  companyName: 'Apex Dental Studio',
  contactName: 'Dr. Rao',
  jobTitle: 'Founder',
  industry: 'Healthcare',
  employeeBand: '11-50',
  email: 'info@apexdental.in',
  phone: '+91 98111 22334',
  website: 'https://apexdental.in',
  domain: 'apexdental.in',
  linkedinUrl: '',
  city: 'New Delhi',
  stateName: 'Delhi',
  stateCode: '07',
  country: 'India',
  techStack: [],
  gmbRating: 4.8,
  gmbReviewCount: 120,
  missingWebsite: false,
  dedupFingerprint: computeDedupFingerprint({
    email: 'info@apexdental.in',
    domain: 'apexdental.in',
    companyName: 'Apex Dental Studio',
    city: 'New Delhi',
  }),
  emailStatus: 'mx_valid',
  phoneValid: true,
  leadScore: 80,
  scoreReasons: ['High review count'],
  status: 'qualified',
  doNotContact: false,
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
};

describe('Phase 3: Real-Time Lead Portability (.xlsx / .csv / .json)', () => {
  it('fuzzy auto-maps common spreadsheet headers to CRM lead fields', () => {
    const headers = [
      'Business Name',
      'Full Name',
      'Work Email',
      'Mobile Number',
      'Website URL',
      'GMB Rating',
      'Reviews',
      'City',
      'Random Column',
    ];
    const map = autoMapColumns(headers);
    expect(map['Business Name']).toBe('companyName');
    expect(map['Full Name']).toBe('contactName');
    expect(map['Work Email']).toBe('email');
    expect(map['Mobile Number']).toBe('phone');
    expect(map['Website URL']).toBe('website');
    expect(map['GMB Rating']).toBe('gmbRating');
    expect(map['Reviews']).toBe('gmbReviewCount');
    expect(map['City']).toBe('city');
    expect(map['Random Column']).toBe('');
  });

  it('builds a formatted .xlsx workbook with auto-sized columns and round-trips through parseLeadBuffer', () => {
    const wb = buildLeadsWorkbook([EXISTING_LEAD], []);
    const ws = wb.Sheets['Pathixo Leads'];
    expect(ws).toBeDefined();
    expect(ws['!cols']?.length).toBeGreaterThanOrEqual(20);

    const arr = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
    const parsed = parseLeadBuffer('pathixo_export.xlsx', arr);
    expect(parsed.fileType).toBe('xlsx');
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]['Company / Business']).toBe('Apex Dental Studio');
    expect(parsed.rows[0]['Email']).toBe('info@apexdental.in');
    expect(parsed.rows[0]['Lead Score']).toBe('80');
  });

  it('parses CSV and JSON ({ leads: [...] }) and rejects unsupported extensions', () => {
    const csv = 'Company,Email,Phone\nBright Smile,hello@brightsmile.in,+919876543210';
    const parsedCsv = parseLeadBuffer('local_refs.csv', csv);
    expect(parsedCsv.fileType).toBe('csv');
    expect(parsedCsv.rows).toHaveLength(1);
    expect(parsedCsv.rows[0].Company).toBe('Bright Smile');

    const json = JSON.stringify({
      leads: [{ companyName: 'Metro Ortho', email: 'care@metroortho.in', city: 'Pune' }],
    });
    const parsedJson = parseLeadBuffer('events.json', json);
    expect(parsedJson.fileType).toBe('json');
    expect(parsedJson.rows[0].companyName).toBe('Metro Ortho');

    expect(() => parseLeadBuffer('notes.pdf', 'dummy')).toThrow(/Unsupported file format/i);
  });

  it('validates emails/phones, flags missing websites, and catches CRM + in-file duplicates', () => {
    const rows = [
      // Duplicate against existing CRM record
      { Company: 'Apex Dental Studio', Email: 'info@apexdental.in', Phone: '9811122334', Website: 'apexdental.in', Rating: '4.8', Reviews: '120' },
      // Valid new hot lead (no website + high reviews)
      { Company: 'Nova Skin Clinic', Email: 'dr@novaskin.in', Phone: '+91 98100 55667', Website: '', Rating: '4.9', Reviews: '150' },
      // Duplicate in same file
      { Company: 'Nova Skin Clinic', Email: 'dr@novaskin.in', Phone: '+91 98100 55667', Website: '', Rating: '4.9', Reviews: '150' },
      // Invalid email + short phone
      { Company: 'Bad Data LLC', Email: 'not-an-email', Phone: '123', Website: '', Rating: '', Reviews: '' },
      // Missing company name
      { Company: '', Email: 'nobody@test.in', Phone: '9876543210', Website: '', Rating: '', Reviews: '' },
    ];
    const mapping = autoMapColumns(['Company', 'Email', 'Phone', 'Website', 'Rating', 'Reviews']);
    const result = buildImportPreview(rows, mapping, [EXISTING_LEAD]);

    expect(result.duplicateCount).toBe(2);
    expect(result.preview[0].isDuplicate).toBe(true);
    expect(result.preview[0].duplicateReason).toBe('Already in CRM');
    expect(result.preview[1].missingWebsite).toBe(true);
    expect(result.preview[1].predictedScore).toBeGreaterThanOrEqual(50);
    expect(result.preview[2].isDuplicate).toBe(true);
    expect(result.preview[2].duplicateReason).toBe('Duplicate in file');
    expect(result.preview[3].emailValid).toBe(false);
    expect(result.preview[3].phoneValid).toBe(false);
    expect(result.missingCompanyCount).toBe(1);
    expect(result.readyCount).toBe(2); // Nova Skin Clinic + Bad Data LLC (company present, non-duplicate)
  });

  it('assigns proper Local Reference source metadata per import file type', () => {
    expect(sourceForImportFile('xlsx')).toEqual({
      source: 'excel_import',
      tag: 'Local Reference / Excel Import',
    });
    expect(sourceForImportFile('csv')).toEqual({
      source: 'csv_import',
      tag: 'Local Reference / CSV Import',
    });
    expect(sourceForImportFile('json')).toEqual({
      source: 'json_import',
      tag: 'Local Reference / JSON Import',
    });
  });
});
