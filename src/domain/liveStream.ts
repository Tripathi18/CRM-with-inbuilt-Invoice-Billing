// Real-Time SSE Client for Pathixo Self-Hosted Lead Engine (ZERO Paid API Keys)

import type {
  EmailLabel,
  EmailVerificationStatus,
  FieldProvenance,
  LeadSocials,
  LeadSource,
} from './crm';

export type EngineSourceId = 'osm_live' | 'gmaps_browser' | 'directory_capture' | 'gmb_extension';

export interface EngineSourceInfo {
  id: EngineSourceId;
  label: string;
  riskLevel: 'safe' | 'restricted';
  rateLimit: { minDelayMs: number; dailyCap: number; maxPerSearch: number };
  status: 'ready' | 'disabled' | 'unavailable' | 'paused_kill_switch';
  detail: string;
  tosNotice: string | null;
  dailyUsed: number;
  dailyCap: number;
  dailyRemaining: number;
}

export interface PolitenessConfig {
  killSwitch: boolean;
  maxConcurrentJobs: number;
  requestDelayMs: number;
  dailyCaps: Record<string, number>;
  restrictedEnabled: { gmaps_browser: boolean; directory_capture: boolean };
  tosAcknowledged: { gmaps_browser: boolean; directory_capture: boolean };
  extensionRateLimitPerMin: number;
}

export interface LiveGatewayStatus {
  ok: boolean;
  engine: string;
  uptimeSec: number;
  activeJobs: number;
  sseSubscribers: number;
  lastWebhookAt: string | null;
  totalWebhookLeads: number;
  politeness: PolitenessConfig;
  sources: Record<EngineSourceId, EngineSourceInfo>;
}

export interface LiveLeadPayload {
  tempKey?: string;
  stage?: 1 | 2;
  source: LeadSource;
  companyName: string;
  contactName?: string;
  jobTitle?: string;
  industry?: string;
  employeeBand?: string;
  email?: string;
  emailLabel?: EmailLabel;
  emailReason?: string;
  emailStatus?: EmailVerificationStatus;
  phone?: string;
  phoneValid?: boolean;
  website?: string;
  domain?: string;
  whatsappUrl?: string;
  socials?: LeadSocials;
  openingHours?: string;
  city?: string;
  stateName?: string;
  stateCode?: string;
  country?: string;
  address?: string;
  gmbPlaceId?: string;
  gmbCategory?: string;
  gmbRating?: number;
  gmbReviewCount?: number;
  missingWebsite?: boolean;
  buyingSignals?: string[];
  pathixoFit?: string;
  pathixoFitReasons?: string[];
  sourceTag?: string;
  sourceUrl?: string;
  capturedAt?: string;
  fieldSources?: Record<string, FieldProvenance>;
  purpose?: string;
}

export interface EngineJobSourceStatus {
  status: 'running' | 'completed' | 'capped' | 'captcha_paused' | 'disabled' | 'error';
  found: number;
  code?: string;
  message: string;
}

export interface EngineJob {
  id: string;
  keyword: string;
  location: string;
  category: string;
  sources: string[];
  missingWebsiteOnly: boolean;
  status: 'running' | 'completed' | 'cancelled';
  pct: number;
  totalFound: number;
  totalEnriched: number;
  elapsedMs?: number;
  sourceStatuses: Record<string, EngineJobSourceStatus>;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  completedAt?: string;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  actorName: string;
  actorId?: string;
  detail: string;
  count: number;
  timestamp: string;
}

export async function fetchLiveGatewayStatus(signal?: AbortSignal): Promise<LiveGatewayStatus | null> {
  try {
    const res = await fetch('/api/leads/status', { signal, cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as LiveGatewayStatus;
  } catch {
    return null;
  }
}

export async function updatePolitenessConfig(
  patch: Partial<PolitenessConfig> & { actorName?: string; actorId?: string },
): Promise<PolitenessConfig | null> {
  try {
    const res = await fetch('/api/leads/politeness', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.politeness ?? null;
  } catch {
    return null;
  }
}

export async function fetchEngineJobs(): Promise<EngineJob[]> {
  try {
    const res = await fetch('/api/leads/jobs', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.jobs) ? data.jobs : [];
  } catch {
    return [];
  }
}

export async function createDiscoveryJob(params: {
  keyword: string;
  location: string;
  category?: string;
  sources: string[];
  maxResults?: number;
  missingWebsiteOnly?: boolean;
  enrichWeb?: boolean;
  createdByUserId?: string;
  createdByName?: string;
}): Promise<{ ok: true; job: EngineJob } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/leads/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) {
      return { ok: false, error: data?.error || `HTTP ${res.status}` };
    }
    return { ok: true, job: data.job };
  } catch {
    return {
      ok: false,
      error: 'Lead Engine server is offline. Start it with `npm run dev:server`.',
    };
  }
}

export async function cancelDiscoveryJob(jobId: string): Promise<void> {
  try {
    await fetch(`/api/leads/jobs/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' });
  } catch {
    // ignore
  }
}

export function streamDiscoveryJob(
  jobId: string,
  handlers: {
    onStage1?: (data: { jobId: string; lead: LiveLeadPayload; pct: number }) => void;
    onStage2?: (data: { jobId: string; tempKey: string; lead: LiveLeadPayload; pct: number }) => void;
    onSourceStatus?: (data: { jobId: string; sourceId: string } & EngineJobSourceStatus) => void;
    onProgress?: (data: { jobId: string; stage: number; pct: number; message: string }) => void;
    onDone?: (data: { jobId: string; job: EngineJob; elapsedMs: number }) => void;
    onCancelled?: (data: { jobId: string; job: EngineJob }) => void;
    onError?: (msg: string) => void;
  },
): () => void {
  const es = new EventSource(`/api/leads/jobs/${encodeURIComponent(jobId)}/stream`);
  let closed = false;
  const close = () => {
    closed = true;
    es.close();
  };

  es.addEventListener('lead_stage1', (ev) => {
    try {
      handlers.onStage1?.(JSON.parse((ev as MessageEvent).data));
    } catch {
      // ignore
    }
  });
  es.addEventListener('lead_stage2', (ev) => {
    try {
      handlers.onStage2?.(JSON.parse((ev as MessageEvent).data));
    } catch {
      // ignore
    }
  });
  es.addEventListener('source_status', (ev) => {
    try {
      handlers.onSourceStatus?.(JSON.parse((ev as MessageEvent).data));
    } catch {
      // ignore
    }
  });
  es.addEventListener('progress', (ev) => {
    try {
      handlers.onProgress?.(JSON.parse((ev as MessageEvent).data));
    } catch {
      // ignore
    }
  });
  es.addEventListener('job_done', (ev) => {
    try {
      handlers.onDone?.(JSON.parse((ev as MessageEvent).data));
    } catch {
      // ignore
    }
    close();
  });
  es.addEventListener('job_cancelled', (ev) => {
    try {
      handlers.onCancelled?.(JSON.parse((ev as MessageEvent).data));
    } catch {
      // ignore
    }
    close();
  });
  es.onerror = () => {
    if (closed) return;
    handlers.onError?.('Lost SSE connection to Pathixo Lead Engine.');
    close();
  };

  return close;
}

export function subscribeLiveWebhookEvents(handlers: {
  onWebhookLead: (lead: LiveLeadPayload, receivedAt: string) => void;
  onConnectionChange?: (connected: boolean) => void;
}): () => void {
  const es = new EventSource('/api/leads/events');
  es.addEventListener('connected', () => handlers.onConnectionChange?.(true));
  es.addEventListener('webhook_lead', (ev) => {
    try {
      const data = JSON.parse((ev as MessageEvent).data);
      if (data?.lead) handlers.onWebhookLead(data.lead, data.receivedAt || new Date().toISOString());
    } catch {
      // ignore
    }
  });
  es.onerror = () => handlers.onConnectionChange?.(false);
  return () => {
    handlers.onConnectionChange?.(false);
    es.close();
  };
}

export async function importSingleUrlLead(
  url: string,
  actor?: { name: string; id: string },
): Promise<{ ok: true; lead: LiveLeadPayload } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/leads/import-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, actorName: actor?.name, actorId: actor?.id }),
    });
    const data = await res.json();
    if (!res.ok || !data?.ok) return { ok: false, error: data?.error || `HTTP ${res.status}` };
    return { ok: true, lead: data.lead };
  } catch {
    return { ok: false, error: 'Lead Engine server is offline (`npm run dev:server`).' };
  }
}

export async function verifyEmailsLive(
  emails: string[],
): Promise<Record<string, { label: EmailLabel; status: EmailVerificationStatus; reason: string }> | null> {
  if (emails.length === 0) return {};
  try {
    const res = await fetch('/api/leads/verify-emails', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emails }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.details ?? null;
  } catch {
    return null;
  }
}

export async function fetchAuditLogs(): Promise<AuditLogEntry[]> {
  try {
    const res = await fetch('/api/leads/audit', { cache: 'no-store' });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.logs) ? data.logs : [];
  } catch {
    return [];
  }
}

export async function postAuditEvent(entry: {
  action: string;
  actorName: string;
  actorId?: string;
  detail: string;
  count?: number;
}): Promise<void> {
  try {
    await fetch('/api/leads/audit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(entry),
    });
  } catch {
    // non-fatal when offline
  }
}
