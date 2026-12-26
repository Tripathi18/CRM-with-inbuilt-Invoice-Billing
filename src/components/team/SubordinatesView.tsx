import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import { ROLE_DEFINITIONS, type RoleId } from '../../domain/auth';
import { calculateDocumentTotals, formatCurrency } from '../../domain/calculations';
import { formatDateDisplay, todayISO } from '../../domain/id';
import type { SalesTask } from '../../domain/types';
import { useApp } from '../../store/AppContext';
import { PerformanceBarChart, QuotaRing } from '../dashboard/DashboardCharts';
import {
  EmptyState,
  FieldLabel,
  Modal,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../ui/Primitives';

export const SubordinatesView: React.FC = () => {
  const {
    db,
    currentUser,
    subordinates,
    can,
    addTask,
    updateTaskStatus,
    openDocumentEditor,
    setActiveNav,
  } = useApp();

  const [roleFilter, setRoleFilter] = useState<'all' | RoleId>('all');
  const [search, setSearch] = useState('');
  const [taskModalOpen, setTaskModalOpen] = useState(false);

  const [taskForm, setTaskForm] = useState({
    title: '',
    description: '',
    assigneeUserId: subordinates[0]?.id || '',
    clientName: '',
    dealValueInr: 0,
    stage: 'proposal' as SalesTask['stage'],
    priority: 'medium' as SalesTask['priority'],
    dueDate: todayISO(),
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return subordinates
      .filter((u) => {
        if (roleFilter !== 'all' && u.roleId !== roleFilter) return false;
        if (!q) return true;
        return (
          u.name.toLowerCase().includes(q) ||
          u.title.toLowerCase().includes(q) ||
          u.territory.toLowerCase().includes(q)
        );
      })
      .map((u) => {
        const docs = db.documents.filter((d) => d.createdByUserId === u.id);
        const quotes = docs.filter((d) => d.type === 'quote');
        const invoices = docs.filter((d) => d.type === 'invoice' && d.status !== 'cancelled');
        const closedValue = invoices
          .filter((i) => i.currencyCode === 'INR')
          .reduce((s, i) => s + calculateDocumentTotals(i).grandTotal, 0);
        const quota = u.monthlyQuotaInr || 200000;
        const attainment = quota > 0 ? Math.round((closedValue / quota) * 100) : 0;
        const tasks = db.tasks.filter((t) => t.assigneeUserId === u.id);
        const doneTasks = tasks.filter((t) => t.status === 'done').length;
        const completionPct = tasks.length > 0 ? Math.round((doneTasks / tasks.length) * 100) : 100;

        return {
          user: u,
          role: ROLE_DEFINITIONS[u.roleId],
          quotesCount: quotes.length,
          invoicesCount: invoices.length,
          closedValue,
          quota,
          attainment,
          tasksTotal: tasks.length,
          tasksDone: doneTasks,
          completionPct,
          pendingQuotes: quotes.filter((qt) => qt.approvalStatus === 'pending_approval').length,
        };
      });
  }, [db.documents, db.tasks, roleFilter, search, subordinates]);

  const subordinateIds = useMemo(() => new Set(subordinates.map((s) => s.id)), [subordinates]);
  const subordinateTasks = useMemo(
    () =>
      db.tasks
        .filter((t) => subordinateIds.has(t.assigneeUserId))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
    [db.tasks, subordinateIds],
  );

  const chartData = useMemo(
    () =>
      rows.map((r) => ({
        name: r.user.name.split(' ')[0],
        achieved: Math.round(r.closedValue),
        target: r.quota,
      })),
    [rows],
  );

  const distinctRoles = useMemo(() => {
    const s = new Set<RoleId>();
    subordinates.forEach((u) => s.add(u.roleId));
    return Array.from(s);
  }, [subordinates]);

  const isDark = db.preferences.theme === 'dark';

  const handleAssignTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.title.trim() || !taskForm.assigneeUserId) return;
    const assignee = subordinates.find((s) => s.id === taskForm.assigneeUserId);
    if (!assignee) return;
    addTask({
      title: taskForm.title,
      description: taskForm.description,
      assigneeUserId: assignee.id,
      assigneeName: assignee.name,
      clientName: taskForm.clientName,
      dealValueInr: Number(taskForm.dealValueInr) || undefined,
      stage: taskForm.stage,
      priority: taskForm.priority,
      status: 'todo',
      dueDate: taskForm.dueDate,
    });
    setTaskModalOpen(false);
    setTaskForm({
      title: '',
      description: '',
      assigneeUserId: subordinates[0]?.id || '',
      clientName: '',
      dealValueInr: 0,
      stage: 'proposal',
      priority: 'medium',
      dueDate: todayISO(),
    });
  };

  if (subordinates.length === 0) {
    return (
      <EmptyState
        icon={<Users className="h-6 w-6" />}
        title="No Subordinates Assigned"
        description="Your current role sits at the execution tier with no junior team members beneath you."
      />
    );
  }

  return (
    <div className="animate-fade-in space-y-6">
      {/* Header Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs lg:flex-row lg:items-center dark:border-zinc-800 dark:bg-[#111114]">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[220px] max-w-sm flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search subordinate name, title, territory..."
              className="w-full rounded-xl border border-slate-200 bg-[#F6F7F4] py-2 pr-3 pl-9 text-xs text-slate-900 focus:border-[#00A39B] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            />
          </div>
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value as 'all' | RoleId)}
            className="rounded-xl border border-slate-200 bg-[#F6F7F4] px-3 py-2 text-xs font-semibold text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <option value="all">All Junior Roles ({subordinates.length})</option>
            {distinctRoles.map((r) => (
              <option key={r} value={r}>
                {ROLE_DEFINITIONS[r].title}
              </option>
            ))}
          </select>
        </div>

        {can('manage_tasks') && (
          <button
            type="button"
            onClick={() => {
              setTaskForm((prev) => ({
                ...prev,
                assigneeUserId: prev.assigneeUserId || subordinates[0]?.id || '',
              }));
              setTaskModalOpen(true);
            }}
            className={primaryBtnCls}
          >
            <Plus className="h-3.5 w-3.5" />
            Assign Task / Lead
          </button>
        )}
      </div>

      {/* Performance Comparison Chart + Summary */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs xl:col-span-8 dark:border-zinc-800 dark:bg-[#111114]">
          <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Subordinate Revenue vs Quota (INR)
          </h3>
          <p className="mb-4 text-xs text-slate-500 dark:text-zinc-400">
            Strictly scoped to roles ranked beneath <strong>{currentUser?.name}</strong> (peers and seniors hidden)
          </p>
          <PerformanceBarChart data={chartData} isDark={isDark} barColor="#00A39B" />
        </div>

        <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs xl:col-span-4 dark:border-zinc-800 dark:bg-[#111114]">
          <QuotaRing
            percent={
              rows.length > 0
                ? rows.reduce((s, r) => s + r.completionPct, 0) / rows.length
                : 0
            }
            label="Subordinate Task Completion"
            sublabel={`${subordinateTasks.filter((t) => t.status === 'done').length} of ${subordinateTasks.length} tasks done`}
            color="#6D28D9"
            size={128}
          />
          <div className="mt-5 grid w-full grid-cols-2 gap-3 text-center">
            <div className="rounded-xl bg-[#F6F7F4] p-3 dark:bg-zinc-900">
              <p className="font-mono text-[10px] font-bold text-slate-400 uppercase">Total Quotes</p>
              <p className="tabular-nums mt-1 text-lg font-extrabold text-slate-900 dark:text-white">
                {rows.reduce((s, r) => s + r.quotesCount, 0)}
              </p>
            </div>
            <div className="rounded-xl bg-[#F6F7F4] p-3 dark:bg-zinc-900">
              <p className="font-mono text-[10px] font-bold text-slate-400 uppercase">Total Invoices</p>
              <p className="tabular-nums mt-1 text-lg font-extrabold text-slate-900 dark:text-white">
                {rows.reduce((s, r) => s + r.invoicesCount, 0)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Individual Subordinate Progress Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <div
            key={r.user.id}
            className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs transition hover:shadow-md dark:border-zinc-800 dark:bg-[#111114]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <div
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold text-white"
                  style={{ backgroundColor: r.role.color }}
                >
                  {r.user.avatarInitials}
                </div>
                <div className="min-w-0">
                  <h4 className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {r.user.name}
                  </h4>
                  <p className="truncate text-[11px] text-slate-500 dark:text-zinc-400">
                    {r.role.shortTitle} · {r.user.territory}
                  </p>
                </div>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[9.5px] font-bold ${
                  r.user.isActive
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-500'
                }`}
              >
                {r.user.isActive ? 'Active' : 'Off'}
              </span>
            </div>

            <div className="mt-4 space-y-2.5 text-xs">
              <div>
                <div className="mb-1 flex justify-between">
                  <span className="text-slate-500">Quota Attainment</span>
                  <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                    {formatCurrency(r.closedValue, 'INR')} / {formatCurrency(r.quota, 'INR')} ({r.attainment}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-[#00A39B] transition-all"
                    style={{ width: `${Math.min(100, r.attainment)}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-1 flex justify-between">
                  <span className="text-slate-500">Task Completion</span>
                  <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                    {r.tasksDone}/{r.tasksTotal} ({r.completionPct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-zinc-800">
                  <div
                    className="h-full rounded-full bg-violet-600 transition-all"
                    style={{ width: `${r.completionPct}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-[11px] dark:border-zinc-800">
              <span className="text-slate-500">
                <strong>{r.quotesCount}</strong> quotes · <strong>{r.invoicesCount}</strong> invoices
                {r.pendingQuotes > 0 && (
                  <span className="ml-1.5 font-bold text-amber-600">
                    ({r.pendingQuotes} pending)
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={() => {
                  const first = db.documents.find((d) => d.createdByUserId === r.user.id);
                  if (first) {
                    setActiveNav(first.type === 'invoice' ? 'invoices' : 'quotes');
                    openDocumentEditor(first.id);
                  } else {
                    setActiveNav('quotes');
                  }
                }}
                className="font-bold text-[#00A39B] hover:underline"
              >
                Inspect →
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Subordinate Task Ledger */}
      <div className="overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-4.5 w-4.5 text-[#00A39B]" />
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Subordinate Tasks &amp; Active Deals ({subordinateTasks.length})
            </h3>
          </div>
        </div>
        <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
          {subordinateTasks.map((t) => (
            <div
              key={t.id}
              className="flex flex-col justify-between gap-3 px-6 py-3.5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p
                    className={`text-xs font-bold ${
                      t.status === 'done'
                        ? 'text-slate-400 line-through'
                        : 'text-slate-900 dark:text-white'
                    }`}
                  >
                    {t.title}
                  </p>
                  <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[9.5px] font-bold text-slate-600 uppercase dark:bg-zinc-800 dark:text-zinc-300">
                    {t.stage}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                  Assigned to <strong>{t.assigneeName}</strong> · Due {formatDateDisplay(t.dueDate)}
                  {t.dealValueInr ? ` · Est. ${formatCurrency(t.dealValueInr, 'INR')}` : ''}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {t.status !== 'done' ? (
                  <button
                    type="button"
                    onClick={() => updateTaskStatus(t.id, 'done')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Mark Done
                  </button>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Completed
                  </span>
                )}
                {t.status === 'todo' && (
                  <span className="inline-flex items-center gap-1 text-[10.5px] text-amber-600">
                    <Clock className="h-3 w-3" />
                    Pending
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Assign Task Modal */}
      <Modal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title="Assign Task / Deal Lead"
        subtitle="Assign directly to any subordinate beneath your hierarchy rank."
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setTaskModalOpen(false)} className={secondaryBtnCls}>
              Cancel
            </button>
            <button type="submit" form="assign-task-form" className={primaryBtnCls}>
              Assign Task
            </button>
          </>
        }
      >
        <form id="assign-task-form" onSubmit={handleAssignTask} className="space-y-4">
          <div>
            <FieldLabel required>Task Title</FieldLabel>
            <input
              required
              value={taskForm.title}
              onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
              placeholder="e.g., Follow up on enterprise quote"
              className={inputCls}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <FieldLabel required>Assign To</FieldLabel>
              <select
                value={taskForm.assigneeUserId}
                onChange={(e) => setTaskForm({ ...taskForm, assigneeUserId: e.target.value })}
                className={selectCls}
              >
                {subordinates.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({ROLE_DEFINITIONS[s.roleId].shortTitle})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>Due Date</FieldLabel>
              <input
                type="date"
                value={taskForm.dueDate}
                onChange={(e) => setTaskForm({ ...taskForm, dueDate: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Pipeline Stage</FieldLabel>
              <select
                value={taskForm.stage}
                onChange={(e) =>
                  setTaskForm({ ...taskForm, stage: e.target.value as SalesTask['stage'] })
                }
                className={selectCls}
              >
                <option value="lead">Lead</option>
                <option value="proposal">Proposal</option>
                <option value="negotiation">Negotiation</option>
                <option value="closing">Closing</option>
              </select>
            </div>
            <div>
              <FieldLabel>Est. Deal Value (INR)</FieldLabel>
              <input
                type="number"
                min="0"
                value={taskForm.dealValueInr}
                onChange={(e) =>
                  setTaskForm({ ...taskForm, dealValueInr: Number(e.target.value) || 0 })
                }
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>
          <div>
            <FieldLabel>Notes</FieldLabel>
            <textarea
              rows={2}
              value={taskForm.description}
              onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
              className={inputCls}
            />
          </div>
        </form>
      </Modal>
    </div>
  );
};
