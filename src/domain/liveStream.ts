// Real-Time SSE Client & Connector Health Types for Pathixo Live Lead Gateway

import type { EmailVerificationStatus, LeadSource } from './crm';

export interface ConnectorInfo {
  id: 'osm_live' | 'sellbird_live' | 'apollo_api' | 'gmaps_bulk' | 'gmb_extension';
  label: string;
  status: 'ready' | 'key_required';
  requiresKey: boolean;
  envKey: string | null;
  detail: string;
}

export interface LiveGatewayStatus {
  ok: boolean;
  uptimeSec: number;
  sseSubscribers: number;
  lastWebhookAt: string | null;
  totalWebhookLeads: number;
  connectors: Record<ConnectorInfo['id'], ConnectorInfo>;
}

export interface LiveLeadPayload {
  source: LeadSource;
  companyName: string;
  contactName?: string;
  jobTitle?: string;
  industry?: string;
  employeeBand?: string;
  email?: string;
  phone?: string;
  website?: string;
  domain?: string;
  linkedinUrl?: string;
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
  emailStatus?: EmailVerificationStatus;
  phoneValid?: boolean;
  sourceTag?: string;
}

export interface LiveStreamProgress {
  jobId: string;
  stage: string;
  pct: number;
  scanned?: number;
  found?: number;
  message: string;
}

export interface LiveStreamCallbacks {
  onStart?: (data: { jobId: string; source: string; keyword: string; location: string; startedAt: string }) => void;
  onProgress?: (data: LiveStreamProgress) => void;
  onLead?: (data: { jobId: string; lead: LiveLeadPayload; index: number; total: number }) => void;
  onError?: (data: { jobId?: string; code: string; message: string; hint?: string }) => void;
  onDone?: (data: { jobId: string; totalStreamed: number; elapsedMs: number; source: string }) => void;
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

export function startLiveLeadStream(
  params: {
    source: 'osm_live' | 'sellbird_live' | 'apollo_api' | 'gmaps_bulk';
    keyword: string;
    location: string;
    industry?: string;
    limit?: number;
    missingWebsiteOnly?: boolean;
  },
  callbacks: LiveStreamCallbacks,
): () => void {
  const qs = new URLSearchParams({
    source: params.source,
    keyword: params.keyword,
    location: params.location,
    industry: params.industry || '',
    limit: String(params.limit || 25),
    missingWebsiteOnly: params.missingWebsiteOnly ? 'true' : 'false',
  });

  const es = new EventSource(`/api/leads/stream?${qs.toString()}`);
  let finished = false;

  const close = () => {
    finished = true;
    es.close();
  };

  es.addEventListener('start', (ev) => {
    try {
      callbacks.onStart?.(JSON.parse((ev as MessageEvent).data));
    } catch {
      // ignore malformed event
    }
  });

  es.addEventListener('progress', (ev) => {
    try {
      callbacks.onProgress?.(JSON.parse((ev as MessageEvent).data));
    } catch {
      // ignore
    }
  });

  es.addEventListener('lead', (ev) => {
    try {
      callbacks.onLead?.(JSON.parse((ev as MessageEvent).data));
    } catch {
      // ignore
    }
  });

  es.addEventListener('stream_error', (ev) => {
    try {
      callbacks.onError?.(JSON.parse((ev as MessageEvent).data));
    } catch {
      callbacks.onError?.({ code: 'STREAM_ERROR', message: 'Live stream reported an error.' });
    }
    close();
  });

  es.addEventListener('done', (ev) => {
    try {
      callbacks.onDone?.(JSON.parse((ev as MessageEvent).data));
    } catch {
      // ignore
    }
    close();
  });

  es.onerror = () => {
    if (finished) return;
    callbacks.onError?.({
      code: 'GATEWAY_OFFLINE',
      message: 'Live Lead Gateway is offline or unreachable at /api/leads/stream.',
      hint: 'Start the real-time backend with `npm run dev:server` in a terminal.',
    });
    close();
  };

  return close;
}

export function subscribeLiveWebhookEvents(handlers: {
  onWebhookLead: (lead: LiveLeadPayload, receivedAt: string) => void;
  onConnectionChange?: (connected: boolean) => void;
}): () => void {
  const es = new EventSource('/api/leads/events');

  es.addEventListener('connected', () => {
    handlers.onConnectionChange?.(true);
  });

  es.addEventListener('webhook_lead', (ev) => {
    try {
      const data = JSON.parse((ev as MessageEvent).data);
      if (data?.lead) handlers.onWebhookLead(data.lead, data.receivedAt || new Date().toISOString());
    } catch {
      // ignore
    }
  });

  es.onerror = () => {
    handlers.onConnectionChange?.(false);
  };

  return () => {
    handlers.onConnectionChange?.(false);
    es.close();
  };
}

export async function verifyEmailsMxLive(
  emails: string[],
): Promise<Record<string, EmailVerificationStatus> | null> {
  if (emails.length === 0) return {};
  try {
    const res = await fetch('/api/leads/verify-mx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ emails }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    return data?.results ?? null;
  } catch {
    return null;
  }
}
