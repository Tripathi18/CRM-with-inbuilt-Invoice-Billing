import React, { useState } from 'react';
import {
  CheckCircle2,
  MailCheck,
  MessageSquareReply,
  PauseCircle,
  Play,
  Plus,
  Send,
  Zap,
} from 'lucide-react';
import { formatDateDisplay } from '../../domain/id';
import type { AutomationRule } from '../../domain/crm';
import { useApp } from '../../store/AppContext';
import {
  FieldLabel,
  Modal,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../ui/Primitives';

export const AutomationStudioView: React.FC = () => {
  const {
    db,
    toggleAutomationRule,
    addAutomationRule,
    approveOutboxMessage,
    skipOutboxMessage,
    simulateProspectReply,
  } = useApp();

  const [tab, setTab] = useState<'rules' | 'outbox' | 'logs'>('rules');
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    name: '',
    description: '',
    triggerEvent: 'lead.scored' as AutomationRule['triggerEvent'],
    conditionSummary: 'score >= 75',
    actionSummary: 'Assign round-robin + queue Step 1 email',
    isActive: true,
  });

  const pendingOutboxCount = db.outbox.filter((m) => m.status === 'pending_approval').length;

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleForm.name.trim()) return;
    addAutomationRule(ruleForm);
    setRuleModalOpen(false);
    setRuleForm({
      name: '',
      description: '',
      triggerEvent: 'lead.scored',
      conditionSummary: 'score >= 75',
      actionSummary: 'Assign round-robin + queue Step 1 email',
      isActive: true,
    });
  };

  return (
    <div className="animate-fade-in space-y-5">
      {/* Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-teal-200/80 bg-gradient-to-r from-teal-50/90 via-white to-violet-50/50 p-5 sm:flex-row sm:items-center dark:border-teal-900/50 dark:from-teal-950/35 dark:via-[#111114] dark:to-violet-950/25">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#00A39B] text-white shadow-sm">
            <Zap className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Deterministic Automation Studio (Zero Paid LLMs)
            </h2>
            <p className="mt-0.5 max-w-2xl text-xs text-slate-600 dark:text-zinc-300">
              Event-driven <strong>Trigger → Condition → Action</strong> workflows, Sellbird-style
              outbox approvals, and automatic IMAP reply pause across CRM &amp; Billing.
            </p>
          </div>
        </div>
        <button type="button" onClick={() => setRuleModalOpen(true)} className={primaryBtnCls}>
          <Plus className="h-3.5 w-3.5" />
          New Rule
        </button>
      </div>

      {/* Sub-Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
        <button
          type="button"
          onClick={() => setTab('rules')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold ${
            tab === 'rules' ? 'bg-[#0D1117] text-white dark:bg-[#00A39B] dark:text-[#041817]' : 'text-slate-600 dark:text-zinc-300'
          }`}
        >
          Workflow Rules ({db.automationRules.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('outbox')}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold ${
            tab === 'outbox' ? 'bg-[#0D1117] text-white dark:bg-[#00A39B] dark:text-[#041817]' : 'text-slate-600 dark:text-zinc-300'
          }`}
        >
          Outbox Approval Queue
          {pendingOutboxCount > 0 && (
            <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[9.5px] font-bold text-white">
              {pendingOutboxCount}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setTab('logs')}
          className={`rounded-xl px-4 py-2 text-xs font-semibold ${
            tab === 'logs' ? 'bg-[#0D1117] text-white dark:bg-[#00A39B] dark:text-[#041817]' : 'text-slate-600 dark:text-zinc-300'
          }`}
        >
          Execution Log ({db.automationRuns.length})
        </button>
      </div>

      {/* TAB 1: Rules Builder */}
      {tab === 'rules' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {db.automationRules.map((rule) => (
            <div
              key={rule.id}
              className={`rounded-2xl border bg-white p-5 shadow-xs transition dark:bg-[#111114] ${
                rule.isActive ? 'border-slate-200/85 dark:border-zinc-800' : 'border-dashed border-slate-300 opacity-65 dark:border-zinc-700'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[10px] font-bold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                    ON: {rule.triggerEvent}
                  </span>
                  <h3 className="mt-2 text-sm font-extrabold text-slate-900 dark:text-white">
                    {rule.name}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">{rule.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() => toggleAutomationRule(rule.id)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-bold transition ${
                    rule.isActive
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-slate-200 text-slate-600 dark:bg-zinc-800 dark:text-zinc-400'
                  }`}
                >
                  {rule.isActive ? <Play className="h-3 w-3" /> : <PauseCircle className="h-3 w-3" />}
                  {rule.isActive ? 'Active' : 'Paused'}
                </button>
              </div>
              <div className="mt-4 space-y-1.5 rounded-xl bg-[#F6F7F4] p-3 font-mono text-[10.5px] dark:bg-zinc-900">
                <p><span className="text-slate-400">IF:</span> <span className="text-slate-700 dark:text-zinc-200">{rule.conditionSummary}</span></p>
                <p><span className="text-[#00A39B]">DO:</span> <span className="text-slate-800 dark:text-zinc-100">{rule.actionSummary}</span></p>
              </div>
              <p className="mt-3 text-[10.5px] text-slate-400">
                Executed <strong>{rule.runsCount}</strong> time{rule.runsCount === 1 ? '' : 's'}
                {rule.lastRunAt && ` · Last run ${formatDateDisplay(rule.lastRunAt.slice(0, 10))}`}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* TAB 2: Sellbird-Style Outbox Approval Queue */}
      {tab === 'outbox' && (
        <div className="space-y-4">
          {db.outbox.map((m) => (
            <div
              key={m.id}
              className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs dark:border-zinc-800 dark:bg-[#111114]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 dark:text-white text-sm">{m.companyName}</span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {m.stepLabel}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    To: <strong>{m.recipientName}</strong> &lt;{m.recipientEmail}&gt; · Owner: {m.ownerName}
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[10.5px] font-bold uppercase ${
                    m.status === 'pending_approval'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      : m.status === 'sent'
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                        : m.status === 'paused_replied'
                          ? 'bg-violet-100 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300'
                          : 'bg-slate-100 text-slate-500'
                  }`}
                >
                  {m.status.replace('_', ' ')}
                </span>
              </div>

              <div className="mt-3 rounded-xl bg-[#F6F7F4] p-3.5 text-xs dark:bg-zinc-900">
                <p className="font-bold text-slate-900 dark:text-white">Subject: {m.subject}</p>
                <p className="mt-2 whitespace-pre-line text-slate-600 dark:text-zinc-300">{m.body}</p>
              </div>

              {m.status === 'pending_approval' && (
                <div className="mt-3.5 flex flex-wrap gap-2">
                  <button type="button" onClick={() => approveOutboxMessage(m.id)} className={primaryBtnCls}>
                    <Send className="h-3.5 w-3.5" />
                    Approve &amp; Send
                  </button>
                  <button type="button" onClick={() => simulateProspectReply(m.id)} className={secondaryBtnCls}>
                    <MessageSquareReply className="h-3.5 w-3.5 text-violet-600" />
                    Simulate Reply (Auto-Pause)
                  </button>
                  <button type="button" onClick={() => skipOutboxMessage(m.id)} className={secondaryBtnCls}>
                    Skip
                  </button>
                </div>
              )}
              {m.status === 'sent' && (
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={() => simulateProspectReply(m.id)} className={secondaryBtnCls}>
                    <MessageSquareReply className="h-3.5 w-3.5 text-violet-600" />
                    Simulate Reply → Auto-Pause Sequence
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: Execution Audit Log */}
      {tab === 'logs' && (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
          <div className="divide-y divide-slate-100 dark:divide-zinc-800/70">
            {db.automationRuns.map((run) => (
              <div key={run.id} className="flex items-start justify-between gap-4 px-5 py-3.5">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  <div>
                    <p className="text-xs font-bold text-slate-900 dark:text-white">
                      {run.ruleName} · <span className="text-[#00A39B]">{run.entityLabel}</span>
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 dark:text-zinc-400">{run.detail}</p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-slate-400">
                  {formatDateDisplay(run.executedAt.slice(0, 10))}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Rule Modal */}
      <Modal
        open={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
        title="Create Deterministic Rule"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setRuleModalOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" form="new-rule-form" className={primaryBtnCls}>
              <MailCheck className="h-3.5 w-3.5" />
              Save Rule
            </button>
          </>
        }
      >
        <form id="new-rule-form" onSubmit={handleAddRule} className="space-y-3.5">
          <div><FieldLabel required>Rule Name</FieldLabel><input required value={ruleForm.name} onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })} placeholder="e.g., High-Value Quote Alert" className={inputCls} /></div>
          <div><FieldLabel>Description</FieldLabel><input value={ruleForm.description} onChange={(e) => setRuleForm({ ...ruleForm, description: e.target.value })} className={inputCls} /></div>
          <div><FieldLabel>Trigger Event</FieldLabel><select value={ruleForm.triggerEvent} onChange={(e) => setRuleForm({ ...ruleForm, triggerEvent: e.target.value as AutomationRule['triggerEvent'] })} className={selectCls}><option value="lead.scored">lead.scored</option><option value="lead.assigned">lead.assigned</option><option value="deal.stage_changed">deal.stage_changed</option><option value="quote.accepted">quote.accepted</option><option value="invoice.overdue">invoice.overdue</option><option value="reply.received">reply.received</option></select></div>
          <div><FieldLabel required>Condition (Rule)</FieldLabel><input required value={ruleForm.conditionSummary} onChange={(e) => setRuleForm({ ...ruleForm, conditionSummary: e.target.value })} className={`${inputCls} font-mono text-xs`} /></div>
          <div><FieldLabel required>Action</FieldLabel><input required value={ruleForm.actionSummary} onChange={(e) => setRuleForm({ ...ruleForm, actionSummary: e.target.value })} className={inputCls} /></div>
        </form>
      </Modal>
    </div>
  );
};
