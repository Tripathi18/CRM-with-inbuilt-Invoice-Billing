import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Flame,
  Globe,
  KeyRound,
  MapPin,
  Plus,
  Puzzle,
  RefreshCw,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { canViewUserData } from '../../domain/auth';
import { LEAD_SOURCE_META, type Lead } from '../../domain/crm';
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
    launchScrapingJob,
    ingestLeadQuick,
    createDealFromLead,
    rotateExtApiKey,
    setActiveNav,
    pushToast,
  } = useApp();

  const [tab, setTab] = useState<'leads' | 'apollo' | 'jobs' | 'gmb'>('leads');
  const [search, setSearch] = useState('');
  const [missingOnly, setMissingOnly] = useState(false);
  const [minScore, setMinScore] = useState(0);
  const [quickModalOpen, setQuickModalOpen] = useState(false);

  // Scraper job form
  const [jobKeyword, setJobKeyword] = useState('Dental Clinics');
  const [jobLocation, setJobLocation] = useState('South Delhi, India');
  const [jobIndustry, setJobIndustry] = useState('Healthcare');
  const [jobMissingOnly, setJobMissingOnly] = useState(true);
  const [jobTarget, setJobTarget] = useState(50);

  // Apollo filter state
  const [apolloQuery, setApolloQuery] = useState('SaaS Founder CTO');
  const [apolloCity, setApolloCity] = useState('Bengaluru, India');
  const [apolloIndustry, setApolloIndustry] = useState('Fintech');

  // Manual / GMB Quick Capture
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

  const visibleLeads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.leads
      .filter((l) => canViewUserData(currentUser, l.ownerUserId, db.users))
      .filter((l) => {
        if (missingOnly && !l.missingWebsite) return false;
        if (l.leadScore < minScore) return false;
        if (!q) return true;
        return (
          l.companyName.toLowerCase().includes(q) ||
          l.contactName.toLowerCase().includes(q) ||
          l.city.toLowerCase().includes(q) ||
          l.industry.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.leadScore - a.leadScore);
  }, [currentUser, db.leads, db.users, minScore, missingOnly, search]);

  const handleLaunchBulk = (e: React.FormEvent) => {
    e.preventDefault();
    launchScrapingJob({
      source: 'gmaps_bulk',
      keyword: jobKeyword,
      location: jobLocation,
      industry: jobIndustry,
      missingWebsiteOnly: jobMissingOnly,
      targetCount: jobTarget,
    });
    setTab('jobs');
  };

  const handleApolloSearch = (e: React.FormEvent) => {
    e.preventDefault();
    launchScrapingJob({
      source: 'apollo_api',
      keyword: apolloQuery,
      location: apolloCity,
      industry: apolloIndustry,
      missingWebsiteOnly: false,
      targetCount: 25,
    });
    setTab('jobs');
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

  return (
    <div className="animate-fade-in space-y-5">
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
          <p className="text-[10px] text-zinc-400">100% deterministic pipeline</p>
        </div>
      </div>

      {/* Sub-Tabs & CTA */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3.5 shadow-xs lg:flex-row lg:items-center dark:border-zinc-800 dark:bg-[#111114]">
        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#F6F7F4] p-1 dark:bg-zinc-900">
          {(
            [
              ['leads', `All Leads (${visibleLeads.length})`],
              ['apollo', 'Apollo B2B Waterfall'],
              ['jobs', `Outscraper Jobs (${db.scrapingJobs.length})`],
              ['gmb', 'GMB Chrome Ext.'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                tab === id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                  : 'text-slate-500 hover:text-slate-900 dark:text-zinc-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <button type="button" onClick={() => setQuickModalOpen(true)} className={primaryBtnCls}>
          <Plus className="h-3.5 w-3.5" />
          Capture Lead
        </button>
      </div>

      {/* TAB 1: All Leads Table */}
      {tab === 'leads' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[220px] flex-1 max-w-sm">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search company, contact, city, industry..."
                className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs focus:border-[#00A39B] focus:outline-none dark:border-zinc-800 dark:bg-[#111114] dark:text-white"
              />
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-200">
              <input
                type="checkbox"
                checked={missingOnly}
                onChange={(e) => setMissingOnly(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-[#00A39B]"
              />
              Missing Website Only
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

          <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-100 bg-[#FAFAF8] text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:border-zinc-800 dark:bg-zinc-900/60">
                    <th className="px-5 py-3.5">Business / Contact</th>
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
                    const src = LEAD_SOURCE_META[l.source];
                    return (
                      <tr key={l.id} className="hover:bg-[#F6F7F4] dark:hover:bg-zinc-900/50">
                        <td className="px-5 py-3">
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
                        </td>
                        <td className="px-4 py-3">
                          {l.gmbRating ? (
                            <span className="inline-flex items-center gap-1 font-semibold text-slate-700 dark:text-zinc-200">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {l.gmbRating} ({l.gmbReviewCount})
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
                                  : 'text-slate-500'
                              }`}
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              {l.emailStatus}
                            </span>
                            <span className="truncate font-mono text-[10px] text-slate-400">{l.email || l.phone}</span>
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
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Apollo B2B Waterfall Search */}
      {tab === 'apollo' && (
        <form
          onSubmit={handleApolloSearch}
          className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111114]"
        >
          <div className="flex items-center gap-2.5">
            <Globe className="h-5 w-5 text-indigo-600" />
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Apollo.io-Style B2B Waterfall Enrichment
              </h3>
              <p className="text-xs text-slate-500">
                Runs structured filter queries → Cache → Apollo API → Hunter/Prospeo fallback → MX verification (zero LLM tokens).
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <FieldLabel required>Titles / Keywords</FieldLabel>
              <input value={apolloQuery} onChange={(e) => setApolloQuery(e.target.value)} className={inputCls} />
            </div>
            <div>
              <FieldLabel required>Location</FieldLabel>
              <input value={apolloCity} onChange={(e) => setApolloCity(e.target.value)} className={inputCls} />
            </div>
            <div>
              <FieldLabel>Industry</FieldLabel>
              <input value={apolloIndustry} onChange={(e) => setApolloIndustry(e.target.value)} className={inputCls} />
            </div>
          </div>
          <button type="submit" className={primaryBtnCls}>
            <Sparkles className="h-3.5 w-3.5" />
            Run Waterfall Enrichment Job
          </button>
        </form>
      )}

      {/* TAB 3: Outscraper Bulk Scraping Queue */}
      {tab === 'jobs' && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <form
            onSubmit={handleLaunchBulk}
            className="space-y-3.5 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-xs xl:col-span-5 dark:border-zinc-800 dark:bg-[#111114]"
          >
            <div className="flex items-center gap-2">
              <MapPin className="h-4.5 w-4.5 text-sky-600" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Launch Bulk Maps Job (Outscraper-Style)
              </h3>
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
                <input type="number" min={10} max={500} value={jobTarget} onChange={(e) => setJobTarget(Number(e.target.value) || 50)} className={inputCls} />
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700 dark:text-zinc-200">
              <input type="checkbox" checked={jobMissingOnly} onChange={(e) => setJobMissingOnly(e.target.checked)} className="h-4 w-4 rounded accent-[#00A39B]" />
              Flag &amp; prioritize Missing Website profiles
            </label>
            <button type="submit" className={`${primaryBtnCls} w-full`}>
              <RefreshCw className="h-3.5 w-3.5" />
              Queue Async Scraping Job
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
                      {j.location} · Launched by {j.createdByName}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      j.status === 'completed'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                    }`}
                  >
                    {j.status === 'running' ? '● Running...' : j.status}
                  </span>
                </div>
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      j.status === 'completed' ? 'bg-emerald-500' : 'animate-pulse bg-sky-500'
                    }`}
                    style={{ width: j.status === 'completed' ? '100%' : '55%' }}
                  />
                </div>
                <div className="mt-2.5 flex flex-wrap gap-4 font-mono text-[10.5px] text-slate-500">
                  <span>Scraped: <strong className="text-slate-900 dark:text-white">{j.totalScraped}</strong></span>
                  <span>Deduped: <strong className="text-amber-600">{j.totalDeduped}</strong></span>
                  <span>Verified: <strong className="text-emerald-600">{j.totalVerified}</strong></span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 4: GMB Companion Chrome Extension Setup */}
      {tab === 'gmb' && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
          <div className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <div className="flex items-center gap-2.5">
              <Puzzle className="h-5 w-5 text-emerald-600" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                GMB Lead Capture Extension (Manifest V3)
              </h3>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
              Scaffolded right inside your repo at{' '}
              <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] dark:bg-zinc-800">
                chrome-extension/
              </code>
              . Captures Business Name, Rating, Reviews, Phone, Website &amp; <strong>Missing Website</strong> flags directly from Google Maps and posts to{' '}
              <code className="font-mono text-[11px]">POST /api/v1/leads/gmb-ingest</code>.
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
              Sample Ingestion Payload
            </p>
            <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed">
{`POST https://api.pathixo.com/api/v1/leads/gmb-ingest
X-Pathixo-Ext-Key: ${db.extApiKey}

{
  "leads": [{
    "companyName": "Apex Dental Care",
    "gmbRating": 4.8,
    "gmbReviewCount": 142,
    "phone": "+91 98112 34098",
    "website": "",
    "missingWebsite": true,
    "source": "gmb_extension"
  }]
}`}
            </pre>
          </div>
        </div>
      )}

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
