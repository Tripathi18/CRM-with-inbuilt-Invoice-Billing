import React, { useMemo, useState } from 'react';
import {
  ArrowRightLeft,
  Check,
  FileText,
  KanbanSquare,
  Pencil,
  Plus,
  Search,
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
    subordinates,
    can,
    createDeal,
    updateDeal,
    moveDealStage,
    addDealNote,
    createQuoteFromDeal,
    convertQuoteToInvoice,
    openDocumentEditor,
    setActiveNav,
  } = useApp();

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>('kanban');
  const [streamFilter, setStreamFilter] = useState<'all' | RevenueStream>('all');
  const [ownerFilter, setOwnerFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDealId, setSelectedDealId] = useState<string | null>(null);
  const [editingDeal, setEditingDeal] = useState(false);
  const [editDraft, setEditDraft] = useState({
    title: '',
    valueInr: 0,
    expectedCloseDate: '',
    revenueStream: 'services' as RevenueStream,
    lostReason: '',
  });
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

  const filterableOwners = useMemo(() => {
    const list = currentUser ? [currentUser, ...subordinates] : subordinates;
    const seen = new Set<string>();
    return list.filter((u) => {
      if (seen.has(u.id)) return false;
      seen.add(u.id);
      return true;
    });
  }, [currentUser, subordinates]);

  const scopedDeals = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return db.deals
      .filter((d) => canViewUserData(currentUser, d.ownerUserId, db.users))
      .filter((d) => streamFilter === 'all' || d.revenueStream === streamFilter)
      .filter((d) => ownerFilter === 'all' || d.ownerUserId === ownerFilter)
      .filter(
        (d) =>
          !q ||
          d.title.toLowerCase().includes(q) ||
          d.accountName.toLowerCase().includes(q) ||
          d.contactName.toLowerCase().includes(q) ||
          d.ownerName.toLowerCase().includes(q) ||
          (d.linkedQuoteNumber || '').toLowerCase().includes(q) ||
          (d.linkedInvoiceNumber || '').toLowerCase().includes(q),
      );
  }, [currentUser, db.deals, db.users, ownerFilter, searchQuery, streamFilter]);

  const selectedDeal: Deal | null = useMemo(
    () => db.deals.find((d) => d.id === selectedDealId) ?? null,
    [db.deals, selectedDealId],
  );

  const openDealDrawer = (deal: Deal) => {
    setSelectedDealId(deal.id);
    setEditingDeal(false);
    setEditDraft({
      title: deal.title,
      valueInr: deal.valueInr,
      expectedCloseDate: deal.expectedCloseDate,
      revenueStream: deal.revenueStream,
      lostReason: deal.lostReason || '',
    });
  };

  const handleSaveDealEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDeal || !editDraft.title.trim()) return;
    updateDeal(selectedDeal.id, {
      title: editDraft.title.trim(),
      valueInr: Math.max(0, Number(editDraft.valueInr) || 0),
      expectedCloseDate: editDraft.expectedCloseDate,
      revenueStream: editDraft.revenueStream,
      lostReason: editDraft.lostReason.trim() || undefined,
    });
    setEditingDeal(false);
  };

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
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs xl:flex-row xl:items-center dark:border-zinc-800 dark:bg-[#111114]">
        <div className="flex flex-wrap items-center gap-2.5">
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
          <div className="relative min-w-[180px] flex-1 sm:flex-initial">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search deal, account, quote..."
              className="w-full rounded-xl border border-slate-200 bg-[#F6F7F4] py-2 pr-3 pl-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#00A39B] focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
            />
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
          {filterableOwners.length > 1 && (
            <select
              value={ownerFilter}
              onChange={(e) => setOwnerFilter(e.target.value)}
              className="rounded-xl border border-slate-200 bg-[#F6F7F4] px-3 py-2 text-xs font-semibold text-slate-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200"
            >
              <option value="all">All Owners ({filterableOwners.length})</option>
              {filterableOwners.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          )}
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
                      onClick={() => openDealDrawer(d)}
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
                      {d.stage === 'lost' && d.lostReason && (
                        <p className="mt-1.5 rounded-md bg-slate-100 px-2 py-0.5 text-[10px] text-slate-500 dark:bg-zinc-800 dark:text-zinc-400">
                          Lost: {d.lostReason}
                        </p>
                      )}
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
                    onClick={() => openDealDrawer(d)}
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
              <div className="min-w-0">
                <StreamBadge stream={selectedDeal.revenueStream} compact />
                <h3 className="mt-2 truncate font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {selectedDeal.title}
                </h3>
                <p className="text-xs text-slate-500">
                  {selectedDeal.accountName} · {selectedDeal.contactName}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditDraft({
                      title: selectedDeal.title,
                      valueInr: selectedDeal.valueInr,
                      expectedCloseDate: selectedDeal.expectedCloseDate,
                      revenueStream: selectedDeal.revenueStream,
                      lostReason: selectedDeal.lostReason || '',
                    });
                    setEditingDeal((v) => !v);
                  }}
                  title="Edit deal details"
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDealId(null);
                    setEditingDeal(false);
                  }}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto p-5">
              {editingDeal ? (
                <form
                  onSubmit={handleSaveDealEdit}
                  className="space-y-3 rounded-2xl border border-teal-200 bg-teal-50/40 p-4 dark:border-teal-900/50 dark:bg-teal-950/20"
                >
                  <p className="font-mono text-[10px] font-bold tracking-wider text-teal-700 uppercase dark:text-teal-300">
                    Edit Deal Details
                  </p>
                  <div>
                    <FieldLabel required>Deal Title</FieldLabel>
                    <input
                      required
                      value={editDraft.title}
                      onChange={(e) => setEditDraft({ ...editDraft, title: e.target.value })}
                      className={`${inputCls} text-xs`}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <FieldLabel>Value (INR)</FieldLabel>
                      <input
                        type="number"
                        min={0}
                        value={editDraft.valueInr}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, valueInr: Number(e.target.value) || 0 })
                        }
                        className={`${inputCls} tabular-nums text-xs`}
                      />
                    </div>
                    <div>
                      <FieldLabel>Close Date</FieldLabel>
                      <input
                        type="date"
                        value={editDraft.expectedCloseDate}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, expectedCloseDate: e.target.value })
                        }
                        className={`${inputCls} text-xs`}
                      />
                    </div>
                  </div>
                  <div>
                    <FieldLabel>Revenue Stream</FieldLabel>
                    <select
                      value={editDraft.revenueStream}
                      onChange={(e) =>
                        setEditDraft({
                          ...editDraft,
                          revenueStream: e.target.value as RevenueStream,
                        })
                      }
                      className={`${selectCls} text-xs`}
                    >
                      <option value="services">Studio Services</option>
                      <option value="vakxo">VAKXO</option>
                      <option value="krocpdf">KrocPDF</option>
                    </select>
                  </div>
                  {selectedDeal.stage === 'lost' && (
                    <div>
                      <FieldLabel>Lost Reason</FieldLabel>
                      <input
                        value={editDraft.lostReason}
                        onChange={(e) =>
                          setEditDraft({ ...editDraft, lostReason: e.target.value })
                        }
                        placeholder="Budget freeze, competitor, timing..."
                        className={`${inputCls} text-xs`}
                      />
                    </div>
                  )}
                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingDeal(false)}
                      className={`${secondaryBtnCls} py-1.5 text-xs`}
                    >
                      Cancel
                    </button>
                    <button type="submit" className={`${primaryBtnCls} py-1.5 text-xs`}>
                      <Check className="h-3.5 w-3.5" />
                      Save Deal
                    </button>
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-2 gap-3 rounded-2xl bg-[#F6F7F4] p-4 dark:bg-zinc-900">
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Deal Value</p>
                    <p className="tabular-nums text-lg font-extrabold text-slate-900 dark:text-white">
                      {formatCurrency(selectedDeal.valueInr, selectedDeal.currencyCode)}
                    </p>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Close: {formatDateDisplay(selectedDeal.expectedCloseDate)}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold text-slate-400 uppercase">Stage</p>
                    <select
                      value={selectedDeal.stage}
                      onChange={(e) => {
                        const next = e.target.value as DealStage;
                        moveDealStage(selectedDeal.id, next);
                        if (next === 'lost') setEditingDeal(true);
                      }}
                      className="mt-0.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold dark:border-zinc-700 dark:bg-zinc-800"
                    >
                      {DEAL_STAGES.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[10px] text-slate-500">
                      Owner: {selectedDeal.ownerName}
                    </p>
                  </div>
                  {selectedDeal.stage === 'lost' && selectedDeal.lostReason && (
                    <div className="col-span-2 rounded-lg bg-white px-3 py-1.5 text-[11px] text-slate-600 dark:bg-zinc-800 dark:text-zinc-300">
                      <strong>Lost Reason:</strong> {selectedDeal.lostReason}
                    </div>
                  )}
                </div>
              )}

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
                {selectedDeal.linkedQuoteId &&
                  !selectedDeal.linkedInvoiceId &&
                  can('convert_quotes') && (
                    <button
                      type="button"
                      onClick={() => {
                        const inv = convertQuoteToInvoice(selectedDeal.linkedQuoteId!);
                        if (inv) {
                          setSelectedDealId(null);
                          setActiveNav('invoices');
                          openDocumentEditor(inv.id);
                        }
                      }}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800 transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                    >
                      <ArrowRightLeft className="h-3.5 w-3.5" />
                      Convert Quote → Invoice (Auto-Win Deal)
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
