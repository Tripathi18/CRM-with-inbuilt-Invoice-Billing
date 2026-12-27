/**
 * Pathixo Lead Engine — Core Types, Provenance & Normalizers (Zero Paid APIs)
 * --------------------------------------------------------------------------
 * Every LeadSource implements:
 *   - id: string
 *   - label: string
 *   - riskLevel: 'safe' | 'restricted'
 *   - rateLimit: { minDelayMs: number; dailyCap: number; maxPerSearch: number }
 *   - healthCheck(): Promise<{ status: 'ready' | 'disabled' | 'unavailable'; detail: string }>
 *   - search(query, filters, ctx): AsyncGenerator<LeadRecord>
 *   - enrich?(lead, ctx): Promise<Partial<LeadRecord>>
 */

export const POLITE_USER_AGENT =
  process.env.PATHIXO_USER_AGENT ||
  'PathixoLeadEngine/1.0 (+https://pathixo.com; founder@pathixo.com)';

export function makeProvenance(source, url = '', note = '') {
  return {
    source: String(source || 'unknown'),
    url: String(url || ''),
    capturedAt: new Date().toISOString(),
    ...(note ? { note } : {}),
  };
}

export function normalizeDomain(input) {
  if (!input) return '';
  return String(input)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split(/[/?#]/)[0];
}

export function isSocialOnlyUrl(url) {
  return /facebook\.com|instagram\.com|linktr\.ee|wa\.me|whatsapp\.com|justdial\.com|indiamart\.com|sulekha\.com/i.test(
    String(url || ''),
  );
}

export function isValidEmailSyntax(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

/** Normalize Indian & international phone numbers cleanly (+91 XXXXX XXXXX for 10-digit IN numbers) */
export function normalizePhone(raw, defaultCountry = 'India') {
  const s = String(raw || '').trim();
  if (!s) return { formatted: '', digits: '', valid: false };
  const digits = s.replace(/\D/g, '');
  if (digits.length === 10 && /india/i.test(defaultCountry)) {
    return {
      formatted: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
      digits: `91${digits}`,
      valid: /^[6-9]/.test(digits),
    };
  }
  if (digits.length === 11 && digits.startsWith('0') && /india/i.test(defaultCountry)) {
    const core = digits.slice(1);
    return {
      formatted: `+91 ${core.slice(0, 5)} ${core.slice(5)}`,
      digits: `91${core}`,
      valid: true,
    };
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    const core = digits.slice(2);
    return {
      formatted: `+91 ${core.slice(0, 5)} ${core.slice(5)}`,
      digits,
      valid: true,
    };
  }
  return {
    formatted: s,
    digits,
    valid: digits.length >= 8 && digits.length <= 15,
  };
}

/** Normalize city names consistently (e.g., "greater noida " -> "Greater Noida") */
export function normalizeCity(raw) {
  const clean = String(raw || '').trim().replace(/\s+/g, ' ');
  if (!clean) return '';
  return clean
    .split(',')[0]
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

/** Normalize common business categories */
export function normalizeCategory(raw) {
  const s = String(raw || '').trim().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');
  if (!s) return '';
  if (/dent/i.test(s)) return 'Dental Clinic';
  if (/clinic|hospital|doctor|health/i.test(s)) return 'Healthcare & Clinic';
  if (/salon|spa|beauty/i.test(s)) return 'Salon & Spa';
  if (/gym|fitness/i.test(s)) return 'Fitness & Gym';
  if (/restaurant|cafe|bakery|food/i.test(s)) return 'Restaurant & Cafe';
  if (/hotel|resort/i.test(s)) return 'Hospitality';
  if (/school|academy|coaching|institute/i.test(s)) return 'Education & Coaching';
  if (/real\s*estate|property|realtor/i.test(s)) return 'Real Estate';
  if (/law|advocate|legal/i.test(s)) return 'Legal Services';
  if (/ca\b|account|tax|audit/i.test(s)) return 'Accounting & CA';
  return s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

export function sleep(ms, signal) {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve();
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      resolve();
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}
