import React, { useState } from 'react';
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Monitor,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../../store/AppContext';

export const LoginView: React.FC = () => {
  const { db, login } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res = login(email, password);
    if (!res.ok) setError(res.error || 'Invalid email or password.');
  };

  return (
    <div className="flex min-h-screen w-full bg-[#F6F7F4] text-slate-900 dark:bg-[#09090B] dark:text-zinc-100">
      {/* LEFT: Editorial Obsidian Showcase */}
      <div className="relative hidden w-[48%] flex-col justify-between overflow-hidden bg-[#0A0B0E] p-11 text-white lg:flex xl:p-14">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.07]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        />
        <div
          className="pointer-events-none absolute -top-32 -left-24 h-80 w-80 rounded-full opacity-25 blur-3xl"
          style={{ background: 'radial-gradient(circle, #00A39B 0%, transparent 70%)' }}
        />
        <div
          className="pointer-events-none absolute -right-24 bottom-12 h-72 w-72 rounded-full opacity-20 blur-3xl"
          style={{ background: 'radial-gradient(circle, #6D28D9 0%, transparent 70%)' }}
        />

        <div className="relative flex items-center gap-3.5">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white p-1.5 shadow-lg">
            <img
              src={db.company.logoDataUrl || '/pathixo-logo.png'}
              alt="Pathixo"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <p className="font-display text-lg font-extrabold tracking-tight text-white">
              Pathixo OS
            </p>
            <p className="text-[11px] font-medium tracking-wide text-emerald-400">
              Enterprise Billing &amp; Revenue Operations
            </p>
          </div>
        </div>

        <div className="relative space-y-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/6 px-3.5 py-1 text-[11px] font-semibold text-zinc-200">
            <Sparkles className="h-3.5 w-3.5 text-[#2dd4bf]" />
            Tab-Isolated Secure Session
          </div>

          <h1 className="font-display text-4xl leading-[1.08] font-extrabold tracking-tight text-white xl:text-[46px]">
            Precision billing for{' '}
            <span className="bg-gradient-to-r from-[#2dd4bf] via-[#a78bfa] to-[#fb923c] bg-clip-text text-transparent">
              every team tier.
            </span>
          </h1>

          <p className="max-w-md text-sm leading-relaxed text-zinc-400">
            Unified revenue workspace for <strong className="text-zinc-200">Pathixo Private Limited</strong>{' '}
            — covering GST tax invoices, client proposals, VAKXO &amp; KrocPDF subscriptions,
            and strictly scoped role hierarchies.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <div className="flex items-center gap-2.5 rounded-xl border border-violet-500/30 bg-violet-500/10 px-4 py-2.5">
              <Monitor className="h-4 w-4 text-violet-300" />
              <div>
                <p className="text-xs font-bold text-white">VAKXO</p>
                <p className="text-[10px] text-violet-200/80">Desktop · Web Checkout</p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-orange-500/30 bg-orange-500/10 px-4 py-2.5">
              <Smartphone className="h-4 w-4 text-orange-300" />
              <div>
                <p className="text-xs font-bold text-white">KrocPDF</p>
                <p className="text-[10px] text-orange-200/80">Mobile · In-App Billing</p>
              </div>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            <p className="text-xs leading-relaxed text-zinc-400">
              Each browser tab maintains an independent encrypted session. Role permissions,
              subordinate visibility, and sender signatures are bound strictly to the authenticated
              account.
            </p>
          </div>
        </div>

        <div className="relative flex items-center justify-between border-t border-white/10 pt-5 text-[11px] text-zinc-500">
          <span>CIN: {db.company.cin || 'U62010DL2026PTC463010'}</span>
          <span>New Delhi, India · pathixo.com</span>
        </div>
      </div>

      {/* RIGHT: Clean Secure Login Form (NO demo creds, NO autofill hints) */}
      <div className="flex flex-1 flex-col items-center justify-center px-5 py-10 sm:px-10">
        <div className="w-full max-w-[420px] space-y-6">
          <div className="flex items-center gap-3 lg:hidden">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white p-1.5">
              <img
                src={db.company.logoDataUrl || '/pathixo-logo.png'}
                alt="Pathixo"
                className="h-full w-full object-contain"
              />
            </div>
            <div>
              <p className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Pathixo OS
              </p>
              <p className="text-[11px] text-slate-500">Billing &amp; Revenue Operations</p>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200/90 bg-white p-8 shadow-xl shadow-slate-900/[0.04] dark:border-zinc-800 dark:bg-[#111114]">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-2.5 py-0.5 text-[10px] font-bold tracking-wide text-teal-700 uppercase dark:bg-teal-950/60 dark:text-teal-300">
                <Lock className="h-3 w-3" />
                Authorized Personnel Only
              </span>
              <h2 className="mt-3 font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                Sign in to Pathixo OS
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                Enter your assigned corporate email and password to access your workspace.
              </p>
            </div>

            <form onSubmit={handleSubmit} autoComplete="off" className="mt-6 space-y-4">
              <div>
                <label className="mb-1.5 block text-[11px] font-bold tracking-wide text-slate-600 uppercase dark:text-zinc-400">
                  Corporate Email
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    autoComplete="off"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@pathixo.com"
                    className="w-full rounded-xl border border-slate-200 bg-[#F8F9F7] py-2.5 pr-4 pl-10 text-sm text-slate-900 transition focus:border-[#00A39B] focus:bg-white focus:ring-2 focus:ring-[#00A39B]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-[11px] font-bold tracking-wide text-slate-600 uppercase dark:text-zinc-400">
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-200 bg-[#F8F9F7] py-2.5 pr-10 pl-10 font-mono text-sm text-slate-900 transition focus:border-[#00A39B] focus:bg-white focus:ring-2 focus:ring-[#00A39B]/20 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((s) => !s)}
                    className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
                    aria-label="Toggle password visibility"
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {error && (
                <div
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#0D1117] px-4 py-3 text-xs font-bold text-white shadow-lg shadow-slate-900/15 transition hover:bg-slate-800 active:scale-[0.99] dark:bg-[#00A39B] dark:text-[#041817] dark:hover:bg-[#17beb5]"
              >
                Sign In Securely
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          </div>

          <p className="text-center text-[11px] leading-relaxed text-slate-400 dark:text-zinc-500">
            Need account access or a password reset? Contact your{' '}
            <strong className="text-slate-600 dark:text-zinc-300">System Administrator</strong>.
            <br />
            Sessions are isolated per browser tab via <code className="font-mono text-[10px]">sessionStorage</code>.
          </p>
        </div>
      </div>
    </div>
  );
};
