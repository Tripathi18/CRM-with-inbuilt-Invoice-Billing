// Pathixo Lead Capture Content Script (Manifest V3 — v2.0)
// Preferred user-initiated capture running in the user's own browser.
// Supports Google Maps results pages AND JustDial / IndiaMART / Sulekha pages.
// Authenticated with per-user revocable X-Pathixo-Ext-Key (rate-limited on server).

function normalizeIndianPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return String(raw || '').trim();
}

function isSocialOnly(url) {
  return /facebook\.com|instagram\.com|linktr\.ee|wa\.me/i.test(String(url || ''));
}

function extractGoogleMapsResults() {
  const cards = [];
  const seen = new Set();
  document.querySelectorAll('a.hfpxzc').forEach((anchor) => {
    const name = (anchor.getAttribute('aria-label') || '').trim();
    if (!name || seen.has(name.toLowerCase())) return;
    seen.add(name.toLowerCase());

    const container = anchor.closest('div[jsaction]') || anchor.parentElement;
    const rawText = (container?.textContent || '').trim();
    const ratingMatch = rawText.match(/(\d\.\d)\s*\(([\d,]+)\)/);
    const phoneMatch = rawText.match(/(\+?\d[\d\s-]{8,14}\d)/);
    const websiteLink = container?.querySelector('a[data-value="Website"]')?.getAttribute('href') || '';
    const href = anchor.getAttribute('href') || '';
    const hoursMatch = rawText.match(/(Open\s*now|Open\s*24\s*hours|Closes\s*[\d:\sAPMapm]+|Closed)/i);

    cards.push({
      companyName: name,
      gmbPlaceId: href.split('!1s')[1]?.split('!')[0] || '',
      gmbRating: ratingMatch ? parseFloat(ratingMatch[1]) : undefined,
      gmbReviewCount: ratingMatch ? parseInt(ratingMatch[2].replace(/,/g, ''), 10) : undefined,
      phone: phoneMatch ? normalizeIndianPhone(phoneMatch[1]) : '',
      website: websiteLink,
      openingHours: hoursMatch ? hoursMatch[1] : '',
      missingWebsite: !websiteLink || isSocialOnly(websiteLink),
      source: 'gmb_extension',
      sourceUrl: href || window.location.href,
    });
  });
  return cards;
}

function extractDirectoryResults() {
  const host = window.location.hostname.toLowerCase();
  const cards = [];
  const seen = new Set();

  // Generic resilient listing card selector across JustDial / IndiaMART / Sulekha
  const selectors = host.includes('justdial')
    ? '.resultbox, .store-details, [data-testid="resultbox"]'
    : host.includes('indiamart')
      ? '.lst_cl, .card, .company-card'
      : '.list-card, .business-card, .sulekha-card';

  document.querySelectorAll(selectors).forEach((card) => {
    const heading = card.querySelector('h2, h3, .lng_cont_name, .lcname, a[title]');
    const name = (heading?.textContent || heading?.getAttribute('title') || '').trim();
    if (!name || name.length < 3 || seen.has(name.toLowerCase())) return;
    seen.add(name.toLowerCase());

    const rawText = (card.textContent || '').trim();
    const phoneMatch = rawText.match(/(?:\+91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}\b/);
    const ratingMatch = rawText.match(/\b([1-5]\.\d)\b/);
    const addrEl = card.querySelector('.cont_fl_addr, .address, .loc, [class*="addr"]');

    cards.push({
      companyName: name,
      phone: phoneMatch ? normalizeIndianPhone(phoneMatch[0]) : '',
      address: (addrEl?.textContent || '').trim().slice(0, 180),
      gmbRating: ratingMatch ? parseFloat(ratingMatch[1]) : undefined,
      website: '',
      missingWebsite: true,
      source: 'directory_capture',
      sourceUrl: window.location.href,
    });
  });
  return cards.slice(0, 60);
}

function extractCurrentPageLeads() {
  const host = window.location.hostname.toLowerCase();
  if (host.includes('google.com') && window.location.pathname.includes('/maps')) {
    return extractGoogleMapsResults();
  }
  return extractDirectoryResults();
}

chrome.runtime?.onMessage?.addListener((msg, _sender, sendResponse) => {
  if (msg?.type === 'PATHIXO_CAPTURE_PAGE') {
    const leads = extractCurrentPageLeads();
    sendResponse({ ok: true, leads, pageUrl: window.location.href });
  }
  return true;
});

window.pathixoCapturePage = async function pathixoCapturePage(apiUrl, extApiKey) {
  const leads = extractCurrentPageLeads();
  const res = await fetch(`${apiUrl.replace(/\/$/, '')}/api/webhooks/gmb-extension`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Pathixo-Ext-Key': extApiKey || '',
    },
    body: JSON.stringify({ leads, pageUrl: window.location.href, enrichWeb: true }),
  });
  return res.json();
};
