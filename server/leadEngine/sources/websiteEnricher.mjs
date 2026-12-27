/**
 * Pathixo Lead Engine — Website Enrichment Crawler (SAFE, Zero Paid APIs)
 * ------------------------------------------------------------------------
 * Fetches up to 4 pages (home, contact, about, team) obeying robots.txt,
 * with polite User-Agent and strict timeouts. Extracts:
 *   - Published emails (mailto:, plain, obfuscated "[at]" / "[dot]")
 *   - Phone numbers (normalized +91 where Indian)
 *   - WhatsApp links (wa.me, api.whatsapp.com)
 *   - Social profiles (Instagram, Facebook, X/Twitter, YouTube — NO LinkedIn scraping)
 *   - Owner / Manager / Doctor names from About/Team copy
 *   - Deterministic Buying Signals & "Pathixo Fit" explanation:
 *       no_chatbot, no_online_booking, no_crm_analytics, outdated_copyright,
 *       not_mobile_friendly, hiring_page, running_ads_pixel
 *
 * Compliance:
 *   - Always checks robots.txt before fetching any page.
 *   - Never invents/guesses data; unknown stays empty.
 */

import { isPathAllowedByRobots } from '../compliance.mjs';
import {
  POLITE_USER_AGENT,
  isSocialOnlyUrl,
  makeProvenance,
  normalizePhone,
} from '../types.mjs';
import { verifyEmailAddress } from './emailVerifier.mjs';

const PAGE_TIMEOUT_MS = 5000;
const MAX_HTML_BYTES = 160_000;
const MAX_PAGES = 4;

async function fetchHtmlPolite(url, signal) {
  const allowed = await isPathAllowedByRobots(url, signal);
  if (!allowed) return { ok: false, blockedByRobots: true, html: '', finalUrl: url };

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), PAGE_TIMEOUT_MS);
    const onAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: 'follow',
      headers: {
        'User-Agent': POLITE_USER_AGENT,
        Accept: 'text/html,application/xhtml+xml',
      },
    });
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    if (!res.ok) return { ok: false, blockedByRobots: false, html: '', finalUrl: res.url || url };
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('text/html') && !ct.includes('xhtml')) {
      return { ok: false, blockedByRobots: false, html: '', finalUrl: res.url || url };
    }
    const html = (await res.text()).slice(0, MAX_HTML_BYTES);
    return { ok: true, blockedByRobots: false, html, finalUrl: res.url || url };
  } catch {
    return { ok: false, blockedByRobots: false, html: '', finalUrl: url };
  }
}

function decodeObfuscatedEmails(text) {
  // Handle common obfuscation: info [at] domain [dot] com, name(at)domain.in, HTML entity &#64;
  return String(text || '')
    .replace(/&#64;|%40/gi, '@')
    .replace(/&#46;/g, '.')
    .replace(/\s*[\[\(]\s*at\s*[\]\)]\s*/gi, '@')
    .replace(/\s*[\[\(]\s*dot\s*[\]\)]\s*/gi, '.');
}

function extractEmailsFromHtml(html) {
  const found = new Set();
  const decoded = decodeObfuscatedEmails(html);

  // 1. mailto: links
  for (const m of decoded.matchAll(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/gi)) {
    found.add(m[1].toLowerCase());
  }
  // 2. Visible text emails (strip tags to avoid JS bundle noise)
  const textOnly = decoded
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  for (const m of textOnly.matchAll(/\b([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,12})\b/g)) {
    const em = m[1].toLowerCase();
    if (!/\.(png|jpg|jpeg|svg|gif|webp|css|js)$/i.test(em) && !/example\.com|sentry\.io|wixpress|schema\.org|wordpress|domain\.com/i.test(em)) {
      found.add(em);
    }
  }
  return Array.from(found).slice(0, 5);
}

function extractPhonesFromHtml(html) {
  const found = [];
  const seen = new Set();
  for (const m of html.matchAll(/tel:([+\d\s\-()]{8,18})/gi)) {
    const p = normalizePhone(m[1], 'India');
    if (p.valid && !seen.has(p.digits)) {
      seen.add(p.digits);
      found.push(p.formatted);
    }
  }
  if (found.length === 0) {
    const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ');
    for (const m of text.matchAll(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/g)) {
      const p = normalizePhone(m[0], 'India');
      if (p.valid && !seen.has(p.digits)) {
        seen.add(p.digits);
        found.push(p.formatted);
        if (found.length >= 2) break;
      }
    }
  }
  return found;
}

function extractWhatsAppAndSocials(html) {
  const waMatch = html.match(/https?:\/\/(?:wa\.me|api\.whatsapp\.com)\/[^\s"'<>]+/i);
  const igMatch = html.match(/https?:\/\/(?:www\.)?instagram\.com\/[a-zA-Z0-9._-]+\/?/i);
  const fbMatch = html.match(/https?:\/\/(?:www\.)?facebook\.com\/[a-zA-Z0-9._-]+\/?/i);
  const ytMatch = html.match(/https?:\/\/(?:www\.)?youtube\.com\/(?:@|c\/|channel\/)[a-zA-Z0-9._-]+\/?/i);
  const twMatch = html.match(/https?:\/\/(?:www\.)?(?:twitter\.com|x\.com)\/[a-zA-Z0-9_]+\/?/i);
  return {
    whatsappUrl: waMatch ? waMatch[0] : '',
    socials: {
      // Strictly NO LinkedIn scraping
      instagram: igMatch && !/sharer|share\//i.test(igMatch[0]) ? igMatch[0] : '',
      facebook: fbMatch && !/sharer|tr\?|plugins/i.test(fbMatch[0]) ? fbMatch[0] : '',
      youtube: ytMatch ? ytMatch[0] : '',
      twitter: twMatch && !/intent\/|share/i.test(twMatch[0]) ? twMatch[0] : '',
    },
  };
}

function extractOwnerName(html) {
  const text = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const m = text.match(
    /(?:Founded by|Founder|Director|Managing Director|Chief Dentist|Principal|Owner)\s*[:\-–—]?\s*(Dr\.?\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+){1,2}|[A-Z][a-z]+\s+[A-Z][a-z]+)/,
  );
  if (m && m[1] && m[1].length <= 40 && !/Our|About|Contact|Team|Click|Privacy/i.test(m[1])) {
    return m[1].trim();
  }
  return '';
}

function findInternalLinks(html, baseUrl) {
  const wanted = [];
  const seen = new Set();
  let origin;
  try {
    origin = new URL(baseUrl).origin;
  } catch {
    return [];
  }
  for (const m of html.matchAll(/href=["']([^"'#]+)["']/gi)) {
    const href = m[1].trim();
    if (!/(contact|about|team|doctor|staff|career|hiring|job)/i.test(href)) continue;
    try {
      const resolved = new URL(href, baseUrl);
      if (resolved.origin !== origin) continue;
      const clean = resolved.toString().split('#')[0];
      if (!seen.has(clean)) {
        seen.add(clean);
        wanted.push(clean);
        if (wanted.length >= MAX_PAGES - 1) break;
      }
    } catch {
      // ignore invalid URL
    }
  }
  return wanted;
}

function detectBuyingSignals(combinedHtml, internalUrls, missingWebsite) {
  const signals = [];
  const fitReasons = [];
  const currentYear = new Date().getFullYear();

  if (missingWebsite) {
    signals.push('no_website');
    fitReasons.push('No dedicated website — high-fit for Pathixo custom web build + online booking');
    return { signals, fitReasons, fitSummary: fitReasons.join(' • ') };
  }

  const lower = combinedHtml.toLowerCase();

  // Chatbot widget check
  const hasChatbot =
    /(tawk\.to|intercom|crisp\.chat|tidio|drift\.com|zendesk|freshchat|hubspot.*chat|livechat|whatsapp.*widget|botpress|dialogflow|wati\.io|aisensy)/i.test(
      lower,
    );
  if (!hasChatbot) {
    signals.push('no_chatbot');
    fitReasons.push('No AI chatbot detected — strong Pathixo AI Automation fit');
  }

  // Online booking check
  const hasBooking =
    /(calendly|practo|zocdoc|acuityscheduling|book\s*appointment|book\s*now|schedule\s*a?\s*(call|demo|visit)|cal\.com|razorpay)/i.test(
      lower,
    );
  if (!hasBooking) {
    signals.push('no_online_booking');
    fitReasons.push('No online booking flow — conversion automation opportunity');
  }

  // CRM / analytics check
  const hasAnalyticsOrCrm =
    /(googletagmanager|google-analytics|gtag\(|mixpanel|segment\.com|hotjar|clarity\.ms|hubspot|zoho|salesforce|leadconnector)/i.test(
      lower,
    );
  if (!hasAnalyticsOrCrm) {
    signals.push('no_crm_analytics');
    fitReasons.push('Missing analytics/CRM tracking — digital marketing & attribution fit');
  }

  // Outdated copyright year check
  const years = [...combinedHtml.matchAll(/(?:©|&copy;|copyright)\s*(?:20\d{2}\s*[-–]\s*)?(20\d{2})/gi)].map((m) =>
    Number(m[1]),
  );
  if (years.length > 0 && Math.max(...years) <= currentYear - 2) {
    signals.push('outdated_copyright');
    fitReasons.push(`Outdated copyright (© ${Math.max(...years)}) — redesign opportunity`);
  }

  // Mobile-friendly viewport meta check
  if (!/<meta[^>]+name=["']viewport["']/i.test(combinedHtml)) {
    signals.push('not_mobile_friendly');
    fitReasons.push('Missing mobile viewport meta tag — responsive rebuild fit');
  }

  // Hiring page signal
  if (internalUrls.some((u) => /career|hiring|job/i.test(u)) || /we(?:'| a)re hiring/i.test(combinedHtml)) {
    signals.push('hiring_page');
    fitReasons.push('Actively hiring — growing team with budget signals');
  }

  // Running ads pixel signal
  if (/(connect\.facebook\.net|fbq\(|googleadservices|gtag\('config',\s*'aw-)/i.test(combinedHtml)) {
    signals.push('running_ads_pixel');
    fitReasons.push('Running paid ads pixel — high-intent marketing & landing-page CRO fit');
  }

  return {
    signals,
    fitReasons,
    fitSummary:
      fitReasons.length > 0
        ? fitReasons.slice(0, 3).join(' • ')
        : 'Modern website detected — pitch custom software or VAKXO/KrocPDF tooling',
  };
}

/**
 * Enrich a single lead by politely crawling its public website (home + contact + about + team).
 * Respects robots.txt and never invents unknown fields.
 */
export async function enrichLeadFromWebsite(lead, { signal } = {}) {
  const rawSite = String(lead.website || '').trim();
  const missingWebsite = !rawSite || isSocialOnlyUrl(rawSite);

  if (missingWebsite) {
    const { signals, fitReasons, fitSummary } = detectBuyingSignals('', [], true);
    return {
      missingWebsite: true,
      buyingSignals: signals,
      pathixoFit: fitSummary,
      pathixoFitReasons: fitReasons,
      enrichedAt: new Date().toISOString(),
    };
  }

  const normalizedUrl = /^https?:\/\//i.test(rawSite) ? rawSite : `https://${rawSite}`;
  const home = await fetchHtmlPolite(normalizedUrl, signal);
  if (!home.ok) {
    const { signals, fitReasons, fitSummary } = detectBuyingSignals('', [], false);
    return {
      missingWebsite: false,
      buyingSignals: home.blockedByRobots ? ['robots_restricted'] : signals,
      pathixoFit: home.blockedByRobots
        ? 'Site robots.txt disallowed crawling — skipped politely.'
        : fitSummary,
      pathixoFitReasons: home.blockedByRobots ? [] : fitReasons,
      enrichedAt: new Date().toISOString(),
    };
  }

  const internalLinks = findInternalLinks(home.html, home.finalUrl);
  const pages = [{ url: home.finalUrl, html: home.html }];

  for (const link of internalLinks) {
    if (signal?.aborted) break;
    const sub = await fetchHtmlPolite(link, signal);
    if (sub.ok) pages.push({ url: sub.finalUrl, html: sub.html });
  }

  const combinedHtml = pages.map((p) => p.html).join('\n');
  const emails = extractEmailsFromHtml(combinedHtml);
  const phones = extractPhonesFromHtml(combinedHtml);
  const { whatsappUrl, socials } = extractWhatsAppAndSocials(combinedHtml);
  const ownerName = lead.contactName || extractOwnerName(combinedHtml);
  const { signals, fitReasons, fitSummary } = detectBuyingSignals(
    combinedHtml,
    internalLinks,
    false,
  );

  // Verify the best published email (never fabricate/guess)
  let email = lead.email || emails[0] || '';
  let emailLabel = lead.emailLabel || 'invalid';
  let emailStatus = lead.emailStatus || 'unverified';
  let emailReason = '';
  if (email) {
    const ver = await verifyEmailAddress(email, { isGuessed: false });
    emailLabel = ver.label;
    emailStatus = ver.status;
    emailReason = ver.reason;
  }

  const crawlUrl = home.finalUrl;
  const prov = makeProvenance('Website Crawler (robots.txt obeyed)', crawlUrl, `${pages.length} page(s)`);
  const nextFieldSources = { ...(lead.fieldSources || {}) };
  if (email && !lead.email) nextFieldSources.email = prov;
  if (phones[0] && !lead.phone) nextFieldSources.phone = prov;
  if (whatsappUrl) nextFieldSources.whatsappUrl = prov;
  if (ownerName && !lead.contactName) nextFieldSources.contactName = prov;
  if (Object.values(socials).some(Boolean)) nextFieldSources.socials = prov;
  nextFieldSources.buyingSignals = prov;

  return {
    email,
    emailLabel,
    emailStatus,
    emailReason,
    phone: lead.phone || phones[0] || '',
    phoneValid: Boolean((lead.phone || phones[0] || '').replace(/\D/g, '').length >= 8),
    contactName: ownerName || lead.contactName || '',
    whatsappUrl: lead.whatsappUrl || whatsappUrl,
    socials: {
      instagram: lead.socials?.instagram || socials.instagram,
      facebook: lead.socials?.facebook || socials.facebook,
      youtube: lead.socials?.youtube || socials.youtube,
      twitter: lead.socials?.twitter || socials.twitter,
    },
    buyingSignals: signals,
    pathixoFit: fitSummary,
    pathixoFitReasons: fitReasons,
    pagesCrawled: pages.length,
    fieldSources: nextFieldSources,
    enrichedAt: new Date().toISOString(),
  };
}
