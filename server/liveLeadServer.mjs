/**
 * Pathixo Real-Time Lead Streaming Gateway (Zero-Paid-LLM)
 * --------------------------------------------------------
 * Pure Node.js HTTP + SSE + DNS MX server (no extra npm dependencies required).
 *
 * Live Connectors:
 *   1. OpenStreetMap Live Directory (Nominatim + Overpass API) — ZERO API key required, real live POI data
 *   2. Sellbird-Style Live Prospecting — OSM/Website enrichment + deterministic MX check (no paid LLMs)
 *   3. Apollo.io B2B Search API — requires APOLLO_API_KEY
 *   4. Outscraper Google Maps API — requires OUTSCRAPER_API_KEY
 *   5. Zantatech-Style GMB Chrome Extension Webhook — POST /api/webhooks/gmb-extension (alias /api/v1/leads/gmb-ingest)
 *
 * Start locally:
 *   npm run dev:server
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import crypto from 'node:crypto';
import { URL } from 'node:url';

// Minimal zero-dep .env loader (never overwrites existing env vars)
function loadDotEnv() {
  try {
    const envPath = path.resolve(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) return;
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const raw of lines) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq < 1) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // ignore missing/unreadable .env
  }
}

loadDotEnv();

const PORT = Number(process.env.LEAD_SERVER_PORT || 8787);
const STARTED_AT = Date.now();
const OSM_USER_AGENT = `PathixoRevenueOS/3.0 (${process.env.OSM_CONTACT_EMAIL || 'founder@pathixo.com'})`;

/** Active SSE subscribers listening for live webhook pushes (GMB extension, etc.) */
const liveSubscribers = new Set();
let lastWebhookAt = null;
let totalWebhookLeads = 0;

function sendCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Pathixo-Ext-Key, Authorization');
}

function sendJson(res, status, data) {
  sendCorsHeaders(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function initSse(res) {
  sendCorsHeaders(res);
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  if (typeof res.flushHeaders === 'function') res.flushHeaders();
}

function writeSse(res, event, data) {
  if (res.writableEnded) return;
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function broadcastEvent(event, data) {
  for (const res of liveSubscribers) {
    try {
      writeSse(res, event, data);
    } catch {
      liveSubscribers.delete(res);
    }
  }
}

function normalizeDomain(input) {
  if (!input) return '';
  return String(input)
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split(/[/?#]/)[0];
}

function isSocialOnlyUrl(url) {
  return /facebook\.com|instagram\.com|linktr\.ee|wa\.me|whatsapp\.com/i.test(String(url || ''));
}

function isValidEmailSyntax(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(email || '').trim());
}

/** Real DNS MX check with short timeout & in-memory cache */
const mxCache = new Map();
async function checkEmailMx(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!clean) return 'unverified';
  if (!isValidEmailSyntax(clean)) return 'invalid';
  const domain = clean.split('@')[1];
  if (!domain) return 'invalid';
  if (mxCache.has(domain)) return mxCache.get(domain);

  try {
    const records = await Promise.race([
      dns.resolveMx(domain),
      new Promise((_, reject) => setTimeout(() => reject(new Error('MX_TIMEOUT')), 2500)),
    ]);
    const status = Array.isArray(records) && records.length > 0 ? 'mx_valid' : 'syntax_ok';
    mxCache.set(domain, status);
    return status;
  } catch {
    mxCache.set(domain, 'syntax_ok');
    return 'syntax_ok';
  }
}

function getConnectorStatus() {
  return {
    ok: true,
    uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
    sseSubscribers: liveSubscribers.size,
    lastWebhookAt,
    totalWebhookLeads,
    connectors: {
      osm_live: {
        id: 'osm_live',
        label: 'Live Directory (OpenStreetMap)',
        status: 'ready',
        requiresKey: false,
        envKey: null,
        detail: 'Free live Nominatim + Overpass POI search (no API key needed).',
      },
      sellbird_live: {
        id: 'sellbird_live',
        label: 'Sellbird-Style Live Prospecting',
        status: 'ready',
        requiresKey: false,
        envKey: null,
        detail: 'Deterministic live discovery + DNS MX check + optional website probe (zero paid LLM).',
      },
      apollo_api: {
        id: 'apollo_api',
        label: 'Apollo.io B2B Search',
        status: process.env.APOLLO_API_KEY ? 'ready' : 'key_required',
        requiresKey: true,
        envKey: 'APOLLO_API_KEY',
        detail: process.env.APOLLO_API_KEY
          ? 'Connected via APOLLO_API_KEY.'
          : 'Set APOLLO_API_KEY in .env to enable live Apollo B2B querying.',
      },
      gmaps_bulk: {
        id: 'gmaps_bulk',
        label: 'Outscraper Google Maps',
        status: process.env.OUTSCRAPER_API_KEY ? 'ready' : 'key_required',
        requiresKey: true,
        envKey: 'OUTSCRAPER_API_KEY',
        detail: process.env.OUTSCRAPER_API_KEY
          ? 'Connected via OUTSCRAPER_API_KEY.'
          : 'Set OUTSCRAPER_API_KEY in .env to enable live Outscraper extraction.',
      },
      gmb_extension: {
        id: 'gmb_extension',
        label: 'GMB Extension Webhook (Zantatech-Style)',
        status: 'ready',
        requiresKey: false,
        envKey: 'PATHIXO_EXT_API_KEY',
        detail: 'Listening at POST /api/webhooks/gmb-extension (real-time SSE broadcast enabled).',
      },
    },
  };
}

/** Lightweight HTML meta email probe (deterministic, zero-LLM, 2.5s timeout) */
async function probeWebsiteForEmail(websiteUrl, signal) {
  if (!websiteUrl || isSocialOnlyUrl(websiteUrl)) return '';
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const onAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    const res = await fetch(websiteUrl, {
      signal: ctrl.signal,
      headers: { 'User-Agent': OSM_USER_AGENT, Accept: 'text/html' },
      redirect: 'follow',
    });
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
    if (!res.ok) return '';
    const html = (await res.text()).slice(0, 60000);
    const mailtoMatch = html.match(/mailto:([a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/);
    if (mailtoMatch && !/example\.com|sentry\.io|wixpress/i.test(mailtoMatch[1])) {
      return mailtoMatch[1].toLowerCase();
    }
    const emailMatch = html.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.(?:com|in|io|co|org|net|ai)/);
    if (emailMatch && !/example\.com|sentry\.io|wixpress|schema\.org/i.test(emailMatch[0])) {
      return emailMatch[0].toLowerCase();
    }
    return '';
  } catch {
    return '';
  }
}

/** Adapter 1: Live OpenStreetMap Nominatim + Overpass POI search (100% real, free, zero key) */
async function runOsmLiveAdapter({ keyword, location, industry, limit, missingWebsiteOnly, enrichWeb }, emit, signal) {
  emit('progress', { stage: 'geocode', pct: 12, message: `Geocoding "${location}" via OpenStreetMap Nominatim...` });

  const searchQuery = [keyword, location].filter(Boolean).join(' ');
  const nomUrl = new URL('https://nominatim.openstreetmap.org/search');
  nomUrl.searchParams.set('q', searchQuery);
  nomUrl.searchParams.set('format', 'jsonv2');
  nomUrl.searchParams.set('addressdetails', '1');
  nomUrl.searchParams.set('extratags', '1');
  nomUrl.searchParams.set('limit', String(Math.min(50, Math.max(5, limit))));

  const nomRes = await fetch(nomUrl.toString(), {
    signal,
    headers: {
      'User-Agent': OSM_USER_AGENT,
      Accept: 'application/json',
    },
  });

  if (!nomRes.ok) {
    throw new Error(`OpenStreetMap Nominatim returned HTTP ${nomRes.status}`);
  }
  const places = await nomRes.json();
  if (!Array.isArray(places)) {
    throw new Error('Unexpected response format from OpenStreetMap Nominatim.');
  }

  emit('progress', {
    stage: 'enrich',
    pct: 35,
    scanned: places.length,
    message: `Found ${places.length} live directory matches. Streaming & verifying records...`,
  });

  const leads = [];
  for (let i = 0; i < places.length; i++) {
    if (signal?.aborted) break;
    const p = places[i];
    const tags = p.extratags || {};
    const addr = p.address || {};
    const name = p.name || String(p.display_name || '').split(',')[0].trim();
    if (!name) continue;

    const rawWebsite = tags.website || tags['contact:website'] || tags.url || '';
    const missingWebsite = !rawWebsite || isSocialOnlyUrl(rawWebsite);
    if (missingWebsiteOnly && !missingWebsite) continue;

    let email = tags.email || tags['contact:email'] || '';
    if (!email && enrichWeb && rawWebsite && !missingWebsite) {
      email = await probeWebsiteForEmail(rawWebsite, signal);
    }
    const emailStatus = email ? await checkEmailMx(email) : 'unverified';
    const phone = tags.phone || tags['contact:phone'] || tags['contact:mobile'] || '';
    const city = addr.city || addr.town || addr.village || addr.county || location.split(',')[0] || '';
    const stateName = addr.state || '';
    const country = addr.country || 'India';
    const addressLine = String(p.display_name || '');

    const lead = {
      source: enrichWeb ? 'sellbird_live' : 'osm_live',
      companyName: name,
      contactName: tags.operator || '',
      jobTitle: '',
      industry: industry || p.type || p.class || 'Local Business',
      employeeBand: '',
      email,
      phone,
      website: rawWebsite,
      domain: normalizeDomain(rawWebsite),
      linkedinUrl: tags['contact:linkedin'] || '',
      city,
      stateName,
      stateCode: '',
      country,
      address: addressLine,
      gmbPlaceId: `osm_${p.osm_type || 'node'}_${p.osm_id || i}`,
      gmbCategory: p.type || p.class || '',
      missingWebsite,
      emailStatus,
      phoneValid: phone.replace(/\D/g, '').length >= 8,
      sourceTag: enrichWeb ? 'Sellbird Live (Zero-LLM)' : 'OpenStreetMap Live Directory',
    };
    leads.push(lead);
    emit('lead', { lead, index: i + 1, total: places.length });
    emit('progress', {
      stage: 'streaming',
      pct: Math.min(96, 35 + Math.round(((i + 1) / Math.max(1, places.length)) * 60)),
      scanned: places.length,
      found: leads.length,
      message: `Streamed ${leads.length}/${places.length} live records...`,
    });
  }

  return leads;
}

/** Adapter 2: Real Apollo.io B2B Search API (requires APOLLO_API_KEY) */
async function runApolloAdapter({ keyword, location, industry, limit }, emit, signal) {
  const apiKey = process.env.APOLLO_API_KEY;
  if (!apiKey) {
    const err = new Error('APOLLO_API_KEY is not configured in .env');
    err.code = 'API_KEY_REQUIRED';
    err.hint = 'Add APOLLO_API_KEY=your_key to .env and restart `npm run dev:server`.';
    throw err;
  }

  emit('progress', { stage: 'query', pct: 20, message: 'Querying live Apollo.io B2B API...' });

  const body = {
    q_keywords: [keyword, industry].filter(Boolean).join(' '),
    person_locations: location ? [location] : [],
    page: 1,
    per_page: Math.min(50, Math.max(1, limit)),
  };

  const res = await fetch('https://api.apollo.io/api/v1/mixed_people/search', {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      'X-Api-Key': apiKey,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Apollo API error HTTP ${res.status}: ${text.slice(0, 180)}`);
  }

  const data = await res.json();
  const people = Array.isArray(data.people) ? data.people : [];
  emit('progress', {
    stage: 'enrich',
    pct: 45,
    scanned: people.length,
    message: `Received ${people.length} B2B contacts from Apollo. Verifying MX records...`,
  });

  const leads = [];
  for (let i = 0; i < people.length; i++) {
    if (signal?.aborted) break;
    const p = people[i];
    const org = p.organization || {};
    const email = p.email && !p.email.includes('email_not_unlocked') ? p.email : '';
    const emailStatus = email ? await checkEmailMx(email) : 'unverified';
    const website = org.website_url || '';
    const phone = p.phone_numbers?.[0]?.sanitized_number || org.phone || '';

    const lead = {
      source: 'apollo_api',
      companyName: org.name || p.organization_name || 'Unknown Company',
      contactName: [p.first_name, p.last_name].filter(Boolean).join(' ') || p.name || '',
      jobTitle: p.title || '',
      industry: org.industry || industry || '',
      employeeBand: org.estimated_num_employees ? String(org.estimated_num_employees) : '',
      email,
      phone,
      website,
      domain: normalizeDomain(org.primary_domain || website),
      linkedinUrl: p.linkedin_url || '',
      city: p.city || org.city || location.split(',')[0] || '',
      stateName: p.state || org.state || '',
      stateCode: '',
      country: p.country || org.country || '',
      missingWebsite: !website,
      emailStatus: p.email_status === 'verified' ? 'smtp_verified' : emailStatus,
      phoneValid: phone.replace(/\D/g, '').length >= 8,
      sourceTag: 'Apollo.io Live API',
    };
    leads.push(lead);
    emit('lead', { lead, index: i + 1, total: people.length });
    emit('progress', {
      stage: 'streaming',
      pct: Math.min(96, 45 + Math.round(((i + 1) / Math.max(1, people.length)) * 50)),
      scanned: people.length,
      found: leads.length,
      message: `Streamed ${leads.length}/${people.length} verified B2B contacts...`,
    });
  }
  return leads;
}

/** Adapter 3: Real Outscraper Google Maps API (requires OUTSCRAPER_API_KEY) */
async function runOutscraperAdapter({ keyword, location, industry, limit, missingWebsiteOnly }, emit, signal) {
  const apiKey = process.env.OUTSCRAPER_API_KEY;
  if (!apiKey) {
    const err = new Error('OUTSCRAPER_API_KEY is not configured in .env');
    err.code = 'API_KEY_REQUIRED';
    err.hint = 'Add OUTSCRAPER_API_KEY=your_key to .env and restart `npm run dev:server`.';
    throw err;
  }

  emit('progress', { stage: 'query', pct: 18, message: 'Dispatching live Outscraper Google Maps search...' });

  const outUrl = new URL('https://api.app.outscraper.com/maps/search-v3');
  outUrl.searchParams.set('query', [keyword, location].filter(Boolean).join(', '));
  outUrl.searchParams.set('limit', String(Math.min(100, Math.max(1, limit))));
  outUrl.searchParams.set('async', 'false');

  const res = await fetch(outUrl.toString(), {
    signal,
    headers: { 'X-API-KEY': apiKey },
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Outscraper API error HTTP ${res.status}: ${text.slice(0, 180)}`);
  }

  const payload = await res.json();
  const rows = Array.isArray(payload?.data?.[0]) ? payload.data[0] : Array.isArray(payload?.data) ? payload.data : [];

  emit('progress', {
    stage: 'enrich',
    pct: 45,
    scanned: rows.length,
    message: `Extracted ${rows.length} live Google Maps listings. Streaming...`,
  });

  const leads = [];
  for (let i = 0; i < rows.length; i++) {
    if (signal?.aborted) break;
    const r = rows[i];
    const website = r.site || r.website || '';
    const missingWebsite = !website || isSocialOnlyUrl(website);
    if (missingWebsiteOnly && !missingWebsite) continue;

    const email = r.email_1 || r.email || '';
    const emailStatus = email ? await checkEmailMx(email) : 'unverified';
    const phone = r.phone || '';

    const lead = {
      source: 'gmaps_bulk',
      companyName: r.name || 'Unknown Business',
      contactName: r.owner_title || '',
      jobTitle: '',
      industry: r.category || r.type || industry || 'Local Business',
      employeeBand: '',
      email,
      phone,
      website,
      domain: normalizeDomain(website),
      linkedinUrl: r.linkedin || '',
      city: r.city || location.split(',')[0] || '',
      stateName: r.state || '',
      stateCode: '',
      country: r.country || '',
      address: r.full_address || r.address || '',
      gmbPlaceId: r.place_id || r.google_id || undefined,
      gmbCategory: r.category || r.type || '',
      gmbRating: typeof r.rating === 'number' ? r.rating : undefined,
      gmbReviewCount: typeof r.reviews === 'number' ? r.reviews : undefined,
      missingWebsite,
      emailStatus,
      phoneValid: phone.replace(/\D/g, '').length >= 8,
      sourceTag: 'Outscraper Google Maps Live',
    };
    leads.push(lead);
    emit('lead', { lead, index: i + 1, total: rows.length });
    emit('progress', {
      stage: 'streaming',
      pct: Math.min(96, 45 + Math.round(((i + 1) / Math.max(1, rows.length)) * 50)),
      scanned: rows.length,
      found: leads.length,
      message: `Streamed ${leads.length}/${rows.length} Google Maps businesses...`,
    });
  }
  return leads;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 5_000_000) reject(new Error('Payload too large'));
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = reqUrl.pathname;

  if (req.method === 'OPTIONS') {
    sendCorsHeaders(res);
    res.writeHead(204);
    res.end();
    return;
  }

  // 1. Live Server & Connector Health Status
  if (req.method === 'GET' && pathname === '/api/leads/status') {
    sendJson(res, 200, getConnectorStatus());
    return;
  }

  // 2. Persistent SSE Channel for real-time webhook events (GMB Chrome Extension)
  if (req.method === 'GET' && pathname === '/api/leads/events') {
    initSse(res);
    liveSubscribers.add(res);
    writeSse(res, 'connected', { ok: true, ts: new Date().toISOString(), status: getConnectorStatus() });
    req.on('close', () => {
      liveSubscribers.delete(res);
    });
    return;
  }

  // 3. Real-Time Lead Discovery & Streaming Endpoint (SSE)
  if (req.method === 'GET' && pathname === '/api/leads/stream') {
    const source = reqUrl.searchParams.get('source') || 'osm_live';
    const keyword = (reqUrl.searchParams.get('keyword') || '').trim();
    const location = (reqUrl.searchParams.get('location') || '').trim();
    const industry = (reqUrl.searchParams.get('industry') || '').trim();
    const limit = Number(reqUrl.searchParams.get('limit') || 25);
    const missingWebsiteOnly = reqUrl.searchParams.get('missingWebsiteOnly') === 'true';
    const jobId = `live_${crypto.randomBytes(4).toString('hex')}`;
    const startedMs = Date.now();

    initSse(res);
    const abortCtrl = new AbortController();
    req.on('close', () => abortCtrl.abort());

    const emit = (event, data) => writeSse(res, event, { jobId, ...data });

    emit('start', { source, keyword, location, industry, startedAt: new Date().toISOString() });

    try {
      if (!keyword) {
        const err = new Error('Search keyword is required.');
        err.code = 'INVALID_QUERY';
        throw err;
      }
      let leads = [];
      if (source === 'apollo_api') {
        leads = await runApolloAdapter({ keyword, location, industry, limit }, emit, abortCtrl.signal);
      } else if (source === 'gmaps_bulk') {
        leads = await runOutscraperAdapter({ keyword, location, industry, limit, missingWebsiteOnly }, emit, abortCtrl.signal);
      } else if (source === 'sellbird_live') {
        leads = await runOsmLiveAdapter(
          { keyword, location, industry, limit, missingWebsiteOnly, enrichWeb: true },
          emit,
          abortCtrl.signal,
        );
      } else {
        leads = await runOsmLiveAdapter(
          { keyword, location, industry, limit, missingWebsiteOnly, enrichWeb: false },
          emit,
          abortCtrl.signal,
        );
      }

      emit('done', {
        source,
        totalStreamed: leads.length,
        elapsedMs: Date.now() - startedMs,
        completedAt: new Date().toISOString(),
      });
    } catch (err) {
      if (!abortCtrl.signal.aborted) {
        emit('stream_error', {
          code: err?.code || 'UPSTREAM_ERROR',
          message: err?.message || 'Live lead request failed.',
          hint: err?.hint || 'Check network connectivity, rate limits, or API credentials in .env.',
        });
      }
    } finally {
      if (!res.writableEnded) res.end();
    }
    return;
  }

  // 4. GMB Chrome Extension Real-Time Webhook (Zantatech-style)
  if (
    req.method === 'POST' &&
    (pathname === '/api/webhooks/gmb-extension' || pathname === '/api/v1/leads/gmb-ingest')
  ) {
    const requiredKey = process.env.PATHIXO_EXT_API_KEY;
    const providedKey = String(req.headers['x-pathixo-ext-key'] || '');
    if (requiredKey && providedKey !== requiredKey) {
      sendJson(res, 401, { ok: false, error: 'Invalid X-Pathixo-Ext-Key header.' });
      return;
    }

    try {
      const body = await readJsonBody(req);
      const rawLeads = Array.isArray(body.leads) ? body.leads : body.companyName ? [body] : [];
      if (rawLeads.length === 0) {
        sendJson(res, 400, { ok: false, error: 'No leads provided in payload.' });
        return;
      }

      const enriched = [];
      for (const r of rawLeads) {
        const website = String(r.website || '').trim();
        const missingWebsite = r.missingWebsite ?? (!website || isSocialOnlyUrl(website));
        const email = String(r.email || '').trim();
        const emailStatus = email ? await checkEmailMx(email) : 'unverified';
        const phone = String(r.phone || '').trim();
        const lead = {
          source: 'gmb_extension',
          companyName: String(r.companyName || 'Unknown Business').trim(),
          contactName: String(r.contactName || '').trim(),
          jobTitle: String(r.jobTitle || '').trim(),
          industry: String(r.gmbCategory || r.industry || 'Local Business').trim(),
          employeeBand: '',
          email,
          phone,
          website,
          domain: normalizeDomain(website),
          linkedinUrl: '',
          city: String(r.city || '').trim(),
          stateName: String(r.stateName || '').trim(),
          stateCode: String(r.stateCode || '').trim(),
          country: String(r.country || 'India').trim(),
          address: String(r.address || '').trim(),
          gmbPlaceId: r.gmbPlaceId ? String(r.gmbPlaceId) : undefined,
          gmbCategory: r.gmbCategory ? String(r.gmbCategory) : undefined,
          gmbRating: typeof r.gmbRating === 'number' ? r.gmbRating : undefined,
          gmbReviewCount: typeof r.gmbReviewCount === 'number' ? r.gmbReviewCount : undefined,
          missingWebsite: Boolean(missingWebsite),
          emailStatus,
          phoneValid: phone.replace(/\D/g, '').length >= 8,
          sourceTag: 'GMB Chrome Extension (Live Webhook)',
        };
        enriched.push(lead);
        broadcastEvent('webhook_lead', { lead, receivedAt: new Date().toISOString() });
      }

      lastWebhookAt = new Date().toISOString();
      totalWebhookLeads += enriched.length;
      sendJson(res, 200, {
        ok: true,
        ingested: enriched.length,
        broadcastSubscribers: liveSubscribers.size,
      });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err?.message || 'Failed to process webhook payload.' });
    }
    return;
  }

  // 5. Real DNS MX Verification Endpoint for Imported Excel/CSV/JSON Leads
  if (req.method === 'POST' && pathname === '/api/leads/verify-mx') {
    try {
      const body = await readJsonBody(req);
      const emails = Array.isArray(body.emails) ? body.emails.slice(0, 100) : [];
      const results = {};
      await Promise.all(
        emails.map(async (em) => {
          results[String(em).toLowerCase()] = await checkEmailMx(em);
        }),
      );
      sendJson(res, 200, { ok: true, results });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err?.message || 'MX check failed.' });
    }
    return;
  }

  sendJson(res, 404, { ok: false, error: `Unknown endpoint: ${req.method} ${pathname}` });
});

// Keep SSE subscribers alive across proxies
setInterval(() => {
  broadcastEvent('ping', { ts: new Date().toISOString() });
}, 25_000).unref();

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Pathixo Live Lead Gateway] Running on http://127.0.0.1:${PORT}`);
  console.log(`  GET  /api/leads/status`);
  console.log(`  GET  /api/leads/events            (SSE live webhook feed)`);
  console.log(`  GET  /api/leads/stream            (SSE live search stream)`);
  console.log(`  POST /api/webhooks/gmb-extension  (Zantatech-style Chrome Ext webhook)`);
  console.log(`  POST /api/leads/verify-mx         (Real DNS MX verification)`);
  console.log(`  Apollo API:     ${process.env.APOLLO_API_KEY ? 'READY' : 'KEY_REQUIRED (APOLLO_API_KEY)'}`);
  console.log(`  Outscraper API: ${process.env.OUTSCRAPER_API_KEY ? 'READY' : 'KEY_REQUIRED (OUTSCRAPER_API_KEY)'}`);
  console.log(`  OSM / Sellbird: READY (free, zero API key required)`);
});
