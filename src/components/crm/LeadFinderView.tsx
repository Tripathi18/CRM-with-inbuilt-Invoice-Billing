import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  Flame,
  Globe,
  KeyRound,
  MapPin,
  Plus,
  Puzzle,
  Radio,
  RefreshCw,
  Search,
  Sparkles,
  Square,
  Star,
  Upload,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { canViewUserData } from '../../domain/auth';
import { LEAD_SOURCE_META, type Lead, type ScrapingJob } from '../../domain/crm';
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
  fetchLiveGatewayStatus,
  startLiveLeadStream,
  subscribeLiveWebhookEvents,
  verifyEmailsMxLive,
  type LiveGatewayStatus,
} from '../../domain/liveStream';
import { useApp } from '../../store/AppContext';
import {
  FieldLabel,
  Modal,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../ui/Primitives';

export const LeadFinderView: React.FC = () => {
  const {
    db,
    currentUser,
    ingestStreamedLead,
    importMappedLeads,
    recordScrapingJobSummary,
    ingestLeadQuick,
    createDealFromLead,
    rotateExtApiKey,
    setActiveNav,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<'leads' | 'live' | 'apollo' | 'jobs' | 'gmb'>('leads');
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState<string>('all');
  const [missingOnly, setMissingOnly] = useState(false);
  const [minScore, setMinScore] = useState(0);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [quickModalOpen, setQuickModalOpen] = useState(false);

  // Live gateway & SSE webhook state
  const [gatewayStatus, setGatewayStatus] = useState<LiveGatewayStatus | null>(null);
  const [gatewayChecking, setGatewayChecking] = useState(true);
  const [sseConnected, setSseConnected] = useState(false);
  const cancelStreamRef = useRef<(() => void) | null>(null);

  // Live streaming job telemetry
  const [streamState, setStreamState] = useState<{
    running: boolean;
    source: string;
    pct: number;
    message: string;
    streamedCount: number;
    elapsedMs: number;
    error: { code: string; message: string; hint?: string } | null;
  }>({
    running: false,
    source: 'osm_live',
    pct: 0,
    message: '',
    streamedCount: 0,
    elapsedMs: 0,
    error: null,
  });

  // Live search form (Sellbird / OpenStreetMap zero-key)
  const [liveSource, setLiveSource] = useState<'osm_live' | 'sellbird_live'>('sellbird_live');
  const [liveKeyword, setLiveKeyword] = useState('Dental Clinic');
  const [liveLocation, setLiveLocation] = useState('New Delhi, India');
  const [liveIndustry, setLiveIndustry] = useState('Healthcare');
  const [liveLimit, setLiveLimit] = useState(15);
  const [liveMissingOnly, setLiveMissingOnly] = useState(false);

  // Outscraper live form
  const [jobKeyword, setJobKeyword] = useState('Dental Clinics');
  const [jobLocation, setJobLocation] = useState('South Delhi, India');
  const [jobIndustry, setJobIndustry] = useState('Healthcare');
  const [jobMissingOnly, setJobMissingOnly] = useState(true);
  const [jobTarget, setJobTarget] = useState(25);

  // Apollo live form
  const [apolloQuery, setApolloQuery] = useState('Founder CTO');
  const [apolloCity, setApolloCity] = useState('Bengaluru, India');
  const [apolloIndustry, setApolloIndustry] = useState('SaaS');
  const [apolloLimit, setApolloLimit] = useState(20);

  // Quick Manual / GMB capture modal
  const [quickForm, setQuickForm] = useState({
    companyName: '',
    contactName: '',
    jobTitle: 'Founder',
    industry: 'Healthcare',
    email: '',
    phone: '',
    website: '',
    city: 'New Delhi',
    source: 'gmb_extension' as Lead['source'],
    gmbRating: 4.8,
    gmbReviewCount: 55,
  });

  // Multi-format Import modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importDragActive, setImportDragActive] = useState(false);
  const [parsedFile, setParsedFile] = useState<ParsedLeadFile | null>(null);
  const [colMapping, setColMapping] = useState<Record<string, ImportableLeadField | ''>>({});
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [importError, setImportError] = useState('');
  const [mxChecking, setMxChecking] = useState(false);
  const [mxSummary, setMxSummary] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const checkGateway = async () => {
    setGatewayChecking(true);
    const st = await fetchLiveGatewayStatus();
    setGatewayStatus(st);
    setGatewayChecking(false);
  };

  useEffect(() => {
    checkGateway();
    const unsub = subscribeLiveWebhookEvents({
      onConnectionChange: (conn) => setSseConnected(conn),
      onWebhookLead: (lead) => {
        ingestStreamedLead(lead);
        pushToast({
          type: 'success',
          title: `Live GMB Lead Received`,
          description: `${lead.companyName} captured via Chrome Extension webhook.`,
        });
      },
    });
    return () => {
      unsub();
      cancelStreamRef.current?.();
    };
  }, [ingestStreamedLead, pushToast]);

  const visibleLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.leads
      .filter((l) => canViewUserData(currentUser, l.ownerUserId, db.users))
      .filter((l) => {
        if (sourceFilter !== 'all' && l.source !== sourceFilter) return false;
        if (missingOnly && !l.missingWebsite) return false;
        if (l.leadScore < minScore) return false;
        if (!q) return true;
        return (
          l.companyName.toLowerCase().includes(q) ||
          l.contactName.toLowerCase().includes(q) ||
          l.city.toLowerCase().includes(q) ||
          l.industry.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q) ||
          (l.sourceTag || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.leadScore - a.leadScore || b.createdAt.localeCompare(a.createdAt));
  }, [currentUser, db.leads, db.users, minScore, missingOnly, search, sourceFilter]);

  const exportTargets = useMemo(() => {
    if (selectedIds.size > 0) {
      return visibleLeads.filter((l) => selectedIds.has(l.id));
    }
    return visibleLeads;
  }, [selectedIds, visibleLeads]);

  const allSelected =
    visibleLeads.length > 0 && visibleLeads.every((l) => selectedIds.has(l.id));

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(visibleLeads.map((l) => l.id)));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const executeLiveStream = (params: {
    source: 'osm_live' | 'sellbird_live' | 'apollo_api' | 'gmaps_bulk';
    keyword: string;
    location: string;
    industry: string;
    limit: number;
    missingWebsiteOnly: boolean;
  }) => {
    cancelStreamRef.current?.();
    const now = new Date().toISOString();
    let activeJobId = `live_${Date.now()}`;
    let count = 0;

    setStreamState({
      running: true,
      source: params.source,
      pct: 5,
      message: 'Connecting to real-time SSE stream...',
      streamedCount: 0,
      elapsedMs: 0,
      error: null,
    });

    const cancel = startLiveLeadStream(params, {
      onStart: (ev) => {
        activeJobId = ev.jobId;
        const job: ScrapingJob = {
          id: activeJobId,
          source: params.source,
          label: `${LEAD_SOURCE_META[params.source]?.label || params.source} — ${params.keyword}`,
          keyword: params.keyword,
          location: params.location,
          status: 'running',
          totalTarget: params.limit,
          totalScraped: 0,
          totalDeduped: 0,
          totalVerified: 0,
          createdByUserId: currentUser?.id || 'usr_admin_01',
          createdByName: currentUser?.name || 'System',
          createdAt: now,
        };
        recordScrapingJobSummary(job);
      },
      onProgress: (ev) => {
        setStreamState((prev) => ({
          ...prev,
          pct: ev.pct,
          message: ev.message,
        }));
      },
      onLead: (ev) => {
        count += 1;
        ingestStreamedLead(ev.lead, ev.jobId);
        setStreamState((prev) => ({
          ...prev,
          streamedCount: count,
        }));
      },
      onError: (ev) => {
        recordScrapingJobSummary({
          id: activeJobId,
          source: params.source,
          label: `${LEAD_SOURCE_META[params.source]?.label || params.source} — ${params.keyword}`,
          keyword: params.keyword,
          location: params.location,
          status: 'failed',
          totalTarget: params.limit,
          totalScraped: count,
          totalDeduped: 0,
          totalVerified: 0,
          createdByUserId: currentUser?.id || 'usr_admin_01',
          createdByName: currentUser?.name || 'System',
          createdAt: now,
          completedAt: new Date().toISOString(),
        });
        setStreamState((prev) => ({
          ...prev,
          running: false,
          pct: 0,
          error: { code: ev.code, message: ev.message, hint: ev.hint },
        }));
        pushToast({ type: 'error', title: ev.message, description: ev.hint });
      },
      onDone: (ev) => {
        recordScrapingJobSummary({
          id: ev.jobId || activeJobId,
          source: params.source,
          label: `${LEAD_SOURCE_META[params.source]?.label || params.source} — ${params.keyword}`,
          keyword: params.keyword,
          location: params.location,
          status: 'completed',
          totalTarget: params.limit,
          totalScraped: ev.totalStreamed,
          totalDeduped: 0,
          totalVerified: 0,
          createdByUserId: currentUser?.id || 'usr_admin_01',
          createdByName: currentUser?.name || 'System',
          createdAt: now,
          completedAt: new Date().toISOString(),
        });
        setStreamState((prev) => ({
          ...prev,
          running: false,
          pct: 100,
          elapsedMs: ev.elapsedMs,
          streamedCount: ev.totalStreamed,
          message: `Completed — streamed ${ev.totalStreamed} real record(s) in ${(ev.elapsedMs / 1000).toFixed(1)}s`,
        }));
        pushToast({
          type: 'success',
          title: `Live stream finished (+${ev.totalStreamed})`,
          description: `Real records scored, deduplicated & routed via RBAC.`,
        });
        cancelStreamRef.current = null;
      },
    });
    cancelStreamRef.current = cancel;
  };

  const stopLiveStream = () => {
    cancelStreamRef.current?.();
    cancelStreamRef.current = null;
    setStreamState((prev) => ({
      ...prev,
      running: false,
      message: 'Stream cancelled by user.',
    }));
  };

  // Multi-format file import handlers
  const handleFileChosen = async (file: File) => {
    setImportError('');
    setMxSummary('');
    try {
      const parsed = await parseLeadFile(file);
      setParsedFile(parsed);
      setColMapping(autoMapColumns(parsed.headers));
    } catch (err) {
      setParsedFile(null);
      setImportError(err instanceof Error ? err.message : 'Failed to parse uploaded file.');
    }
  };

  const importPreview = useMemo(() => {
    if (!parsedFile) return null;
    return buildImportPreview(parsedFile.rows, colMapping, db.leads);
  }, [colMapping, db.leads, parsedFile]);

  const handleCommitImport = () => {
    if (!parsedFile || !importPreview) return;
    const { source, tag } = sourceForImportFile(parsedFile.fileType);
    importMappedLeads(importPreview.preview, source, tag, skipDuplicates);
    setImportOpen(false);
    setParsedFile(null);
    setColMapping({});
    setTab('leads');
  };

  const handleCheckImportedMx = async () => {
    if (!importPreview) return;
    const emails = importPreview.preview.map((r) => r.email).filter((e) => e && e.includes('@'));
    if (emails.length === 0) {
      setMxSummary('No email addresses mapped to verify.');
      return;
    }
    setMxChecking(true);
    const res = await verifyEmailsMxLive(emails);
    setMxChecking(false);
    if (!res) {
      setMxSummary('Live gateway offline — start `npm run dev:server` for real DNS MX checks.');
      return;
    }
    const vals = Object.values(res);
    const valid = vals.filter((v) => v === 'mx_valid').length;
    setMxSummary(`DNS MX checked ${vals.length} email(s): ${valid} verified mail servers.`);
  };

  const handleQuickCapture = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickForm.companyName.trim()) return;
    ingestLeadQuick(quickForm);
    setQuickModalOpen(false);
    setQuickForm({
      companyName: '',
      contactName: '',
      jobTitle: 'Founder',
      industry: 'Healthcare',
      email: '',
      phone: '',
      website: '',
      city: 'New Delhi',
      source: 'gmb_extension',
      gmbRating: 4.8,
      gmbReviewCount: 55,
    });
  };

  const hotCount = visibleLeads.filter((l) => l.leadScore >= 70).length;
  const missingSiteCount = visibleLeads.filter((l) => l.missingWebsite).length;
  const serverOnline = Boolean(gatewayStatus?.ok);

  const connectorPill = (
    label: string,
    state: 'ready' | 'key_required' | 'offline',
    hint?: string,
  ) => (
    <span
      title={hint}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-[10px] font-bold ${
        state === 'ready'
          ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
          : state === 'key_required'
            ? 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
            : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          state === 'ready' ? 'bg-emerald-500 animate-pulse' : state === 'key_required' ? 'bg-amber-500' : 'bg-rose-500'
        }`}
      />
      {label}: {state === 'ready' ? 'LIVE' : state === 'key_required' ? 'KEY REQ' : 'OFFLINE'}
    </span>
  );

  return (
    <div className="animate-fade-in space-y-5">
      {/* Live Gateway & Connector Health Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 pr-1 text-xs font-extrabold text-slate-900 dark:text-white">
            {sseConnected ? (
              <Wifi className="h-4 w-4 text-emerald-500" />
            ) : (
              <WifiOff className="h-4 w-4 text-rose-500" />
            )}
            Live Gateway
          </span>
          {connectorPill(
            'Sellbird / OSM',
            serverOnline ? 'ready' : 'offline',
            gatewayStatus?.connectors.osm_live.detail,
          )}
          {connectorPill(
            'Apollo API',
            !serverOnline ? 'offline' : gatewayStatus?.connectors.apollo_api.status || 'key_required',
            gatewayStatus?.connectors.apollo_api.detail,
          )}
          {connectorPill(
            'Outscraper',
            !serverOnline ? 'offline' : gatewayStatus?.connectors.gmaps_bulk.status || 'key_required',
            gatewayStatus?.connectors.gmaps_bulk.detail,
          )}
          {connectorPill(
            'GMB Webhook',
            sseConnected ? 'ready' : 'offline',
            'Real-time Chrome Extension SSE listener',
          )}
        </div>
        <button
          type="button"
          onClick={checkGateway}
          disabled={gatewayChecking}
          className={`${secondaryBtnCls} py-1.5 text-[11px]`}
        >
          <RefreshCw className={`h-3 w-3 ${gatewayChecking ? 'animate-spin' : ''}`} />
          Check Status
        </button>
      </div>

      {/* Offline Banner (Honest status — never fakes data) */}
      {!gatewayChecking && !serverOnline && (
        <div className="flex flex-col gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
            <div>
              <strong>Real-Time Lead Gateway is offline.</strong> Start it in a terminal with{' '}
              <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono text-[11px] font-bold dark:bg-amber-900/50">
                npm run dev:server
              </code>{' '}
              to enable live SSE streaming, DNS MX verification &amp; Chrome Extension webhooks. Multi-format Excel/CSV/JSON Import &amp; Export work offline immediately.
            </div>
          </div>
        </div>
      )}

      {/* Header KPI Strip */}
      <div className="grid grid-cols-2 gap-3.5 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
          <p className="font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">Scoped Leads</p>
          <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            {visibleLeads.length}
          </p>
        </div>
        <div className="rounded-2xl border border-orange-200/70 bg-white p-4 shadow-xs dark:border-orange-900/40 dark:bg-[#111114]">
          <p className="font-mono text-[10px] font-bold tracking-wider text-orange-600 uppercase">Hot Leads (≥70)</p>
          <p className="tabular-nums mt-1 flex items-center gap-1.5 font-display text-2xl font-extrabold text-orange-600">
            <Flame className="h-5 w-5" />
            {hotCount}
          </p>
        </div>
        <div className="rounded-2xl border border-emerald-200/70 bg-white p-4 shadow-xs dark:border-emerald-900/40 dark:bg-[#111114]">
          <p className="font-mono text-[10px] font-bold tracking-wider text-emerald-600 uppercase">Missing Website</p>
          <p className="tabular-nums mt-1 font-display text-2xl font-extrabold text-emerald-600">
            {missingSiteCount}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-[#0D1117] p-4 text-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <p className="font-mono text-[10px] font-bold tracking-wider text-teal-300 uppercase">LLM API Spend</p>
          <p className="tabular-nums mt-1 font-display text-2xl font-extrabold">₹0 / mo</p>
          <p className="text-[10px] text-zinc-400">Live deterministic SSE engine</p>
        </div>
      </div>

      {/* Live Stream Progress Bar (visible whenever running, done, or error) */}
      {(streamState.running || streamState.message || streamState.error) && (
        <div
          className={`rounded-2xl border p-4 shadow-xs ${
            streamState.error
              ? 'border-rose-200 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/30'
              : 'border-teal-200 bg-teal-50/60 dark:border-teal-900/60 dark:bg-teal-950/25'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                {streamState.running && <Radio className="h-4 w-4 animate-pulse text-[#00A39B]" />}
                <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                  {streamState.error
                    ? `Stream Error (${streamState.error.code})`
                    : streamState.running
                      ? `Streaming Live (${streamState.source})`
                      : 'Live Stream Summary'}
                </p>
                <span className="rounded bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-slate-700 dark:bg-zinc-900 dark:text-zinc-200">
                  {streamState.streamedCount} streamed
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600 dark:text-zinc-300">
                {streamState.error ? streamState.error.message : streamState.message}
              </p>
              {streamState.error?.hint && (
                <p className="mt-0.5 font-mono text-[10.5px] text-rose-700 dark:text-rose-300">
                  Hint: {streamState.error.hint}
                </p>
              )}
            </div>
            {streamState.running ? (
              <button type="button" onClick={stopLiveStream} className={`${secondaryBtnCls} text-rose-600`}>
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop Stream
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setStreamState((p) => ({ ...p, message: '', error: null }))}
                className="text-[11px] font-bold text-slate-500 hover:underline"
              >
                Dismiss
              </button>
            )}
          </div>
          {!streamState.error && (
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-white/80 dark:bg-zinc-800">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  streamState.running ? 'bg-[#00A39B]' : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.max(4, streamState.pct)}%` }}
              />
            </div>
          )}
        </div>
      )}

      {/* Sub-Tabs & Global Action Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs xl:flex-row xl:items-center dark:border-zinc-800 dark:bg-[#111114]">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#F6F7F4] p-1 dark:bg-zinc-900">
          {(
            [
              ['leads', `All Leads (${visibleLeads.length})`],
              ['live', 'Sellbird / OSM Live'],
              ['apollo', 'Apollo B2B API'],
              ['jobs', `Outscraper (${db.scrapingJobs.length})`],
              ['gmb', 'GMB Webhook'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                tab === id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setImportError('');
              setMxSummary('');
              setImportOpen(true);
            }}
            className={secondaryBtnCls}
          >
            <Upload className="h-3.5 w-3.5 text-[#00A39B]" />
            Import (.xlsx / .csv / .json)
          </button>
          <button type="button" onClick={() => setQuickModalOpen(true)} className={primaryBtnCls}>
            <Plus className="h-3.5 w-3.5" />
            Capture Lead
          </button>
        </div>
      </div>

      {/* TAB 1: All Leads Table + Multi-Format Export Bar */}
      {tab === 'leads' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[210px] flex-1 max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search company, contact, tag..."
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs focus:border-[#00A39B] focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-white"
                />
              </div>
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200"
              >
                <option value="all">All Sources</option>
                {Object.entries(LEAD_SOURCE_META).map(([id, meta]) => (
                  <option key={id} value={id}>{meta.label}</option>
                ))}
              </select>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200">
                <input
                  type="checkbox"
                  checked={missingOnly}
                  onChange={(e) => setMissingOnly(e.target.checked)}
                  className="h-3.5 w-3.5 rounded accent-[#00A39B]"
                />
                No Website
              </label>
              <select
                value={minScore}
                onChange={(e) => setMinScore(Number(e.target.value))}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200"
              >
                <option value={0}>Any Score</option>
                <option value={50}>Score ≥ 50</option>
                <option value={70}>Hot Only (≥ 70)</option>
              </select>
            </div>

            {/* Export Action Bar */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  exportLeadsToXlsx(exportTargets, db.deals);
                  pushToast({ type: 'success', title: `Exported ${exportTargets.length} lead(s) to Excel (.xlsx)` });
                }}
                disabled={exportTargets.length === 0}
                className={`${secondaryBtnCls} py-1.5 text-[11px]`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
                {selectedIds.size > 0 ? `Excel (${selectedIds.size})` : `Export .xlsx (${exportTargets.length})`}
              </button>
              <button
                type="button"
                onClick={() => {
                  exportLeadsToCsv(exportTargets, db.deals);
                  pushToast({ type: 'success', title: `Exported ${exportTargets.length} lead(s) to CSV` });
                }}
                disabled={exportTargets.length === 0}
                className={`${secondaryBtnCls} py-1.5 text-[11px]`}
              >
                <Download className="h-3.5 w-3.5 text-sky-600" />
                CSV
              </button>
              <button
                type="button"
                onClick={() => {
                  exportLeadsToJson(exportTargets, db.deals);
                  pushToast({ type: 'success', title: `Exported ${exportTargets.length} lead(s) to JSON` });
                }}
                disabled={exportTargets.length === 0}
                className={`${secondaryBtnCls} py-1.5 text-[11px]`}
              >
                <FileJson className="h-3.5 w-3.5 text-fuchsia-600" />
                JSON
              </button>
            </div>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-[#FAFAF8] text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:border-zinc-800 dark:bg-zinc-900/60">
                    <th className="w-10 px-4 py-3.5">
                      <input
                        type="checkbox"
                        checked={allSelected}
                        onChange={toggleSelectAll}
                        className="h-3.5 w-3.5 rounded accent-[#00A39B]"
                        aria-label="Select all visible leads"
                      />
                    </th>
                    <th className="px-4 py-3.5">Business / Contact</th>
                    <th className="px-4 py-3.5">Source</th>
                    <th className="px-4 py-3.5">GMB / Stack</th>
                    <th className="px-4 py-3.5">Hygiene</th>
                    <th className="px-4 py-3.5 text-center">Score</th>
                    <th className="px-4 py-3.5">Owner</th>
                    <th className="px-5 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {visibleLeads.map((l) => {
                    const src = LEAD_SOURCE_META[l.source] || LEAD_SOURCE_META.manual;
                    const checked = selectedIds.has(l.id);
                    return (
                      <tr
                        key={l.id}
                        className={`${checked ? 'bg-teal-50/40 dark:bg-teal-950/20' : ''} hover:bg-[#F6F7F4] dark:hover:bg-zinc-900/50`}
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelectOne(l.id)}
                            className="h-3.5 w-3.5 rounded accent-[#00A39B]"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-slate-900 dark:text-white">{l.companyName}</p>
                            {l.missingWebsite && (
                              <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-extrabold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                                NO WEBSITE
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                            {l.contactName || '—'} · {l.jobTitle || l.industry} · {l.city}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold whitespace-nowrap ${src.badge}`}>
                            {src.label}
                          </span>
                          {l.sourceTag && l.sourceTag !== src.label && (
                            <p className="mt-0.5 max-w-[140px] truncate text-[9.5px] text-slate-400" title={l.sourceTag}>
                              {l.sourceTag}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {l.gmbRating ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-zinc-200">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {l.gmbRating} ({l.gmbReviewCount ?? 0})
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-500">
                              {l.techStack.join(', ') || l.industry}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col gap-0.5 text-[10.5px]">
                            <span
                              className={`inline-flex items-center gap-1 font-semibold ${
                                l.emailStatus === 'smtp_verified' || l.emailStatus === 'mx_valid'
                                  ? 'text-emerald-600 dark:text-emerald-400'
                                  : l.emailStatus === 'invalid'
                                    ? 'text-rose-600'
                                    : 'text-slate-500'
                              }`}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              {l.emailStatus}
                            </span>
                            <span className="max-w-[160px] truncate font-mono text-[10px] text-slate-400">
                              {l.email || l.phone || '—'}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-center" title={l.scoreReasons.join('\n')}>
                          <span
                            className={`tabular-nums inline-flex h-7 w-10 items-center justify-center rounded-lg text-xs font-extrabold ${
                              l.leadScore >= 75
                                ? 'bg-orange-100 text-orange-700 dark:bg-orange-950/70 dark:text-orange-300'
                                : l.leadScore >= 50
                                  ? 'bg-teal-100 text-teal-700 dark:bg-teal-950/70 dark:text-teal-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300'
                            }`}
                          >
                            {l.leadScore}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[11px] text-slate-600 dark:text-zinc-300">
                          {l.ownerName || 'Unassigned'}
                        </td>
                        <td className="px-5 py-3 text-right">
                          {l.dealId ? (
                            <button
                              type="button"
                              onClick={() => setActiveNav('pipeline')}
                              className="rounded-lg bg-slate-100 px-2.5 py-1 text-[10.5px] font-bold text-slate-700 hover:bg-slate-200 dark:bg-zinc-800 dark:text-zinc-200"
                            >
                              View Deal →
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                createDealFromLead(l.id);
                                setActiveNav('pipeline');
                              }}
                              className="rounded-lg bg-[#0D1117] px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-slate-800 dark:bg-[#00A39B] dark:text-[#041817]"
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
                      <td colSpan={8} className="px-6 py-10 text-center text-xs text-slate-400">
                        No leads match your current filters. Try running a live search or importing an Excel/CSV/JSON file.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Sellbird-Style / OpenStreetMap Real-Time Live Search (ZERO API Key Required) */}
      {tab === 'live' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            executeLiveStream({
              source: liveSource,
              keyword: liveKeyword,
              location: liveLocation,
              industry: liveIndustry,
              limit: liveLimit,
              missingWebsiteOnly: liveMissingOnly,
            });
            setTab('leads');
          }}
          className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111114]"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Radio className="h-5 w-5 text-[#00A39B]" />
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Sellbird-Style Live Discovery &amp; OpenStreetMap Stream (Free, Zero Paid LLM)
                </h3>
                <p className="text-xs text-slate-500">
                  Queries real-world business listings over HTTPS via OpenStreetMap Nominatim, optionally probes websites for contact emails, verifies DNS MX records, and streams results live via SSE.
                </p>
              </div>
            </div>
            {connectorPill('Zero API Key', serverOnline ? 'ready' : 'offline')}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <FieldLabel>Discovery Mode</FieldLabel>
              <select
                value={liveSource}
                onChange={(e) => setLiveSource(e.target.value as 'osm_live' | 'sellbird_live')}
                className={selectCls}
              >
                <option value="sellbird_live">Sellbird Live (+ Website Email Probe)</option>
                <option value="osm_live">OpenStreetMap Fast Stream</option>
              </select>
            </div>
            <div>
              <FieldLabel required>Keyword / Niche</FieldLabel>
              <input required value={liveKeyword} onChange={(e) => setLiveKeyword(e.target.value)} placeholder="Dental Clinic, Cafe, Software..." className={inputCls} />
            </div>
            <div>
              <FieldLabel required>City / Location</FieldLabel>
              <input required value={liveLocation} onChange={(e) => setLiveLocation(e.target.value)} placeholder="New Delhi, India" className={inputCls} />
            </div>
            <div>
              <FieldLabel>Industry Tag</FieldLabel>
              <input value={liveIndustry} onChange={(e) => setLiveIndustry(e.target.value)} placeholder="Healthcare, Retail..." className={inputCls} />
            </div>
            <div>
              <FieldLabel>Max Results</FieldLabel>
              <input type="number" min={5} max={50} value={liveLimit} onChange={(e) => setLiveLimit(Number(e.target.value) || 15)} className={inputCls} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-200">
              <input
                type="checkbox"
                checked={liveMissingOnly}
                onChange={(e) => setLiveMissingOnly(e.target.checked)}
                className="h-4 w-4 rounded accent-[#00A39B]"
              />
              Keep Missing Website prospects only
            </label>
            <button type="submit" disabled={streamState.running} className={primaryBtnCls}>
              <Radio className="h-3.5 w-3.5" />
              {streamState.running ? 'Streaming...' : 'Start Real-Time Stream'}
            </button>
          </div>
        </form>
      )}

      {/* TAB 3: Apollo.io Real-Time B2B Search API */}
      {tab === 'apollo' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            executeLiveStream({
              source: 'apollo_api',
              keyword: apolloQuery,
              location: apolloCity,
              industry: apolloIndustry,
              limit: apolloLimit,
              missingWebsiteOnly: false,
            });
            setTab('leads');
          }}
          className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111114]"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Globe className="h-5 w-5 text-indigo-600" />
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Apollo.io Live B2B Search &amp; Contact Enrichment
                </h3>
                <p className="text-xs text-slate-500">
                  Calls <code className="font-mono text-[11px]">POST api.apollo.io/api/v1/mixed_people/search</code> via your local gateway and streams MX-verified contacts straight into the table.
                </p>
              </div>
            </div>
            {connectorPill(
              'APOLLO_API_KEY',
              !serverOnline ? 'offline' : gatewayStatus?.connectors.apollo_api.status || 'key_required',
            )}
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
            <div>
              <FieldLabel required>Job Titles / Keywords</FieldLabel>
              <input required value={apolloQuery} onChange={(e) => setApolloQuery(e.target.value)} className={inputCls} />
            </div>
            <div>
              <FieldLabel required>Location</FieldLabel>
              <input required value={apolloCity} onChange={(e) => setApolloCity(e.target.value)} className={inputCls} />
            </div>
            <div>
              <FieldLabel>Industry</FieldLabel>
              <input value={apolloIndustry} onChange={(e) => setApolloIndustry(e.target.value)} className={inputCls} />
            </div>
            <div>
              <FieldLabel>Limit</FieldLabel>
              <input type="number" min={5} max={50} value={apolloLimit} onChange={(e) => setApolloLimit(Number(e.target.value) || 20)} className={inputCls} />
            </div>
          </div>
          <button type="submit" disabled={streamState.running} className={primaryBtnCls}>
            <Sparkles className="h-3.5 w-3.5" />
            Query Apollo Live Stream
          </button>
        </form>
      )}

      {/* TAB 4: Outscraper Real-Time Maps Extraction */}
      {tab === 'jobs' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              executeLiveStream({
                source: 'gmaps_bulk',
                keyword: jobKeyword,
                location: jobLocation,
                industry: jobIndustry,
                limit: jobTarget,
                missingWebsiteOnly: jobMissingOnly,
              });
              setTab('leads');
            }}
            className="space-y-3.5 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs xl:col-span-5 dark:border-zinc-800 dark:bg-[#111114]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="h-4.5 w-4.5 text-sky-600" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Outscraper Live Google Maps
                </h3>
              </div>
              {connectorPill(
                'KEY',
                !serverOnline ? 'offline' : gatewayStatus?.connectors.gmaps_bulk.status || 'key_required',
              )}
            </div>
            <div>
              <FieldLabel required>Keyword</FieldLabel>
              <input required value={jobKeyword} onChange={(e) => setJobKeyword(e.target.value)} className={inputCls} />
            </div>
            <div>
              <FieldLabel required>Geo Location / City</FieldLabel>
              <input required value={jobLocation} onChange={(e) => setJobLocation(e.target.value)} className={inputCls} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel>Category / Industry</FieldLabel>
                <input value={jobIndustry} onChange={(e) => setJobIndustry(e.target.value)} className={inputCls} />
              </div>
              <div>
                <FieldLabel>Target Count</FieldLabel>
                <input type="number" min={5} max={100} value={jobTarget} onChange={(e) => setJobTarget(Number(e.target.value) || 25)} className={inputCls} />
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-200">
              <input type="checkbox" checked={jobMissingOnly} onChange={(e) => setJobMissingOnly(e.target.checked)} className="h-4 w-4 rounded accent-[#00A39B]" />
              Keep Missing Website profiles only
            </label>
            <button type="submit" disabled={streamState.running} className={`${primaryBtnCls} w-full`}>
              <RefreshCw className="h-3.5 w-3.5" />
              Run Live Outscraper Stream
            </button>
          </form>

          <div className="space-y-3 xl:col-span-7">
            {db.scrapingJobs.map((j) => (
              <div
                key={j.id}
                className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-[#111114]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white">{j.label}</p>
                    <p className="text-[11px] text-slate-500">
                      {j.location} · By {j.createdByName}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      j.status === 'completed'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : j.status === 'failed'
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                          : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                    }`}
                  >
                    {j.status}
                  </span>
                </div>
                <div className="mt-2.5 flex flex-wrap gap-4 font-mono text-[10.5px] text-slate-500">
                  <span>Processed: <strong className="text-slate-900 dark:text-white">{j.totalScraped}</strong></span>
                  <span>Deduped: <strong className="text-amber-600">{j.totalDeduped}</strong></span>
                  <span>Verified: <strong className="text-emerald-600">{j.totalVerified}</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5: Zantatech-Style GMB Chrome Extension Real-Time Webhook */}
      {tab === 'gmb' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Puzzle className="h-5 w-5 text-emerald-600" />
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  GMB Lead Capture Webhook (Zantatech-Style)
                </h3>
              </div>
              {connectorPill('SSE', sseConnected ? 'ready' : 'offline')}
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
              Companion Manifest V3 extension at{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] dark:bg-zinc-800">
                chrome-extension/
              </code>{' '}
              POSTs captured Google Maps cards directly to{' '}
              <code className="font-mono text-[11px]">POST /api/webhooks/gmb-extension</code>.
              Every record is MX-verified and broadcast live over SSE straight into your Lead Finder table.
            </p>
            <div className="rounded-xl bg-[#F6F7F4] p-3.5 dark:bg-zinc-900">
              <p className="mb-1 flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-slate-500 uppercase">
                <KeyRound className="h-3.5 w-3.5" />
                X-Pathixo-Ext-Key
              </p>
              <div className="flex items-center justify-between gap-2">
                <code className="truncate font-mono text-xs font-bold text-slate-900 dark:text-white">
                  {db.extApiKey}
                </code>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(db.extApiKey);
                      pushToast({ type: 'success', title: 'Extension key copied!' });
                    }}
                    className={secondaryBtnCls}
                  >
                    <Copy className="h-3 w-3" />
                  </button>
                  <button type="button" onClick={rotateExtApiKey} className={secondaryBtnCls}>
                    Rotate
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200/80 bg-[#0D1117] p-6 text-slate-200 shadow-xs dark:border-zinc-800">
            <p className="mb-2 font-mono text-[10px] font-bold tracking-wider text-emerald-400 uppercase">
              Test Live Webhook Push (cURL)
            </p>
            <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed">
{`curl -X POST http://127.0.0.1:8787/api/webhooks/gmb-extension \\
  -H "Content-Type: application/json" \\
  -H "X-Pathixo-Ext-Key: ${db.extApiKey}" \\
  -d '{
    "leads": [{
      "companyName": "SmileCraft Dental Studio",
      "gmbCategory": "Dentist",
      "gmbRating": 4.9,
      "gmbReviewCount": 164,
      "phone": "+91 98112 34098",
      "website": "",
      "city": "New Delhi"
    }]
  }'`}
            </pre>
          </div>
        </div>
      )}

      {/* Multi-Format Lead Import Modal (.xlsx / .xls / .csv / .json) */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Local Reference Leads (.xlsx / .xls / .csv / .json)"
        subtitle="Auto-maps columns, validates emails & phones, deduplicates against CRM, scores deterministically & routes via RBAC."
        size="xl"
        footer={
          <>
            <button type="button" onClick={() => setImportOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button
              type="button"
              onClick={handleCommitImport}
              disabled={!importPreview || importPreview.readyCount === 0}
              className={primaryBtnCls}
            >
              <Upload className="h-3.5 w-3.5" />
              Import {importPreview?.readyCount ?? 0} Lead(s)
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Drag-and-Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setImportDragActive(true);
            }}
            onDragLeave={() => setImportDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setImportDragActive(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFileChosen(f);
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition ${
              importDragActive
                ? 'border-[#00A39B] bg-teal-50/60 dark:bg-teal-950/30'
                : 'border-slate-200 bg-slate-50/70 hover:border-[#00A39B] dark:border-zinc-700 dark:bg-zinc-900/40'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileChosen(f);
                e.target.value = '';
              }}
            />
            <Upload className="mx-auto h-6 w-6 text-[#00A39B]" />
            <p className="mt-2 text-xs font-bold text-slate-900 dark:text-white">
              {parsedFile
                ? `Loaded: ${parsedFile.fileName} (${parsedFile.rows.length} rows)`
                : 'Drop Excel (.xlsx / .xls), CSV, or JSON file here — or click to browse'}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Auto-tagged as &ldquo;Local Reference / Excel Import&rdquo; (or CSV/JSON).
            </p>
          </div>

          {importError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-300">
              {importError}
            </div>
          )}

          {/* Column Mapping & Preview */}
          {parsedFile && importPreview && (
            <>
              <div>
                <p className="mb-2 font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  Interactive Column Mapping ({parsedFile.headers.length} columns)
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {parsedFile.headers.map((col) => (
                    <div key={col} className="flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-900">
                      <span className="max-w-[120px] truncate font-mono text-[11px] font-bold text-slate-700 dark:text-zinc-200" title={col}>
                        {col}
                      </span>
                      <select
                        value={colMapping[col] || ''}
                        onChange={(e) =>
                          setColMapping((prev) => ({
                            ...prev,
                            [col]: e.target.value as ImportableLeadField | '',
                          }))
                        }
                        className="max-w-[160px] rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold dark:border-zinc-700 dark:bg-zinc-800 dark:text-white"
                      >
                        {IMPORT_FIELD_OPTIONS.map((opt) => (
                          <option key={opt.label} value={opt.value}>{opt.label}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>

              {/* Validation & Dedup Stats */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#F6F7F4] p-3 text-xs dark:bg-zinc-900">
                <div className="flex flex-wrap gap-3 font-semibold">
                  <span className="text-emerald-700 dark:text-emerald-300">Ready: {importPreview.readyCount}</span>
                  <span className="text-amber-700 dark:text-amber-300">Duplicates: {importPreview.duplicateCount}</span>
                  <span className="text-rose-700 dark:text-rose-300">Warnings/Invalid: {importPreview.invalidCount}</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex cursor-pointer items-center gap-1.5 font-semibold text-slate-700 dark:text-zinc-200">
                    <input
                      type="checkbox"
                      checked={skipDuplicates}
                      onChange={(e) => setSkipDuplicates(e.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-[#00A39B]"
                    />
                    Skip duplicates
                  </label>
                  <button
                    type="button"
                    onClick={handleCheckImportedMx}
                    disabled={mxChecking}
                    className={`${secondaryBtnCls} py-1 text-[11px]`}
                  >
                    <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                    {mxChecking ? 'Checking MX...' : 'Verify Emails (Live MX)'}
                  </button>
                </div>
              </div>

              {mxSummary && (
                <p className="font-mono text-[11px] text-slate-600 dark:text-zinc-300">{mxSummary}</p>
              )}

              {/* Preview Table (first 8 rows) */}
              <div className="max-h-60 overflow-auto rounded-xl border border-slate-200 dark:border-zinc-800">
                <table className="w-full text-left text-[11px]">
                  <thead className="sticky top-0 bg-slate-50 text-[10px] font-bold text-slate-500 uppercase dark:bg-zinc-900">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Company</th>
                      <th className="px-3 py-2">Email / Phone</th>
                      <th className="px-3 py-2">Status</th>
                      <th className="px-3 py-2 text-center">Score</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
                    {importPreview.preview.slice(0, 8).map((r) => (
                      <tr key={r.rowIndex} className={r.isDuplicate ? 'bg-amber-50/50 dark:bg-amber-950/20' : ''}>
                        <td className="px-3 py-2 font-mono text-slate-400">{r.rowIndex}</td>
                        <td className="px-3 py-2 font-bold text-slate-900 dark:text-white">
                          {r.companyName || <span className="text-rose-500">Missing</span>}
                          {r.missingWebsite && (
                            <span className="ml-1.5 rounded bg-amber-100 px-1 py-0.5 text-[8.5px] font-bold text-amber-800">NO SITE</span>
                          )}
                        </td>
                        <td className="px-3 py-2 font-mono text-[10.5px]">
                          <span className={!r.emailValid ? 'text-rose-600 font-bold' : ''}>{r.email || '—'}</span>
                          {r.phone && <span className="ml-2 text-slate-400">{r.phone}</span>}
                        </td>
                        <td className="px-3 py-2">
                          {r.isDuplicate ? (
                            <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[9.5px] font-bold text-amber-800">
                              {r.duplicateReason}
                            </span>
                          ) : r.errors.length > 0 ? (
                            <span className="rounded bg-rose-100 px-1.5 py-0.5 text-[9.5px] font-bold text-rose-700">
                              {r.errors.join(', ')}
                            </span>
                          ) : (
                            <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-bold text-emerald-700">
                              Ready
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-center font-extrabold">{r.predictedScore}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {importPreview.preview.length > 8 && (
                <p className="text-[10.5px] text-slate-400">
                  Showing first 8 of {importPreview.preview.length} rows in preview.
                </p>
              )}
            </>
          )}
        </div>
      </Modal>

      {/* Quick Lead Capture Modal */}
      <Modal
        open={quickModalOpen}
        onClose={() => setQuickModalOpen(false)}
        title="Capture Lead (Auto-Dedup & Score)"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setQuickModalOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" form="quick-lead-form" className={primaryBtnCls}>
              Save &amp; Score Lead
            </button>
          </>
        }
      >
        <form id="quick-lead-form" onSubmit={handleQuickCapture} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div><FieldLabel required>Company / Business</FieldLabel><input required value={quickForm.companyName} onChange={(e) => setQuickForm({ ...quickForm, companyName: e.target.value })} className={inputCls} /></div>
            <div><FieldLabel>Contact Name</FieldLabel><input value={quickForm.contactName} onChange={(e) => setQuickForm({ ...quickForm, contactName: e.target.value })} className={inputCls} /></div>
            <div><FieldLabel>Email</FieldLabel><input type="email" value={quickForm.email} onChange={(e) => setQuickForm({ ...quickForm, email: e.target.value })} className={inputCls} /></div>
            <div><FieldLabel>Phone</FieldLabel><input value={quickForm.phone} onChange={(e) => setQuickForm({ ...quickForm, phone: e.target.value })} className={inputCls} /></div>
            <div><FieldLabel hint="Leave blank to flag Missing Website">Website</FieldLabel><input value={quickForm.website} onChange={(e) => setQuickForm({ ...quickForm, website: e.target.value })} className={inputCls} /></div>
            <div><FieldLabel>Source</FieldLabel><select value={quickForm.source} onChange={(e) => setQuickForm({ ...quickForm, source: e.target.value as Lead['source'] })} className={selectCls}><option value="gmb_extension">GMB Extension</option><option value="apollo_api">Apollo B2B</option><option value="gmaps_bulk">Outscraper Maps</option><option value="manual">Manual</option></select></div>
            <div><FieldLabel>City</FieldLabel><input value={quickForm.city} onChange={(e) => setQuickForm({ ...quickForm, city: e.target.value })} className={inputCls} /></div>
            <div><FieldLabel>Industry</FieldLabel><input value={quickForm.industry} onChange={(e) => setQuickForm({ ...quickForm, industry: e.target.value })} className={inputCls} /></div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
