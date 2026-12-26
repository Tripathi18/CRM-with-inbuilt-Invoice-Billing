import React, { useRef, useState } from 'react';
import {
  Building2,
  Database,
  Download,
  FileSignature,
  Hash,
  KeyRound,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  UserCircle2,
} from 'lucide-react';
import { INDIAN_STATES } from '../../domain/constants';
import { formatDocumentNumber } from '../../domain/numbering';
import { validateImportedDatabase } from '../../domain/storage';
import type { CompanyProfile } from '../../domain/types';
import { downloadTextFile, isValidGstin, isValidPan } from '../../domain/validation';
import { useApp } from '../../store/AppContext';
import {
  ConfirmDialog,
  FieldLabel,
  inputCls,
  primaryBtnCls,
  secondaryBtnCls,
  selectCls,
} from '../ui/Primitives';
import { SignaturePad } from '../ui/SignaturePad';

export const SettingsView: React.FC = () => {
  const {
    db,
    currentUser,
    currentRole,
    can,
    updateMyProfile,
    updateCompany,
    updatePreferences,
    replaceDatabase,
    resetToSeed,
    clearAllDocuments,
    pushToast,
  } = useApp();

  const canManageCompany = can('manage_settings');
  const canManageDb = can('manage_database');

  const [tab, setTab] = useState<'profile' | 'company' | 'numbering' | 'vault'>('profile');

  // Personal Profile State (Every authenticated user can edit their own!)
  const [profileForm, setProfileForm] = useState({
    name: currentUser?.name || '',
    email: currentUser?.email || '',
    phone: currentUser?.phone || '',
    title: currentUser?.title || currentRole.title,
    avatarDataUrl: currentUser?.avatarDataUrl || '',
    signatureDataUrl: currentUser?.signatureDataUrl || '',
    currentPassword: '',
    newPassword: '',
  });
  const avatarRef = useRef<HTMLInputElement | null>(null);

  // Company / Admin Settings State
  const [company, setCompany] = useState<CompanyProfile>(db.company);
  const [numbering, setNumbering] = useState(db.preferences.numbering);
  const [notes, setNotes] = useState(db.preferences.defaultInvoiceNotes);
  const [invTerms, setInvTerms] = useState(db.preferences.defaultInvoiceTerms);
  const [qtTerms, setQtTerms] = useState(db.preferences.defaultQuoteTerms);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const logoRef = useRef<HTMLInputElement | null>(null);
  const importRef = useRef<HTMLInputElement | null>(null);

  const handleSaveProfile = (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    if (profileForm.newPassword.trim()) {
      if (profileForm.currentPassword !== currentUser.password) {
        pushToast({
          type: 'error',
          title: 'Current password incorrect',
          description: 'Please enter your current password to set a new one.',
        });
        return;
      }
      if (profileForm.newPassword.trim().length < 6) {
        pushToast({ type: 'error', title: 'New password must be at least 6 characters' });
        return;
      }
    }
    updateMyProfile({
      name: profileForm.name,
      email: profileForm.email,
      phone: profileForm.phone,
      title: profileForm.title,
      avatarDataUrl: profileForm.avatarDataUrl,
      signatureDataUrl: profileForm.signatureDataUrl,
      newPassword: profileForm.newPassword.trim() || undefined,
    });
    setProfileForm((prev) => ({ ...prev, currentPassword: '', newPassword: '' }));
  };

  const handleAvatarUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setProfileForm((prev) => ({ ...prev, avatarDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveCompany = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValidGstin(company.gstin)) {
      pushToast({ type: 'error', title: 'Invalid GSTIN format', description: 'GSTIN must be 15 characters.' });
      return;
    }
    if (!isValidPan(company.pan)) {
      pushToast({ type: 'error', title: 'Invalid PAN format', description: 'PAN must be 10 characters.' });
      return;
    }
    updateCompany({
      ...company,
      gstin: company.gstin.toUpperCase(),
      pan: company.pan.toUpperCase(),
    });
  };

  const handleSaveNumbering = () => {
    updatePreferences({
      numbering,
      defaultInvoiceNotes: notes,
      defaultInvoiceTerms: invTerms,
      defaultQuoteTerms: qtTerms,
    });
    pushToast({ type: 'success', title: 'Numbering & default terms saved' });
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCompany((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleBackupExport = () => {
    const filename = `pathixo_billing_backup_${new Date().toISOString().slice(0, 10)}.json`;
    downloadTextFile(filename, JSON.stringify(db, null, 2), 'application/json');
    pushToast({ type: 'success', title: 'Full JSON backup downloaded' });
  };

  const handleBackupImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const validated = validateImportedDatabase(parsed);
        if (!validated) {
          pushToast({ type: 'error', title: 'Invalid backup file' });
          return;
        }
        replaceDatabase(validated);
        setCompany(validated.company);
        setNumbering(validated.preferences.numbering);
      } catch {
        pushToast({ type: 'error', title: 'Could not parse JSON backup' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="animate-fade-in space-y-6">
      {/* Sub-Tabs */}
      <div className="inline-flex flex-wrap gap-1 rounded-2xl border border-slate-200/80 bg-white p-1.5 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
        <button
          type="button"
          onClick={() => setTab('profile')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
            tab === 'profile'
              ? 'bg-[#0D1117] text-white dark:bg-[#00A39B] dark:text-[#041817]'
              : 'text-slate-600 hover:bg-slate-50 dark:text-zinc-300 dark:hover:bg-zinc-900'
          }`}
        >
          <UserCircle2 className="h-3.5 w-3.5" />
          My Profile &amp; Signature
        </button>

        {canManageCompany && (
          <>
            <button
              type="button"
              onClick={() => setTab('company')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === 'company'
                  ? 'bg-[#0D1117] text-white dark:bg-[#00A39B] dark:text-[#041817]'
                  : 'text-slate-600 hover:bg-slate-50 dark:text-zinc-300 dark:hover:bg-zinc-900'
              }`}
            >
              <Building2 className="h-3.5 w-3.5" />
              Company Profile &amp; Tax
            </button>
            <button
              type="button"
              onClick={() => setTab('numbering')}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
                tab === 'numbering'
                  ? 'bg-[#0D1117] text-white dark:bg-[#00A39B] dark:text-[#041817]'
                  : 'text-slate-600 hover:bg-slate-50 dark:text-zinc-300 dark:hover:bg-zinc-900'
              }`}
            >
              <Hash className="h-3.5 w-3.5" />
              Numbering &amp; Terms
            </button>
          </>
        )}

        {canManageDb && (
          <button
            type="button"
            onClick={() => setTab('vault')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition ${
              tab === 'vault'
                ? 'bg-[#0D1117] text-white dark:bg-[#00A39B] dark:text-[#041817]'
                : 'text-slate-600 hover:bg-slate-50 dark:text-zinc-300 dark:hover:bg-zinc-900'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            Backup &amp; Vault
          </button>
        )}
      </div>

      {/* TAB 1: MY PROFILE & DYNAMIC PERSONAL SIGNATURE (Every user!) */}
      {tab === 'profile' && (
        <form
          onSubmit={handleSaveProfile}
          className="space-y-6 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111114]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-zinc-800">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                My Personal Profile &amp; Sender Signature
              </h2>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Your name, designation, and signature below appear automatically on quotations and
                invoices <strong>you</strong> create or send.
              </p>
            </div>
            <button type="submit" className={primaryBtnCls}>
              <Save className="h-3.5 w-3.5" />
              Save My Profile
            </button>
          </div>

          {/* Avatar Row */}
          <div className="flex flex-wrap items-center gap-5 rounded-2xl bg-[#F6F7F4] p-4 dark:bg-zinc-900/60">
            {profileForm.avatarDataUrl ? (
              <img
                src={profileForm.avatarDataUrl}
                alt="Avatar"
                className="h-16 w-16 rounded-2xl object-cover shadow-sm"
              />
            ) : (
              <div
                className="flex h-16 w-16 items-center justify-center rounded-2xl text-lg font-extrabold text-white shadow-sm"
                style={{ backgroundColor: currentRole.color }}
              >
                {currentUser?.avatarInitials}
              </div>
            )}
            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                {profileForm.name} ·{' '}
                <span className="text-[#00A39B]">{currentRole.shortTitle}</span>
              </p>
              <p className="text-[11px] text-slate-500">Upload a personal profile photo (PNG/JPG)</p>
              <div className="flex items-center gap-2 pt-1">
                <input ref={avatarRef} type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
                <button type="button" onClick={() => avatarRef.current?.click()} className={secondaryBtnCls}>
                  <Upload className="h-3.5 w-3.5" />
                  Upload Avatar
                </button>
                {profileForm.avatarDataUrl && (
                  <button
                    type="button"
                    onClick={() => setProfileForm((p) => ({ ...p, avatarDataUrl: '' }))}
                    className="text-xs font-semibold text-slate-500 hover:text-rose-600"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <FieldLabel required>Full Name</FieldLabel>
              <input
                required
                value={profileForm.name}
                onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel required>Work Email</FieldLabel>
              <input
                required
                type="email"
                value={profileForm.email}
                onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Phone Number</FieldLabel>
              <input
                value={profileForm.phone}
                onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel hint="Displayed under your signature">Role / Designation</FieldLabel>
              <input
                value={profileForm.title}
                onChange={(e) => setProfileForm({ ...profileForm, title: e.target.value })}
                className={inputCls}
              />
            </div>
          </div>

          {/* Personal Signature Pad */}
          <div className="border-t border-slate-100 pt-5 dark:border-zinc-800">
            <div className="mb-2 flex items-center gap-2">
              <FileSignature className="h-4 w-4 text-[#00A39B]" />
              <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase dark:text-zinc-100">
                My Personal Signature (Bound Dynamically to My Documents)
              </h3>
            </div>
            <SignaturePad
              value={profileForm.signatureDataUrl}
              onChange={(sig) => setProfileForm((p) => ({ ...p, signatureDataUrl: sig }))}
            />
          </div>

          {/* Password Change */}
          <div className="grid grid-cols-1 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2 dark:border-zinc-800">
            <div className="sm:col-span-2 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-slate-500" />
              <h3 className="text-xs font-bold tracking-wide text-slate-800 uppercase dark:text-zinc-100">
                Change Password (Optional)
              </h3>
            </div>
            <div>
              <FieldLabel>Current Password</FieldLabel>
              <input
                type="password"
                value={profileForm.currentPassword}
                onChange={(e) => setProfileForm({ ...profileForm, currentPassword: e.target.value })}
                placeholder="Required only when changing password"
                className={`${inputCls} font-mono`}
              />
            </div>
            <div>
              <FieldLabel>New Password</FieldLabel>
              <input
                type="password"
                value={profileForm.newPassword}
                onChange={(e) => setProfileForm({ ...profileForm, newPassword: e.target.value })}
                placeholder="Min. 6 characters"
                className={`${inputCls} font-mono`}
              />
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: Company Profile & Tax (Admin Only) */}
      {tab === 'company' && canManageCompany && (
        <form
          onSubmit={handleSaveCompany}
          className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111114]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-zinc-800">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Company Profile &amp; Tax Registration
              </h2>
              <p className="text-xs text-slate-500">
                Legal header details printed on Pathixo Private Limited invoices &amp; quotations.
              </p>
            </div>
            <button type="submit" className={primaryBtnCls}>
              <Save className="h-3.5 w-3.5" />
              Save Company Info
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-5 rounded-2xl bg-[#F6F7F4] p-4 dark:bg-zinc-900/60">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
              <img
                src={company.logoDataUrl || '/pathixo-logo.png'}
                alt="Company logo"
                className="h-full w-full object-contain"
              />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold text-slate-800 dark:text-white">Brand Logo</p>
              <div className="flex items-center gap-2 pt-1">
                <input ref={logoRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                <button type="button" onClick={() => logoRef.current?.click()} className={secondaryBtnCls}>
                  <Upload className="h-3.5 w-3.5" />
                  Upload Custom Logo
                </button>
                <button
                  type="button"
                  onClick={() => setCompany((prev) => ({ ...prev, logoDataUrl: '/pathixo-logo.png' }))}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                >
                  Reset
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <FieldLabel required>Legal Company Name</FieldLabel>
              <input required value={company.legalName} onChange={(e) => setCompany({ ...company, legalName: e.target.value })} className={inputCls} />
            </div>
            <div>
              <FieldLabel>Tagline</FieldLabel>
              <input value={company.tagline} onChange={(e) => setCompany({ ...company, tagline: e.target.value })} className={inputCls} />
            </div>
            <div>
              <FieldLabel>Website</FieldLabel>
              <input value={company.website} onChange={(e) => setCompany({ ...company, website: e.target.value })} className={inputCls} />
            </div>
            <div>
              <FieldLabel>Email</FieldLabel>
              <input type="email" value={company.email} onChange={(e) => setCompany({ ...company, email: e.target.value })} className={inputCls} />
            </div>
            <div>
              <FieldLabel>Phone</FieldLabel>
              <input value={company.phone} onChange={(e) => setCompany({ ...company, phone: e.target.value })} className={inputCls} />
            </div>
            <div>
              <FieldLabel>CIN</FieldLabel>
              <input value={company.cin} onChange={(e) => setCompany({ ...company, cin: e.target.value.toUpperCase() })} className={`${inputCls} font-mono text-xs`} />
            </div>
            <div>
              <FieldLabel>GSTIN</FieldLabel>
              <input value={company.gstin} onChange={(e) => setCompany({ ...company, gstin: e.target.value.toUpperCase() })} placeholder="07AAACP0000A1Z5" className={`${inputCls} font-mono text-xs uppercase`} />
            </div>
            <div>
              <FieldLabel>PAN</FieldLabel>
              <input value={company.pan} onChange={(e) => setCompany({ ...company, pan: e.target.value.toUpperCase() })} placeholder="AAACP0000A" className={`${inputCls} font-mono text-xs uppercase`} />
            </div>
            <div>
              <FieldLabel>LUT Number</FieldLabel>
              <input value={company.lutNumber} onChange={(e) => setCompany({ ...company, lutNumber: e.target.value })} className={`${inputCls} font-mono text-xs`} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="lg:col-span-2">
              <FieldLabel>Address Line 1</FieldLabel>
              <input value={company.addressLine1} onChange={(e) => setCompany({ ...company, addressLine1: e.target.value })} className={inputCls} />
            </div>
            <div className="lg:col-span-2">
              <FieldLabel>Address Line 2</FieldLabel>
              <input value={company.addressLine2} onChange={(e) => setCompany({ ...company, addressLine2: e.target.value })} className={inputCls} />
            </div>
            <div>
              <FieldLabel>City</FieldLabel>
              <input value={company.city} onChange={(e) => setCompany({ ...company, city: e.target.value })} className={inputCls} />
            </div>
            <div>
              <FieldLabel>State &amp; GST Code</FieldLabel>
              <select
                value={company.stateCode}
                onChange={(e) => {
                  const st = INDIAN_STATES.find((s) => s.code === e.target.value);
                  if (st) setCompany({ ...company, stateCode: st.code, stateName: st.name });
                }}
                className={selectCls}
              >
                {INDIAN_STATES.map((st) => (
                  <option key={st.code} value={st.code}>{st.code} — {st.name}</option>
                ))}
              </select>
            </div>
            <div>
              <FieldLabel>PIN Code</FieldLabel>
              <input value={company.postalCode} onChange={(e) => setCompany({ ...company, postalCode: e.target.value })} className={inputCls} />
            </div>
            <div>
              <FieldLabel>Country</FieldLabel>
              <input value={company.country} onChange={(e) => setCompany({ ...company, country: e.target.value })} className={inputCls} />
            </div>
          </div>
        </form>
      )}

      {/* TAB 3: Numbering & Defaults */}
      {tab === 'numbering' && canManageCompany && (
        <section className="space-y-5 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-zinc-800">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Document Numbering &amp; Default Terms
              </h2>
              <p className="text-xs text-slate-500">
                Next Invoice: <strong className="font-mono">{formatDocumentNumber('invoice', numbering, numbering.nextInvoiceSeq)}</strong>
                {' · '}Next Quote: <strong className="font-mono">{formatDocumentNumber('quote', numbering, numbering.nextQuoteSeq)}</strong>
              </p>
            </div>
            <button type="button" onClick={handleSaveNumbering} className={primaryBtnCls}>
              <Save className="h-3.5 w-3.5" />
              Save Defaults
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
            <div><FieldLabel>Invoice Prefix</FieldLabel><input value={numbering.invoicePrefix} onChange={(e) => setNumbering({ ...numbering, invoicePrefix: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><FieldLabel>Quote Prefix</FieldLabel><input value={numbering.quotePrefix} onChange={(e) => setNumbering({ ...numbering, quotePrefix: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><FieldLabel>Separator</FieldLabel><input value={numbering.separator} onChange={(e) => setNumbering({ ...numbering, separator: e.target.value })} className={`${inputCls} font-mono`} /></div>
            <div><FieldLabel>Next Inv #</FieldLabel><input type="number" min="1" value={numbering.nextInvoiceSeq} onChange={(e) => setNumbering({ ...numbering, nextInvoiceSeq: Math.max(1, Number(e.target.value) || 1) })} className={`${inputCls} tabular-nums`} /></div>
            <div><FieldLabel>Next Quote #</FieldLabel><input type="number" min="1" value={numbering.nextQuoteSeq} onChange={(e) => setNumbering({ ...numbering, nextQuoteSeq: Math.max(1, Number(e.target.value) || 1) })} className={`${inputCls} tabular-nums`} /></div>
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <div><FieldLabel>Default Notes</FieldLabel><textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} className={inputCls} /></div>
            <div><FieldLabel>Invoice Terms</FieldLabel><textarea rows={4} value={invTerms} onChange={(e) => setInvTerms(e.target.value)} className={inputCls} /></div>
            <div><FieldLabel>Quotation Terms</FieldLabel><textarea rows={4} value={qtTerms} onChange={(e) => setQtTerms(e.target.value)} className={inputCls} /></div>
          </div>
        </section>
      )}

      {/* TAB 4: Database Backup & Reset (Admin ONLY) */}
      {tab === 'vault' && canManageDb && (
        <section className="space-y-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-zinc-800 dark:bg-[#111114]">
          <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
            Data Vault — Backup, Restore &amp; Reset
          </h2>
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={handleBackupExport} className={primaryBtnCls}>
              <Download className="h-3.5 w-3.5" />
              Export JSON Backup
            </button>
            <input ref={importRef} type="file" accept="application/json" className="hidden" onChange={handleBackupImport} />
            <button type="button" onClick={() => importRef.current?.click()} className={secondaryBtnCls}>
              <Upload className="h-3.5 w-3.5" />
              Restore JSON Backup
            </button>
            <button type="button" onClick={() => setConfirmReset(true)} className={secondaryBtnCls}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset to Sample Data
            </button>
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear All Documents
            </button>
          </div>
        </section>
      )}

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          resetToSeed();
          window.location.reload();
        }}
        title="Reset workspace to sample data?"
        description="Replaces current workspace records with fresh Pathixo sample data."
        confirmLabel="Reset"
        danger={false}
      />
      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={clearAllDocuments}
        title="Clear all invoices and quotations?"
        description="Company info and team accounts remain intact while documents are cleared."
        confirmLabel="Clear Documents"
      />
    </div>
  );
};
