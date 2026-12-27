/**
 * Pathixo Self-Hosted Lead Engine Gateway (ZERO Paid API Keys)
 * -------------------------------------------------------------
 * Pure Node.js HTTP + SSE background job runner, compliance guard,
 * robots.txt-aware website enricher, and self-hosted email verifier.
 *
 * Start locally:
 *   npm run dev:server
 */

import http from 'node:http';
import crypto from 'node:crypto';
import { URL } from 'node:url';
import {
  appendAuditLog,
  checkExtensionRateLimit,
  getEngineState,
  getRemainingDailyCap,
  incrementDailyUsage,
  scheduleSave,
} from './leadEngine/compliance.mjs';
import {
  isSocialOnlyUrl,
  makeProvenance,
  normalizeCategory,
  normalizeCity,
  normalizeDomain,
  normalizePhone,
  sleep,
} from './leadEngine/types.mjs';
import { osmSource } from './leadEngine/sources/osmSource.mjs';
import { googleMapsBrowserSource } from './leadEngine/sources/googleMapsBrowserSource.mjs';
import { directoryCaptureSource } from './leadEngine/sources/directoryCapture.mjs';
import { enrichLeadFromWebsite } from './leadEngine/sources/websiteEnricher.mjs';
import { verifyEmailAddress } from './leadEngine/sources/emailVerifier.mjs';

const PORT = Number(process.env.LEAD_SERVER_PORT || 8787);
const STARTED_AT = Date.now();

/** Pluggable LeadSource registry (add optional sources without changing orchestrator) */
const SOURCE_REGISTRY = {
  osm_live: osmSource,
  gmaps_browser: googleMapsBrowserSource,
  directory_capture: directoryCaptureSource,
};

/** Persistent SSE listeners for Chrome Extension captures & global events */
const liveSubscribers = new Set();

/** Active job runtime handles: jobId -> { abortCtrl, subscribers: Set<res>, events: Array } */
const activeJobRuntimes = new Map();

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

function broadcastGlobal(event, data) {
  for (const res of liveSubscribers) {
    try {
      writeSse(res, event, data);
    } catch {
      liveSubscribers.delete(res);
    }
  }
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

function emitJobEvent(jobId, event, data) {
  const rt = activeJobRuntimes.get(jobId);
  if (!rt) return;
  // Retain compact replay buffer so reconnecting after refresh receives current state
  if (rt.replay.length < 250) rt.replay.push({ event, data });
  for (const res of rt.subscribers) {
    try {
      writeSse(res, event, data);
    } catch {
      rt.subscribers.delete(res);
    }
  }
}

async function getEngineStatus() {
  const st = getEngineState();
  const sources = {};
  for (const [id, src] of Object.entries(SOURCE_REGISTRY)) {
    const health = await src.healthCheck();
    const capInfo = getRemainingDailyCap(id);
    sources[id] = {
      id,
      label: src.label,
      riskLevel: src.riskLevel,
      rateLimit: src.rateLimit,
      status: st.politeness.killSwitch ? 'paused_kill_switch' : health.status,
      detail: st.politeness.killSwitch
        ? 'Paused by global Admin Kill Switch.'
        : health.detail,
      tosNotice: src.tosNotice || null,
      dailyUsed: capInfo.used,
      dailyCap: capInfo.cap,
      dailyRemaining: capInfo.remaining,
    };
  }
  const extCap = getRemainingDailyCap('gmb_extension');
  sources.gmb_extension = {
    id: 'gmb_extension',
    label: 'Chrome Extension Capture (Preferred)',
    riskLevel: 'safe',
    rateLimit: { minDelayMs: 0, dailyCap: extCap.cap, maxPerSearch: 100 },
    status: st.politeness.killSwitch ? 'paused_kill_switch' : 'ready',
    detail: 'User-initiated capture via chrome-extension/ (Google Maps, JustDial, IndiaMART, Sulekha).',
    tosNotice: null,
    dailyUsed: extCap.used,
    dailyCap: extCap.cap,
    dailyRemaining: extCap.remaining,
  };
  return {
    ok: true,
    engine: 'Pathixo Self-Hosted Lead Engine (Zero Paid API Keys)',
    uptimeSec: Math.round((Date.now() - STARTED_AT) / 1000),
    activeJobs: Array.from(activeJobRuntimes.values()).filter((r) => !r.done).length,
    sseSubscribers: liveSubscribers.size,
    lastWebhookAt,
    totalWebhookLeads,
    politeness: st.politeness,
    sources,
  };
}

/**
 * Background Two-Stage Discovery Job Runner
 * Stage 1: Streams name, address, phone, website immediately as found.
 * Stage 2: Enriches each lead politely via websiteEnricher (robots.txt obeyed) + emailVerifier.
 */
async function runDiscoveryJob(job, params) {
  const st = getEngineState();
  const abortCtrl = new AbortController();
  const runtime = {
    abortCtrl,
    subscribers: new Set(),
    replay: [],
    done: false,
  };
  activeJobRuntimes.set(job.id, runtime);

  const selectedSources = (Array.isArray(params.sources) && params.sources.length > 0
    ? params.sources
    : ['osm_live']
  ).filter((s) => Boolean(SOURCE_REGISTRY[s]));

  const enrichWeb = params.enrichWeb !== false;
  const maxResults = Math.min(Number(params.maxResults) || 20, 60);
  const startedMs = Date.now();

  emitJobEvent(job.id, 'job_start', { job });

  try {
    const stage1Leads = [];

    for (const srcId of selectedSources) {
      if (abortCtrl.signal.aborted || st.politeness.killSwitch) break;

      const src = SOURCE_REGISTRY[srcId];
      const capInfo = getRemainingDailyCap(srcId);
      if (capInfo.remaining <= 0) {
        job.sourceStatuses[srcId] = {
          status: 'capped',
          found: 0,
          message: `Daily cap reached (${capInfo.cap}/${capInfo.cap}). Try again tomorrow or raise the cap in Compliance Controls.`,
        };
        emitJobEvent(job.id, 'source_status', { jobId: job.id, sourceId: srcId, ...job.sourceStatuses[srcId] });
        continue;
      }

      job.sourceStatuses[srcId] = { status: 'running', found: 0, message: `Searching ${src.label}...` };
      emitJobEvent(job.id, 'source_status', { jobId: job.id, sourceId: srcId, ...job.sourceStatuses[srcId] });

      let srcCount = 0;
      try {
        const allowCount = Math.min(maxResults, capInfo.remaining);
        for await (const rawLead of src.search(
          {
            keyword: params.keyword,
            location: params.location,
            category: params.category || '',
          },
          {
            maxResults: allowCount,
            missingWebsiteOnly: Boolean(params.missingWebsiteOnly),
          },
          {
            signal: abortCtrl.signal,
            userId: job.createdByUserId,
            onProgress: (msg) => {
              job.sourceStatuses[srcId].message = msg;
              emitJobEvent(job.id, 'source_status', { jobId: job.id, sourceId: srcId, ...job.sourceStatuses[srcId] });
            },
          },
        )) {
          if (abortCtrl.signal.aborted || st.politeness.killSwitch) break;
          srcCount += 1;
          incrementDailyUsage(srcId, 1);

          // Stage 1: emit immediately!
          const tempKey = `${job.id}_${stage1Leads.length + 1}`;
          const lead = {
            ...rawLead,
            tempKey,
            stage: enrichWeb ? 1 : 2,
          };
          stage1Leads.push(lead);
          job.totalFound = stage1Leads.length;
          job.sourceStatuses[srcId].found = srcCount;
          job.pct = Math.min(50, Math.round((stage1Leads.length / Math.max(1, maxResults)) * 50));

          emitJobEvent(job.id, 'lead_stage1', { jobId: job.id, lead, pct: job.pct });
          scheduleSave();
        }

        job.sourceStatuses[srcId] = {
          status: 'completed',
          found: srcCount,
          message: srcCount > 0 ? `Found ${srcCount} record(s).` : 'No matching records found in this area.',
        };
      } catch (err) {
        // Blocked/CAPTCHA/disabled source NEVER fails the whole job!
        job.sourceStatuses[srcId] = {
          status: err?.code === 'CAPTCHA_DETECTED' ? 'captcha_paused' : err?.code === 'SOURCE_DISABLED' ? 'disabled' : 'error',
          found: srcCount,
          code: err?.code || 'SOURCE_ERROR',
          message: err?.message || `Source ${src.label} stopped.`,
        };
      }
      emitJobEvent(job.id, 'source_status', { jobId: job.id, sourceId: srcId, ...job.sourceStatuses[srcId] });
    }

    // Stage 2: Website Enrichment + Self-Hosted Email Verification (robots.txt obeyed)
    if (enrichWeb && stage1Leads.length > 0 && !abortCtrl.signal.aborted && !st.politeness.killSwitch) {
      for (let i = 0; i < stage1Leads.length; i++) {
        if (abortCtrl.signal.aborted || st.politeness.killSwitch) break;
        const lead = stage1Leads[i];
        const enrichCap = getRemainingDailyCap('website_enricher');

        let patch = {};
        if (lead.website && enrichCap.remaining > 0) {
          emitJobEvent(job.id, 'progress', {
            jobId: job.id,
            stage: 2,
            pct: Math.min(98, 50 + Math.round(((i + 0.5) / stage1Leads.length) * 48)),
            message: `Enriching (${i + 1}/${stage1Leads.length}): ${lead.companyName}...`,
          });
          patch = await enrichLeadFromWebsite(lead, { signal: abortCtrl.signal });
          incrementDailyUsage('website_enricher', 1);
          await sleep(Math.max(250, st.politeness.requestDelayMs * 0.4), abortCtrl.signal);
        } else {
          // Still verify any email already present from OSM/directory & compute no-website buying signal
          const enriched = await enrichLeadFromWebsite(
            { ...lead, website: lead.missingWebsite ? '' : lead.website },
            { signal: abortCtrl.signal },
          );
          patch = enriched;
        }

        const updatedLead = { ...lead, ...patch, stage: 2 };
        job.totalEnriched = i + 1;
        job.pct = Math.min(99, 50 + Math.round(((i + 1) / stage1Leads.length) * 49));
        emitJobEvent(job.id, 'lead_stage2', {
          jobId: job.id,
          tempKey: lead.tempKey,
          lead: updatedLead,
          pct: job.pct,
        });
        scheduleSave();
      }
    }

    job.status = abortCtrl.signal.aborted
      ? 'cancelled'
      : st.politeness.killSwitch
        ? 'cancelled'
        : 'completed';
    job.pct = job.status === 'completed' ? 100 : job.pct;
    job.elapsedMs = Date.now() - startedMs;
    job.completedAt = new Date().toISOString();
    scheduleSave();

    appendAuditLog({
      action: 'search',
      actorName: job.createdByName,
      actorId: job.createdByUserId,
      detail: `${params.keyword} in ${params.location} (${selectedSources.join(', ')}) — ${job.status}`,
      count: job.totalFound,
    });

    emitJobEvent(job.id, job.status === 'cancelled' ? 'job_cancelled' : 'job_done', {
      jobId: job.id,
      job,
      elapsedMs: job.elapsedMs,
    });
  } finally {
    runtime.done = true;
    for (const res of runtime.subscribers) {
      if (!res.writableEnded) res.end();
    }
    runtime.subscribers.clear();
    // Retain replay buffer briefly for page refreshes, then prune
    setTimeout(() => activeJobRuntimes.delete(job.id), 10 * 60_000).unref?.();
  }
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

  // 1. Engine Status & Source Health
  if (req.method === 'GET' && pathname === '/api/leads/status') {
    sendJson(res, 200, await getEngineStatus());
    return;
  }

  // 2. Politeness & Compliance Controls (Admin)
  if (req.method === 'GET' && pathname === '/api/leads/politeness') {
    sendJson(res, 200, { ok: true, politeness: getEngineState().politeness, dailyUsage: getEngineState().dailyUsage });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/leads/politeness') {
    try {
      const body = await readJsonBody(req);
      const st = getEngineState();
      if (typeof body.killSwitch === 'boolean') st.politeness.killSwitch = body.killSwitch;
      if (typeof body.maxConcurrentJobs === 'number') {
        st.politeness.maxConcurrentJobs = Math.max(1, Math.min(5, Math.round(body.maxConcurrentJobs)));
      }
      if (typeof body.requestDelayMs === 'number') {
        st.politeness.requestDelayMs = Math.max(300, Math.min(10000, Math.round(body.requestDelayMs)));
      }
      if (body.dailyCaps && typeof body.dailyCaps === 'object') {
        for (const [k, v] of Object.entries(body.dailyCaps)) {
          if (typeof v === 'number' && Number.isFinite(v)) {
            st.politeness.dailyCaps[k] = Math.max(0, Math.min(5000, Math.round(v)));
          }
        }
      }
      if (body.restrictedEnabled && typeof body.restrictedEnabled === 'object') {
        for (const k of ['gmaps_browser', 'directory_capture']) {
          if (typeof body.restrictedEnabled[k] === 'boolean') {
            st.politeness.restrictedEnabled[k] = body.restrictedEnabled[k];
          }
        }
      }
      if (body.tosAcknowledged && typeof body.tosAcknowledged === 'object') {
        for (const k of ['gmaps_browser', 'directory_capture']) {
          if (typeof body.tosAcknowledged[k] === 'boolean') {
            st.politeness.tosAcknowledged[k] = body.tosAcknowledged[k];
          }
        }
      }
      if (st.politeness.killSwitch) {
        for (const rt of activeJobRuntimes.values()) rt.abortCtrl.abort();
      }
      scheduleSave();
      appendAuditLog({
        action: 'politeness_update',
        actorName: body.actorName || 'Admin',
        actorId: body.actorId || '',
        detail: `KillSwitch=${st.politeness.killSwitch}, MaxConcurrent=${st.politeness.maxConcurrentJobs}, Delay=${st.politeness.requestDelayMs}ms`,
      });
      sendJson(res, 200, { ok: true, politeness: st.politeness });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  // 3. Background Discovery Job Management (Survives Refresh)
  if (req.method === 'GET' && pathname === '/api/leads/jobs') {
    sendJson(res, 200, { ok: true, jobs: getEngineState().jobs });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/leads/jobs') {
    try {
      const body = await readJsonBody(req);
      const st = getEngineState();
      if (st.politeness.killSwitch) {
        sendJson(res, 423, { ok: false, error: 'Lead Engine is paused by the Admin Kill Switch.' });
        return;
      }
      const runningCount = Array.from(activeJobRuntimes.values()).filter((r) => !r.done).length;
      if (runningCount >= st.politeness.maxConcurrentJobs) {
        sendJson(res, 429, {
          ok: false,
          error: `Max concurrent jobs reached (${st.politeness.maxConcurrentJobs}). Wait for an active job to finish or cancel it.`,
        });
        return;
      }
      const keyword = String(body.keyword || '').trim();
      const location = String(body.location || '').trim();
      if (!keyword) {
        sendJson(res, 400, { ok: false, error: 'Keyword is required.' });
        return;
      }

      const job = {
        id: `job_${crypto.randomBytes(4).toString('hex')}`,
        keyword,
        location,
        category: String(body.category || '').trim(),
        sources: Array.isArray(body.sources) && body.sources.length > 0 ? body.sources : ['osm_live'],
        missingWebsiteOnly: Boolean(body.missingWebsiteOnly),
        status: 'running',
        pct: 4,
        totalFound: 0,
        totalEnriched: 0,
        sourceStatuses: {},
        createdByUserId: String(body.createdByUserId || ''),
        createdByName: String(body.createdByName || 'Team'),
        createdAt: new Date().toISOString(),
      };
      st.jobs.unshift(job);
      if (st.jobs.length > 60) st.jobs.length = 60;
      scheduleSave();

      // Launch asynchronously so HTTP returns immediately
      setImmediate(() => {
        runDiscoveryJob(job, body).catch((err) => {
          console.error('[LeadEngine] Job crashed:', err);
        });
      });

      sendJson(res, 202, { ok: true, jobId: job.id, job });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  // Stream a specific job's two-stage SSE events
  const streamMatch = pathname.match(/^\/api\/leads\/jobs\/([^/]+)\/stream$/);
  if (req.method === 'GET' && streamMatch) {
    const jobId = streamMatch[1];
    initSse(res);
    const rt = activeJobRuntimes.get(jobId);
    const saved = getEngineState().jobs.find((j) => j.id === jobId);
    if (!rt) {
      if (saved) {
        writeSse(res, 'job_done', { jobId, job: saved, elapsedMs: saved.elapsedMs || 0 });
      } else {
        writeSse(res, 'job_error', { jobId, message: 'Job not found.' });
      }
      res.end();
      return;
    }
    // Replay buffered events so a refreshed tab catches right up
    for (const ev of rt.replay) writeSse(res, ev.event, ev.data);
    if (rt.done) {
      res.end();
      return;
    }
    rt.subscribers.add(res);
    req.on('close', () => rt.subscribers.delete(res));
    return;
  }

  // Cancel a running job
  const cancelMatch = pathname.match(/^\/api\/leads\/jobs\/([^/]+)\/cancel$/);
  if (req.method === 'POST' && cancelMatch) {
    const jobId = cancelMatch[1];
    const rt = activeJobRuntimes.get(jobId);
    if (rt) rt.abortCtrl.abort();
    const saved = getEngineState().jobs.find((j) => j.id === jobId);
    if (saved && saved.status === 'running') {
      saved.status = 'cancelled';
      saved.completedAt = new Date().toISOString();
      scheduleSave();
    }
    sendJson(res, 200, { ok: true, jobId, cancelled: true });
    return;
  }

  // 4. Persistent SSE feed for Chrome Extension captures
  if (req.method === 'GET' && pathname === '/api/leads/events') {
    initSse(res);
    liveSubscribers.add(res);
    writeSse(res, 'connected', { ok: true, ts: new Date().toISOString() });
    req.on('close', () => liveSubscribers.delete(res));
    return;
  }

  // 5. Chrome Extension Capture Webhook (Maps + JustDial/IndiaMART/Sulekha)
  if (
    req.method === 'POST' &&
    (pathname === '/api/webhooks/gmb-extension' || pathname === '/api/v1/leads/gmb-ingest')
  ) {
    const st = getEngineState();
    if (st.politeness.killSwitch) {
      sendJson(res, 423, { ok: false, error: 'Lead Engine is paused by the Admin Kill Switch.' });
      return;
    }
    const providedKey = String(req.headers['x-pathixo-ext-key'] || '');
    const requiredKey = process.env.PATHIXO_EXT_API_KEY;
    if (requiredKey && providedKey !== requiredKey) {
      sendJson(res, 401, { ok: false, error: 'Invalid X-Pathixo-Ext-Key header.' });
      return;
    }
    if (!checkExtensionRateLimit(providedKey || req.socket.remoteAddress || 'anon')) {
      sendJson(res, 429, { ok: false, error: 'Extension capture rate limit exceeded. Slow down briefly.' });
      return;
    }

    try {
      const body = await readJsonBody(req);
      const rawLeads = Array.isArray(body.leads) ? body.leads.slice(0, 100) : body.companyName ? [body] : [];
      if (rawLeads.length === 0) {
        sendJson(res, 400, { ok: false, error: 'No leads provided.' });
        return;
      }

      const pageUrl = String(body.pageUrl || '');
      const ingested = [];

      for (const r of rawLeads) {
        const isDir = /justdial|indiamart|sulekha/i.test(String(r.source || pageUrl));
        const website = String(r.website || '').trim();
        const missingWebsite = r.missingWebsite ?? (!website || isSocialOnlyUrl(website));
        const phoneNorm = normalizePhone(r.phone || '', r.country || 'India');
        const emailRaw = String(r.email || '').trim();
        const ver = emailRaw ? await verifyEmailAddress(emailRaw, { isGuessed: false }) : null;
        const prov = makeProvenance(
          isDir ? 'Chrome Extension (Directory Page)' : 'Chrome Extension (Google Maps)',
          r.sourceUrl || pageUrl,
        );

        let lead = {
          source: isDir ? 'directory_capture' : 'gmb_extension',
          companyName: String(r.companyName || '').trim(),
          contactName: String(r.contactName || '').trim(),
          jobTitle: String(r.jobTitle || '').trim(),
          industry: normalizeCategory(r.gmbCategory || r.industry || ''),
          employeeBand: '',
          email: emailRaw,
          emailLabel: ver ? ver.label : undefined,
          emailStatus: ver ? ver.status : 'unverified',
          emailReason: ver ? ver.reason : '',
          phone: phoneNorm.formatted,
          phoneValid: phoneNorm.valid,
          website,
          domain: normalizeDomain(website),
          city: normalizeCity(r.city || ''),
          stateName: String(r.stateName || '').trim(),
          country: String(r.country || 'India').trim(),
          address: String(r.address || '').trim(),
          openingHours: String(r.openingHours || '').trim(),
          gmbPlaceId: r.gmbPlaceId ? String(r.gmbPlaceId) : undefined,
          gmbCategory: normalizeCategory(r.gmbCategory || ''),
          gmbRating: typeof r.gmbRating === 'number' ? r.gmbRating : undefined,
          gmbReviewCount: typeof r.gmbReviewCount === 'number' ? r.gmbReviewCount : undefined,
          missingWebsite: Boolean(missingWebsite),
          sourceTag: isDir ? 'Directory Capture (Extension)' : 'Google Maps (Chrome Extension)',
          sourceUrl: r.sourceUrl || pageUrl,
          capturedAt: prov.capturedAt,
          fieldSources: {
            companyName: prov,
            ...(phoneNorm.formatted ? { phone: prov } : {}),
            ...(website ? { website: prov } : {}),
            ...(r.gmbRating ? { gmbRating: prov } : {}),
            ...(r.address ? { address: prov } : {}),
          },
          purpose: 'User-initiated B2B capture via Chrome Extension (DPDP Act 2023)',
        };
        if (!lead.companyName) continue;

        // Optional Stage 2 quick website enrichment for captured leads
        if (body.enrichWeb !== false && lead.website && !lead.missingWebsite && getRemainingDailyCap('website_enricher').remaining > 0) {
          const patch = await enrichLeadFromWebsite(lead, {});
          lead = { ...lead, ...patch };
          incrementDailyUsage('website_enricher', 1);
        }

        incrementDailyUsage('gmb_extension', 1);
        ingested.push(lead);
        broadcastGlobal('webhook_lead', { lead, receivedAt: new Date().toISOString() });
      }

      lastWebhookAt = new Date().toISOString();
      totalWebhookLeads += ingested.length;
      appendAuditLog({
        action: 'extension_capture',
        actorName: body.actorName || 'Chrome Extension',
        detail: `Captured ${ingested.length} lead(s) from ${pageUrl || 'browser page'}`,
        count: ingested.length,
      });

      sendJson(res, 200, { ok: true, ingested: ingested.length, broadcastSubscribers: liveSubscribers.size });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  // 6. Single Paste-a-URL Import (Directory or Business Website, obeys robots.txt)
  if (req.method === 'POST' && pathname === '/api/leads/import-url') {
    try {
      const body = await readJsonBody(req);
      const rawUrl = String(body.url || '').trim();
      const lead = await directoryCaptureSource.importSingleUrl(rawUrl);
      const enriched = lead.website ? await enrichLeadFromWebsite(lead, {}) : {};
      const finalLead = { ...lead, ...enriched };
      appendAuditLog({
        action: 'url_import',
        actorName: body.actorName || 'User',
        actorId: body.actorId || '',
        detail: `Imported URL: ${rawUrl}`,
        count: 1,
      });
      sendJson(res, 200, { ok: true, lead: finalLead });
    } catch (err) {
      sendJson(res, 400, { ok: false, code: err?.code || 'URL_IMPORT_ERROR', error: err.message });
    }
    return;
  }

  // 7. Self-Hosted Email Verification (verified | risky | guess | invalid)
  if (req.method === 'POST' && (pathname === '/api/leads/verify-emails' || pathname === '/api/leads/verify-mx')) {
    try {
      const body = await readJsonBody(req);
      const emails = Array.isArray(body.emails) ? body.emails.slice(0, 100) : [];
      const details = {};
      const results = {};
      await Promise.all(
        emails.map(async (em) => {
          const v = await verifyEmailAddress(em, { isGuessed: false });
          const key = String(em).toLowerCase();
          details[key] = v;
          results[key] = v.status;
        }),
      );
      sendJson(res, 200, { ok: true, results, details });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  // 8. Compliance Audit Log
  if (req.method === 'GET' && pathname === '/api/leads/audit') {
    sendJson(res, 200, { ok: true, logs: getEngineState().auditLogs });
    return;
  }

  if (req.method === 'POST' && pathname === '/api/leads/audit') {
    try {
      const body = await readJsonBody(req);
      const entry = appendAuditLog({
        action: body.action || 'info',
        actorName: body.actorName || 'User',
        actorId: body.actorId || '',
        detail: String(body.detail || ''),
        count: Number(body.count) || 0,
      });
      sendJson(res, 201, { ok: true, entry });
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message });
    }
    return;
  }

  sendJson(res, 404, { ok: false, error: `Unknown endpoint: ${req.method} ${pathname}` });
});

setInterval(() => {
  broadcastGlobal('ping', { ts: new Date().toISOString() });
}, 25_000).unref();

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Pathixo Self-Hosted Lead Engine] http://127.0.0.1:${PORT} (ZERO Paid API Keys)`);
  console.log(`  OpenStreetMap (SAFE):        READY (Overpass + Nominatim, cached & throttled)`);
  console.log(`  Website Enricher (SAFE):     READY (obeys robots.txt, buying signals & Pathixo fit)`);
  console.log(`  Email Verifier (SAFE):       READY (verified / risky / guess / invalid, real DNS MX)`);
  console.log(`  Chrome Extension (SAFE):     POST /api/webhooks/gmb-extension`);
  console.log(`  Google Maps (RESTRICTED):    Disabled by default (Admin toggle + ToS notice)`);
  console.log(`  Directories (RESTRICTED):    Extension / single-URL only (no bulk crawl)`);
});
