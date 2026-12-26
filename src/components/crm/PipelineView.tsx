import React, { useMemo, useState } from 'react';
import {
  FileText,
  KanbanSquare,
  Plus,
  Send,
  Table2,
  X,
} from 'lucide-react';
import { canViewUserData } from '../../domain/auth';
import { formatCurrency } from '../../domain/calculations';
import { DEAL_STAGES, type Deal, type DealStage } from '../../domain/crm';
import { formatDateDisplay } from '../../domain/id';
import type { RevenueStream } from '../../domain/types';
import { useApp } from '../../store/AppContext';
import {
  FieldLabel,
  Modal,
  StreamBadge,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../ui/Primitives';

export const PipelineView: React.FC = () => {
  const {
    db,
    currentUser,
    createDeal,
    moveDealStage,
    addDealNote,
    createQuoteFromDeal,
    openDocumentEditor,
    setActiveNav,
  } = useApp();

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [streamFilter, setStreamFilter] = useState<'all' | RevenueStream>('all');
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [dragDealId, setDragDealId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<DealStage | null>(null);
  const [noteText, setNoteText] = useState('');
  const [newDealOpen, setNewDealOpen] = useState(false);

  const [newDeal, setNewDeal] = useState({
    title: '',
    accountName: '',
    contactName: '',
    contactEmail: '',
    revenueStream: 'services' as RevenueStream,
    valueInr: 120000,
    stage: 'qualified' as DealStage,
  });

  const scopedDeals = useMemo(
    () =>
      db.deals
        .filter((d) => canViewUserData(currentUser, d.ownerUserId, db.users))
        .filter((d) => streamFilter === 'all' || d.revenueStream === streamFilter),
    [currentUser, db.deals, db.users, streamFilter],
  );

  const selectedDeal: Deal | null = useMemo(
    () => db.deals.find((d) => d.id === selectedDealId) ?? null,
    [db.deals, selectedDealId],
  );

  const totalPipelineValue = scopedDeals
    .filter((d) => d.stage !== 'lost')
    .reduce((s, d) => s + d.valueInr, 0);

  const handleCreateDeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDeal.title.trim() || !newDeal.accountName.trim()) return;
    createDeal(newDeal);
    setNewDealOpen(false);
    setNewDeal({
      title: '',
      accountName: '',
      contactName: '',
      contactEmail: '',
      revenueStream: 'services',
      valueInr: 120000,
      stage: 'qualified',
    });
  };

  return (
    <div className="animate-fade-in space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs sm:flex-row sm:items-center dark:border-zinc-800 dark:bg-[#111114]">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl bg-[#F6F7F4] p-1 dark:bg-zinc-900">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'kanban'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              <KanbanSquare className="h-3.5 w-3.5" />
              Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-zinc-800 dark:text-white'
                  : 'text-slate-500'
              }`}
            >
              <Table2 className="h-3.5 w-3.5" />
              Table
            </button>
          </div>
          <select
            value={streamFilter}
            onChange={(e) => setStreamFilter(e.target.value as 'all' | RevenueStream)}
            className="rounded-xl border border-slate-200 bg-[#F6F7F4] px-3 py-2 text-xs font-semibold text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
          >
            <option value="all">All Streams</option>
            <option value="services">Studio Services</option>
            <option value="vakxo">VAKXO</option>
            <option value="krocpdf">KrocPDF</option>
          </select>
          <span className="text-xs text-slate-500">
            Total Pipeline:{' '}
            <strong className="tabular-nums text-slate-900 dark:text-white">
              {formatCurrency(totalPipelineValue, 'INR')}
            </strong>
          </span>
        </div>

        <button type="button" onClick={() => setNewDealOpen(true)} className={primaryBtnCls}>
          <Plus className="h-3.5 w-3.5" />
          New Deal
        </button>
      </div>

      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
        💡 <strong>Drag any deal card into &ldquo;Proposal&rdquo;</strong> to automatically draft a
        GST Quotation bound to your personal signature!
      </p>

      {/* KANBAN BOARD */}
      {viewMode === 'kanban' ? (
        <div className="flex gap-4 overflow-x-auto pb-4">
          {DEAL_STAGES.map((stage) => {
            const colDeals = scopedDeals.filter((d) => d.stage === stage.id);
            const colValue = colDeals.reduce((s, d) => s + d.valueInr, 0);
            const isOver = dragOverStage === stage.id;
            return (
              <div
                key={stage.id}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverStage(stage.id);
                }}
                onDragLeave={() => setDragOverStage(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverStage(null);
                  if (dragDealId) {
                    moveDealStage(dragDealId, stage.id);
                    setDragDealId(null);
                  }
                }}
                className={`flex min-h-[420px] w-[268px] shrink-0 flex-col rounded-2xl border p-3 transition ${
                  isOver
                    ? 'border-[#00A39B] bg-teal-50/50 dark:bg-teal-950/25'
                    : 'border-slate-200/80 bg-[#EFF1EC]/75 dark:border-zinc-800 dark:bg-zinc-900/50'
                }`}
              >
                <div className="mb-3 flex items-center justify-between px-1">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: stage.color }} />
                    <span className="text-xs font-extrabold text-slate-800 dark:text-zinc-100">
                      {stage.label}
                    </span>
                    <span className="rounded bg-white px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
                      {colDeals.length}
                    </span>
                  </div>
                  <span className="tabular-nums font-mono text-[10.5px] font-bold text-slate-600 dark:text-zinc-300">
                    {formatCurrency(colValue, 'INR').replace('.00', '')}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colDeals.map((d) => (
                    <div
                      key={d.id}
                      draggable
                      onDragStart={() => setDragDealId(d.id)}
                      onDragEnd={() => {
                        setDragDealId(null);
                        setDragOverStage(null);
                      }}
                      onClick={() => setSelectedDealId(d.id)}
                      className="cursor-grab rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-xs transition hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md active:cursor-grabbing dark:border-zinc-800 dark:bg-[#111114]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <StreamBadge stream={d.revenueStream} compact />
                        <span className="font-mono text-[10px] font-bold text-slate-400">
                          {d.probabilityPct}%
                        </span>
                      </div>
                      <p className="mt-2 text-xs font-bold text-slate-900 dark:text-white">
                        {d.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-zinc-400">
                        {d.accountName}
                      </p>
                      <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 dark:border-zinc-800">
                        <span className="tabular-nums text-xs font-extrabold text-slate-900 dark:text-white">
                          {formatCurrency(d.valueInr, d.currencyCode).replace('.00', '')}
                        </span>
                        <span className="text-[10px] font-medium text-slate-400">
                          {d.ownerName.split(' ')[0]}
                        </span>
                      </div>
                      {d.linkedQuoteNumber && (
                        <p className="mt-1.5 font-mono text-[9.5px] font-bold text-[#00A39B]">
                          Linked: {d.linkedQuoteNumber}
                        </p>
                      )}
                      {d.linkedInvoiceNumber && (
                        <p className="mt-1 font-mono text-[9.5px] font-bold text-emerald-600">
                          Invoice: {d.linkedInvoiceNumber}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-100 bg-[#FAFAF8] text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:border-zinc-800 dark:bg-zinc-900/60">
                  <th className="px-5 py-3">Deal</th>
                  <th className="px-4 py-3">Stream</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3 text-right">Value</th>
                  <th className="px-5 py-3 text-right">Billing</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/70">
                {scopedDeals.map((d) => (
                  <tr
                    key={d.id}
                    onClick={() => setSelectedDealId(d.id)}
                    className="cursor-pointer hover:bg-[#F6F7F4] dark:hover:bg-zinc-900/50"
                  >
                    <td className="px-5 py-3">
                      <p className="font-bold text-slate-900 dark:text-white">{d.title}</p>
                      <p className="text-[11px] text-slate-500">{d.accountName}</p>
                    </td>
                    <td className="px-4 py-3"><StreamBadge stream={d.revenueStream} compact /></td>
                    <td className="px-4 py-3 capitalize font-semibold">{d.stage.replace('_', ' ')}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-zinc-300">{d.ownerName}</td>
                    <td className="tabular-nums px-4 py-3 text-right font-bold">{formatCurrency(d.valueInr, d.currencyCode)}</td>
                    <td className="px-5 py-3 text-right font-mono text-[10.5px] text-[#00A39B]">
                      {d.linkedInvoiceNumber || d.linkedQuoteNumber || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-Over Deal Drawer */}
      {selectedDeal && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setSelectedDealId(null);
          }}
        >
          <div className="flex h-full w-full max-w-md flex-col bg-white shadow-2xl dark:bg-[#111114]">
            <div className="flex items-start justify-between border-b border-slate-100 p-5 dark:border-zinc-800">
              <div>
                <StreamBadge stream={selectedDeal.revenueStream} compact />
                <h3 className="mt-2 font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {selectedDeal.title}
                </h3>
                <p className="text-xs text-slate-500">{selectedDeal.accountName} · {selectedDeal.contactName}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDealId(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#F6F7F4] p-4 dark:bg-zinc-900">
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Deal Value</p>
                  <p className="tabular-nums text-lg font-extrabold text-slate-900 dark:text-white">
                    {formatCurrency(selectedDeal.valueInr, selectedDeal.currencyCode)}
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-slate-400 uppercase">Stage</p>
                  <select
                    value={selectedDeal.stage}
                    onChange={(e) => moveDealStage(selectedDeal.id, e.target.value as DealStage)}
                    className="mt-0.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold dark:border-zinc-700 dark:bg-zinc-800"
                  >
                    {DEAL_STAGES.map((st) => (
                      <option key={st.id} value={st.id}>{st.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* 1-Click CRM → Billing Actions */}
              <div className="space-y-2">
                <p className="font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  Billing Sync
                </p>
                {selectedDeal.linkedQuoteId ? (
                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedDeal.linkedQuoteId!;
                      setSelectedDealId(null);
                      setActiveNav('quotes');
                      openDocumentEditor(id);
                    }}
                    className={`${primaryBtnCls} w-full`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Open Linked Quote ({selectedDeal.linkedQuoteNumber})
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => createQuoteFromDeal(selectedDeal.id)}
                    className={`${primaryBtnCls} w-full`}
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Draft Quotation from Deal (1-Click)
                  </button>
                )}
                {selectedDeal.linkedInvoiceId && (
                  <button
                    type="button"
                    onClick={() => {
                      const id = selectedDeal.linkedInvoiceId!;
                      setSelectedDealId(null);
                      setActiveNav('invoices');
                      openDocumentEditor(id);
                    }}
                    className={`${secondaryBtnCls} w-full`}
                  >
                    Open Invoice ({selectedDeal.linkedInvoiceNumber})
                  </button>
                )}
              </div>

              {/* Activity Timeline */}
              <div>
                <p className="mb-2 font-mono text-[10px] font-bold tracking-wider text-slate-400 uppercase">
                  Activity Timeline
                </p>
                <div className="flex gap-2 mb-3">
                  <input
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Add call/meeting note..."
                    className={`${inputCls} text-xs`}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      addDealNote(selectedDeal.id, noteText);
                      setNoteText('');
                    }}
                    className={primaryBtnCls}
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="space-y-2.5">
                  {selectedDeal.activities.map((a) => (
                    <div key={a.id} className="rounded-xl border border-slate-100 bg-[#FAFAF8] p-3 dark:border-zinc-800 dark:bg-zinc-900/50">
                      <p className="text-xs text-slate-800 dark:text-zinc-200">{a.message}</p>
                      <p className="mt-1 text-[10px] text-slate-400">
                        {a.actorName} · {formatDateDisplay(a.timestamp.slice(0, 10))}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Deal Modal */}
      <Modal
        open={newDealOpen}
        onClose={() => setNewDealOpen(false)}
        title="Create CRM Deal"
        size="md"
        footer={
          <>
            <button type="button" onClick={() => setNewDealOpen(false)} className={secondaryBtnCls}>Cancel</button>
            <button type="submit" form="new-deal-form" className={primaryBtnCls}>Create Deal</button>
          </>
        }
      >
        <form id="new-deal-form" onSubmit={handleCreateDeal} className="space-y-3.5">
          <div><FieldLabel required>Deal Title</FieldLabel><input required value={newDeal.title} onChange={(e) => setNewDeal({ ...newDeal, title: e.target.value })} placeholder="e.g., VAKXO Team Rollout" className={inputCls} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div><FieldLabel required>Account Name</FieldLabel><input required value={newDeal.accountName} onChange={(e) => setNewDeal({ ...newDeal, accountName: e.target.value })} className={inputCls} /></div>
            <div><FieldLabel>Contact Name</FieldLabel><input value={newDeal.contactName} onChange={(e) => setNewDeal({ ...newDeal, contactName: e.target.value })} className={inputCls} /></div>
            <div><FieldLabel>Contact Email</FieldLabel><input type="email" value={newDeal.contactEmail} onChange={(e) => setNewDeal({ ...newDeal, contactEmail: e.target.value })} className={inputCls} /></div>
            <div><FieldLabel>Value (INR)</FieldLabel><input type="number" min={0} value={newDeal.valueInr} onChange={(e) => setNewDeal({ ...newDeal, valueInr: Number(e.target.value) || 0 })} className={`${inputCls} tabular-nums`} /></div>
            <div><FieldLabel>Stream</FieldLabel><select value={newDeal.revenueStream} onChange={(e) => setNewDeal({ ...newDeal, revenueStream: e.target.value as RevenueStream })} className={selectCls}><option value="services">Studio Services</option><option value="vakxo">VAKXO</option><option value="krocpdf">KrocPDF</option></select></div>
            <div><FieldLabel>Initial Stage</FieldLabel><select value={newDeal.stage} onChange={(e) => setNewDeal({ ...newDeal, stage: e.target.value as DealStage })} className={selectCls}>{DEAL_STAGES.map((st) => <option key={st.id} value={st.id}>{st.label}</option>)}</select></div>
          </div>
        </form>
      </Modal>
    </div>
  );
};
