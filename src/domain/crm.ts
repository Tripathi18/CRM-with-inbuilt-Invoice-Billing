// Zero-Paid-LLM Deterministic CRM Domain Contracts, Hygiene, Dedup, Scoring & Routing

import type { RevenueStream } from './types';

export type LeadSource =
  | 'osm_live'
  | 'gmaps_browser'
  | 'gmb_extension'
  | 'directory_capture'
  | 'website_import'
  | 'sellbird_live'
  | 'apollo_api'
  | 'gmaps_bulk'
  | 'inbound_web'
  | 'excel_import'
  | 'csv_import'
  | 'json_import'
  | 'manual';

export type EmailLabel = 'verified' | 'risky' | 'guess' | 'invalid';

export interface FieldProvenance {
  source: string;
  url: string;
  capturedAt: string;
  note?: string;
}

export interface LeadSocials {
  instagram?: string;
  facebook?: string;
  youtube?: string;
  twitter?: string;
}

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

  // Hygiene, dedup, provenance & deterministic scoring
  dedupFingerprint: string;
  emailStatus: EmailVerificationStatus;
  emailLabel?: EmailLabel;
  emailReason?: string;
  whatsappUrl?: string;
  socials?: LeadSocials;
  openingHours?: string;
  buyingSignals?: string[];
  pathixoFit?: string;
  pathixoFitReasons?: string[];
  sourceUrl?: string;
  capturedAt?: string;
  fieldSources?: Record<string, FieldProvenance>;
  tags?: string[];
  purpose?: string; // DPDP Act 2023 collection purpose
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
  osm_live: {
    label: 'OpenStreetMap',
    badge: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-800',
  },
  gmaps_browser: {
    label: 'Google Maps (Restricted)',
    badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800',
  },
  gmb_extension: {
    label: 'Chrome Extension',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  directory_capture: {
    label: 'Directory Capture',
    badge: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800',
  },
  website_import: {
    label: 'URL Import',
    badge: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800',
  },
  sellbird_live: {
    label: 'Self-Hosted Live',
    badge: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
  },
  apollo_api: {
    label: 'Legacy B2B',
    badge: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
  },
  gmaps_bulk: {
    label: 'Legacy Maps',
    badge: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700',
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

export const BUYING_SIGNAL_META: Record<string, { label: string; cls: string }> = {
  no_website: { label: 'No Website', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300' },
  no_chatbot: { label: 'No Chatbot', cls: 'bg-violet-100 text-violet-800 dark:bg-violet-950/60 dark:text-violet-300' },
  no_online_booking: { label: 'No Booking', cls: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300' },
  no_crm_analytics: { label: 'No CRM/Analytics', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300' },
  outdated_copyright: { label: 'Outdated ©', cls: 'bg-orange-100 text-orange-800 dark:bg-orange-950/60 dark:text-orange-300' },
  not_mobile_friendly: { label: 'Not Mobile-Ready', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300' },
  hiring_page: { label: 'Hiring', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300' },
  running_ads_pixel: { label: 'Running Ads', cls: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300' },
  robots_restricted: { label: 'robots.txt Skip', cls: 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300' },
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

/** Normalize Indian phone numbers to +91 XXXXX XXXXX */
export function normalizePhoneIN(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 10 && /^[6-9]/.test(digits)) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    const core = digits.slice(2);
    return `+91 ${core.slice(0, 5)} ${core.slice(5)}`;
  }
  return (raw || '').trim();
}

/** DPDP Act 2023 + Email Safety: NEVER outreach to DNC, guess, or invalid emails */
export function canSendOutreachToLead(lead: Pick<Lead, 'email' | 'emailLabel' | 'emailStatus' | 'doNotContact'>): boolean {
  if (lead.doNotContact) return false;
  if (!lead.email || !isValidEmailSyntax(lead.email)) return false;
  if (lead.emailLabel === 'guess' || lead.emailLabel === 'invalid') return false;
  if (lead.emailStatus === 'invalid') return false;
  return true;
}

/** Deterministic 0–100 Rule-Based Lead Scoring (Zero Paid LLMs) */
export function scoreLeadDeterministic(input: {
  missingWebsite?: boolean;
  gmbReviewCount?: number;
  gmbRating?: number;
  emailStatus?: EmailVerificationStatus;
  emailLabel?: EmailLabel;
  phoneValid?: boolean;
  industry?: string;
  jobTitle?: string;
  techStack?: string[];
  buyingSignals?: string[];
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

  if (input.emailLabel === 'guess' || input.emailLabel === 'invalid') {
    reasons.push(`Email marked "${input.emailLabel}" — outreach blocked (+0)`);
  } else if (input.emailStatus === 'smtp_verified' || input.emailStatus === 'mx_valid') {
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

  const sigs = input.buyingSignals || [];
  if (sigs.includes('no_chatbot')) {
    score += 12;
    reasons.push('No AI chatbot detected — Pathixo automation fit (+12)');
  }
  if (sigs.includes('no_online_booking')) {
    score += 10;
    reasons.push('No online booking flow (+10)');
  }
  if (sigs.includes('no_crm_analytics')) {
    score += 8;
    reasons.push('No CRM/analytics tracking (+8)');
  }
  if (sigs.includes('outdated_copyright') || sigs.includes('not_mobile_friendly')) {
    score += 10;
    reasons.push('Website modernization signal (+10)');
  }
  if (sigs.includes('running_ads_pixel')) {
    score += 10;
    reasons.push('Running paid ads — high-intent CRO/marketing fit (+10)');
  }
  if (sigs.includes('hiring_page')) {
    score += 8;
    reasons.push('Actively hiring — budget signal (+8)');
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
      if (raw.emailLabel) match.emailLabel = raw.emailLabel;
      if (raw.emailReason) match.emailReason = raw.emailReason;
      if (raw.emailStatus && raw.emailStatus !== 'unverified') match.emailStatus = raw.emailStatus;
      match.phone = match.phone || raw.phone;
      match.phoneValid = match.phoneValid || raw.phoneValid;
      match.contactName = match.contactName || raw.contactName;
      match.website = match.website || raw.website;
      match.domain = match.domain || raw.domain;
      match.whatsappUrl = match.whatsappUrl || raw.whatsappUrl;
      match.openingHours = match.openingHours || raw.openingHours;
      match.address = match.address || raw.address;
      match.socials = { ...(match.socials || {}), ...(raw.socials || {}) };
      match.buyingSignals = Array.from(new Set([...(match.buyingSignals || []), ...(raw.buyingSignals || [])]));
      match.pathixoFit = raw.pathixoFit || match.pathixoFit;
      match.pathixoFitReasons = raw.pathixoFitReasons?.length ? raw.pathixoFitReasons : match.pathixoFitReasons;
      match.fieldSources = { ...(match.fieldSources || {}), ...(raw.fieldSources || {}) };
      match.linkedinUrl = match.linkedinUrl || raw.linkedinUrl;
      match.gmbRating = match.gmbRating ?? raw.gmbRating;
      match.gmbReviewCount = match.gmbReviewCount ?? raw.gmbReviewCount;
      if (raw.status === 'enriched' && match.status === 'enriching') {
        match.status = 'enriched';
      }
      const rescored = scoreLeadDeterministic(match);
      match.leadScore = rescored.score;
      match.scoreReasons = rescored.reasons;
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
