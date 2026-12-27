// Zero-Paid-LLM Deterministic CRM Domain Contracts, Hygiene, Dedup, Scoring & Routing

import type { RevenueStream } from './types';

export type LeadSource =
  | 'sellbird_live'
  | 'apollo_api'
  | 'gmaps_bulk'
  | 'gmb_extension'
  | 'osm_live'
  | 'inbound_web'
  | 'excel_import'
  | 'csv_import'
  | 'json_import'
  | 'manual';

export type EmailVerificationStatus =
  | 'unverified'
  | 'syntax_ok'
  | 'mx_valid'
  | 'smtp_verified'
  | 'invalid'
  | 'catch_all';

export type LeadStatus =
  | 'new'
  | 'enriching'
  | 'enriched'
  | 'qualified'
  | 'in_sequence'
  | 'replied'
  | 'disqualified'
  | 'converted';

export type DealStage =
  | 'new_lead'
  | 'qualified'
  | 'discovery'
  | 'proposal'
  | 'negotiation'
  | 'won'
  | 'lost';

export interface Lead {
  id: string;
  source: LeadSource;
  scrapingJobId?: string;
  ownerUserId?: string;
  ownerName?: string;

  companyName: string;
  contactName: string;
  jobTitle: string;
  industry: string;
  employeeBand: string;
  email: string;
  phone: string;
  website: string;
  domain: string;
  linkedinUrl: string;
  city: string;
  stateName: string;
  stateCode: string;
  country: string;
  address?: string;
  sourceTag?: string; // e.g., "Local Reference / Excel Import"
  techStack: string[];

  // Local GMB metadata
  gmbPlaceId?: string;
  gmbCategory?: string;
  gmbRating?: number;
  gmbReviewCount?: number;
  gmbOpeningHours?: string;
  missingWebsite: boolean;

  // Hygiene, dedup & deterministic scoring
  dedupFingerprint: string;
  emailStatus: EmailVerificationStatus;
  phoneValid: boolean;
  leadScore: number; // 0..100
  scoreReasons: string[];
  status: LeadStatus;
  sequencePaused?: boolean;
  doNotContact: boolean;
  dealId?: string;

  createdAt: string;
  updatedAt: string;
}

export interface ScrapingJob {
  id: string;
  source:
    | 'sellbird_live'
    | 'apollo_api'
    | 'gmaps_bulk'
    | 'gmb_extension'
    | 'osm_live'
    | 'excel_import'
    | 'csv_import'
    | 'json_import';
  label: string;
  keyword: string;
  location: string;
  status: 'queued' | 'running' | 'completed' | 'failed';
  totalTarget: number;
  totalScraped: number;
  totalDeduped: number;
  totalVerified: number;
  createdByUserId: string;
  createdByName: string;
  createdAt: string;
  completedAt?: string;
}

export interface DealActivity {
  id: string;
  type: 'note' | 'stage_change' | 'email_sent' | 'reply' | 'quote_created' | 'invoice_created' | 'automation';
  message: string;
  actorName: string;
  timestamp: string;
}

export interface Deal {
  id: string;
  title: string;
  clientId?: string;
  accountName: string;
  contactName: string;
  contactEmail: string;
  primaryLeadId?: string;
  ownerUserId: string;
  ownerName: string;
  revenueStream: RevenueStream;
  stage: DealStage;
  valueInr: number;
  currencyCode: string;
  probabilityPct: number;
  expectedCloseDate: string;
  lostReason?: string;
  linkedQuoteId?: string;
  linkedQuoteNumber?: string;
  linkedInvoiceId?: string;
  linkedInvoiceNumber?: string;
  activities: DealActivity[];
  createdAt: string;
  updatedAt: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  description: string;
  triggerEvent:
    | 'lead.scored'
    | 'lead.assigned'
    | 'deal.stage_changed'
    | 'quote.accepted'
    | 'invoice.overdue'
    | 'reply.received';
  conditionSummary: string;
  actionSummary: string;
  isActive: boolean;
  runsCount: number;
  lastRunAt?: string;
}

export interface AutomationRun {
  id: string;
  ruleId: string;
  ruleName: string;
  entityLabel: string;
  status: 'succeeded' | 'skipped';
  detail: string;
  executedAt: string;
}

export interface OutboxMessage {
  id: string;
  leadId?: string;
  recipientName: string;
  recipientEmail: string;
  companyName: string;
  channel: 'email' | 'whatsapp';
  stepLabel: string;
  subject: string;
  body: string;
  status: 'pending_approval' | 'sent' | 'paused_replied' | 'skipped';
  ownerName: string;
  createdAt: string;
}

export const DEAL_STAGES: { id: DealStage; label: string; color: string; prob: number }[] = [
  { id: 'new_lead', label: 'New Lead', color: '#64748B', prob: 10 },
  { id: 'qualified', label: 'Qualified', color: '#2563EB', prob: 25 },
  { id: 'discovery', label: 'Discovery', color: '#6D28D9', prob: 45 },
  { id: 'proposal', label: 'Proposal', color: '#00A39B', prob: 65 },
  { id: 'negotiation', label: 'Negotiation', color: '#D97706', prob: 80 },
  { id: 'won', label: 'Won', color: '#059669', prob: 100 },
  { id: 'lost', label: 'Lost', color: '#94A3B8', prob: 0 },
];

export const LEAD_SOURCE_META: Record<
  LeadSource,
  { label: string; badge: string }
> = {
  sellbird_live: {
    label: 'Sellbird Live',
    badge: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
  },
  apollo_api: {
    label: 'Apollo B2B',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-800',
  },
  gmaps_bulk: {
    label: 'Outscraper Maps',
    badge: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  },
  gmb_extension: {
    label: 'GMB Extension',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  osm_live: {
    label: 'Live Directory (OSM)',
    badge: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
  },
  inbound_web: {
    label: 'Website',
    badge: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800',
  },
  excel_import: {
    label: 'Local Ref / Excel',
    badge: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800',
  },
  csv_import: {
    label: 'CSV Import',
    badge: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
  json_import: {
    label: 'JSON Import',
    badge: 'bg-fuchsia-50 text-fuchsia-700 border-fuchsia-200 dark:bg-fuchsia-950/60 dark:text-fuchsia-300 dark:border-fuchsia-800',
  },
  manual: {
    label: 'Manual',
    badge: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
};

export function normalizeDomain(input: string): string {
  if (!input) return '';
  return input
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0]
    .split('?')[0];
}

export function normalizePhoneDigits(phone: string): string {
  return (phone || '').replace(/[^\d]/g, '').slice(-10);
}

export function computeDedupFingerprint(params: {
  domain?: string;
  email?: string;
  phone?: string;
  gmbPlaceId?: string;
  companyName: string;
  city?: string;
}): string {
  if (params.gmbPlaceId) return `gmb:${params.gmbPlaceId.trim().toLowerCase()}`;
  const dom = normalizeDomain(params.domain || '');
  if (dom) return `dom:${dom}`;
  const em = (params.email || '').trim().toLowerCase();
  if (em) return `eml:${em}`;
  const ph = normalizePhoneDigits(params.phone || '');
  if (ph.length >= 10) return `ph:${ph}`;
  return `name:${params.companyName.trim().toLowerCase()}|${(params.city || '').trim().toLowerCase()}`;
}

export function isValidEmailSyntax(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((email || '').trim());
}

/** Deterministic 0–100 Rule-Based Lead Scoring (Zero Paid LLMs) */
export function scoreLeadDeterministic(input: {
  missingWebsite?: boolean;
  gmbReviewCount?: number;
  gmbRating?: number;
  emailStatus?: EmailVerificationStatus;
  phoneValid?: boolean;
  industry?: string;
  jobTitle?: string;
  techStack?: string[];
}): { score: number; reasons: string[] } {
  let score = 0;
  const reasons: string[] = [];

  if (input.missingWebsite && (input.gmbReviewCount ?? 0) >= 25 && (input.gmbRating ?? 0) >= 4.0) {
    score += 35;
    reasons.push('High-review local business with NO website (+35)');
  } else if (input.missingWebsite) {
    score += 20;
    reasons.push('Missing website — strong web-build fit (+20)');
  }

  if (input.emailStatus === 'smtp_verified' || input.emailStatus === 'mx_valid') {
    score += 20;
    reasons.push(`Deliverable email (${input.emailStatus}) (+20)`);
  } else if (input.emailStatus === 'syntax_ok') {
    score += 8;
    reasons.push('Valid email syntax (+8)');
  }

  if (input.phoneValid) {
    score += 10;
    reasons.push('Valid direct phone (+10)');
  }

  if (/tech|saas|fintech|health|retail|e-?commerce|clinic|dental|finance/i.test(input.industry || '')) {
    score += 15;
    reasons.push('ICP target industry (+15)');
  }

  if (/founder|co-?founder|ceo|cto|director|owner|vp|head|partner/i.test(input.jobTitle || '')) {
    score += 15;
    reasons.push('Decision-maker title (+15)');
  }

  if (input.techStack?.some((t) => /wordpress|wix|php5|jquery|blogspot/i.test(t))) {
    score += 10;
    reasons.push('Legacy web stack — modernization opportunity (+10)');
  }

  return { score: Math.min(100, score), reasons };
}

/** Deduplicate incoming leads against existing records, merging non-empty fields cleanly */
export function deduplicateIncomingLeads(
  existing: Lead[],
  incoming: Lead[],
): { merged: Lead[]; addedCount: number; dedupedCount: number } {
  const byFp = new Map<string, Lead>();
  const byEmail = new Map<string, Lead>();
  const byDomain = new Map<string, Lead>();

  const cloned = existing.map((l) => ({ ...l }));
  for (const l of cloned) {
    byFp.set(l.dedupFingerprint, l);
    if (l.email) byEmail.set(l.email.toLowerCase(), l);
    if (l.domain) byDomain.set(l.domain.toLowerCase(), l);
  }

  let addedCount = 0;
  let dedupedCount = 0;

  for (const raw of incoming) {
    const match =
      byFp.get(raw.dedupFingerprint) ||
      (raw.email ? byEmail.get(raw.email.toLowerCase()) : undefined) ||
      (raw.domain ? byDomain.get(raw.domain.toLowerCase()) : undefined);

    if (match) {
      dedupedCount += 1;
      match.email = match.email || raw.email;
      match.phone = match.phone || raw.phone;
      match.linkedinUrl = match.linkedinUrl || raw.linkedinUrl;
      match.gmbRating = match.gmbRating ?? raw.gmbRating;
      match.gmbReviewCount = match.gmbReviewCount ?? raw.gmbReviewCount;
      match.updatedAt = new Date().toISOString();
    } else {
      const scored = scoreLeadDeterministic(raw);
      const next: Lead = { ...raw, leadScore: scored.score, scoreReasons: scored.reasons };
      cloned.unshift(next);
      byFp.set(next.dedupFingerprint, next);
      if (next.email) byEmail.set(next.email.toLowerCase(), next);
      if (next.domain) byDomain.set(next.domain.toLowerCase(), next);
      addedCount += 1;
    }
  }

  return { merged: cloned, addedCount, dedupedCount };
}

/** Deterministic Round-Robin Lead Router */
export function pickRoundRobinOwner(
  candidates: { id: string; name: string }[],
  cursorIndex: number,
): { owner: { id: string; name: string } | null; nextCursor: number } {
  if (candidates.length === 0) return { owner: null, nextCursor: 0 };
  const idx = Math.abs(cursorIndex) % candidates.length;
  return { owner: candidates[idx], nextCursor: (idx + 1) % candidates.length };
}

/** Merge-Tag Template Renderer (Zero LLM) */
export function renderOutreachTemplate(
  template: string,
  lead: Pick<Lead, 'companyName' | 'contactName' | 'city' | 'gmbRating' | 'gmbReviewCount' | 'industry'>,
  senderName: string,
): string {
  const vars: Record<string, string> = {
    company: lead.companyName || 'your business',
    firstName: (lead.contactName || 'there').split(' ')[0],
    contactName: lead.contactName || 'Team',
    city: lead.city || 'your city',
    rating: lead.gmbRating ? String(lead.gmbRating) : 'top',
    reviews: lead.gmbReviewCount ? String(lead.gmbReviewCount) : 'strong',
    industry: lead.industry || 'your industry',
    senderName,
  };
  return template.replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? `{{${k}}}`);
}
