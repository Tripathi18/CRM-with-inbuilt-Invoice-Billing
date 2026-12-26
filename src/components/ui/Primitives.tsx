import React from 'react';
import { AlertTriangle, CheckCircle2, Info, Monitor, Smartphone, Wrench, X, XCircle } from 'lucide-react';
import { STATUS_META, STREAM_META } from '../../domain/constants';
import type { DocumentStatus, RevenueStream } from '../../domain/types';
import { useApp } from '../../store/AppContext';

export const StreamBadge: React.FC<{ stream?: RevenueStream; compact?: boolean }> = ({
  stream = 'services',
  compact = false,
}) => {
  const meta = STREAM_META[stream] ?? STREAM_META.services;
  const Icon = stream === 'vakxo' ? Monitor : stream === 'krocpdf' ? Smartphone : Wrench;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-semibold whitespace-nowrap ${meta.bg} ${meta.text} ${meta.border} ${
        compact ? 'px-2 py-0.5 text-[9.5px]' : 'px-2.5 py-0.5 text-[10.5px]'
      }`}
    >
      <Icon className={compact ? 'h-2.5 w-2.5' : 'h-3 w-3'} />
      {compact ? meta.shortLabel : meta.label}
    </span>
  );
};

export const StatusBadge: React.FC<{ status: DocumentStatus; size?: 'sm' | 'md' }> = ({
  status,
  size = 'sm',
}) => {
  const meta = STATUS_META[status] ?? STATUS_META.draft;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap ${meta.bg} ${meta.text} ${meta.border} ${
        size === 'sm' ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${meta.dot}`} />
      {meta.label}
    </span>
  );
};

interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  size = 'md',
  children,
  footer,
}) => {
  if (!open) return null;
  const maxW = {
    sm: 'max-w-md',
    md: 'max-w-xl',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
  }[size];

  return (
    <div
      className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`animate-modal-pop flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-[#0E1522] ${maxW}`}
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
            {subtitle && (
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-100 bg-slate-50/70 px-6 py-3.5 dark:border-slate-800 dark:bg-slate-900/40">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description: string;
  confirmLabel?: string;
  danger?: boolean;
}

export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = 'Confirm',
  danger = true,
}) => (
  <Modal
    open={open}
    onClose={onClose}
    title={title}
    size="sm"
    footer={
      <>
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onConfirm();
            onClose();
          }}
          className={`rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-sm transition ${
            danger
              ? 'bg-rose-600 hover:bg-rose-700'
              : 'bg-[#083254] hover:bg-[#0a3d66] dark:bg-[#00b6be] dark:text-slate-950'
          }`}
        >
          {confirmLabel}
        </button>
      </>
    }
  >
    <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{description}</p>
  </Modal>
);

export const FieldLabel: React.FC<{
  children: React.ReactNode;
  required?: boolean;
  hint?: string;
}> = ({ children, required, hint }) => (
  <div className="mb-1.5 flex items-center justify-between gap-2">
    <label className="text-[11px] font-semibold tracking-wide text-slate-600 uppercase dark:text-slate-400">
      {children}
      {required && <span className="ml-0.5 text-rose-500">*</span>}
    </label>
    {hint && <span className="text-[10.5px] text-slate-400 dark:text-slate-500">{hint}</span>}
  </div>
);

export const inputCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 shadow-xs transition focus:border-[#008b94] focus:ring-2 focus:ring-[#00b6be]/20 focus:outline-none dark:border-slate-700/80 dark:bg-[#0A101B] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-[#00b6be]';

export const selectCls =
  'w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-xs transition focus:border-[#008b94] focus:ring-2 focus:ring-[#00b6be]/20 focus:outline-none dark:border-slate-700/80 dark:bg-[#0A101B] dark:text-slate-100 dark:focus:border-[#00b6be]';

export const primaryBtnCls =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-[#083254] px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-[#0c416b] active:scale-[0.98] disabled:opacity-50 dark:bg-[#00b6be] dark:text-[#041624] dark:hover:bg-[#19cbd3]';

export const secondaryBtnCls =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-800';

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}> = ({ icon, title, description, action }) => (
  <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 px-6 py-14 text-center dark:border-slate-700 dark:bg-slate-900/30">
    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
      {icon}
    </div>
    <h3 className="text-sm font-bold text-slate-900 dark:text-white">{title}</h3>
    <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">{description}</p>
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast } = useApp();
  if (toasts.length === 0) return null;

  return (
    <div className="no-print pointer-events-none fixed right-4 bottom-4 z-[70] flex w-full max-w-sm flex-col gap-2">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
          ) : t.type === 'error' ? (
            <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
          ) : t.type === 'warning' ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
          ) : (
            <Info className="h-4 w-4 shrink-0 text-sky-500" />
          );
        return (
          <div
            key={t.id}
            className="animate-fade-in pointer-events-auto flex items-start gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg dark:border-slate-700 dark:bg-[#111927]"
          >
            <div className="mt-0.5">{icon}</div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-slate-900 dark:text-white">{t.title}</p>
              {t.description && (
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {t.description}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(t.id)}
              className="text-slate-400 transition hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
