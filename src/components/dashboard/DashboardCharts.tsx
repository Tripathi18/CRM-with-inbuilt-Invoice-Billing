import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatCurrency } from '../../domain/calculations';

/* ---------------- 1. Animated Quota Attainment Ring ---------------- */
export const QuotaRing: React.FC<{
  percent: number;
  label: string;
  sublabel?: string;
  color?: string;
  size?: number;
}> = ({ percent, label, sublabel, color = '#00A39B', size = 104 }) => {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const stroke = 9;
  const radius = (size - stroke) / 2;
  const circ = 2 * Math.PI * radius;
  const offset = circ - (clamped / 100) * circ;

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} className="-rotate-90">
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            className="text-slate-200/80 dark:text-zinc-800"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            className="transition-all duration-700 ease-out"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="tabular-nums font-display text-lg font-extrabold text-slate-900 dark:text-white">
            {clamped}%
          </span>
        </div>
      </div>
      <p className="mt-2 text-center text-xs font-bold text-slate-800 dark:text-zinc-100">{label}</p>
      {sublabel && (
        <p className="text-center text-[10.5px] text-slate-500 dark:text-zinc-400">{sublabel}</p>
      )}
    </div>
  );
};

/* ---------------- 2. Deal Pipeline / Conversion Funnel ---------------- */
export interface FunnelStage {
  label: string;
  count: number;
  value: number;
  color: string;
}

export const PipelineFunnel: React.FC<{ stages: FunnelStage[]; currency?: string }> = ({
  stages,
  currency = 'INR',
}) => {
  const maxVal = Math.max(1, ...stages.map((s) => s.value));
  return (
    <div className="space-y-3">
      {stages.map((s, idx) => {
        const pct = Math.max(10, Math.round((s.value / maxVal) * 100));
        return (
          <div key={s.label} className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-zinc-200">
                <span className="font-mono text-[10px] text-slate-400">0{idx + 1}</span>
                {s.label}
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
                  {s.count}
                </span>
              </span>
              <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                {formatCurrency(s.value, currency)}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{ width: `${s.value === 0 ? 0 : pct}%`, backgroundColor: s.color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

/* ---------------- 3. Quotation vs Invoice Status Donut ---------------- */
export interface DonutSlice {
  name: string;
  value: number;
  color: string;
}

export const StatusDonut: React.FC<{
  data: DonutSlice[];
  isDark: boolean;
  centerLabel?: string;
  centerValue?: string | number;
}> = ({ data, isDark, centerLabel, centerValue }) => {
  const nonEmpty = data.filter((d) => d.value > 0);
  if (nonEmpty.length === 0) {
    return (
      <div className="flex h-[180px] items-center justify-center text-xs text-slate-400">
        No data yet
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center">
      <div className="relative h-[180px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={nonEmpty}
              dataKey="value"
              nameKey="name"
              innerRadius={54}
              outerRadius={78}
              paddingAngle={3}
            >
              {nonEmpty.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: isDark ? '#18181B' : '#FFFFFF',
                borderColor: isDark ? '#27272A' : '#E2E8F0',
                borderRadius: 10,
                fontSize: 12,
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        {centerValue !== undefined && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
            <span className="tabular-nums font-display text-lg font-extrabold text-slate-900 dark:text-white">
              {centerValue}
            </span>
            {centerLabel && (
              <span className="text-[10px] font-medium text-slate-400">{centerLabel}</span>
            )}
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap justify-center gap-x-3.5 gap-y-1.5">
        {nonEmpty.map((entry) => (
          <span
            key={entry.name}
            className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-600 dark:text-zinc-300"
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
            {entry.name} ({entry.value})
          </span>
        ))}
      </div>
    </div>
  );
};

/* ---------------- 4. Revenue & Sales Trend Area Chart ---------------- */
export const TrendAreaChart: React.FC<{
  data: { label: string; primary: number; secondary: number }[];
  primaryLabel: string;
  secondaryLabel: string;
  primaryColor?: string;
  secondaryColor?: string;
  currency?: string;
  isDark: boolean;
}> = ({
  data,
  primaryLabel,
  secondaryLabel,
  primaryColor = '#0F172A',
  secondaryColor = '#00A39B',
  currency = 'INR',
  isDark,
}) => {
  const strokeA = isDark && primaryColor === '#0F172A' ? '#E4E4E7' : primaryColor;
  return (
    <div className="h-[245px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="trendGradA" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={strokeA} stopOpacity={0.22} />
              <stop offset="95%" stopColor={strokeA} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="trendGradB" x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={secondaryColor} stopOpacity={0.28} />
              <stop offset="95%" stopColor={secondaryColor} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke={isDark ? '#27272A' : '#E5E7EB'}
          />
          <XAxis
            dataKey="label"
            axisLine={false}
            tickLine={false}
            tick={{ fill: isDark ? '#A1A1AA' : '#64748B', fontSize: 11 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: isDark ? '#A1A1AA' : '#64748B', fontSize: 11 }}
            tickFormatter={(v) =>
              v >= 100000
                ? `${(v / 100000).toFixed(1)}L`
                : v >= 1000
                  ? `${Math.round(v / 1000)}k`
                  : String(v)
            }
          />
          <Tooltip
            contentStyle={{
              backgroundColor: isDark ? '#18181B' : '#FFFFFF',
              borderColor: isDark ? '#27272A' : '#E2E8F0',
              borderRadius: 12,
              fontSize: 12,
            }}
            formatter={(val) => formatCurrency(Number(val), currency)}
          />
          <Area
            type="monotone"
            dataKey="primary"
            name={primaryLabel}
            stroke={strokeA}
            strokeWidth={2.5}
            fill="url(#trendGradA)"
          />
          <Area
            type="monotone"
            dataKey="secondary"
            name={secondaryLabel}
            stroke={secondaryColor}
            strokeWidth={2.5}
            fill="url(#trendGradB)"
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

/* ---------------- 5. Team & Subordinate Performance Bar Chart ---------------- */
export const PerformanceBarChart: React.FC<{
  data: { name: string; achieved: number; target?: number }[];
  currency?: string;
  isDark: boolean;
  barColor?: string;
}> = ({ data, currency = 'INR', isDark, barColor = '#6D28D9' }) => {
  if (data.length === 0) {
    return (
      <div className="flex h-[220px] items-center justify-center text-xs text-slate-400">
        No subordinate metrics yet
      </div>
    );
  }
  return (
    <div className="h-[235px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} barGap={4}>
          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            stroke={isDark ? '#27272A' : '#E5E7EB'}
          />
          <XAxis
            dataKey="name"
            axisLine={false}
            tickLine={false}
            tick={{ fill: isDark ? '#A1A1AA' : '#64748B', fontSize: 11 }}
          />
          <YAxis
            axisLine={false}
            tickLine={false}
            tick={{ fill: isDark ? '#A1A1AA' : '#64748B', fontSize: 11 }}
            tickFormatter={(v) =>
              v >= 100000
                ? `${(v / 100000).toFixed(1)}L`
                : v >= 1000
                  ? `${Math.round(v / 1000)}k`
                  : String(v)
            }
          />
          <Tooltip
            contentStyle={{
              backgroundColor: isDark ? '#18181B' : '#FFFFFF',
              borderColor: isDark ? '#27272A' : '#E2E8F0',
              borderRadius: 12,
              fontSize: 12,
            }}
            formatter={(val) => formatCurrency(Number(val), currency)}
          />
          <Bar dataKey="achieved" name="Achieved" fill={barColor} radius={[6, 6, 0, 0]} />
          {data.some((d) => d.target !== undefined) && (
            <Bar
              dataKey="target"
              name="Target"
              fill={isDark ? '#3F3F46' : '#CBD5E1'}
              radius={[6, 6, 0, 0]}
            />
          )}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
