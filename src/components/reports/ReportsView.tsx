import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  calculateDocumentTotals,
  formatCurrency,
  resolveEffectiveStatus,
} from '../../domain/calculations';
import { downloadTextFile, toCsv } from '../../domain/validation';
import { useApp } from '../../store/AppContext';
import { secondaryBtnCls } from '../ui/Primitives';

export const ReportsView: React.FC = () => {
  const { db, pushToast } = useApp();
  const [currency, setCurrency] = useState('INR');
  const [period, setPeriod] = useState<'all' | '30d' | '90d' | 'fy'>('all');

  const currencies = useMemo(() => {
    const s = new Set<string>(['INR']);
    db.documents.forEach((d) => s.add(d.currencyCode));
    return Array.from(s);
  }, [db.documents]);

  const report = useMemo(() => {
    const now = new Date();
    const minDate = (() => {
      if (period === '30d') return new Date(now.getTime() - 30 * 86400000).toISOString().slice(0, 10);
      if (period === '90d') return new Date(now.getTime() - 90 * 86400000).toISOString().slice(0, 10);
      if (period === 'fy') {
        const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
        return `${y}-04-01`;
      }
      return '';
    })();

    const docs = db.documents.filter((d) => {
      if (d.type !== 'invoice') return false;
      if (d.currencyCode !== currency) return false;
      const eff = resolveEffectiveStatus(d);
      if (eff === 'cancelled' || eff === 'draft') return false;
      if (minDate && d.issueDate < minDate) return false;
      return true;
    });

    let taxableTotal = 0;
    let cgstTotal = 0;
    let sgstTotal = 0;
    let igstTotal = 0;
    let grandTotal = 0;
    let collectedTotal = 0;
    let outstandingTotal = 0;

    const byMonth = new Map<string, { month: string; billed: number; collected: number }>();
    const byClient = new Map<string, { name: string; count: number; total: number; tax: number; balance: number }>();

    for (const d of docs) {
      const t = calculateDocumentTotals(d);
      taxableTotal += t.taxableTotal;
      cgstTotal += t.totalCgst;
      sgstTotal += t.totalSgst;
      igstTotal += t.totalIgst;
      grandTotal += t.grandTotal;
      collectedTotal += t.totalPaid;
      outstandingTotal += t.balanceDue;

      const mKey = d.issueDate.slice(0, 7);
      const dt = new Date(`${mKey}-01T00:00:00`);
      const mLabel = dt.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      const mEntry = byMonth.get(mKey) ?? { month: mLabel, billed: 0, collected: 0 };
      mEntry.billed += Math.round(t.grandTotal);
      mEntry.collected += Math.round(t.totalPaid);
      byMonth.set(mKey, mEntry);

      const cName = d.clientSnapshot.name || 'Unnamed Client';
      const cEntry = byClient.get(cName) ?? { name: cName, count: 0, total: 0, tax: 0, balance: 0 };
      cEntry.count += 1;
      cEntry.total += t.grandTotal;
      cEntry.tax += t.totalTax;
      cEntry.balance += t.balanceDue;
      byClient.set(cName, cEntry);
    }

    const monthlySeries = Array.from(byMonth.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([, v]) => v);

    const clientLeaderboard = Array.from(byClient.values()).sort((a, b) => b.total - a.total);

    return {
      docs,
      taxableTotal,
      cgstTotal,
      sgstTotal,
      igstTotal,
      totalTax: cgstTotal + sgstTotal + igstTotal,
      grandTotal,
      collectedTotal,
      outstandingTotal,
      monthlySeries,
      clientLeaderboard,
    };
  }, [db.documents, currency, period]);

  const handleExportGstCsv = () => {
    const headers = [
      'Invoice Number',
      'Issue Date',
      'Client Name',
      'Client GSTIN',
      'Place of Supply',
      'Supply Type',
      'Taxable Value',
      'CGST',
      'SGST',
      'IGST',
      'Total GST',
      'Invoice Total',
      'Paid',
      'Balance',
    ];
    const rows = report.docs.map((d) => {
      const t = calculateDocumentTotals(d);
      return [
        d.number,
        d.issueDate,
        d.clientSnapshot.name,
        d.clientSnapshot.gstin,
        `${d.placeOfSupplyStateName} (${d.placeOfSupplyStateCode})`,
        d.gstSupplyType,
        t.taxableTotal,
        t.totalCgst,
        t.totalSgst,
        t.totalIgst,
        t.totalTax,
        t.grandTotal,
        t.totalPaid,
        t.balanceDue,
      ];
    });
    downloadTextFile(
      `pathixo_gst_report_${currency}_${period}.csv`,
      toCsv(headers, rows),
      'text/csv;charset=utf-8',
    );
    pushToast({ type: 'success', title: 'GST summary CSV exported for your CA/accountant' });
  };

  const isDark = db.preferences.theme === 'dark';

  return (
    <div className="animate-fade-in space-y-6">
      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#0E1522]">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              ['all', 'All Time'],
              ['fy', 'Current FY'],
              ['90d', 'Last 90 Days'],
              ['30d', 'Last 30 Days'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setPeriod(id)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                period === id
                  ? 'border-[#083254] bg-[#083254] text-white dark:border-[#00b6be] dark:bg-[#00b6be] dark:text-[#041827]'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300'
              }`}
            >
              {label}
            </button>
          ))}
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="ml-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {currencies.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <button type="button" onClick={handleExportGstCsv} className={secondaryBtnCls}>
          <Download className="h-3.5 w-3.5" />
          Export GST Report (CSV)
        </button>
      </div>

      {/* GST & Revenue KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0E1522]">
          <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Taxable Turnover</p>
          <p className="tabular-nums mt-2 text-2xl font-bold text-slate-900 dark:text-white">
            {formatCurrency(report.taxableTotal, currency)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">{report.docs.length} issued invoices</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0E1522]">
          <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Total Output GST</p>
          <p className="tabular-nums mt-2 text-2xl font-bold text-[#008b94] dark:text-[#00d4dd]">
            {formatCurrency(report.totalTax, currency)}
          </p>
          <p className="mt-1 text-[10.5px] text-slate-500 dark:text-slate-400">
            CGST {formatCurrency(report.cgstTotal, currency)} · SGST {formatCurrency(report.sgstTotal, currency)} · IGST {formatCurrency(report.igstTotal, currency)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0E1522]">
          <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Gross Collected</p>
          <p className="tabular-nums mt-2 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {formatCurrency(report.collectedTotal, currency)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Realized receipts</p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0E1522]">
          <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">Pending Receivables</p>
          <p className="tabular-nums mt-2 text-2xl font-bold text-rose-600 dark:text-rose-400">
            {formatCurrency(report.outstandingTotal, currency)}
          </p>
          <p className="mt-1 text-[11px] text-slate-400">Awaiting client settlement</p>
        </div>
      </div>

      {/* Revenue Chart */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#0E1522]">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
          Monthly Revenue Breakdown ({currency})
        </h3>
        <p className="mb-4 text-xs text-slate-500 dark:text-slate-400">
          Comparison of invoiced totals vs payments collected
        </p>
        <div className="h-[270px] w-full">
          {report.monthlySeries.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-400">
              No issued invoices in the selected period.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.monthlySeries}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke={isDark ? '#1E293B' : '#E2E8F0'} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }} />
                <YAxis
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: isDark ? '#94A3B8' : '#64748B', fontSize: 11 }}
                  tickFormatter={(v) =>
                    v >= 100000 ? `${(v / 100000).toFixed(1)}L` : v >= 1000 ? `${Math.round(v / 1000)}k` : String(v)
                  }
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#E2E8F0',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                  formatter={(v) => formatCurrency(Number(v), currency)}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="billed" name="Invoiced" fill={isDark ? '#38BDF8' : '#083254'} radius={[6, 6, 0, 0]} />
                <Bar dataKey="collected" name="Collected" fill="#00b6be" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Client Revenue Leaderboard */}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-slate-800 dark:bg-[#0E1522]">
        <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            Client Revenue Leaderboard ({currency})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/70 text-[10.5px] font-semibold tracking-wider text-slate-500 uppercase dark:border-slate-800 dark:bg-slate-900/40">
                <th className="px-5 py-3">Client</th>
                <th className="px-4 py-3 text-center">Invoices</th>
                <th className="px-4 py-3 text-right">Output GST</th>
                <th className="px-4 py-3 text-right">Gross Billed</th>
                <th className="px-5 py-3 text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {report.clientLeaderboard.map((c) => (
                <tr key={c.name} className="hover:bg-slate-50 dark:hover:bg-slate-800/35">
                  <td className="px-5 py-3 font-semibold text-slate-900 dark:text-white">{c.name}</td>
                  <td className="px-4 py-3 text-center text-slate-600 dark:text-slate-300">{c.count}</td>
                  <td className="tabular-nums px-4 py-3 text-right text-slate-600 dark:text-slate-300">
                    {formatCurrency(c.tax, currency)}
                  </td>
                  <td className="tabular-nums px-4 py-3 text-right font-bold text-slate-900 dark:text-white">
                    {formatCurrency(c.total, currency)}
                  </td>
                  <td
                    className={`tabular-nums px-5 py-3 text-right font-semibold ${
                      c.balance > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {c.balance > 0 ? formatCurrency(c.balance, currency) : 'Settled'}
                  </td>
                </tr>
              ))}
              {report.clientLeaderboard.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-xs text-slate-400">
                    No client revenue records for this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
