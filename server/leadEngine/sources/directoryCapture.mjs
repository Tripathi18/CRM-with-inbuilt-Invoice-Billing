/**
 * Pathixo Lead Engine — Directory Sources (JustDial, IndiaMART, Sulekha)
 * -----------------------------------------------------------------------
 * RESTRICTED — Disabled by default.
 * Policy: NO server-side bulk crawling of directory sites.
 * Supported ONLY via:
 *   1. User-initiated Chrome Extension capture of the page they are viewing.
 *   2. Single paste-a-URL import (obeys robots.txt, single page, polite UA).
 */

import { getEngineState, isPathAllowedByRobots } from '../compliance.mjs';
import {
  POLITE_USER_AGENT,
  isSocialOnlyUrl,
  makeProvenance,
  normalizeCategory,
  normalizeCity,
  normalizeDomain,
  normalizePhone,
} from '../types.mjs';

export const directoryCaptureSource = {
  id: 'directory_capture',
  label: 'Directories (JustDial / IndiaMART / Sulekha)',
  riskLevel: 'restricted',
  rateLimit: { minDelayMs: 2000, dailyCap: 200, maxPerSearch: 1 },
  tosNotice:
    'JustDial, IndiaMART and Sulekha prohibit automated bulk scraping. Only user-initiated Chrome Extension capture or single paste-a-URL imports are permitted.',

  async healthCheck() {
    const { politeness } = getEngineState();
    if (!politeness.restrictedEnabled.directory_capture || !politeness.tosAcknowledged.directory_capture) {
      return {
        status: 'disabled',
        detail: 'Disabled by default (restricted). Extension-assisted or single-URL import only — no bulk crawl.',
      };
    }
    return {
      status: 'ready',
      detail: 'Single-URL import & extension capture active (no server-side bulk crawling).',
    };
  },

  async importSingleUrl(rawUrl, signal) {
    const { politeness } = getEngineState();
    if (!politeness.restrictedEnabled.directory_capture || !politeness.tosAcknowledged.directory_capture) {
      const err = new Error(
        'Directory capture is disabled. Enable it in Admin Compliance Controls (with ToS acknowledgement) first.',
      );
      err.code = 'SOURCE_DISABLED';
      throw err;
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      const err = new Error('Please provide a valid https:// URL.');
      err.code = 'INVALID_URL';
      throw err;
    }
    if (!/^https?:$/.test(parsedUrl.protocol)) {
      const err = new Error('Only http/https URLs are supported.');
      err.code = 'INVALID_URL';
      throw err;
    }

    const allowed = await isPathAllowedByRobots(parsedUrl.toString(), signal);
    if (!allowed) {
      const err = new Error(
        `This page's robots.txt disallows automated access. Open ${parsedUrl.hostname} in Chrome and use the Pathixo Extension instead.`,
      );
      err.code = 'ROBOTS_DISALLOWED';
      throw err;
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    const res = await fetch(parsedUrl.toString(), {
      signal: ctrl.signal,
      headers: { 'User-Agent': POLITE_USER_AGENT, Accept: 'text/html' },
    });
    clearTimeout(timer);

    if (!res.ok) {
      const err = new Error(`Target URL returned HTTP ${res.status}. Use the Chrome Extension instead.`);
      err.code = 'FETCH_BLOCKED';
      throw err;
    }
    const html = (await res.text()).slice(0, 120_000);
    if (/captcha|verify you are human|cloudflare|access denied/i.test(html.slice(0, 4000))) {
      const err = new Error(
        'Target page requested a CAPTCHA / anti-bot check. Import stopped — capture it from your own browser using the Chrome Extension instead.',
      );
      err.code = 'CAPTCHA_DETECTED';
      throw err;
    }

    const titleMatch = html.match(/<title[^>]*>([^<]+)<\/title>/i);
    const ogTitle = html.match(/property=["']og:title["'][^>]*content=["']([^"']+)["']/i);
    const name = (ogTitle?.[1] || titleMatch?.[1] || parsedUrl.hostname)
      .split(/[|\-–—]/)[0]
      .trim();

    const phoneMatch = html.match(/tel:([+\d\s\-()]{8,18})/i) || html.match(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/);
    const phoneNorm = normalizePhone(phoneMatch?.[1] || phoneMatch?.[0] || '', 'India');
    const emailMatch = html.match(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/i);
    const isDirHost = /justdial|indiamart|sulekha/i.test(parsedUrl.hostname);
    const website = isDirHost ? '' : parsedUrl.origin;
    const prov = makeProvenance(`URL Import (${parsedUrl.hostname})`, parsedUrl.toString());

    return {
      source: isDirHost ? 'directory_capture' : 'website_import',
      companyName: name || 'Imported Business',
      contactName: '',
      jobTitle: '',
      industry: normalizeCategory('') || 'Local Business',
      employeeBand: '',
      email: emailMatch?.[1]?.toLowerCase() || '',
      phone: phoneNorm.formatted,
      phoneValid: phoneNorm.valid,
      website,
      domain: normalizeDomain(website),
      city: normalizeCity(''),
      stateName: '',
      country: 'India',
      address: '',
      missingWebsite: !website || isSocialOnlyUrl(website),
      sourceTag: `Single URL Import (${parsedUrl.hostname})`,
      sourceUrl: parsedUrl.toString(),
      capturedAt: prov.capturedAt,
      fieldSources: {
        companyName: prov,
        ...(phoneNorm.formatted ? { phone: prov } : {}),
        ...(emailMatch?.[1] ? { email: prov } : {}),
        ...(website ? { website: prov } : {}),
      },
      purpose: 'User-initiated B2B URL reference import (DPDP Act 2023)',
    };
  },
};
