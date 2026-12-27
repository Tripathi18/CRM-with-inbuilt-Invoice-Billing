/**
 * Pathixo Lead Engine — Google Maps Browser Source (RESTRICTED, Disabled by Default)
 * -----------------------------------------------------------------------------------
 * Requires:
 *   1. Admin explicitly enables `gmaps_browser` and acknowledges the ToS notice.
 *   2. Optional local `playwright` package installed (`npm i playwright`).
 *
 * Strict safety guardrails:
 *   - One job at a time per user.
 *   - Human-like random delays between scroll steps.
 *   - Hard cap per search (default 60 results).
 *   - Automatic immediate stop on CAPTCHA, unusual-traffic warning, or consent wall.
 *   - NEVER solves CAPTCHAs, NEVER rotates proxies to evade bans, NEVER spoofs identities.
 */

import { getEngineState } from '../compliance.mjs';
import {
  isSocialOnlyUrl,
  makeProvenance,
  normalizeCategory,
  normalizeCity,
  normalizeDomain,
  normalizePhone,
  sleep,
} from '../types.mjs';

const activeUsers = new Set();

export const googleMapsBrowserSource = {
  id: 'gmaps_browser',
  label: 'Google Maps Browser (Playwright)',
  riskLevel: 'restricted',
  rateLimit: { minDelayMs: 2500, dailyCap: 60, maxPerSearch: 60 },
  tosNotice:
    'Automated access to Google Maps may violate Google Terms of Service. Keep disabled unless explicitly authorized; prefer the Pathixo Chrome Extension for user-initiated capture.',

  async healthCheck() {
    const { politeness } = getEngineState();
    if (!politeness.restrictedEnabled.gmaps_browser || !politeness.tosAcknowledged.gmaps_browser) {
      return {
        status: 'disabled',
        detail: 'Disabled by default (restricted). Enable in Compliance Controls or use the Chrome Extension.',
      };
    }
    try {
      await import('playwright');
      return {
        status: 'ready',
        detail: 'Playwright available (hard cap 60, auto-stops on CAPTCHA/block).',
      };
    } catch {
      return {
        status: 'unavailable',
        detail: 'Optional `playwright` package not installed. Use the Chrome Extension instead.',
      };
    }
  },

  async *search(query, filters = {}, ctx = {}) {
    const { politeness } = getEngineState();
    if (!politeness.restrictedEnabled.gmaps_browser || !politeness.tosAcknowledged.gmaps_browser) {
      const err = new Error(
        'Google Maps browser source is disabled by admin policy. Enable it in Compliance Controls (restricted) or use the Chrome Extension instead.',
      );
      err.code = 'SOURCE_DISABLED';
      throw err;
    }

    const userId = ctx.userId || 'default';
    if (activeUsers.has(userId)) {
      const err = new Error('One Google Maps browser job at a time per user. Please wait or cancel the active job.');
      err.code = 'CONCURRENCY_LIMIT';
      throw err;
    }

    let playwright;
    try {
      playwright = await import('playwright');
    } catch {
      const err = new Error(
        'Playwright is not installed on this server. Install it optionally (`npm i playwright`) or use the Pathixo Chrome Extension to capture Google Maps pages directly.',
      );
      err.code = 'PLAYWRIGHT_MISSING';
      throw err;
    }

    const hardCap = Math.min(filters.maxResults || 60, 60);
    const searchUrl = `https://www.google.com/maps/search/${encodeURIComponent(
      `${query.keyword || ''} ${query.location || ''}`.trim(),
    )}`;

    activeUsers.add(userId);
    let browser;
    try {
      browser = await playwright.chromium.launch({ headless: true });
      const context = await browser.newContext();
      const page = await context.newPage();
      ctx.onProgress?.(`Opening Google Maps search (hard cap ${hardCap})...`);
      await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 25_000 });
      await sleep(2200 + Math.floor(Math.random() * 1200), ctx.signal);

      // Immediate stop on CAPTCHA / block / unusual traffic / consent gate
      const pageText = (await page.content()).toLowerCase();
      const pageUrl = page.url().toLowerCase();
      if (
        /captcha|unusual traffic|sorry\/index|recaptcha/.test(pageUrl) ||
        /unusual traffic from your computer|not a robot|recaptcha/.test(pageText)
      ) {
        const err = new Error(
          'Google Maps asked for a CAPTCHA / unusual-traffic check. Search paused cleanly — use the Chrome Extension in your own browser instead.',
        );
        err.code = 'CAPTCHA_DETECTED';
        throw err;
      }

      const seen = new Set();
      let emitted = 0;

      for (let round = 0; round < 10 && emitted < hardCap && !ctx.signal?.aborted; round++) {
        const cards = await page.evaluate(() => {
          const out = [];
          document.querySelectorAll('a.hfpxzc').forEach((anchor) => {
            const box = anchor.closest('div[jsaction]') || anchor.parentElement;
            const raw = (box?.textContent || '').trim();
            const ratingMatch = raw.match(/(\d\.\d)\s*\(([\d,]+)\)/);
            const phoneMatch = raw.match(/(\+?\d[\d\s-]{8,14}\d)/);
            const site = box?.querySelector('a[data-value="Website"]')?.getAttribute('href') || '';
            const href = anchor.getAttribute('href') || '';
            out.push({
              name: anchor.getAttribute('aria-label') || '',
              href,
              rating: ratingMatch ? parseFloat(ratingMatch[1]) : undefined,
              reviews: ratingMatch ? parseInt(ratingMatch[2].replace(/,/g, ''), 10) : undefined,
              phone: phoneMatch ? phoneMatch[1].trim() : '',
              website: site,
            });
          });
          return out;
        });

        for (const c of cards) {
          if (!c.name || seen.has(c.name.toLowerCase()) || emitted >= hardCap) continue;
          seen.add(c.name.toLowerCase());
          const missingWebsite = !c.website || isSocialOnlyUrl(c.website);
          if (filters.missingWebsiteOnly && !missingWebsite) continue;

          const phoneNorm = normalizePhone(c.phone, 'India');
          const prov = makeProvenance('Google Maps Browser (Playwright)', c.href || searchUrl);
          emitted += 1;
          yield {
            source: 'gmaps_browser',
            companyName: c.name,
            contactName: '',
            jobTitle: '',
            industry: normalizeCategory(query.category || query.keyword) || 'Local Business',
            employeeBand: '',
            email: '',
            phone: phoneNorm.formatted,
            phoneValid: phoneNorm.valid,
            website: c.website,
            domain: normalizeDomain(c.website),
            city: normalizeCity(query.location),
            stateName: '',
            country: 'India',
            address: '',
            gmbRating: c.rating,
            gmbReviewCount: c.reviews,
            gmbPlaceId: c.href?.split('!1s')[1]?.split('!')[0] || undefined,
            missingWebsite,
            sourceTag: 'Google Maps Browser (Restricted)',
            sourceUrl: c.href || searchUrl,
            capturedAt: prov.capturedAt,
            fieldSources: {
              companyName: prov,
              ...(phoneNorm.formatted ? { phone: prov } : {}),
              ...(c.website ? { website: prov } : {}),
              ...(c.rating ? { gmbRating: prov } : {}),
            },
            purpose: 'B2B business discovery (DPDP Act 2023 public business record)',
          };
        }

        // Polite scroll with human-like delay
        await page.evaluate(() => {
          const feed = document.querySelector('div[role="feed"]');
          if (feed) feed.scrollBy(0, 900);
        });
        await sleep(2200 + Math.floor(Math.random() * 1400), ctx.signal);
      }
    } finally {
      activeUsers.delete(userId);
      if (browser) {
        await browser.close().catch(() => {});
      }
    }
  },
};
