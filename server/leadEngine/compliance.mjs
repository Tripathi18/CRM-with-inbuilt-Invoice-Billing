/**
 * Pathixo Lead Engine — Compliance, Politeness Controls, Robots.txt Cache & Audit Log
 * -----------------------------------------------------------------------------------
 * Persists job history, daily caps, politeness rules, kill switch, and audit events
 * to a local JSON file (.lead-engine-state.json) so jobs & compliance state survive refresh/restart.
 */

import fs from 'node:fs';
import path from 'node:path';
import { POLITE_USER_AGENT } from './types.mjs';

const STATE_FILE = path.resolve(process.cwd(), '.lead-engine-state.json');

export const DEFAULT_POLITENESS = {
  killSwitch: false,
  maxConcurrentJobs: 2,
  requestDelayMs: 1100,
  dailyCaps: {
    osm_live: 500,
    gmaps_browser: 60,
    website_enricher: 300,
    gmb_extension: 1000,
    directory_capture: 200,
  },
  restrictedEnabled: {
    gmaps_browser: false,
    directory_capture: false,
  },
  tosAcknowledged: {
    gmaps_browser: false,
    directory_capture: false,
  },
  extensionRateLimitPerMin: 120,
};

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

export function loadEngineState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
      return {
        politeness: {
          ...DEFAULT_POLITENESS,
          ...(parsed.politeness || {}),
          dailyCaps: { ...DEFAULT_POLITENESS.dailyCaps, ...(parsed.politeness?.dailyCaps || {}) },
          restrictedEnabled: {
            ...DEFAULT_POLITENESS.restrictedEnabled,
            ...(parsed.politeness?.restrictedEnabled || {}),
          },
          tosAcknowledged: {
            ...DEFAULT_POLITENESS.tosAcknowledged,
            ...(parsed.politeness?.tosAcknowledged || {}),
          },
        },
        dailyUsage: parsed.dailyUsage || { date: todayKey(), counts: {} },
        jobs: Array.isArray(parsed.jobs) ? parsed.jobs.slice(0, 100) : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs.slice(0, 500) : [],
      };
    }
  } catch {
    // fall through to fresh state
  }
  return {
    politeness: structuredClone(DEFAULT_POLITENESS),
    dailyUsage: { date: todayKey(), counts: {} },
    jobs: [],
    auditLogs: [],
  };
}

let state = loadEngineState();
let saveTimer = null;

export function getEngineState() {
  const tk = todayKey();
  if (state.dailyUsage.date !== tk) {
    state.dailyUsage = { date: tk, counts: {} };
    scheduleSave();
  }
  return state;
}

export function scheduleSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
    } catch {
      // ignore disk write issues in read-only environments
    }
  }, 250);
  saveTimer.unref?.();
}

export function incrementDailyUsage(sourceId, delta = 1) {
  const st = getEngineState();
  st.dailyUsage.counts[sourceId] = (st.dailyUsage.counts[sourceId] || 0) + delta;
  scheduleSave();
  return st.dailyUsage.counts[sourceId];
}

export function getRemainingDailyCap(sourceId) {
  const st = getEngineState();
  const cap = st.politeness.dailyCaps[sourceId] ?? 200;
  const used = st.dailyUsage.counts[sourceId] || 0;
  return { cap, used, remaining: Math.max(0, cap - used) };
}

export function appendAuditLog({ action, actorName = 'System', actorId = '', detail = '', count = 0 }) {
  const st = getEngineState();
  const entry = {
    id: `aud_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    action, // 'search' | 'import' | 'export' | 'delete' | 'politeness_update' | 'extension_capture' | 'url_import'
    actorName,
    actorId,
    detail,
    count,
    timestamp: new Date().toISOString(),
  };
  st.auditLogs.unshift(entry);
  if (st.auditLogs.length > 500) st.auditLogs.length = 500;
  scheduleSave();
  return entry;
}

/** robots.txt cache & polite path checker */
const robotsCache = new Map(); // origin -> { fetchedAt, disallow: string[] }

function parseRobotsDisallow(text) {
  const lines = String(text || '').split(/\r?\n/);
  const disallow = [];
  let inApplicableAgent = false;
  for (const raw of lines) {
    const line = raw.split('#')[0].trim();
    if (!line) continue;
    const colon = line.indexOf(':');
    if (colon < 1) continue;
    const directive = line.slice(0, colon).trim().toLowerCase();
    const val = line.slice(colon + 1).trim();
    if (directive === 'user-agent') {
      inApplicableAgent = val === '*' || /pathixo/i.test(val);
    } else if (inApplicableAgent && directive === 'disallow' && val) {
      disallow.push(val);
    }
  }
  return disallow;
}

export async function isPathAllowedByRobots(targetUrl, signal) {
  let u;
  try {
    u = new URL(targetUrl);
  } catch {
    return false;
  }
  const origin = u.origin;
  const cached = robotsCache.get(origin);
  if (cached && Date.now() - cached.fetchedAt < 3600_000) {
    return !cached.disallow.some((rule) => rule === '/' || u.pathname.startsWith(rule));
  }

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    const onAbort = () => ctrl.abort();
    signal?.addEventListener('abort', onAbort, { once: true });
    const res = await fetch(`${origin}/robots.txt`, {
      signal: ctrl.signal,
      headers: { 'User-Agent': POLITE_USER_AGENT },
    });
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);

    if (!res.ok) {
      robotsCache.set(origin, { fetchedAt: Date.now(), disallow: [] });
      return true;
    }
    const text = (await res.text()).slice(0, 32_000);
    const disallow = parseRobotsDisallow(text);
    robotsCache.set(origin, { fetchedAt: Date.now(), disallow });
    return !disallow.some((rule) => rule === '/' || u.pathname.startsWith(rule));
  } catch {
    robotsCache.set(origin, { fetchedAt: Date.now(), disallow: [] });
    return true;
  }
}

/** Per-user sliding window rate limiter for Chrome extension webhooks */
const extHits = new Map(); // key -> number[]
export function checkExtensionRateLimit(apiKey) {
  const limit = getEngineState().politeness.extensionRateLimitPerMin || 120;
  const now = Date.now();
  const hits = (extHits.get(apiKey) || []).filter((t) => now - t < 60_000);
  if (hits.length >= limit) return false;
  hits.push(now);
  extHits.set(apiKey, hits);
  return true;
}
