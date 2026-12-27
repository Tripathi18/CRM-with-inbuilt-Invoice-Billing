import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  FileSpreadsheet,
  Flame,
  GitMerge,
  KeyRound,
  Link2,
  Mail,
  MessageCircle,
  Phone,
  Plus,
  Puzzle,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Square,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { canViewUserData } from '../../domain/auth';
import {
  BUYING_SIGNAL_META,
  LEAD_SOURCE_META,
  normalizePhoneDigits,
  type EmailLabel,
  type Lead,
} from '../../domain/crm';
import {
  IMPORT_FIELD_OPTIONS,
  autoMapColumns,
  buildImportPreview,
  exportLeadsToCsv,
  exportLeadsToJson,
  exportLeadsToXlsx,
  parseLeadFile,
  sourceForImportFile,
  type ImportableLeadField,
  type ParsedLeadFile,
} from '../../domain/leadPortability';
import {
  cancelDiscoveryJob,
  createDiscoveryJob,
  fetchAuditLogs,
  fetchEngineJobs,
  fetchLiveGatewayStatus,
  importSingleUrlLead,
  postAuditEvent,
  streamDiscoveryJob,
  subscribeLiveWebhookEvents,
  updatePolitenessConfig,
  verifyEmailsLive,
  type AuditLogEntry,
  type EngineJob,
  type EngineJobSourceStatus,
  type LiveGatewayStatus,
} from '../../domain/liveStream';
import { useApp } from '../../store/AppContext';
import {
  FieldLabel,
  Modal,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
} from '../ui/Primitives';

const ACTIVE_JOB_SESSION_KEY = 'pathixo_active_lead_job_id';

const EMAIL_LABEL_BADGE: Record<EmailLabel, string> = {
  verified: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300',
  risky: 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300',
  guess: 'bg-orange-100 text-orange-800 dark:bg-orange-950/70 dark:text-orange-300',
  invalid: 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300',
};

export const LeadFinderView: React.FC = () => {
  const {
    db,
    currentUser,
    subordinates,
    ingestStreamedLead,
    importMappedLeads,
    ingestLeadQuick,
    deleteLeads,
    bulkAssignLeads,
    bulkTagLeads,
    toggleLeadDnc,
    bulkConvertLeadsToPipeline,
    mergeDuplicateLead,
    createDealFromLead,
    rotateExtApiKey,
    setActiveNav,
    pushToast,
  } = useApp();

  const isAdmin = currentUser?.roleId === 'admin';
  const [tab, setTab] = useState<'discover' | 'jobs' | 'extension' | 'compliance'>('discover');

  // Engine health & SSE
  const [status, setStatus] = useState<LiveGatewayStatus | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);

  // Search form (Zero API keys!)
  const [keyword, setKeyword] = useState('dental clinics');
  const [location, setLocation] = useState('Greater Noida');
  const [category, setCategory] = useState('Dental Clinic');
  const [signalFilter, setSignalFilter] = useState<string>('all');
  const [missingOnly, setMissingOnly] = useState(false);
  const [maxResults, setMaxResults] = useState(20);
  const [enrichWeb, setEnrichWeb] = useState(true);
  const [selectedSources, setSelectedSources] = useState<Record<string, boolean>>({
    osm_live: true,
    gmaps_browser: false,
  });

  // Table filters & bulk selection
  const [tableSearch, setTableSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [minScore, setMinScore] = useState(0);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulkTagInput, setBulkTagInput] = useState('');
  const [bulkOwnerId, setBulkOwnerId] = useState('');

  // Jobs & live progress (survives refresh!)
  const [jobs, setJobs] = useState<EngineJob[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(ACTIVE_JOB_SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [liveProgress, setLiveProgress] = useState<{
    running: boolean;
    pct: number;
    message: string;
    sourceStatuses: Record<string, EngineJobSourceStatus>;
  }>({ running: false, pct: 0, message: '', sourceStatuses: {} });
  const unsubJobRef = useRef<(() => void) | null>(null);

  // Detail Drawer, Merge Duplicates, Quick Capture, Paste-URL, Import
  const [detailLeadId, setDetailLeadId] = useState<string | null>(null);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [pasteUrl, setPasteUrl] = useState('');
  const [urlImporting, setUrlImporting] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  // Import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importDrag, setImportDrag] = useState(false);
  const [parsedFile, setParsedFile] = useState<ParsedLeadFile | null>(null);
  const [colMapping, setColMapping] = useState<Record<string, ImportableLeadField | ''>>({});
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importError, setImportError] = useState('');
  const [verifyMsg, setVerifyMsg] = useState('');
  const [verifying, setVerifying] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Quick manual capture form
  const [quickForm, setQuickForm] = useState({
    companyName: '',
    contactName: '',
    jobTitle: 'Owner',
    industry: 'Dental Clinic',
    email: '',
    phone: '',
    website: '',
    city: 'Greater Noida',
    source: 'manual' as Lead['source'],
    gmbRating: 4.8,
    gmbReviewCount: 40,
  });

  const refreshEngine = async () => {
    setCheckingStatus(true);
    const [st, jList, audits] = await Promise.all([
      fetchLiveGatewayStatus(),
      fetchEngineJobs(),
      fetchAuditLogs(),
    ]);
    setStatus(st);
    setJobs(jList);
    setAuditLogs(audits);
    setCheckingStatus(false);
  };

  const attachJobStream = (jobId: string) => {
    unsubJobRef.current?.();
    setActiveJobId(jobId);
    try {
      sessionStorage.setItem(ACTIVE_JOB_SESSION_KEY, jobId);
    } catch {
      // ignore
    }
    setLiveProgress((p) => ({ ...p, running: true, message: 'Streaming live from Pathixo Lead Engine...' }));

    unsubJobRef.current = streamDiscoveryJob(jobId, {
      onStage1: ({ lead, pct }) => {
        ingestStreamedLead(lead, jobId);
        setLiveProgress((p) => ({
          ...p,
          running: true,
          pct,
          message: `Stage 1: Found ${lead.companyName} — queueing website enrichment...`,
        }));
      },
      onStage2: ({ lead, pct }) => {
        ingestStreamedLead(lead, jobId);
        setLiveProgress((p) => ({
          ...p,
          running: true,
          pct,
          message: `Stage 2: Enriched ${lead.companyName}${lead.email ? ` (${lead.email})` : ''}`,
        }));
      },
      onSourceStatus: (ev) => {
        setLiveProgress((p) => ({
          ...p,
          sourceStatuses: {
            ...p.sourceStatuses,
            [ev.sourceId]: {
              status: ev.status,
              found: ev.found,
              code: ev.code,
              message: ev.message,
            },
          },
        }));
      },
      onProgress: ({ pct, message }) => {
        setLiveProgress((p) => ({ ...p, running: true, pct, message }));
      },
      onDone: ({ job, elapsedMs }) => {
        setLiveProgress((p) => ({
          ...p,
          running: false,
          pct: 100,
          sourceStatuses: job.sourceStatuses || p.sourceStatuses,
          message: `Completed — ${job.totalFound} found, ${job.totalEnriched} enriched in ${(elapsedMs / 1000).toFixed(1)}s`,
        }));
        try {
          sessionStorage.removeItem(ACTIVE_JOB_SESSION_KEY);
        } catch {
          // ignore
        }
        refreshEngine();
        pushToast({
          type: 'success',
          title: `Discovery completed (${job.totalFound} leads)`,
          description: `Enriched, scored, normalized & DPDP-tagged.`,
        });
      },
      onCancelled: () => {
        setLiveProgress((p) => ({ ...p, running: false, message: 'Job cancelled.' }));
        try {
          sessionStorage.removeItem(ACTIVE_JOB_SESSION_KEY);
        } catch {
          // ignore
        }
        refreshEngine();
      },
      onError: (msg) => {
        setLiveProgress((p) => ({ ...p, running: false, message: msg }));
      },
    });
  };

  useEffect(() => {
    refreshEngine();
    if (activeJobId) {
      attachJobStream(activeJobId);
    }
    const unsubExt = subscribeLiveWebhookEvents({
      onConnectionChange: setSseConnected,
      onWebhookLead: (lead) => {
        ingestStreamedLead(lead);
        pushToast({
          type: 'success',
          title: 'Extension Lead Captured',
          description: `${lead.companyName} deduplicated & scored live.`,
        });
      },
    });
    return () => {
      unsubExt();
      unsubJobRef.current?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleStartSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const sources = Object.entries(selectedSources)
      .filter(([, on]) => on)
      .map(([id]) => id);
    if (sources.length === 0) {
      pushToast({ type: 'warning', title: 'Select at least one discovery source' });
      return;
    }
    setLiveProgress({ running: true, pct: 3, message: 'Starting background discovery job...', sourceStatuses: {} });
    const res = await createDiscoveryJob({
      keyword,
      location,
      category,
      sources,
      maxResults,
      missingWebsiteOnly: missingOnly,
      enrichWeb,
      createdByUserId: currentUser?.id,
      createdByName: currentUser?.name,
    });
    if (!res.ok) {
      setLiveProgress({ running: false, pct: 0, message: res.error, sourceStatuses: {} });
      pushToast({ type: 'error', title: res.error });
      return;
    }
    setJobs((prev) => [res.job, ...prev]);
    attachJobStream(res.job.id);
  };

  const handleCancelActiveJob = async () => {
    if (!activeJobId) return;
    await cancelDiscoveryJob(activeJobId);
  };

  const visibleLeads = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return db.leads
      .filter((l) => canViewUserData(currentUser, l.ownerUserId, db.users))
      .filter((l) => {
        if (sourceFilter !== 'all' && l.source !== sourceFilter) return false;
        if (missingOnly && !l.missingWebsite) return false;
        if (signalFilter !== 'all' && !(l.buyingSignals || []).includes(signalFilter)) return false;
        if (l.leadScore < minScore) return false;
        if (!q) return true;
        return (
          l.companyName.toLowerCase().includes(q) ||
          l.contactName.toLowerCase().includes(q) ||
          l.city.toLowerCase().includes(q) ||
          l.industry.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q) ||
          (l.pathixoFit || '').toLowerCase().includes(q) ||
          (l.tags || []).some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => b.leadScore - a.leadScore || b.createdAt.localeCompare(a.createdAt));
  }, [currentUser, db.leads, db.users, minScore, missingOnly, signalFilter, sourceFilter, tableSearch]);

  // Detect possible duplicates (same normalized phone or same lowercase name)
  const possibleDuplicates = useMemo(() => {
    const pairs: { a: Lead; b: Lead; reason: string }[] = [];
    for (let i = 0; i < visibleLeads.length; i++) {
      for (let j = i + 1; j < visibleLeads.length; j++) {
        const a = visibleLeads[i];
        const b = visibleLeads[j];
        const pa = normalizePhoneDigits(a.phone);
        const pb = normalizePhoneDigits(b.phone);
        if (pa.length >= 10 && pa === pb) {
          pairs.push({ a, b, reason: `Same phone (${a.phone})` });
        } else if (a.companyName.trim().toLowerCase() === b.companyName.trim().toLowerCase()) {
          pairs.push({ a, b, reason: 'Same business name' });
        }
        if (pairs.length >= 20) return pairs;
      }
    }
    return pairs;
  }, [visibleLeads]);

  const exportTargets = useMemo(
    () => (selectedIds.size > 0 ? visibleLeads.filter((l) => selectedIds.has(l.id)) : visibleLeads),
    [selectedIds, visibleLeads],
  );

  const detailLead = useMemo(
    () => db.leads.find((l) => l.id === detailLeadId) ?? null,
    [db.leads, detailLeadId],
  );

  const allSelected = visibleLeads.length > 0 && visibleLeads.every((l) => selectedIds.has(l.id));
  const toggleAll = () =>
    setSelectedIds(allSelected ? new Set() : new Set(visibleLeads.map((l) => l.id)));
  const toggleOne = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const handleExport = async (fmt: 'xlsx' | 'csv' | 'json') => {
    if (fmt === 'xlsx') exportLeadsToXlsx(exportTargets, db.deals);
    if (fmt === 'csv') exportLeadsToCsv(exportTargets, db.deals);
    if (fmt === 'json') exportLeadsToJson(exportTargets, db.deals);
    pushToast({ type: 'success', title: `Exported ${exportTargets.length} lead(s) as .${fmt}` });
    postAuditEvent({
      action: 'export',
      actorName: currentUser?.name || 'User',
      actorId: currentUser?.id,
      detail: `Exported ${exportTargets.length} leads (${fmt.toUpperCase()})`,
      count: exportTargets.length,
    });
  };

  const handlePasteUrlImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteUrl.trim()) return;
    setUrlImporting(true);
    const res = await importSingleUrlLead(pasteUrl.trim(), {
      name: currentUser?.name || 'User',
      id: currentUser?.id || '',
    });
    setUrlImporting(false);
    if (!res.ok) {
      pushToast({ type: 'error', title: 'URL import stopped', description: res.error });
      return;
    }
    ingestStreamedLead(res.lead);
    setPasteUrl('');
    pushToast({ type: 'success', title: `Imported "${res.lead.companyName}"` });
    setTab('discover');
  };

  const handleFileChosen = async (file: File) => {
    setImportError('');
    setVerifyMsg('');
    try {
      const parsed = await parseLeadFile(file);
      setParsedFile(parsed);
      setColMapping(autoMapColumns(parsed.headers));
    } catch (err) {
      setParsedFile(null);
      setImportError(err instanceof Error ? err.message : 'Failed to parse file.');
    }
  };

  const importPreview = useMemo(
    () => (parsedFile ? buildImportPreview(parsedFile.rows, colMapping, db.leads) : null),
    [colMapping, db.leads, parsedFile],
  );

  const handleCommitImport = () => {
    if (!parsedFile || !importPreview) return;
    const { source, tag } = sourceForImportFile(parsedFile.fileType);
    importMappedLeads(importPreview.preview, source, tag, skipDuplicates);
    postAuditEvent({
      action: 'import',
      actorName: currentUser?.name || 'User',
      actorId: currentUser?.id,
      detail: `Imported ${parsedFile.fileName} (${importPreview.readyCount} rows)`,
      count: importPreview.readyCount,
    });
    setImportOpen(false);
    setParsedFile(null);
    setTab('discover');
  };

  const handleVerifyImportedEmails = async () => {
    if (!importPreview) return;
    const emails = importPreview.preview.map((r) => r.email).filter((e) => e.includes('@'));
    if (emails.length === 0) {
      setVerifyMsg('No mapped email addresses to verify.');
      return;
    }
    setVerifying(true);
    const details = await verifyEmailsLive(emails);
    setVerifying(false);
    if (!details) {
      setVerifyMsg('Lead Engine offline — start `npm run dev:server` to verify emails.');
      return;
    }
    const vals = Object.values(details);
    const verified = vals.filter((v) => v.label === 'verified').length;
    const risky = vals.filter((v) => v.label === 'risky').length;
    const invalid = vals.filter((v) => v.label === 'invalid').length;
    setVerifyMsg(`Verified: ${verified} · Risky (role/catch-all): ${risky} · Invalid: ${invalid}`);
  };

  const handlePolitenessPatch = async (patch: Parameters<typeof updatePolitenessConfig>[0]) => {
    const updated = await updatePolitenessConfig({
      ...patch,
      actorName: currentUser?.name,
      actorId: currentUser?.id,
    });
    if (updated) {
      refreshEngine();
      pushToast({ type: 'success', title: 'Compliance controls updated' });
    } else {
      pushToast({ type: 'error', title: 'Lead Engine server offline' });
    }
  };

  const serverOnline = Boolean(status?.ok);
  const assignOptions = currentUser ? [currentUser, ...subordinates] : subordinates;
  const hotCount = visibleLeads.filter((l) => l.leadScore >= 70).length;
  const verifiedCount = visibleLeads.filter((l) => l.emailLabel === 'verified' || l.emailStatus === 'mx_valid').length;
  const missingSiteCount = visibleLeads.filter((l) => l.missingWebsite).length;

  return (
    <div className="animate-fade-in space-y-5">
      {/* Header Health Bar (NO API keys, NO credit budgets!) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 pr-1 text-xs font-extrabold text-slate-900 dark:text-white">
            {sseConnected ? <Wifi className="h-4 w-4 text-emerald-500" /> : <WifiOff className="h-4 w-4 text-rose-500" />}
            Pathixo Lead Engine
          </span>
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
            ZERO PAID API KEYS
          </span>
          {status?.politeness.killSwitch && (
            <span className="rounded-full bg-rose-600 px-2.5 py-0.5 font-mono text-[10px] font-bold text-white">
              KILL SWITCH ACTIVE
            </span>
          )}
          <span className="font-mono text-[10.5px] text-slate-500">
            {serverOnline ? `OSM: ${status?.sources.osm_live.dailyUsed}/${status?.sources.osm_live.dailyCap} today` : 'Engine Offline'}
          </span>
        </div>
        <button type="button" onClick={refreshEngine} disabled={checkingStatus} className={`${secondaryBtnCls} py-1.5 text-[11px]`}>
          <RefreshCw className={`h-3 w-3 ${checkingStatus ? 'animate-spin' : ''}`} />
          Refresh Engine
        </button>
      </div>

      {!checkingStatus && !serverOnline && (
        <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            <strong>Self-hosted Lead Engine server is offline.</strong> Run{' '}
            <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold dark:bg-amber-900/50">
              npm run dev:server
            </code>{' '}
            for live OpenStreetMap discovery, website enrichment, email verification &amp; Chrome Extension capture. Excel/CSV/JSON import &amp; export work offline anytime.
          </span>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
          <p className="font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">Scoped Leads</p>
          <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">{visibleLeads.length}</p>
        </div>
        <div className="rounded-2xl border border-orange-200/70 bg-white p-4 shadow-xs dark:border-orange-900/40 dark:bg-[#111114]">
          <p className="font-mono text-[10px] font-bold tracking-wider text-orange-600 uppercase">Hot Fit (≥70)</p>
          <p className="tabular-nums mt-1 flex items-center gap-1.5 font-display text-2xl font-extrabold text-orange-600">
            <Flame className="h-5 w-5" />
            {hotCount}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/70 bg-white p-4 shadow-xs dark:border-emerald-900/40 dark:bg-[#111114]">
          <p className="font-mono text-[10px] font-bold tracking-wider text-emerald-600 uppercase">Verified Emails</p>
          <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-emerald-600">{verifiedCount}</p>
        </div>
        <div className="rounded-2xl border border-amber-200/70 bg-white p-4 shadow-xs dark:border-amber-900/40 dark:bg-[#111114]">
          <p className="font-mono text-[10px] font-bold tracking-wider text-amber-700 uppercase">No Website Signal</p>
          <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-amber-700">{missingSiteCount}</p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-xs xl:flex-row xl:items-center dark:border-zinc-800 dark:bg-[#111114]">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#F6F7F4] p-1 dark:bg-zinc-900">
          {(
            [
              ['discover', `Discovery & Leads (${visibleLeads.length})`],
              ['jobs', `Jobs & History (${jobs.length})`],
              ['extension', 'Extension & URL Import'],
              ['compliance', 'Compliance & Politeness'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === id ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-white' : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {possibleDuplicates.length > 0 && (
            <button type="button" onClick={() => setMergeOpen(true)} className={`${secondaryBtnCls} text-amber-700`}>
              <GitMerge className="h-3.5 w-3.5" />
              Duplicates ({possibleDuplicates.length})
            </button>
          )}
          <button type="button" onClick={() => { setImportError(''); setVerifyMsg(''); setImportOpen(true); }} className={secondaryBtnCls}>
            <Upload className="h-3.5 w-3.5 text-[#00A39B]" />
            Import File
          </button>
          <button type="button" onClick={() => setQuickOpen(true)} className={primaryBtnCls}>
            <Plus className="h-3.5 w-3.5" />
            Add Lead
          </button>
        </div>
      </div>

      {/* TAB 1: REAL-TIME DISCOVERY & TWO-STAGE RESULTS */}
      {tab === 'discover' && (
        <div className="space-y-4">
          {/* Search Form */}
          <form onSubmit={handleStartSearch} className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <FieldLabel required>Keyword</FieldLabel>
                <input required value={keyword} onChange={(e) => setKeyword(e.target.value)} placeholder="dental clinics, salons..." className={inputCls} />
              </div>
              <div>
                <FieldLabel required>Location</FieldLabel>
                <input required value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Greater Noida, India" className={inputCls} />
              </div>
              <div>
                <FieldLabel>Category</FieldLabel>
                <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Dental Clinic, SaaS..." className={inputCls} />
              </div>
              <div>
                <FieldLabel>Max Results (cap 60)</FieldLabel>
                <input type="number" min={5} max={60} value={maxResults} onChange={(e) => setMaxResults(Number(e.target.value) || 20)} className={inputCls} />
              </div>
            </div>

            {/* Source Checkboxes with SAFE / RESTRICTED Risk Labels */}
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs font-semibold text-slate-800 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-zinc-100">
                <input
                  type="checkbox"
                  checked={selectedSources.osm_live}
                  onChange={(e) => setSelectedSources((p) => ({ ...p, osm_live: e.target.checked }))}
                  className="h-3.5 w-3.5 accent-[#00A39B]"
                />
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                OpenStreetMap
                <span className="rounded bg-emerald-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-800 uppercase">Safe</span>
              </label>

              <label
                title={status?.sources.gmaps_browser.tosNotice || 'Restricted — disabled by default'}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-rose-200 bg-rose-50/60 px-3 py-2 text-xs font-semibold text-slate-800 dark:border-rose-900/60 dark:bg-rose-950/25 dark:text-zinc-100"
              >
                <input
                  type="checkbox"
                  checked={selectedSources.gmaps_browser}
                  onChange={(e) => setSelectedSources((p) => ({ ...p, gmaps_browser: e.target.checked }))}
                  className="h-3.5 w-3.5 accent-rose-600"
                />
                <ShieldAlert className="h-3.5 w-3.5 text-rose-600" />
                Google Maps Browser
                <span className="rounded bg-rose-100 px-1.5 py-0.5 font-mono text-[9px] font-bold text-rose-700 uppercase">Restricted</span>
              </label>

              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200">
                <input type="checkbox" checked={enrichWeb} onChange={(e) => setEnrichWeb(e.target.checked)} className="h-3.5 w-3.5 accent-[#00A39B]" />
                Stage 2 Website Crawl &amp; Buying Signals (robots.txt)
              </label>

              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200">
                <input type="checkbox" checked={missingOnly} onChange={(e) => setMissingOnly(e.target.checked)} className="h-3.5 w-3.5 accent-[#00A39B]" />
                No Website Only
              </label>

              <div className="ml-auto flex gap-2">
                {liveProgress.running ? (
                  <button type="button" onClick={handleCancelActiveJob} className={`${secondaryBtnCls} text-rose-600`}>
                    <Square className="h-3.5 w-3.5 fill-current" />
                    Cancel Job
                  </button>
                ) : (
                  <button type="submit" disabled={!serverOnline} className={primaryBtnCls}>
                    <Radio className="h-3.5 w-3.5" />
                    Discover Live
                  </button>
                )}
              </div>
            </div>

            {/* Live Progress & Per-Source Status */}
            {(liveProgress.running || liveProgress.message || Object.keys(liveProgress.sourceStatuses).length > 0) && (
              <div className="space-y-2 rounded-2xl border border-teal-200/80 bg-teal-50/50 p-3.5 dark:border-teal-900/50 dark:bg-teal-950/25">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
                    {liveProgress.running && <Radio className="h-3.5 w-3.5 animate-pulse text-[#00A39B]" />}
                    {liveProgress.message}
                  </span>
                  <span className="font-mono text-[10.5px] font-bold text-slate-600">{liveProgress.pct}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white dark:bg-zinc-800">
                  <div className="h-full rounded-full bg-[#00A39B] transition-all duration-300" style={{ width: `${Math.max(4, liveProgress.pct)}%` }} />
                </div>
                {Object.keys(liveProgress.sourceStatuses).length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {Object.entries(liveProgress.sourceStatuses).map(([srcId, st]) => (
                      <div
                        key={srcId}
                        className={`rounded-lg px-2.5 py-1 text-[10.5px] font-semibold ${
                          st.status === 'captcha_paused' || st.status === 'error' || st.status === 'disabled'
                            ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                            : 'bg-white text-slate-700 dark:bg-zinc-900 dark:text-zinc-200'
                        }`}
                      >
                        <strong>{srcId}:</strong> {st.message} ({st.found})
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </form>

          {/* Filters + Export Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px]">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder="Filter results, fit, tags..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-8 text-xs focus:border-[#00A39B] focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-white"
                />
              </div>
              <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold dark:border-zinc-800 dark:bg-[#111114]">
                <option value="all">All Sources</option>
                <option value="osm_live">OpenStreetMap</option>
                <option value="gmb_extension">Chrome Extension</option>
                <option value="gmaps_browser">Google Maps (Restricted)</option>
                <option value="directory_capture">Directory Capture</option>
                <option value="excel_import">Excel Import</option>
                <option value="csv_import">CSV Import</option>
                <option value="json_import">JSON Import</option>
              </select>
              <select value={signalFilter} onChange={(e) => setSignalFilter(e.target.value)} className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold dark:border-zinc-800 dark:bg-[#111114]">
                <option value="all">Any Buying Signal</option>
                {Object.entries(BUYING_SIGNAL_META).map(([k, m]) => (
                  <option key={k} value={k}>{m.label}</option>
                ))}
              </select>
              <select value={minScore} onChange={(e) => setMinScore(Number(e.target.value))} className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-semibold dark:border-zinc-800 dark:bg-[#111114]">
                <option value={0}>Any Score</option>
                <option value={40}>Score ≥ 40</option>
                <option value={70}>Hot Only (≥ 70)</option>
              </select>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => handleExport('xlsx')} disabled={exportTargets.length === 0} className={`${secondaryBtnCls} py-1.5 text-[11px]`}>
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                {selectedIds.size > 0 ? `Excel (${selectedIds.size})` : `Export .xlsx (${exportTargets.length})`}
              </button>
              <button type="button" onClick={() => handleExport('csv')} disabled={exportTargets.length === 0} className={`${secondaryBtnCls} py-1.5 text-[11px]`}>
                <Download className="h-3.5 w-3.5 text-sky-600" /> CSV
              </button>
              <button type="button" onClick={() => handleExport('json')} disabled={exportTargets.length === 0} className={`${secondaryBtnCls} py-1.5 text-[11px]`}>
                <FileJson className="h-3.5 w-3.5 text-fuchsia-600" /> JSON
              </button>
            </div>
          </div>

          {/* Bulk Action Strip (shows when rows selected) */}
          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-teal-200 bg-teal-50/70 px-4 py-2.5 text-xs dark:border-teal-900/60 dark:bg-teal-950/30">
              <strong className="text-teal-900 dark:text-teal-200">{selectedIds.size} selected</strong>
              <button
                type="button"
                onClick={() => {
                  bulkConvertLeadsToPipeline(Array.from(selectedIds));
                  setSelectedIds(new Set());
                }}
                className={`${primaryBtnCls} py-1 text-[11px]`}
              >
                Save to Pipeline
              </button>
              <select
                value={bulkOwnerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setBulkOwnerId(id);
                  if (id) {
                    bulkAssignLeads(Array.from(selectedIds), id);
                    setBulkOwnerId('');
                  }
                }}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold dark:border-zinc-700 dark:bg-zinc-900"
              >
                <option value="">Assign to Rep...</option>
                {assignOptions.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
              <div className="flex items-center gap-1">
                <input
                  value={bulkTagInput}
                  onChange={(e) => setBulkTagInput(e.target.value)}
                  placeholder="Tag..."
                  className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] dark:border-zinc-700 dark:bg-zinc-900"
                />
                <button
                  type="button"
                  onClick={() => {
                    bulkTagLeads(Array.from(selectedIds), bulkTagInput);
                    setBulkTagInput('');
                  }}
                  className={`${secondaryBtnCls} py-1 text-[11px]`}
                >
                  <Tag className="h-3 w-3" /> Tag
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  const ids = Array.from(selectedIds);
                  deleteLeads(ids);
                  postAuditEvent({ action: 'delete', actorName: currentUser?.name || 'User', actorId: currentUser?.id, detail: `DPDP erasure: ${ids.length} lead(s)`, count: ids.length });
                  setSelectedIds(new Set());
                }}
                className="ml-auto inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-rose-100"
              >
                <Trash2 className="h-3 w-3" /> Delete (DPDP)
              </button>
            </div>
          )}

          {/* Results Table */}
          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-[#FAFAF8] text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:border-zinc-800 dark:bg-zinc-900/60">
                    <th className="w-9 px-3.5 py-3"><input type="checkbox" checked={allSelected} onChange={toggleAll} className="h-3.5 w-3.5 accent-[#00A39B]" /></th>
                    <th className="px-3.5 py-3">Business &amp; Pathixo Fit</th>
                    <th className="px-3 py-3">Source</th>
                    <th className="px-3 py-3">Email &amp; Contact</th>
                    <th className="px-3 py-3">Buying Signals</th>
                    <th className="px-3 py-3 text-center">Score</th>
                    <th className="px-4 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {visibleLeads.map((l) => {
                    const src = LEAD_SOURCE_META[l.source] || LEAD_SOURCE_META.manual;
                    const emailBadge = l.emailLabel ? EMAIL_LABEL_BADGE[l.emailLabel] : '';
                    return (
                      <tr
                        key={l.id}
                        onClick={() => setDetailLeadId(l.id)}
                        className="cursor-pointer hover:bg-[#F6F7F4] dark:hover:bg-zinc-900/50"
                      >
                        <td className="px-3.5 py-3" onClick={(e) => e.stopPropagation()}>
                          <input type="checkbox" checked={selectedIds.has(l.id)} onChange={() => toggleOne(l.id)} className="h-3.5 w-3.5 accent-[#00A39B]" />
                        </td>
                        <td className="px-3.5 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-slate-900 dark:text-white">{l.companyName}</p>
                            {l.doNotContact && (
                              <span className="inline-flex items-center gap-0.5 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-700">
                                <Ban className="h-2.5 w-2.5" /> DNC
                              </span>
                            )}
                            {l.status === 'enriching' && (
                              <span className="rounded bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold text-sky-700">Enriching...</span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500">
                            {l.industry} · {l.city || '—'}
                            {l.gmbRating ? ` · ★ ${l.gmbRating}` : ''}
                          </p>
                          {l.pathixoFit && (
                            <p className="mt-0.5 max-w-xs truncate text-[10px] text-[#008b94] dark:text-[#00A39B]" title={l.pathixoFit}>
                              {l.pathixoFit}
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${src.badge}`}>{src.label}</span>
                        </td>
                        <td className="px-3 py-3">
                          <div className="space-y-0.5 text-[11px]">
                            {l.email ? (
                              <div className="flex items-center gap-1">
                                <span className="max-w-[155px] truncate font-mono text-[10.5px]">{l.email}</span>
                                {l.emailLabel && (
                                  <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${emailBadge}`}>
                                    {l.emailLabel}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[10.5px] text-slate-400">No email found</span>
                            )}
                            <p className="font-mono text-[10px] text-slate-500">{l.phone || '—'}</p>
                          </div>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex max-w-[200px] flex-wrap gap-1">
                            {(l.buyingSignals || []).slice(0, 3).map((sig) => {
                              const meta = BUYING_SIGNAL_META[sig] || { label: sig, cls: 'bg-slate-100 text-slate-600' };
                              return (
                                <span key={sig} className={`rounded px-1.5 py-0.5 text-[9.5px] font-bold ${meta.cls}`}>
                                  {meta.label}
                                </span>
                              );
                            })}
                            {l.missingWebsite && !(l.buyingSignals || []).includes('no_website') && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-800">No Website</span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-center" title={l.scoreReasons.join('\n')}>
                          <span className={`tabular-nums inline-flex h-7 w-10 items-center justify-center rounded-lg text-xs font-extrabold ${l.leadScore >= 70 ? 'bg-orange-100 text-orange-700' : l.leadScore >= 40 ? 'bg-teal-100 text-teal-700' : 'bg-slate-100 text-slate-600'}`}>
                            {l.leadScore}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                          {l.dealId ? (
                            <button type="button" onClick={() => setActiveNav('pipeline')} className="rounded-lg bg-slate-100 px-2.5 py-1 text-[10.5px] font-bold text-slate-700 dark:bg-zinc-800 dark:text-zinc-200">
                              Deal →
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                createDealFromLead(l.id);
                                setActiveNav('pipeline');
                              }}
                              className="rounded-lg bg-[#0D1117] px-2.5 py-1 text-[10.5px] font-bold text-white dark:bg-[#00A39B] dark:text-[#041817]"
                            >
                              + Deal
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {visibleLeads.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-10 text-center text-xs text-slate-400">
                        No leads yet. Search &ldquo;dental clinics in Greater Noida&rdquo; above or import a file.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: PERSISTENT JOB HISTORY */}
      {tab === 'jobs' && (
        <div className="space-y-3">
          {jobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-10 text-center text-xs text-slate-400 dark:border-zinc-800">
              No discovery jobs run yet. Jobs persist across page refreshes.
            </div>
          ) : (
            jobs.map((j) => (
              <div key={j.id} className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                      {j.keyword} — {j.location}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Sources: {j.sources.join(', ')} · By {j.createdByName} · {new Date(j.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${j.status === 'completed' ? 'bg-emerald-50 text-emerald-700' : j.status === 'cancelled' ? 'bg-slate-100 text-slate-600' : 'bg-sky-50 text-sky-700'}`}>
                      {j.status}
                    </span>
                    {j.status === 'running' && (
                      <button type="button" onClick={() => cancelDiscoveryJob(j.id)} className="rounded-lg border border-rose-200 px-2 py-0.5 text-[10px] font-bold text-rose-600">
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-4 font-mono text-[10.5px] text-slate-500">
                  <span>Found: <strong className="text-slate-900 dark:text-white">{j.totalFound}</strong></span>
                  <span>Enriched: <strong className="text-[#00A39B]">{j.totalEnriched}</strong></span>
                  {j.elapsedMs ? <span>Time: {(j.elapsedMs / 1000).toFixed(1)}s</span> : null}
                </div>
                {j.sourceStatuses && Object.keys(j.sourceStatuses).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    {Object.entries(j.sourceStatuses).map(([sid, s]) => (
                      <span key={sid} className="rounded bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                        {sid}: {s.message}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 3: CHROME EXTENSION CAPTURE + PASTE-A-URL IMPORT */}
      {tab === 'extension' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex items-center gap-2.5">
              <Puzzle className="h-5 w-5 text-emerald-600" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Pathixo Chrome Extension v2.0 (Preferred Route)
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
              Runs in your own browser (<code className="font-mono text-[11px]">chrome-extension/</code>) with popup configuration. Captures full <strong>Google Maps</strong> results pages and <strong>JustDial / IndiaMART / Sulekha</strong> pages you are viewing — then deduplicates, enriches websites, verifies emails &amp; scores leads automatically.
            </p>
            <div className="rounded-xl bg-[#F6F7F4] p-3.5 dark:bg-zinc-900">
              <p className="mb-1 flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                <KeyRound className="h-3.5 w-3.5" /> Per-User Revocable X-Pathixo-Ext-Key
              </p>
              <div className="flex items-center justify-between gap-2">
                <code className="truncate font-mono text-xs font-bold text-slate-900 dark:text-white">{db.extApiKey}</code>
                <div className="flex gap-1.5">
                  <button type="button" onClick={async () => { await navigator.clipboard.writeText(db.extApiKey); pushToast({ type: 'success', title: 'Copied!' }); }} className={secondaryBtnCls}><Copy className="h-3 w-3" /></button>
                  <button type="button" onClick={rotateExtApiKey} className={secondaryBtnCls}>Rotate</button>
                </div>
              </div>
            </div>
          </div>

          <form onSubmit={handlePasteUrlImport} className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex items-center gap-2.5">
              <Link2 className="h-5 w-5 text-sky-600" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Single Paste-a-URL Import (Obeys robots.txt)
              </h3>
            </div>
            <p className="text-xs text-slate-500">
              NO server-side bulk crawling of JustDial/IndiaMART/Sulekha. Paste one business website or directory page URL to import cleanly (stops politely on robots.txt or CAPTCHA).
            </p>
            <div>
              <FieldLabel required>Page URL</FieldLabel>
              <input required type="url" value={pasteUrl} onChange={(e) => setPasteUrl(e.target.value)} placeholder="https://example-clinic.in" className={inputCls} />
            </div>
            <button type="submit" disabled={urlImporting || !serverOnline} className={primaryBtnCls}>
              <Upload className="h-3.5 w-3.5" />
              {urlImporting ? 'Importing...' : 'Import Single Page'}
            </button>
          </form>
        </div>
      )}

      {/* TAB 4: COMPLIANCE, POLITENESS CONTROLS & AUDIT LOG */}
      {tab === 'compliance' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs xl:col-span-6 dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">Politeness &amp; Safety Controls</h3>
              <button
                type="button"
                disabled={!isAdmin || !serverOnline}
                onClick={() => handlePolitenessPatch({ killSwitch: !status?.politeness.killSwitch })}
                className={`rounded-xl px-3 py-1.5 text-xs font-extrabold transition ${
                  status?.politeness.killSwitch
                    ? 'bg-emerald-600 text-white'
                    : 'bg-rose-600 text-white hover:bg-rose-700'
                } disabled:opacity-50`}
              >
                {status?.politeness.killSwitch ? 'Resume Engine' : 'Kill Switch (Stop All)'}
              </button>
            </div>

            {status && (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <FieldLabel>Max Concurrent Jobs</FieldLabel>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      disabled={!isAdmin}
                      value={status.politeness.maxConcurrentJobs}
                      onChange={(e) => handlePolitenessPatch({ maxConcurrentJobs: Number(e.target.value) || 1 })}
                      className={inputCls}
                    />
                  </div>
                  <div>
                    <FieldLabel>Request Delay (ms)</FieldLabel>
                    <input
                      type="number"
                      min={300}
                      max={10000}
                      step={100}
                      disabled={!isAdmin}
                      value={status.politeness.requestDelayMs}
                      onChange={(e) => handlePolitenessPatch({ requestDelayMs: Number(e.target.value) || 1100 })}
                      className={inputCls}
                    />
                  </div>
                </div>

                {/* Restricted Sources with explicit ToS Warning */}
                {(['gmaps_browser', 'directory_capture'] as const).map((srcId) => {
                  const info = status.sources[srcId];
                  const enabled = status.politeness.restrictedEnabled[srcId];
                  return (
                    <div key={srcId} className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/25">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-slate-900 dark:text-white">{info.label}</p>
                          <p className="mt-0.5 text-[11px] text-amber-900 dark:text-amber-200">{info.tosNotice}</p>
                        </div>
                        <button
                          type="button"
                          disabled={!isAdmin}
                          onClick={() =>
                            handlePolitenessPatch({
                              restrictedEnabled: { ...status.politeness.restrictedEnabled, [srcId]: !enabled },
                              tosAcknowledged: { ...status.politeness.tosAcknowledged, [srcId]: !enabled },
                            })
                          }
                          className={`shrink-0 rounded-lg px-2.5 py-1 text-[10.5px] font-bold ${enabled ? 'bg-rose-600 text-white' : 'bg-white text-slate-800 border border-slate-300'} disabled:opacity-50`}
                        >
                          {enabled ? 'Disable' : 'Ack & Enable'}
                        </button>
                      </div>
                    </div>
                  );
                })}

                <div className="rounded-xl bg-[#F6F7F4] p-3 text-[11px] text-slate-600 dark:bg-zinc-900 dark:text-zinc-300">
                  <strong>DPDP Act 2023 Guardrails:</strong> Only public business contacts stored with source provenance and purpose; no LinkedIn or login-wall scraping; no CAPTCHA solving or proxy evasion; Do-Not-Contact honoured everywhere; <code>guess</code> and <code>invalid</code> emails are blocked from outreach.
                </div>
              </div>
            )}
          </div>

          <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs xl:col-span-6 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">
              Compliance Audit Log ({auditLogs.length})
            </h3>
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {auditLogs.length === 0 ? (
                <p className="text-xs text-slate-400">Every search, import, export, delete &amp; compliance change is logged here.</p>
              ) : (
                auditLogs.map((a) => (
                  <div key={a.id} className="rounded-xl border border-slate-100 bg-[#FAFAF8] p-3 text-[11px] dark:border-zinc-800 dark:bg-zinc-900/50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 font-mono text-[9.5px] font-bold uppercase text-slate-700 dark:bg-zinc-800 dark:text-zinc-200">{a.action}</span>
                      <span className="text-[10px] text-slate-400">{new Date(a.timestamp).toLocaleString()}</span>
                    </div>
                    <p className="mt-1 text-slate-800 dark:text-zinc-200">{a.detail}</p>
                    <p className="text-[10px] text-slate-400">By {a.actorName}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* LEAD DETAIL & PROVENANCE DRAWER */}
      {detailLead &&
        createPortal(
          <div
            className="fixed inset-0 z-[100] flex justify-end bg-black/45 backdrop-blur-xs"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setDetailLeadId(null);
            }}
          >
            <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl dark:bg-[#111114]">
              <div className="flex items-start justify-between border-b border-slate-100 p-5 dark:border-zinc-800">
                <div>
                  <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">{detailLead.companyName}</h3>
                  <p className="text-xs text-slate-500">{detailLead.industry} · {detailLead.city} {detailLead.gmbRating ? `· ★ ${detailLead.gmbRating}` : ''}</p>
                </div>
                <button type="button" onClick={() => setDetailLeadId(null)} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800"><X className="h-4 w-4" /></button>
              </div>
              <div className="flex-1 space-y-4 overflow-y-auto p-5 text-xs">
                {detailLead.pathixoFit && (
                  <div className="rounded-2xl border border-teal-200 bg-teal-50/60 p-3.5 dark:border-teal-900/50 dark:bg-teal-950/30">
                    <p className="font-mono text-[10px] font-bold uppercase text-teal-700 dark:text-teal-300">Pathixo Fit ({detailLead.leadScore}/100)</p>
                    <p className="mt-1 font-semibold text-slate-800 dark:text-zinc-100">{detailLead.pathixoFit}</p>
                  </div>
                )}

                <div className="space-y-2 rounded-2xl bg-[#F6F7F4] p-4 dark:bg-zinc-900">
                  <p className="flex items-center gap-2"><Mail className="h-3.5 w-3.5 text-slate-400" /> {detailLead.email || '—'} {detailLead.emailLabel && <span className={`rounded px-1.5 py-0.5 text-[9px] font-bold uppercase ${EMAIL_LABEL_BADGE[detailLead.emailLabel]}`}>{detailLead.emailLabel}</span>}</p>
                  {detailLead.emailReason && <p className="text-[10.5px] text-slate-500">{detailLead.emailReason}</p>}
                  <p className="flex items-center gap-2"><Phone className="h-3.5 w-3.5 text-slate-400" /> {detailLead.phone || '—'}</p>
                  {detailLead.whatsappUrl && (
                    <a href={detailLead.whatsappUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 font-bold text-emerald-600 hover:underline">
                      <MessageCircle className="h-3.5 w-3.5" /> Open WhatsApp
                    </a>
                  )}
                  {detailLead.website && (
                    <a href={detailLead.website} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 font-semibold text-[#008b94] hover:underline">
                      <ExternalLink className="h-3.5 w-3.5" /> {detailLead.website}
                    </a>
                  )}
                  {detailLead.address && <p className="text-[11px] text-slate-500">{detailLead.address}</p>}
                </div>

                {/* Field-Level Provenance */}
                <div>
                  <p className="mb-2 font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">Field Provenance (DPDP Audit)</p>
                  {detailLead.fieldSources && Object.keys(detailLead.fieldSources).length > 0 ? (
                    <div className="space-y-1.5">
                      {Object.entries(detailLead.fieldSources).map(([field, prov]) => (
                        <div key={field} className="rounded-xl border border-slate-100 p-2.5 dark:border-zinc-800">
                          <p className="font-bold text-slate-800 dark:text-zinc-200">{field}: <span className="font-normal text-[#008b94]">{prov.source}</span></p>
                          {prov.url && <p className="truncate font-mono text-[10px] text-slate-400">{prov.url}</p>}
                          <p className="text-[9.5px] text-slate-400">{new Date(prov.capturedAt).toLocaleString()}</p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-500">Source: {detailLead.sourceTag || detailLead.source}</p>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-zinc-800">
                  <button type="button" onClick={() => toggleLeadDnc(detailLead.id)} className={`${secondaryBtnCls} ${detailLead.doNotContact ? 'text-emerald-700' : 'text-amber-700'}`}>
                    <Ban className="h-3.5 w-3.5" />
                    {detailLead.doNotContact ? 'Remove DNC Flag' : 'Mark Do-Not-Contact'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      deleteLeads([detailLead.id]);
                      postAuditEvent({ action: 'delete', actorName: currentUser?.name || 'User', actorId: currentUser?.id, detail: `DPDP delete: ${detailLead.companyName}`, count: 1 });
                      setDetailLeadId(null);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Delete Lead
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* Duplicate Merge Modal */}
      <Modal open={mergeOpen} onClose={() => setMergeOpen(false)} title={`Possible Duplicates (${possibleDuplicates.length})`} size="lg">
        <div className="space-y-2.5">
          {possibleDuplicates.map(({ a, b, reason }, idx) => (
            <div key={`${a.id}_${b.id}_${idx}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/50 p-3 text-xs dark:border-amber-900/50 dark:bg-amber-950/20">
              <div>
                <p className="font-bold text-slate-900 dark:text-white">{a.companyName} ↔ {b.companyName}</p>
                <p className="text-[11px] text-amber-800 dark:text-amber-300">{reason}</p>
              </div>
              <button type="button" onClick={() => mergeDuplicateLead(a.id, b.id)} className={primaryBtnCls}>
                <GitMerge className="h-3.5 w-3.5" /> Merge Into First
              </button>
            </div>
          ))}
        </div>
      </Modal>

      {/* Multi-Format Import Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Local Reference Leads (.xlsx / .xls / .csv / .json)"
        subtitle="Auto-maps columns, validates emails & +91 phones, deduplicates & routes via RBAC."
        size="xl"
        footer={
          <>
            <button type="button" onClick={() => setImportOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="button" onClick={handleCommitImport} disabled={!importPreview || importPreview.readyCount === 0} className={primaryBtnCls}>
              <Upload className="h-3.5 w-3.5" /> Import {importPreview?.readyCount ?? 0} Lead(s)
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div
            onDragOver={(e) => { e.preventDefault(); setImportDrag(true); }}
            onDragLeave={() => setImportDrag(false)}
            onDrop={(e) => { e.preventDefault(); setImportDrag(false); const f = e.dataTransfer.files?.[0]; if (f) handleFileChosen(f); }}
            onClick={() => fileRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${importDrag ? 'border-[#00A39B] bg-teal-50/60' : 'border-slate-200 bg-slate-50/70 hover:border-[#00A39B] dark:border-zinc-700 dark:bg-zinc-900/40'}`}
          >
            <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.json" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFileChosen(f); e.target.value = ''; }} />
            <Upload className="mx-auto h-6 w-6 text-[#00A39B]" />
            <p className="mt-2 text-xs font-bold text-slate-900 dark:text-white">
              {parsedFile ? `Loaded: ${parsedFile.fileName} (${parsedFile.rows.length} rows)` : 'Drop .xlsx, .xls, .csv, or .json here — or click to browse'}
            </p>
          </div>
          {importError && <p className="rounded-xl bg-rose-50 p-3 text-xs font-semibold text-rose-700">{importError}</p>}
          {parsedFile && importPreview && (
            <>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {parsedFile.headers.map((col) => (
                  <div key={col} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-1.5 dark:border-zinc-800">
                    <span className="max-w-[110px] truncate font-mono text-[11px] font-bold">{col}</span>
                    <select value={colMapping[col] || ''} onChange={(e) => setColMapping((p) => ({ ...p, [col]: e.target.value as ImportableLeadField | '' }))} className="max-w-[155px] rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] dark:border-zinc-700 dark:bg-zinc-900">
                      {IMPORT_FIELD_OPTIONS.map((opt) => <option key={opt.label} value={opt.value}>{opt.label}</option>)}
                    </select>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F6F7F4] p-3 text-xs dark:bg-zinc-900">
                <div className="flex gap-3 font-semibold">
                  <span className="text-emerald-700">Ready: {importPreview.readyCount}</span>
                  <span className="text-amber-700">Duplicates: {importPreview.duplicateCount}</span>
                  <span className="text-rose-700">Invalid: {importPreview.invalidCount}</span>
                </div>
                <div className="flex items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-1.5 font-semibold"><input type="checkbox" checked={skipDuplicates} onChange={(e) => setSkipDuplicates(e.target.checked)} className="h-3.5 w-3.5 accent-[#00A39B]" /> Skip duplicates</label>
                  <button type="button" onClick={handleVerifyImportedEmails} disabled={verifying} className={`${secondaryBtnCls} py-1 text-[11px]`}>
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" /> {verifying ? 'Verifying...' : 'Verify Emails (Self-Hosted)'}
                  </button>
                </div>
              </div>
              {verifyMsg && <p className="font-mono text-[11px] text-slate-600">{verifyMsg}</p>}
            </>
          )}
        </div>
      </Modal>

      {/* Quick Manual Add Modal */}
      <Modal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        title="Add Business Lead"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setQuickOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" form="quick-lead-form" className={primaryBtnCls}><UserPlus className="h-3.5 w-3.5" /> Save &amp; Score</button>
          </>
        }
      >
        <form
          id="quick-lead-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!quickForm.companyName.trim()) return;
            ingestLeadQuick(quickForm);
            setQuickOpen(false);
          }}
          className="grid grid-cols-2 gap-3"
        >
          <div><FieldLabel required>Business Name</FieldLabel><input required value={quickForm.companyName} onChange={(e) => setQuickForm({ ...quickForm, companyName: e.target.value })} className={inputCls} /></div>
          <div><FieldLabel>Contact Name</FieldLabel><input value={quickForm.contactName} onChange={(e) => setQuickForm({ ...quickForm, contactName: e.target.value })} className={inputCls} /></div>
          <div><FieldLabel>Email</FieldLabel><input type="email" value={quickForm.email} onChange={(e) => setQuickForm({ ...quickForm, email: e.target.value })} className={inputCls} /></div>
          <div><FieldLabel>Phone</FieldLabel><input value={quickForm.phone} onChange={(e) => setQuickForm({ ...quickForm, phone: e.target.value })} className={inputCls} /></div>
          <div><FieldLabel>Website</FieldLabel><input value={quickForm.website} onChange={(e) => setQuickForm({ ...quickForm, website: e.target.value })} className={inputCls} /></div>
          <div><FieldLabel>City</FieldLabel><input value={quickForm.city} onChange={(e) => setQuickForm({ ...quickForm, city: e.target.value })} className={inputCls} /></div>
        </form>
      </Modal>
    </div>
  );
};
