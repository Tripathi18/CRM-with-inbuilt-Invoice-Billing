import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  FileSpreadsheet,
  KeyRound,
  MailCheck,
  Monitor,
  Radar,
  Settings,
  ShieldCheck,
  Smartphone,
  Target,
  Users,
} from 'lucide-react';
import { canAccessDocument, canViewUserData } from '../../domain/auth';
import {
  calculateDocumentTotals,
  formatCurrency,
  resolveEffectiveStatus,
} from '../../domain/calculations';
import { formatDateDisplay } from '../../domain/id';
import { calculateSubscriptionMetrics } from '../../domain/subscriptionEngine';
import { useApp } from '../../store/AppContext';
import { StatusBadge, StreamBadge } from '../ui/Primitives';
import {
  PerformanceBarChart,
  PipelineFunnel,
  QuotaRing,
  StatusDonut,
  TrendAreaChart,
} from './DashboardCharts';

export const DashboardView: React.FC = () => {
  const {
    db,
    currentUser,
    currentRole,
    subordinates,
    can,
    setActiveNav,
    createDocument,
    openDocumentEditor,
    approveDocument,
    updateTaskStatus,
  } = useApp();

  const [currency, setCurrency] = useState<'INR' | 'USD'>('INR');
  const isDark = db.preferences.theme === 'dark';
  const roleId = currentUser?.roleId || 'sales_intern';

  const scopedDocs = useMemo(
    () => db.documents.filter((d) => canAccessDocument(currentUser, d, db.users)),
    [db.documents, db.users, currentUser],
  );

  const subMetrics = useMemo(
    () => calculateSubscriptionMetrics(db.subscriptions),
    [db.subscriptions],
  );

  const data = useMemo(() => {
    const invoices = scopedDocs.filter(
      (d) => d.type === 'invoice' && d.currencyCode === currency && d.status !== 'cancelled',
    );
    const quotes = scopedDocs.filter((d) => d.type === 'quote');

    let totalBilled = 0;
    let totalCollected = 0;
    let totalOverdue = 0;
    let paidCount = 0;
    let partialCount = 0;
    let overdueCount = 0;

    for (const inv of invoices) {
      const t = calculateDocumentTotals(inv);
      const eff = resolveEffectiveStatus(inv);
      if (eff !== 'draft') {
        totalBilled += t.grandTotal;
        totalCollected += t.totalPaid;
        if (eff === 'paid') paidCount++;
        if (eff === 'partial') partialCount++;
        if (eff === 'overdue') {
          totalOverdue += t.balanceDue;
          overdueCount++;
        }
      }
    }

    // 6-month trend
    const now = new Date();
    const months: { key: string; label: string; primary: number; secondary: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
      months.push({
        key,
        label: dt.toLocaleDateString('en-US', { month: 'short' }),
        primary: 0,
        secondary: 0,
      });
    }
    const mMap = new Map(months.map((m) => [m.key, m]));
    for (const inv of invoices) {
      const k = inv.issueDate.slice(0, 7);
      const t = calculateDocumentTotals(inv);
      if (resolveEffectiveStatus(inv) !== 'draft' && mMap.has(k)) {
        mMap.get(k)!.primary += Math.round(t.grandTotal);
      }
      for (const p of inv.payments || []) {
        const pk = p.date.slice(0, 7);
        if (mMap.has(pk)) mMap.get(pk)!.secondary += Math.round(p.amount);
      }
    }

    // Quotation vs Invoice donut
    const statusDonut = [
      { name: 'Paid Inv', value: paidCount, color: '#10B981' },
      { name: 'Partial Inv', value: partialCount, color: '#F59E0B' },
      { name: 'Overdue Inv', value: overdueCount, color: '#F43F5E' },
      { name: 'Open Quotes', value: quotes.filter((q) => q.status === 'draft' || q.status === 'sent').length, color: '#6D28D9' },
      { name: 'Accepted Quotes', value: quotes.filter((q) => q.status === 'accepted').length, color: '#00A39B' },
    ];

    // Subordinate performance bars
    const subPerf = subordinates.map((u) => {
      const val = db.documents
        .filter(
          (d) =>
            d.type === 'invoice' &&
            d.status !== 'cancelled' &&
            d.currencyCode === 'INR' &&
            d.createdByUserId === u.id,
        )
        .reduce((s, d) => s + calculateDocumentTotals(d).grandTotal, 0);
      return {
        name: u.name.split(' ')[0],
        achieved: Math.round(val),
        target: u.monthlyQuotaInr || 200000,
      };
    });

    // Tasks & Deal Funnel strictly within visible scope (Admin ALWAYS sees 100% of org tasks)
    const visibleIds = new Set([currentUser?.id || '', ...subordinates.map((s) => s.id)]);
    const visibleTasks =
      roleId === 'admin'
        ? db.tasks
        : db.tasks.filter((t) => visibleIds.has(t.assigneeUserId));
    const myTasks = db.tasks.filter((t) => t.assigneeUserId === currentUser?.id);

    const visibleDeals =
      roleId === 'admin'
        ? db.deals
        : db.deals.filter((dl) => canViewUserData(currentUser, dl.ownerUserId, db.users));

    const dealStageSum = (stages: string[]) => {
      const list = visibleDeals.filter((dl) => stages.includes(dl.stage));
      return {
        count: list.length,
        value: list.reduce((s, dl) => s + dl.valueInr, 0),
      };
    };

    const funnelStages =
      visibleDeals.length > 0
        ? [
            { label: 'Qualified', ...dealStageSum(['new_lead', 'qualified', 'discovery']), color: '#64748B' },
            { label: 'Proposal', ...dealStageSum(['proposal']), color: '#6D28D9' },
            { label: 'Negotiation', ...dealStageSum(['negotiation']), color: '#2563EB' },
            { label: 'Won', ...dealStageSum(['won']), color: '#00A39B' },
          ]
        : [
            { label: 'Leads', count: visibleTasks.filter((t) => t.stage === 'lead').length, value: visibleTasks.filter((t) => t.stage === 'lead').reduce((s, t) => s + (t.dealValueInr || 0), 0), color: '#64748B' },
            { label: 'Proposal', count: visibleTasks.filter((t) => t.stage === 'proposal').length, value: visibleTasks.filter((t) => t.stage === 'proposal').reduce((s, t) => s + (t.dealValueInr || 0), 0), color: '#6D28D9' },
            { label: 'Negotiation', count: visibleTasks.filter((t) => t.stage === 'negotiation').length, value: visibleTasks.filter((t) => t.stage === 'negotiation').reduce((s, t) => s + (t.dealValueInr || 0), 0), color: '#2563EB' },
            { label: 'Closing', count: visibleTasks.filter((t) => t.stage === 'closing').length, value: visibleTasks.filter((t) => t.stage === 'closing').reduce((s, t) => s + (t.dealValueInr || 0), 0), color: '#00A39B' },
          ];

    // Scraper Quota & Lead Velocity (zero-paid-LLM deterministic pipeline)
    const MONTHLY_SCRAPER_QUOTA = 2000;
    const totalLeads = db.leads.length;
    const hotUnconverted = db.leads.filter((l) => l.leadScore >= 70 && l.status !== 'converted').length;
    const verifiedLeads = db.leads.filter((l) => l.emailStatus === 'mx_valid' || l.emailStatus === 'smtp_verified').length;
    const verifiedPct = totalLeads > 0 ? Math.round((verifiedLeads / totalLeads) * 100) : 0;
    const scrapedCount = db.scrapingJobs.reduce((s, j) => s + j.totalScraped, 0);
    const dedupedCount = db.scrapingJobs.reduce((s, j) => s + j.totalDeduped, 0);
    const scraperQuotaPct = Math.min(100, Math.round((scrapedCount / MONTHLY_SCRAPER_QUOTA) * 100));

    // Real Quote-to-Cash Conversion Funnel (scoped currency + org visibility)
    const scopedQuotes = quotes.filter((q) => q.currencyCode === currency);
    const issuedInvs = invoices.filter((i) => resolveEffectiveStatus(i) !== 'draft');
    const paidInvs = issuedInvs.filter((i) => resolveEffectiveStatus(i) === 'paid');
    const sumDocs = (arr: typeof scopedDocs) =>
      arr.reduce((s, d) => s + calculateDocumentTotals(d).grandTotal, 0);

    const conversionStages = [
      {
        label: 'Quotations',
        count: scopedQuotes.length,
        value: Math.round(sumDocs(scopedQuotes)),
        color: '#6D28D9',
      },
      {
        label: 'Issued Invoices',
        count: issuedInvs.length,
        value: Math.round(sumDocs(issuedInvs)),
        color: '#2563EB',
      },
      {
        label: 'Collected (Paid)',
        count: paidInvs.length,
        value: Math.round(sumDocs(paidInvs)),
        color: '#00A39B',
      },
    ];

    // Personal quota attainment
    const myBilled = db.documents
      .filter(
        (d) =>
          d.type === 'invoice' &&
          d.status !== 'cancelled' &&
          d.currencyCode === 'INR' &&
          d.createdByUserId === currentUser?.id,
      )
      .reduce((s, d) => s + calculateDocumentTotals(d).grandTotal, 0);
    const myQuotesValue = db.documents
      .filter((d) => d.type === 'quote' && d.currencyCode === 'INR' && d.createdByUserId === currentUser?.id)
      .reduce((s, d) => s + calculateDocumentTotals(d).grandTotal, 0);
    const myQuota = currentUser?.monthlyQuotaInr || 200000;
    const myAttainment = Math.round(((myBilled + myQuotesValue * 0.4) / myQuota) * 100);

    return {
      totalBilled,
      totalCollected,
      totalOverdue,
      overdueCount,
      collectionPct: totalBilled > 0 ? Math.round((totalCollected / totalBilled) * 100) : 0,
      months,
      statusDonut,
      subPerf,
      visibleTasks,
      visibleDeals,
      myTasks,
      funnelStages,
      conversionStages,
      leadMetrics: {
        totalLeads,
        hotUnconverted,
        verifiedPct,
        scrapedCount,
        dedupedCount,
        scraperQuotaPct,
        monthlyQuota: MONTHLY_SCRAPER_QUOTA,
        jobCount: db.scrapingJobs.length,
      },
      myBilled,
      myQuotesValue,
      myQuota,
      myAttainment,
      pendingApprovals: scopedDocs.filter((d) => d.approvalStatus === 'pending_approval'),
      recentDocs: [...scopedDocs]
        .sort((a, b) => b.issueDate.localeCompare(a.issueDate) || b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 6),
    };
  }, [currency, currentUser, db.deals, db.documents, db.leads, db.scrapingJobs, db.tasks, db.users, roleId, scopedDocs, subordinates]);

  const greetingHeader = (subtitle: string, accentBadge: string) => (
    <div className="flex flex-col justify-between gap-4 border-b border-slate-200/80 pb-5 sm:flex-row sm:items-end dark:border-zinc-800">
      <div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-900/6 px-2.5 py-0.5 font-mono text-[10px] font-bold tracking-wider text-slate-600 uppercase dark:bg-white/10 dark:text-zinc-300">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: currentRole.color === '#0F172A' ? '#00A39B' : currentRole.color }}
          />
          {accentBadge}
        </span>
        <h2 className="mt-2 font-display text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
          Welcome back, {currentUser?.name.split(' ')[0]}.
        </h2>
        <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">{subtitle}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {can('view_revenue_kpis') && (
          <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            {(['INR', 'USD'] as const).map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCurrency(c)}
                className={`rounded-lg px-3 py-1.5 font-mono text-[11px] font-bold transition ${
                  currency === c
                    ? 'bg-[#0D1117] text-white dark:bg-[#00A39B] dark:text-[#041817]'
                    : 'text-slate-500'
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        )}
        {can('create_quotes') && (
          <button
            type="button"
            onClick={() => createDocument('quote')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 shadow-xs transition hover:border-slate-300 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#00A39B]" />
            New Quote
          </button>
        )}
        {can('create_invoices') && (
          <button
            type="button"
            onClick={() => createDocument('invoice')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D1117] px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-slate-800 dark:bg-[#00A39B] dark:text-[#041817]"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            New Invoice
          </button>
        )}
      </div>
    </div>
  );

  const recentDocsCard = (
    <div className="overflow-hidden rounded-3xl border border-slate-200/85 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
      <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-zinc-800">
        <div>
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Scoped Quotes &amp; Invoices
          </h3>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Showing your records + {subordinates.length} subordinate tier(s)
          </p>
        </div>
        <button
          type="button"
          onClick={() => setActiveNav(can('view_invoices') ? 'invoices' : 'quotes')}
          className="text-xs font-bold text-[#00A39B] hover:underline"
        >
          View All →
        </button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-100 bg-[#FAFAF8] text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:border-zinc-800 dark:bg-zinc-900/50">
              <th className="px-6 py-3">Document</th>
              <th className="px-4 py-3">Stream</th>
              <th className="px-4 py-3">Client / Sender</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-6 py-3 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
            {data.recentDocs.map((doc) => {
              const t = calculateDocumentTotals(doc);
              const eff = resolveEffectiveStatus(doc);
              return (
                <tr
                  key={doc.id}
                  onClick={() => {
                    setActiveNav(doc.type === 'invoice' ? 'invoices' : 'quotes');
                    openDocumentEditor(doc.id);
                  }}
                  className="cursor-pointer transition hover:bg-[#F6F7F4] dark:hover:bg-zinc-900/60"
                >
                  <td className="px-6 py-3">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-[11.5px] font-bold text-slate-900 dark:text-white">
                        {doc.number}
                      </span>
                      {doc.emailDeliveryStatus === 'sent' && (
                        <MailCheck className="h-3.5 w-3.5 text-emerald-500" />
                      )}
                    </div>
                    <p className="text-[10px] text-slate-400">{formatDateDisplay(doc.issueDate)}</p>
                  </td>
                  <td className="px-4 py-3">
                    <StreamBadge stream={doc.revenueStream || 'services'} compact />
                  </td>
                  <td className="px-4 py-3">
                    <p className="max-w-[175px] truncate font-semibold text-slate-800 dark:text-zinc-100">
                      {doc.clientSnapshot.name || 'Unnamed'}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      {doc.senderSnapshot?.name || doc.createdByName || 'Pathixo'}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    {doc.approvalStatus === 'pending_approval' ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                        Needs Approval
                      </span>
                    ) : (
                      <StatusBadge status={eff} />
                    )}
                  </td>
                  <td className="tabular-nums px-6 py-3 text-right font-bold text-slate-900 dark:text-white">
                    {formatCurrency(t.grandTotal, doc.currencyCode)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  const approvalsCard = can('approve_discounts') && data.pendingApprovals.length > 0 && (
    <div className="rounded-3xl border border-amber-200/80 bg-amber-50/60 p-5 dark:border-amber-900/50 dark:bg-amber-950/25">
      <h3 className="text-xs font-extrabold tracking-wide text-amber-900 uppercase dark:text-amber-200">
        Pending Approvals ({data.pendingApprovals.length})
      </h3>
      <div className="mt-3 space-y-2">
        {data.pendingApprovals.map((d) => (
          <div
            key={d.id}
            className="flex items-center justify-between gap-2 rounded-xl bg-white p-3 shadow-xs dark:bg-zinc-900"
          >
            <div className="min-w-0">
              <p className="font-mono text-[11px] font-bold text-slate-900 dark:text-white">
                {d.number}
              </p>
              <p className="truncate text-[10.5px] text-slate-500">
                By {d.createdByName} · {d.clientSnapshot.name}
              </p>
            </div>
            <button
              type="button"
              onClick={() => approveDocument(d.id)}
              className="shrink-0 rounded-lg bg-amber-600 px-2.5 py-1 text-[10.5px] font-bold text-white hover:bg-amber-700"
            >
              Approve
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  const scraperQuotaCard = (
    <div className="rounded-3xl border border-slate-200/85 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-teal-50 text-[#00A39B] dark:bg-teal-950/60">
            <Radar className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Scraper Quota &amp; Lead Velocity
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Deterministic Zero-LLM ingestion ({data.leadMetrics.jobCount} jobs run)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setActiveNav('leads')}
          className="inline-flex items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-3 py-1.5 text-[11px] font-bold text-teal-800 transition hover:bg-teal-100 dark:border-teal-900/60 dark:bg-teal-950/40 dark:text-teal-300"
        >
          Lead Finder
          <ArrowUpRight className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-4">
        <div className="mb-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-600 dark:text-zinc-300">
            Monthly Extraction Credits
          </span>
          <span className="tabular-nums font-mono font-bold text-slate-900 dark:text-white">
            {data.leadMetrics.scrapedCount.toLocaleString('en-IN')} / {data.leadMetrics.monthlyQuota.toLocaleString('en-IN')} ({data.leadMetrics.scraperQuotaPct}%)
          </span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#00A39B] to-emerald-500 transition-all duration-500"
            style={{ width: `${data.leadMetrics.scraperQuotaPct}%` }}
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-xl bg-[#F6F7F4] p-2.5 dark:bg-zinc-900">
          <p className="font-mono text-[9.5px] font-bold text-slate-400 uppercase">Total Leads</p>
          <p className="tabular-nums mt-0.5 text-base font-extrabold text-slate-900 dark:text-white">
            {data.leadMetrics.totalLeads}
          </p>
        </div>
        <div className="rounded-xl bg-amber-50/80 p-2.5 dark:bg-amber-950/30">
          <p className="font-mono text-[9.5px] font-bold text-amber-700 uppercase dark:text-amber-300">Hot Leads (70+)</p>
          <p className="tabular-nums mt-0.5 text-base font-extrabold text-amber-800 dark:text-amber-200">
            {data.leadMetrics.hotUnconverted}
          </p>
        </div>
        <div className="rounded-xl bg-emerald-50/80 p-2.5 dark:bg-emerald-950/30">
          <p className="font-mono text-[9.5px] font-bold text-emerald-700 uppercase dark:text-emerald-300">Verified MX</p>
          <p className="tabular-nums mt-0.5 text-base font-extrabold text-emerald-800 dark:text-emerald-200">
            {data.leadMetrics.verifiedPct}%
          </p>
        </div>
        <div className="rounded-xl bg-indigo-50/80 p-2.5 dark:bg-indigo-950/30">
          <p className="font-mono text-[9.5px] font-bold text-indigo-700 uppercase dark:text-indigo-300">Deduped</p>
          <p className="tabular-nums mt-0.5 text-base font-extrabold text-indigo-800 dark:text-indigo-200">
            {data.leadMetrics.dedupedCount}
          </p>
        </div>
      </div>
    </div>
  );

  /* ===================== 1. ADMIN CONTROL CENTER ===================== */
  if (roleId === 'admin') {
    return (
      <div className="animate-fade-in space-y-6">
        {greetingHeader(
          'Global system control center — revenue, permission governance, user vault & SaaS subscriptions.',
          'Admin Control Center · Full Authority',
        )}

        {/* Executive KPI Bento */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <p className="font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">Global Billed ({currency})</p>
            <p className="tabular-nums mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {formatCurrency(data.totalBilled, currency)}
            </p>
            <p className="mt-1 text-[11px] font-semibold text-emerald-600">{data.collectionPct}% collected</p>
          </div>
          <div className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <p className="font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">SaaS MRR (INR)</p>
            <p className="tabular-nums mt-2 font-display text-2xl font-extrabold text-violet-600 dark:text-violet-400">
              {formatCurrency(subMetrics.mrrInr, 'INR')}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">VAKXO ({subMetrics.vakxoActive}) · KrocPDF ({subMetrics.krocpdfActive})</p>
          </div>
          <div className="rounded-2xl border border-slate-200/85 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <p className="font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">Overdue Risk</p>
            <p className="tabular-nums mt-2 font-display text-2xl font-extrabold text-rose-600 dark:text-rose-400">
              {formatCurrency(data.totalOverdue, currency)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">{data.overdueCount} invoices past due</p>
          </div>
          <div className="rounded-2xl border border-slate-200/85 bg-[#0D1117] p-5 text-white shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
            <p className="font-mono text-[10px] font-bold tracking-wider text-emerald-400 uppercase">Security &amp; Team</p>
            <p className="tabular-nums mt-2 font-display text-2xl font-extrabold">{db.users.length} Accounts</p>
            <button
              type="button"
              onClick={() => setActiveNav('team')}
              className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-amber-300 hover:underline"
            >
              <KeyRound className="h-3 w-3" />
              Open Matrix &amp; Vault →
            </button>
          </div>
        </div>

        {/* Admin Quick Action Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Permission Matrix', icon: <ShieldCheck className="h-4 w-4 text-[#00A39B]" />, nav: 'team' as const },
            { label: 'Subordinates Progress', icon: <Users className="h-4 w-4 text-violet-600" />, nav: 'subordinates' as const },
            { label: 'VAKXO & KrocPDF', icon: <Monitor className="h-4 w-4 text-orange-500" />, nav: 'products' as const },
            { label: 'System & Tax Settings', icon: <Settings className="h-4 w-4 text-slate-600 dark:text-zinc-300" />, nav: 'settings' as const },
          ].map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => setActiveNav(a.nav)}
              className="flex items-center justify-between rounded-2xl border border-slate-200/80 bg-white px-4 py-3 text-xs font-bold text-slate-800 shadow-xs transition hover:border-slate-300 dark:border-zinc-800 dark:bg-[#111114] dark:text-zinc-100"
            >
              <span className="flex items-center gap-2">{a.icon}{a.label}</span>
              <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
            </button>
          ))}
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="rounded-3xl border border-slate-200/85 bg-white p-6 shadow-xs xl:col-span-8 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Global Revenue &amp; Collection Trend ({currency})
            </h3>
            <p className="mb-3 text-xs text-slate-500">6-month organization-wide billing vs receipts</p>
            <TrendAreaChart
              data={data.months}
              primaryLabel="Billed"
              secondaryLabel="Collected"
              currency={currency}
              isDark={isDark}
            />
          </div>
          <div className="rounded-3xl border border-slate-200/85 bg-white p-6 shadow-xs xl:col-span-4 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Quote vs Invoice Breakdown
            </h3>
            <p className="mb-2 text-xs text-slate-500">Live document lifecycle mix</p>
            <StatusDonut
              data={data.statusDonut}
              isDark={isDark}
              centerValue={scopedDocs.length}
              centerLabel="Total Docs"
            />
          </div>
        </div>

        {/* Funnels Row — Full Org Visibility for Admin */}
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="rounded-3xl border border-slate-200/85 bg-white p-6 shadow-xs xl:col-span-6 dark:border-zinc-800 dark:bg-[#111114]">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Active Deal Pipeline Funnel
                </h3>
                <p className="text-xs text-slate-500">
                  All {data.visibleDeals.length} active CRM deals across the entire organization
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveNav('pipeline')}
                className="shrink-0 text-xs font-bold text-[#00A39B] hover:underline"
              >
                Pipeline →
              </button>
            </div>
            <PipelineFunnel stages={data.funnelStages} currency="INR" />
          </div>

          <div className="rounded-3xl border border-slate-200/85 bg-white p-6 shadow-xs xl:col-span-6 dark:border-zinc-800 dark:bg-[#111114]">
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Conversion Funnel ({currency})
                </h3>
                <p className="text-xs text-slate-500">
                  Global quote-to-invoice &amp; cash collection progression
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                {data.collectionPct}% Paid
              </span>
            </div>
            <PipelineFunnel stages={data.conversionStages} currency={currency} />
          </div>
        </div>

        {scraperQuotaCard}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-8">{recentDocsCard}</div>
          <div className="space-y-4 xl:col-span-4">
            {approvalsCard}
            <div className="rounded-3xl border border-slate-200/85 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
              <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">
                Team Revenue vs Quota
              </h3>
              <PerformanceBarChart data={data.subPerf} isDark={isDark} barColor="#00A39B" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ===================== 2. SUB ADMIN OPERATIONS HUB ===================== */
  if (roleId === 'sub_admin') {
    return (
      <div className="animate-fade-in space-y-6">
        {greetingHeader(
          'Operational administration — subordinate oversight, settlements, SaaS plans & operational permissions.',
          'Sub Admin · Operations & Finance',
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-teal-200/80 bg-gradient-to-br from-teal-50 to-white p-5 dark:border-teal-900/50 dark:from-teal-950/30 dark:to-[#111114]">
            <p className="font-mono text-[10px] font-bold text-teal-700 uppercase dark:text-teal-300">Operational Billed</p>
            <p className="tabular-nums mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {formatCurrency(data.totalBilled, currency)}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Collection rate: {data.collectionPct}%</p>
          </div>
          <div className="rounded-2xl border border-slate-200/85 bg-white p-5 dark:border-zinc-800 dark:bg-[#111114]">
            <p className="font-mono text-[10px] font-bold text-slate-400 uppercase">Subordinate Team</p>
            <p className="tabular-nums mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {subordinates.length} Members
            </p>
            <button
              type="button"
              onClick={() => setActiveNav('subordinates')}
              className="mt-1 text-[11px] font-bold text-[#00A39B] hover:underline"
            >
              View Progress →
            </button>
          </div>
          <div className="rounded-2xl border border-slate-200/85 bg-white p-5 dark:border-zinc-800 dark:bg-[#111114]">
            <p className="font-mono text-[10px] font-bold text-slate-400 uppercase">Permission Governance</p>
            <p className="mt-2 font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Operational Matrix
            </p>
            <button
              type="button"
              onClick={() => setActiveNav('team')}
              className="mt-1 text-[11px] font-bold text-[#00A39B] hover:underline"
            >
              Manage Junior Roles →
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="rounded-3xl border border-slate-200/85 bg-white p-6 shadow-xs xl:col-span-7 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Active Deal Pipeline Funnel
            </h3>
            <p className="mb-4 text-xs text-slate-500">Across subordinate sales tiers</p>
            <PipelineFunnel stages={data.funnelStages} />
          </div>
          <div className="rounded-3xl border border-slate-200/85 bg-white p-6 shadow-xs xl:col-span-5 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Document Status Mix
            </h3>
            <StatusDonut data={data.statusDonut} isDark={isDark} centerValue={scopedDocs.length} centerLabel="Docs" />
          </div>
        </div>

        {scraperQuotaCard}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-8">{recentDocsCard}</div>
          <div className="space-y-4 xl:col-span-4">{approvalsCard}</div>
        </div>
      </div>
    );
  }

  /* ===================== 3. VP SALES STRATEGIC DASHBOARD ===================== */
  if (roleId === 'vp_sales') {
    const teamQuota = subordinates.reduce((s, u) => s + (u.monthlyQuotaInr || 0), 0);
    const teamPct = teamQuota > 0 ? Math.round((data.totalBilled / teamQuota) * 100) : 0;
    return (
      <div className="animate-fade-in space-y-6">
        {greetingHeader(
          'Strategic multi-team revenue forecast, Sales Manager rollups & high-value discount approvals.',
          'VP Sales · Executive View',
        )}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="rounded-3xl border border-violet-200/70 bg-white p-6 shadow-xs xl:col-span-8 dark:border-violet-900/40 dark:bg-[#111114]">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Multi-Team Sales Forecast &amp; Trend
                </h3>
                <p className="text-xs text-slate-500">Rolling 6-month trajectory across Sales org</p>
              </div>
              <span className="rounded-full bg-violet-100 px-2.5 py-1 font-mono text-[10px] font-bold text-violet-700 dark:bg-violet-950 dark:text-violet-300">
                Max Discount: 30%
              </span>
            </div>
            <TrendAreaChart
              data={data.months}
              primaryLabel="Invoiced"
              secondaryLabel="Collected"
              primaryColor="#6D28D9"
              secondaryColor="#00A39B"
              currency={currency}
              isDark={isDark}
            />
          </div>

          <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/85 bg-white p-6 shadow-xs xl:col-span-4 dark:border-zinc-800 dark:bg-[#111114]">
            <QuotaRing
              percent={teamPct}
              label="Sales Org Quota Attainment"
              sublabel={`${formatCurrency(data.totalBilled, 'INR')} of ${formatCurrency(teamQuota, 'INR')}`}
              color="#6D28D9"
              size={136}
            />
            <div className="mt-4 flex w-full gap-2">
              <div className="flex-1 rounded-xl bg-violet-50 p-3 text-center dark:bg-violet-950/40">
                <p className="text-[10px] font-bold text-violet-700 uppercase dark:text-violet-300">VAKXO</p>
                <p className="tabular-nums text-sm font-extrabold text-slate-900 dark:text-white">
                  {formatCurrency(subMetrics.vakxoMrrInr, 'INR')}
                </p>
              </div>
              <div className="flex-1 rounded-xl bg-orange-50 p-3 text-center dark:bg-orange-950/40">
                <p className="text-[10px] font-bold text-orange-700 uppercase dark:text-orange-300">KrocPDF</p>
                <p className="tabular-nums text-sm font-extrabold text-slate-900 dark:text-white">
                  {formatCurrency(subMetrics.krocpdfMrrInr, 'INR')}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="rounded-3xl border border-slate-200/85 bg-white p-6 shadow-xs xl:col-span-7 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">
              Manager &amp; Subordinate Comparison
            </h3>
            <PerformanceBarChart data={data.subPerf} isDark={isDark} barColor="#6D28D9" />
          </div>
          <div className="rounded-3xl border border-slate-200/85 bg-white p-6 shadow-xs xl:col-span-5 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="mb-4 text-sm font-extrabold text-slate-900 dark:text-white">
              Conversion Funnel
            </h3>
            <PipelineFunnel stages={data.funnelStages} />
          </div>
        </div>

        {scraperQuotaCard}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-8">{recentDocsCard}</div>
          <div className="space-y-4 xl:col-span-4">{approvalsCard}</div>
        </div>
      </div>
    );
  }

  /* ===================== 4. SALES MANAGER TACTICAL DASHBOARD ===================== */
  if (roleId === 'sales_manager') {
    const teamTarget = subordinates.reduce((s, u) => s + (u.monthlyQuotaInr || 0), 0);
    return (
      <div className="animate-fade-in space-y-6">
        {greetingHeader(
          'Tactical team hub — active deal pipeline, rep-by-rep quota attainment & direct-report reviews.',
          'Sales Manager · Tactical Team View',
        )}

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="rounded-3xl border border-blue-200/70 bg-white p-6 shadow-xs xl:col-span-7 dark:border-blue-900/40 dark:bg-[#111114]">
            <h3 className="mb-4 text-sm font-extrabold text-slate-900 dark:text-white">
              Active Team Pipeline Funnel
            </h3>
            <PipelineFunnel stages={data.funnelStages} />
          </div>

          <div className="rounded-3xl border border-slate-200/85 bg-white p-6 shadow-xs xl:col-span-5 dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">
              Rep-by-Rep Quota Attainment
            </h3>
            <div className="flex flex-wrap items-center justify-around gap-4 py-2">
              {data.subPerf.slice(0, 3).map((rep) => (
                <QuotaRing
                  key={rep.name}
                  percent={rep.target > 0 ? (rep.achieved / rep.target) * 100 : 0}
                  label={rep.name}
                  sublabel={`${formatCurrency(rep.achieved, 'INR')}`}
                  color="#2563EB"
                  size={96}
                />
              ))}
            </div>
            <p className="mt-3 text-center text-[11px] text-slate-500">
              Combined junior team target: <strong>{formatCurrency(teamTarget, 'INR')}</strong>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          <div className="xl:col-span-8">{recentDocsCard}</div>
          <div className="space-y-4 xl:col-span-4">
            {approvalsCard}
            <div className="rounded-3xl border border-slate-200/85 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
              <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">
                Quote vs Invoice Status
              </h3>
              <StatusDonut data={data.statusDonut} isDark={isDark} centerValue={scopedDocs.length} centerLabel="Team Docs" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ===================== 5. FOCUSED EXECUTION VIEW (Sr. Sales / Sales Exec / Jr. Sales) ===================== */
  return (
    <div className="animate-fade-in space-y-6">
      {greetingHeader(
        `Personal execution workspace — assigned tasks, ${subordinates.length > 0 ? 'junior reps below you, ' : ''}quotations & target attainment.`,
        `${currentRole.shortTitle} · Focused Execution`,
      )}

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {/* Personal Quota Ring Card */}
        <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/85 bg-white p-6 shadow-xs xl:col-span-4 dark:border-zinc-800 dark:bg-[#111114]">
          <QuotaRing
            percent={data.myAttainment}
            label="My Monthly Target"
            sublabel={`Quota: ${formatCurrency(data.myQuota, 'INR')}`}
            color={currentRole.color}
            size={134}
          />
          <div className="mt-4 grid w-full grid-cols-2 gap-2.5 text-center">
            <div className="rounded-xl bg-[#F6F7F4] p-2.5 dark:bg-zinc-900">
              <p className="text-[10px] font-bold text-slate-400 uppercase">My Quotes</p>
              <p className="tabular-nums text-sm font-extrabold text-slate-900 dark:text-white">
                {formatCurrency(data.myQuotesValue, 'INR')}
              </p>
            </div>
            <div className="rounded-xl bg-[#F6F7F4] p-2.5 dark:bg-zinc-900">
              <p className="text-[10px] font-bold text-slate-400 uppercase">Max Discount</p>
              <p className="tabular-nums text-sm font-extrabold text-[#00A39B]">
                {currentRole.maxDiscountPercent}%
              </p>
            </div>
          </div>
        </div>

        {/* Assigned Tasks Checklist */}
        <div className="rounded-3xl border border-slate-200/85 bg-white p-6 shadow-xs xl:col-span-8 dark:border-zinc-800 dark:bg-[#111114]">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4.5 w-4.5 text-[#00A39B]" />
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                My Assigned Tasks ({data.myTasks.length})
              </h3>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
              <Target className="h-3 w-3" />
              {data.myTasks.filter((t) => t.status === 'done').length} Completed
            </span>
          </div>

          {data.myTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-400 dark:border-zinc-800">
              No tasks assigned yet — focus on drafting quotations for your prospects!
            </div>
          ) : (
            <div className="space-y-2.5">
              {data.myTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-[#FAFAF8] p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60"
                >
                  <div className="min-w-0">
                    <p
                      className={`text-xs font-bold ${
                        t.status === 'done'
                          ? 'text-slate-400 line-through'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {t.title}
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Due {formatDateDisplay(t.dueDate)} · Assigned by {t.assignedByName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateTaskStatus(t.id, t.status === 'done' ? 'todo' : 'done')}
                    className={`shrink-0 rounded-lg px-3 py-1 text-[10.5px] font-bold transition ${
                      t.status === 'done'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                        : 'bg-[#0D1117] text-white hover:bg-slate-800 dark:bg-[#00A39B] dark:text-[#041817]'
                    }`}
                  >
                    {t.status === 'done' ? 'Done ✓' : 'Complete'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Products Quick Glance + Scoped Docs */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">{recentDocsCard}</div>
        <div className="space-y-4 xl:col-span-4">
          <div className="rounded-3xl border border-slate-200/85 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
            <h3 className="mb-3 text-sm font-extrabold text-slate-900 dark:text-white">
              My Document Status
            </h3>
            <StatusDonut
              data={data.statusDonut}
              isDark={isDark}
              centerValue={scopedDocs.length}
              centerLabel="My Docs"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setActiveNav('products')}
              className="flex flex-col items-start rounded-2xl border border-violet-200 bg-violet-50/70 p-4 text-left dark:border-violet-900/50 dark:bg-violet-950/30"
            >
              <Monitor className="h-4 w-4 text-violet-600" />
              <p className="mt-2 text-xs font-extrabold text-slate-900 dark:text-white">VAKXO</p>
              <p className="text-[10px] text-slate-500">Desktop Plans</p>
            </button>
            <button
              type="button"
              onClick={() => setActiveNav('products')}
              className="flex flex-col items-start rounded-2xl border border-orange-200 bg-orange-50/70 p-4 text-left dark:border-orange-900/50 dark:bg-orange-950/30"
            >
              <Smartphone className="h-4 w-4 text-orange-500" />
              <p className="mt-2 text-xs font-extrabold text-slate-900 dark:text-white">KrocPDF</p>
              <p className="text-[10px] text-slate-500">Mobile Plans</p>
            </button>
          </div>
          {roleId === 'sales_intern' && (
            <div className="flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-[11px] text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <span>Draft quotes you create are automatically routed to your manager for approval.</span>
            </div>
          )}
          {subordinates.length > 0 && (
            <button
              type="button"
              onClick={() => setActiveNav('subordinates')}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs font-bold text-slate-800 hover:bg-slate-50 dark:border-zinc-800 dark:bg-[#111114] dark:text-white"
            >
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-[#00A39B]" />
                View {subordinates.length} Subordinate(s)
              </span>
              <ArrowUpRight className="h-4 w-4 text-slate-400" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
