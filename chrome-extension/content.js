// Pathixo GMB Companion Content Script (Manifest V3)
// Extracts visible Google Maps business card fields and POSTs to /api/webhooks/gmb-extension
// Authenticated with per-user revocable X-Pathixo-Ext-Key (stored in chrome.storage.sync).

function extractVisiblePlaceCards() {
  const cards = [];
  const headings = document.querySelectorAll('a.hfpxzc');
  headings.forEach((anchor) => {
    const container = anchor.closest('div[jsaction]') || anchor.parentElement;
    const rawText = (container?.textContent || '').trim();
    const ratingMatch = rawText.match(/(\d\.\d)\s*\(([\d,]+)\)/);
    const phoneMatch = rawText.match(/(\+?\d[\d\s-]{8,14}\d)/);
    const websiteLink = container?.querySelector('a[data-value="Website"]')?.getAttribute('href') || '';
    const isSocialOnly = /facebook\.com|instagram\.com/i.test(websiteLink);

    cards.push({
      companyName: anchor.getAttribute('aria-label') || 'Unknown Business',
      gmbPlaceId: anchor.getAttribute('href')?.split('!1s')[1]?.split('!')[0] || '',
      gmbRating: ratingMatch ? parseFloat(ratingMatch[1]) : undefined,
      gmbReviewCount: ratingMatch ? parseInt(ratingMatch[2].replace(/,/g, ''), 10) : 0,
      phone: phoneMatch ? phoneMatch[1].trim() : '',
      website: websiteLink,
      missingWebsite: !websiteLink || isSocialOnly,
      source: 'gmb_extension',
    });
  });
  return cards;
}

window.pathixoCaptureGmb = async function pathixoCaptureGmb(apiUrl, extApiKey) {
  const leads = extractVisiblePlaceCards();
  const res = await fetch(`${apiUrl.replace(/\/$/, '')}/api/webhooks/gmb-extension`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Pathixo-Ext-Key': extApiKey,
    },
    body: JSON.stringify({ leads }),
  });
  return res.json();
};
