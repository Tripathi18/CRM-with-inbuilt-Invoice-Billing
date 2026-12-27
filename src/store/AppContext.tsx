import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  canEditRolePermissions,
  getEffectivePermissions,
  getRole,
  getSubordinateUsers,
  hasPermission,
  type Permission,
  type RoleDefinition,
  type RoleId,
  type TeamUser,
} from '../domain/auth';
import {
  DEAL_STAGES,
  canSendOutreachToLead,
  computeDedupFingerprint,
  deduplicateIncomingLeads,
  isValidEmailSyntax,
  normalizeDomain,
  normalizePhoneIN,
  pickRoundRobinOwner,
  renderOutreachTemplate,
  scoreLeadDeterministic,
  type AutomationRule,
  type Deal,
  type DealStage,
  type Lead,
  type LeadSource,
  type OutboxMessage,
  type ScrapingJob,
} from '../domain/crm';
import type { MappedPreviewRow } from '../domain/leadPortability';
import type { LiveLeadPayload } from '../domain/liveStream';
import { calculateDocumentTotals, resolveGstSupplyType } from '../domain/calculations';
import { SESSION_KEY } from '../domain/constants';
import { addDaysISO, generateId, todayISO } from '../domain/id';
import { formatDocumentNumber } from '../domain/numbering';
import { createSeedDatabase } from '../domain/seed';
import { loadDatabase, saveDatabase } from '../domain/storage';
import { buildSubscriptionInvoiceAndEmail } from '../domain/subscriptionEngine';
import type {
  AppDatabase,
  AppPreferences,
  AutomationSettings,
  BankAccount,
  BillingDocument,
  CatalogItem,
  Client,
  CompanyProfile,
  DocumentStatus,
  DocumentType,
  PaymentRecord,
  ProductPlan,
  PurchaseChannel,
  SalesTask,
  Subscription,
} from '../domain/types';

export type NavSection =
  | 'dashboard'
  | 'subordinates'
  | 'leads'
  | 'pipeline'
  | 'automation_studio'
  | 'products'
  | 'subscriptions'
  | 'automations'
  | 'invoices'
  | 'quotes'
  | 'clients'
  | 'catalog'
  | 'banks'
  | 'reports'
  | 'team'
  | 'settings';

export interface ToastItem {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  description?: string;
}

interface AppContextValue {
  db: AppDatabase;
  activeNav: NavSection;
  setActiveNav: (nav: NavSection) => void;
  editingDocId: string | null;
  openDocumentEditor: (docId: string) => void;
  closeDocumentEditor: () => void;
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;

  // Document actions
  createDocument: (type: DocumentType, presetClientId?: string) => BillingDocument;
  updateDocument: (doc: BillingDocument) => void;
  deleteDocument: (docId: string) => void;
  duplicateDocument: (docId: string) => BillingDocument | null;
  convertQuoteToInvoice: (quoteId: string) => BillingDocument | null;
  setDocumentStatus: (docId: string, status: DocumentStatus) => void;
  recordPayment: (docId: string, payment: Omit<PaymentRecord, 'id'>) => void;
  deletePayment: (docId: string, paymentId: string) => void;

  // Entity CRUD
  saveClient: (client: Omit<Client, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => Client;
  importClients: (clients: Omit<Client, 'id' | 'createdAt' | 'updatedAt'>[]) => void;
  deleteClient: (clientId: string) => void;

  saveCatalogItem: (item: Omit<CatalogItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => CatalogItem;
  deleteCatalogItem: (itemId: string) => void;

  saveBankAccount: (bank: Omit<BankAccount, 'id'> & { id?: string }) => BankAccount;
  setDefaultBank: (bankId: string) => void;
  deleteBankAccount: (bankId: string) => void;

  // Products, Subscriptions & Auto-Email
  updateProductPlan: (productId: string, plan: ProductPlan) => void;
  triggerSubscriptionPurchase: (input: {
    productId: string;
    planId: string;
    subscriberName: string;
    subscriberEmail: string;
    subscriberPhone?: string;
    gstin?: string;
    stateCode: string;
    stateName: string;
    country: string;
    isInternational: boolean;
    currencyCode: string;
    channel: PurchaseChannel;
    externalTransactionId?: string;
  }) => { subscription: Subscription; invoice: BillingDocument } | null;
  renewSubscription: (subscriptionId: string) => void;
  setSubscriptionStatus: (subscriptionId: string, status: Subscription['status']) => void;
  resendInvoiceEmail: (invoiceId: string, overrideEmail?: string) => void;
  updateAutomation: (patch: Partial<AutomationSettings>) => void;

  // Auth, RBAC, Tasks & Personal Profile
  currentUser: TeamUser | null;
  currentRole: RoleDefinition;
  subordinates: TeamUser[];
  login: (email: string, password: string) => { ok: boolean; error?: string };
  logout: () => void;
  can: (perm: Permission) => boolean;
  saveTeamUser: (user: Omit<TeamUser, 'id' | 'createdAt' | 'avatarInitials'> & { id?: string }) => void;
  updateMyProfile: (patch: {
    name: string;
    email: string;
    phone: string;
    title: string;
    avatarDataUrl?: string;
    signatureDataUrl?: string;
    newPassword?: string;
  }) => void;
  toggleRolePermission: (roleId: RoleId, perm: Permission) => void;
  addTask: (task: Omit<SalesTask, 'id' | 'createdAt' | 'assignedByUserId' | 'assignedByName'>) => void;
  updateTaskStatus: (taskId: string, status: SalesTask['status']) => void;
  deleteTask: (taskId: string) => void;
  toggleTeamUserActive: (userId: string) => void;
  deleteTeamUser: (userId: string) => void;
  approveDocument: (docId: string) => void;

  // CRM, Lead Scraping, Kanban Pipeline & Automation Studio
  launchScrapingJob: (params: {
    source: 'apollo_api' | 'gmaps_bulk' | 'gmb_extension';
    keyword: string;
    location: string;
    industry: string;
    missingWebsiteOnly: boolean;
    targetCount: number;
  }) => void;
  ingestLeadQuick: (input: {
    companyName: string;
    contactName: string;
    jobTitle: string;
    industry: string;
    email: string;
    phone: string;
    website: string;
    city: string;
    source: Lead['source'];
    gmbRating?: number;
    gmbReviewCount?: number;
  }) => void;
  ingestStreamedLead: (payload: LiveLeadPayload, jobId?: string) => void;
  deleteLeads: (leadIds: string[]) => void;
  bulkAssignLeads: (leadIds: string[], ownerUserId: string) => void;
  bulkTagLeads: (leadIds: string[], tag: string) => void;
  toggleLeadDnc: (leadId: string) => void;
  bulkConvertLeadsToPipeline: (leadIds: string[]) => void;
  mergeDuplicateLead: (keepId: string, dropId: string) => void;
  importMappedLeads: (
    rows: MappedPreviewRow[],
    source: LeadSource,
    sourceTag: string,
    skipDuplicates: boolean,
  ) => void;
  recordScrapingJobSummary: (job: ScrapingJob) => void;
  createDealFromLead: (leadId: string) => Deal | null;
  createDeal: (input: {
    title: string;
    clientId?: string;
    accountName: string;
    contactName: string;
    contactEmail: string;
    revenueStream: Deal['revenueStream'];
    valueInr: number;
    stage: DealStage;
  }) => Deal | null;
  updateDeal: (dealId: string, patch: Partial<Pick<Deal, 'title' | 'valueInr' | 'expectedCloseDate' | 'lostReason' | 'revenueStream'>>) => void;
  moveDealStage: (dealId: string, nextStage: DealStage) => void;
  addDealNote: (dealId: string, note: string) => void;
  createQuoteFromDeal: (dealId: string) => BillingDocument | null;
  approveOutboxMessage: (id: string) => void;
  skipOutboxMessage: (id: string) => void;
  simulateProspectReply: (outboxId: string) => void;
  toggleAutomationRule: (ruleId: string) => void;
  addAutomationRule: (rule: Omit<AutomationRule, 'id' | 'runsCount'>) => void;
  rotateExtApiKey: () => void;

  // Settings & Database
  updateCompany: (company: CompanyProfile) => void;
  updatePreferences: (patch: Partial<AppPreferences>) => void;
  toggleTheme: () => void;
  replaceDatabase: (nextDb: AppDatabase) => void;
  resetToSeed: () => void;
  clearAllDocuments: () => void;

  // Notifications
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [db, setDb] = useState<AppDatabase>(() => loadDatabase());
  // Strict per-tab session isolation via sessionStorage (new tab ALWAYS starts logged out)
  const [sessionUserId, setSessionUserId] = useState<string | null>(() => {
    try {
      localStorage.removeItem('pathixo_session_user_id_v1');
      return sessionStorage.getItem(SESSION_KEY);
    } catch {
      return null;
    }
  });
  const [activeNav, setActiveNavState] = useState<NavSection>('dashboard');
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Persist DB whenever it changes
  useEffect(() => {
    saveDatabase(db);
  }, [db]);

  // Apply theme class to document root
  useEffect(() => {
    const root = document.documentElement;
    if (db.preferences.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [db.preferences.theme]);

  // Global Cmd/Ctrl+K command palette listener
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
      }
      if (e.key === 'Escape' && commandPaletteOpen) {
        setCommandPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [commandPaletteOpen]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = generateId('tst');
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const setActiveNav = useCallback((nav: NavSection) => {
    setEditingDocId(null);
    setActiveNavState(nav);
  }, []);

  const openDocumentEditor = useCallback((docId: string) => {
    setEditingDocId(docId);
  }, []);

  const closeDocumentEditor = useCallback(() => {
    setEditingDocId(null);
  }, []);

  const currentUser = useMemo(
    () => db.users.find((u) => u.id === sessionUserId && u.isActive) ?? null,
    [db.users, sessionUserId],
  );
  const currentRole = useMemo(() => getRole(currentUser), [currentUser]);
  const subordinates = useMemo(
    () => getSubordinateUsers(currentUser, db.users),
    [currentUser, db.users],
  );
  const can = useCallback(
    (perm: Permission) => hasPermission(currentUser, perm, db.rolePermissionOverrides),
    [currentUser, db.rolePermissionOverrides],
  );

  const createDocument = useCallback(
    (type: DocumentType, presetClientId?: string): BillingDocument => {
      const now = new Date().toISOString();
      const issueDate = todayISO();
      const client = presetClientId
        ? db.clients.find((c) => c.id === presetClientId) ?? null
        : db.clients[0] ?? null;

      const defaultBank = db.banks.find((b) => b.isDefault) ?? db.banks[0] ?? null;
      const seq =
        type === 'invoice'
          ? db.preferences.numbering.nextInvoiceSeq
          : db.preferences.numbering.nextQuoteSeq;
      const number = formatDocumentNumber(type, db.preferences.numbering, seq, issueDate);
      const dueDays =
        type === 'quote'
          ? 30
          : client?.paymentTermsDays ?? db.preferences.defaultPaymentTermsDays ?? 15;
      const currencyCode = client?.defaultCurrency ?? db.preferences.defaultCurrency ?? 'INR';
      const supplyType = client
        ? resolveGstSupplyType(
            db.company.stateCode,
            client.stateCode,
            client.isInternational,
          )
        : 'intra_state';

      const matchingBank =
        db.banks.find((b) => b.currencyCode === currencyCode) ?? defaultBank;

      const clientSnap = client
        ? {
            name: client.name,
            contactPerson: client.contactPerson,
            email: client.email,
            phone: client.phone,
            gstin: client.gstin,
            pan: client.pan,
            addressLine1: client.addressLine1,
            addressLine2: client.addressLine2,
            city: client.city,
            stateName: client.stateName,
            stateCode: client.stateCode,
            postalCode: client.postalCode,
            country: client.country,
            isInternational: client.isInternational,
            defaultCurrency: client.defaultCurrency,
            paymentTermsDays: client.paymentTermsDays,
          }
        : {
            name: '',
            contactPerson: '',
            email: '',
            phone: '',
            gstin: '',
            pan: '',
            addressLine1: '',
            addressLine2: '',
            city: '',
            stateName: db.company.stateName,
            stateCode: db.company.stateCode,
            postalCode: '',
            country: 'India',
            isInternational: false,
            defaultCurrency: currencyCode,
            paymentTermsDays: dueDays,
          };

      const newDoc: BillingDocument = {
        id: generateId(type === 'invoice' ? 'inv' : 'qt'),
        type,
        number,
        status: 'draft',
        issueDate,
        dueDate: addDaysISO(issueDate, dueDays),
        poNumber: '',
        projectTitle: '',
        currencyCode,
        taxMode: db.preferences.defaultTaxMode,
        gstSupplyType: supplyType,
        placeOfSupplyStateName: client?.isInternational
          ? 'Outside India (Export)'
          : client?.stateName || db.company.stateName,
        placeOfSupplyStateCode: client?.isInternational
          ? '96'
          : client?.stateCode || db.company.stateCode,
        reverseCharge: false,
        clientId: client?.id ?? null,
        clientSnapshot: clientSnap,
        sellerSnapshot: { ...db.company },
        bankId: matchingBank?.id ?? null,
        bankSnapshot: matchingBank
          ? {
              label: matchingBank.label,
              accountHolder: matchingBank.accountHolder,
              bankName: matchingBank.bankName,
              branch: matchingBank.branch,
              accountNumber: matchingBank.accountNumber,
              ifscCode: matchingBank.ifscCode,
              swiftCode: matchingBank.swiftCode,
              accountType: matchingBank.accountType,
              upiId: matchingBank.upiId,
              currencyCode: matchingBank.currencyCode,
            }
          : null,
        items: [
          {
            id: generateId('li'),
            name: 'Full-Stack Web Application Engineering',
            description: 'Design, architecture, development & deployment.',
            hsnSac: '998314',
            quantity: 1,
            unit: 'Sprint',
            rate: currencyCode === 'INR' ? 145000 : 2500,
            discountType: 'percent',
            discountValue: 0,
            taxRate: supplyType === 'export' ? 0 : db.preferences.defaultTaxRate,
          },
        ],
        discountType: 'percent',
        discountValue: 0,
        shippingAmount: 0,
        surchargeLabel: '',
        surchargeAmount: 0,
        applyRoundOff: currencyCode === 'INR',
        payments: [],
        notes: db.preferences.defaultInvoiceNotes,
        terms:
          type === 'quote'
            ? db.preferences.defaultQuoteTerms
            : db.preferences.defaultInvoiceTerms,
        style: {
          ...db.preferences.defaultStyle,
          showUpiQr: currencyCode === 'INR' && type === 'invoice',
        },
        createdByUserId: currentUser?.id,
        createdByName: currentUser?.name,
        createdByRole: currentUser?.roleId,
        senderSnapshot: currentUser
          ? {
              userId: currentUser.id,
              name: currentUser.name,
              title: currentUser.title || currentRole.title,
              email: currentUser.email,
              signatureDataUrl: currentUser.signatureDataUrl || '',
            }
          : undefined,
        approvalStatus:
          currentUser && currentUser.roleId === 'sales_intern'
            ? 'pending_approval'
            : 'approved',
        createdAt: now,
        updatedAt: now,
      };

      setDb((prev) => ({
        ...prev,
        documents: [newDoc, ...prev.documents],
        preferences: {
          ...prev.preferences,
          numbering: {
            ...prev.preferences.numbering,
            nextInvoiceSeq:
              type === 'invoice'
                ? prev.preferences.numbering.nextInvoiceSeq + 1
                : prev.preferences.numbering.nextInvoiceSeq,
            nextQuoteSeq:
              type === 'quote'
                ? prev.preferences.numbering.nextQuoteSeq + 1
                : prev.preferences.numbering.nextQuoteSeq,
          },
        },
      }));

      setActiveNavState(type === 'invoice' ? 'invoices' : 'quotes');
      setEditingDocId(newDoc.id);
      pushToast({
        type: 'success',
        title: `Created ${type === 'invoice' ? 'Invoice' : 'Quotation'} ${number}`,
        description: 'Ready to customize with live preview.',
      });
      return newDoc;
    },
    [currentRole.title, currentUser, db.banks, db.clients, db.company, db.preferences, pushToast],
  );

  const updateDocument = useCallback((doc: BillingDocument) => {
    setDb((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d.id === doc.id ? { ...doc, updatedAt: new Date().toISOString() } : d,
      ),
    }));
  }, []);

  const deleteDocument = useCallback(
    (docId: string) => {
      const target = db.documents.find((d) => d.id === docId);
      setDb((prev) => ({
        ...prev,
        documents: prev.documents.filter((d) => d.id !== docId),
      }));
      if (editingDocId === docId) setEditingDocId(null);
      if (target) {
        pushToast({
          type: 'info',
          title: `Deleted ${target.number}`,
        });
      }
    },
    [db.documents, editingDocId, pushToast],
  );

  const duplicateDocument = useCallback(
    (docId: string): BillingDocument | null => {
      const source = db.documents.find((d) => d.id === docId);
      if (!source) return null;
      const now = new Date().toISOString();
      const seq =
        source.type === 'invoice'
          ? db.preferences.numbering.nextInvoiceSeq
          : db.preferences.numbering.nextQuoteSeq;
      const number = formatDocumentNumber(
        source.type,
        db.preferences.numbering,
        seq,
        todayISO(),
      );
      const clone: BillingDocument = {
        ...source,
        id: generateId(source.type === 'invoice' ? 'inv' : 'qt'),
        number,
        status: 'draft',
        issueDate: todayISO(),
        dueDate: addDaysISO(todayISO(), source.clientSnapshot.paymentTermsDays || 15),
        payments: [],
        items: source.items.map((item) => ({ ...item, id: generateId('li') })),
        convertedFromQuoteId: undefined,
        convertedFromQuoteNumber: undefined,
        convertedToInvoiceId: undefined,
        createdAt: now,
        updatedAt: now,
      };
      setDb((prev) => ({
        ...prev,
        documents: [clone, ...prev.documents],
        preferences: {
          ...prev.preferences,
          numbering: {
            ...prev.preferences.numbering,
            nextInvoiceSeq:
              source.type === 'invoice'
                ? prev.preferences.numbering.nextInvoiceSeq + 1
                : prev.preferences.numbering.nextInvoiceSeq,
            nextQuoteSeq:
              source.type === 'quote'
                ? prev.preferences.numbering.nextQuoteSeq + 1
                : prev.preferences.numbering.nextQuoteSeq,
          },
        },
      }));
      pushToast({
        type: 'success',
        title: `Duplicated as ${number}`,
      });
      return clone;
    },
    [db.documents, db.preferences.numbering, pushToast],
  );

  const convertQuoteToInvoice = useCallback(
    (quoteId: string): BillingDocument | null => {
      const quote = db.documents.find((d) => d.id === quoteId && d.type === 'quote');
      if (!quote) return null;
      const now = new Date().toISOString();
      const issueDate = todayISO();
      const number = formatDocumentNumber(
        'invoice',
        db.preferences.numbering,
        db.preferences.numbering.nextInvoiceSeq,
        issueDate,
      );
      const resolvedDealId =
        quote.dealId ||
        db.deals.find((dl) => dl.linkedQuoteId === quote.id)?.id;
      const invoice: BillingDocument = {
        ...quote,
        id: generateId('inv'),
        type: 'invoice',
        number,
        status: 'draft',
        issueDate,
        dueDate: addDaysISO(issueDate, quote.clientSnapshot.paymentTermsDays || 15),
        payments: [],
        items: quote.items.map((item) => ({ ...item, id: generateId('li') })),
        terms: db.preferences.defaultInvoiceTerms,
        style: {
          ...quote.style,
          showUpiQr: quote.currencyCode === 'INR',
        },
        dealId: resolvedDealId,
        convertedFromQuoteId: quote.id,
        convertedFromQuoteNumber: quote.number,
        createdAt: now,
        updatedAt: now,
      };

      setDb((prev) => {
        const linkedDealId =
          resolvedDealId ||
          prev.deals.find((dl) => dl.linkedQuoteId === quote.id)?.id;

        const nextDeals = linkedDealId
          ? prev.deals.map((dl) =>
              dl.id === linkedDealId
                ? {
                    ...dl,
                    stage: 'won' as DealStage,
                    probabilityPct: 100,
                    linkedInvoiceId: invoice.id,
                    linkedInvoiceNumber: invoice.number,
                    updatedAt: now,
                    activities: [
                      {
                        id: generateId('act'),
                        type: 'invoice_created' as const,
                        message: `Quote ${quote.number} accepted → Invoice ${invoice.number} auto-created (Deal marked Won).`,
                        actorName: currentUser?.name || 'Automation Engine',
                        timestamp: now,
                      },
                      ...dl.activities,
                    ],
                  }
                : dl,
            )
          : prev.deals;

        const nextRuns = linkedDealId
          ? [
              {
                id: generateId('run'),
                ruleId: 'rule_quote_invoice',
                ruleName: 'Auto-Convert Accepted Quote → Invoice',
                entityLabel: `${quote.number} → ${invoice.number}`,
                status: 'succeeded' as const,
                detail: 'Created sequential invoice & moved linked CRM Deal to Won.',
                executedAt: now,
              },
              ...prev.automationRuns,
            ]
          : prev.automationRuns;

        return {
          ...prev,
          deals: nextDeals,
          automationRuns: nextRuns,
          documents: [
            invoice,
            ...prev.documents.map((d) =>
              d.id === quote.id
                ? { ...d, status: 'accepted' as DocumentStatus, convertedToInvoiceId: invoice.id, updatedAt: now }
                : d,
            ),
          ],
          preferences: {
            ...prev.preferences,
            numbering: {
              ...prev.preferences.numbering,
              nextInvoiceSeq: prev.preferences.numbering.nextInvoiceSeq + 1,
            },
          },
        };
      });

      setActiveNavState('invoices');
      setEditingDocId(invoice.id);
      pushToast({
        type: 'success',
        title: `Converted to Invoice ${number}`,
        description: `Source quotation ${quote.number} marked as Accepted.`,
      });
      return invoice;
    },
    [currentUser?.name, db.documents, db.preferences.defaultInvoiceTerms, db.preferences.numbering, pushToast],
  );

  const setDocumentStatus = useCallback(
    (docId: string, status: DocumentStatus) => {
      setDb((prev) => ({
        ...prev,
        documents: prev.documents.map((d) =>
          d.id === docId ? { ...d, status, updatedAt: new Date().toISOString() } : d,
        ),
      }));
      pushToast({ type: 'success', title: `Status updated to ${status.toUpperCase()}` });
    },
    [pushToast],
  );

  const recordPayment = useCallback(
    (docId: string, payment: Omit<PaymentRecord, 'id'>) => {
      const record: PaymentRecord = { ...payment, id: generateId('pay') };
      setDb((prev) => {
        const targetDoc = prev.documents.find((d) => d.id === docId);
        let settledStatus: DocumentStatus = 'partial';
        const nextDocs = prev.documents.map((d) => {
          if (d.id !== docId) return d;
          const nextPayments = [...(d.payments || []), record];
          const nextDoc = { ...d, payments: nextPayments, updatedAt: new Date().toISOString() };
          const totals = calculateDocumentTotals(nextDoc);
          settledStatus =
            totals.totalPaid >= totals.grandTotal - 0.009 ? 'paid' : 'partial';
          return { ...nextDoc, status: settledStatus };
        });

        const linkedDealId =
          targetDoc?.dealId ||
          prev.deals.find((dl) => dl.linkedInvoiceId === docId)?.id;

        const nextDeals = linkedDealId
          ? prev.deals.map((dl) =>
              dl.id === linkedDealId
                ? {
                    ...dl,
                    stage: settledStatus === 'paid' ? ('won' as DealStage) : dl.stage,
                    probabilityPct: settledStatus === 'paid' ? 100 : dl.probabilityPct,
                    updatedAt: new Date().toISOString(),
                    activities: [
                      {
                        id: generateId('act'),
                        type: 'invoice_created' as const,
                        message: `Payment of ${targetDoc?.currencyCode || 'INR'} ${payment.amount.toLocaleString('en-IN')} recorded on ${targetDoc?.number || 'invoice'} (${settledStatus.toUpperCase()}).`,
                        actorName: currentUser?.name || 'Finance',
                        timestamp: new Date().toISOString(),
                      },
                      ...dl.activities,
                    ],
                  }
                : dl,
            )
          : prev.deals;

        return { ...prev, documents: nextDocs, deals: nextDeals };
      });
      pushToast({
        type: 'success',
        title: 'Payment recorded',
        description: `Added payment on ${payment.date}.`,
      });
    },
    [currentUser?.name, pushToast],
  );

  const deletePayment = useCallback(
    (docId: string, paymentId: string) => {
      setDb((prev) => ({
        ...prev,
        documents: prev.documents.map((d) => {
          if (d.id !== docId) return d;
          const nextPayments = (d.payments || []).filter((p) => p.id !== paymentId);
          const nextDoc = { ...d, payments: nextPayments, updatedAt: new Date().toISOString() };
          const totals = calculateDocumentTotals(nextDoc);
          const nextStatus: DocumentStatus =
            totals.totalPaid >= totals.grandTotal - 0.009
              ? 'paid'
              : totals.totalPaid > 0
                ? 'partial'
                : 'sent';
          return { ...nextDoc, status: nextStatus };
        }),
      }));
      pushToast({ type: 'info', title: 'Payment entry removed' });
    },
    [pushToast],
  );

  const saveClient = useCallback(
    (input: Omit<Client, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): Client => {
      const now = new Date().toISOString();
      if (input.id) {
        const updated: Client = {
          ...input,
          id: input.id,
          createdAt: db.clients.find((c) => c.id === input.id)?.createdAt || now,
          updatedAt: now,
        };
        setDb((prev) => ({
          ...prev,
          clients: prev.clients.map((c) => (c.id === input.id ? updated : c)),
        }));
        pushToast({ type: 'success', title: `Updated client "${updated.name}"` });
        return updated;
      }
      const created: Client = { ...input, id: generateId('cli'), createdAt: now, updatedAt: now };
      setDb((prev) => ({ ...prev, clients: [created, ...prev.clients] }));
      pushToast({ type: 'success', title: `Added client "${created.name}"` });
      return created;
    },
    [db.clients, pushToast],
  );

  const importClients = useCallback(
    (items: Omit<Client, 'id' | 'createdAt' | 'updatedAt'>[]) => {
      const now = new Date().toISOString();
      const created = items.map((i) => ({ ...i, id: generateId('cli'), createdAt: now, updatedAt: now }));
      setDb((prev) => ({ ...prev, clients: [...created, ...prev.clients] }));
      pushToast({ type: 'success', title: `Imported ${created.length} clients` });
    },
    [pushToast],
  );

  const deleteClient = useCallback(
    (clientId: string) => {
      setDb((prev) => ({ ...prev, clients: prev.clients.filter((c) => c.id !== clientId) }));
      pushToast({ type: 'info', title: 'Client removed (historical invoices preserved)' });
    },
    [pushToast],
  );

  const saveCatalogItem = useCallback(
    (input: Omit<CatalogItem, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }): CatalogItem => {
      const now = new Date().toISOString();
      if (input.id) {
        const updated: CatalogItem = {
          ...input,
          id: input.id,
          createdAt: db.catalog.find((i) => i.id === input.id)?.createdAt || now,
          updatedAt: now,
        };
        setDb((prev) => ({
          ...prev,
          catalog: prev.catalog.map((i) => (i.id === input.id ? updated : i)),
        }));
        pushToast({ type: 'success', title: `Updated "${updated.name}"` });
        return updated;
      }
      const created: CatalogItem = { ...input, id: generateId('cat'), createdAt: now, updatedAt: now };
      setDb((prev) => ({ ...prev, catalog: [created, ...prev.catalog] }));
      pushToast({ type: 'success', title: `Added "${created.name}" to catalog` });
      return created;
    },
    [db.catalog, pushToast],
  );

  const deleteCatalogItem = useCallback(
    (itemId: string) => {
      setDb((prev) => ({ ...prev, catalog: prev.catalog.filter((i) => i.id !== itemId) }));
      pushToast({ type: 'info', title: 'Service item deleted' });
    },
    [pushToast],
  );

  const saveBankAccount = useCallback(
    (input: Omit<BankAccount, 'id'> & { id?: string }): BankAccount => {
      if (input.id) {
        const updated: BankAccount = { ...input, id: input.id };
        setDb((prev) => ({
          ...prev,
          banks: prev.banks.map((b) =>
            b.id === input.id
              ? updated
              : input.isDefault
                ? { ...b, isDefault: false }
                : b,
          ),
        }));
        pushToast({ type: 'success', title: `Updated bank account "${updated.label}"` });
        return updated;
      }
      const created: BankAccount = {
        ...input,
        id: generateId('bank'),
        isDefault: input.isDefault || db.banks.length === 0,
      };
      setDb((prev) => ({
        ...prev,
        banks: [
          ...prev.banks.map((b) => (created.isDefault ? { ...b, isDefault: false } : b)),
          created,
        ],
      }));
      pushToast({ type: 'success', title: `Added bank account "${created.label}"` });
      return created;
    },
    [db.banks.length, pushToast],
  );

  const setDefaultBank = useCallback(
    (bankId: string) => {
      setDb((prev) => ({
        ...prev,
        banks: prev.banks.map((b) => ({ ...b, isDefault: b.id === bankId })),
      }));
      pushToast({ type: 'success', title: 'Default bank account updated' });
    },
    [pushToast],
  );

  const deleteBankAccount = useCallback(
    (bankId: string) => {
      setDb((prev) => {
        const remaining = prev.banks.filter((b) => b.id !== bankId);
        if (remaining.length > 0 && !remaining.some((b) => b.isDefault)) {
          remaining[0] = { ...remaining[0], isDefault: true };
        }
        return { ...prev, banks: remaining };
      });
      pushToast({ type: 'info', title: 'Bank account removed' });
    },
    [pushToast],
  );

  const login = useCallback(
    (email: string, password: string): { ok: boolean; error?: string } => {
      const normalized = email.trim().toLowerCase();
      const user = db.users.find((u) => u.email.toLowerCase() === normalized);
      if (!user) {
        return { ok: false, error: 'No account found with that email address.' };
      }
      if (!user.isActive) {
        return { ok: false, error: 'This account has been deactivated by an Admin.' };
      }
      if (user.password !== password) {
        return { ok: false, error: 'Incorrect password. Please try again.' };
      }
      setSessionUserId(user.id);
      try {
        sessionStorage.setItem(SESSION_KEY, user.id);
      } catch {
        // Ignore storage error
      }
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) =>
          u.id === user.id ? { ...u, lastLoginAt: new Date().toISOString() } : u,
        ),
      }));
      setActiveNavState('dashboard');
      setEditingDocId(null);
      pushToast({
        type: 'success',
        title: `Welcome, ${user.name}`,
        description: `Signed in as ${getRole(user).title}`,
      });
      return { ok: true };
    },
    [db.users, pushToast],
  );

  const logout = useCallback(() => {
    setSessionUserId(null);
    setEditingDocId(null);
    setActiveNavState('dashboard');
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage error
    }
    pushToast({ type: 'info', title: 'Signed out safely' });
  }, [pushToast]);

  const updateMyProfile = useCallback(
    (patch: {
      name: string;
      email: string;
      phone: string;
      title: string;
      avatarDataUrl?: string;
      signatureDataUrl?: string;
      newPassword?: string;
    }) => {
      if (!currentUser) return;
      const initials = patch.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('');

      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          if (u.id !== currentUser.id) return u;
          return {
            ...u,
            name: patch.name.trim() || u.name,
            email: patch.email.trim() || u.email,
            phone: patch.phone.trim(),
            title: patch.title.trim() || u.title,
            avatarInitials: initials || u.avatarInitials,
            avatarDataUrl: patch.avatarDataUrl ?? u.avatarDataUrl,
            signatureDataUrl: patch.signatureDataUrl ?? u.signatureDataUrl,
            password: patch.newPassword?.trim() ? patch.newPassword.trim() : u.password,
          };
        }),
        // Keep sender snapshot in sync for DRAFT/active docs owned by this user
        documents: prev.documents.map((d) => {
          if (d.createdByUserId !== currentUser.id || d.status === 'paid') return d;
          return {
            ...d,
            createdByName: patch.name.trim() || d.createdByName,
            senderSnapshot: {
              userId: currentUser.id,
              name: patch.name.trim() || currentUser.name,
              title: patch.title.trim() || currentUser.title,
              email: patch.email.trim() || currentUser.email,
              signatureDataUrl: patch.signatureDataUrl ?? currentUser.signatureDataUrl ?? '',
            },
          };
        }),
      }));
      pushToast({
        type: 'success',
        title: 'Personal profile & signature saved',
        description: 'Draft quotes & invoices now display your updated signature.',
      });
    },
    [currentUser, pushToast],
  );

  const toggleRolePermission = useCallback(
    (roleId: RoleId, perm: Permission) => {
      if (!canEditRolePermissions(currentUser, roleId)) {
        pushToast({ type: 'error', title: 'Not authorized to modify this role' });
        return;
      }
      if (perm === 'view_emergency_credentials' || perm === 'manage_database') {
        pushToast({ type: 'warning', title: 'Core security permissions are locked to Admin' });
        return;
      }
      setDb((prev) => {
        const current = getEffectivePermissions(roleId, prev.rolePermissionOverrides);
        const exists = current.includes(perm);
        const nextList = exists ? current.filter((p) => p !== perm) : [...current, perm];
        return {
          ...prev,
          rolePermissionOverrides: {
            ...(prev.rolePermissionOverrides ?? {}),
            [roleId]: nextList,
          },
        };
      });
      pushToast({ type: 'success', title: `Updated permission for ${roleId.replace('_', ' ')}` });
    },
    [currentUser, pushToast],
  );

  const addTask = useCallback(
    (input: Omit<SalesTask, 'id' | 'createdAt' | 'assignedByUserId' | 'assignedByName'>) => {
      if (!currentUser) return;
      const task: SalesTask = {
        ...input,
        id: generateId('tsk'),
        assignedByUserId: currentUser.id,
        assignedByName: currentUser.name,
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({ ...prev, tasks: [task, ...prev.tasks] }));
      pushToast({ type: 'success', title: `Assigned "${task.title}" to ${task.assigneeName}` });
    },
    [currentUser, pushToast],
  );

  const updateTaskStatus = useCallback(
    (taskId: string, status: SalesTask['status']) => {
      setDb((prev) => ({
        ...prev,
        tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, status } : t)),
      }));
      pushToast({ type: 'success', title: `Task marked ${status.replace('_', ' ').toUpperCase()}` });
    },
    [pushToast],
  );

  const deleteTask = useCallback(
    (taskId: string) => {
      setDb((prev) => ({ ...prev, tasks: prev.tasks.filter((t) => t.id !== taskId) }));
      pushToast({ type: 'info', title: 'Task removed' });
    },
    [pushToast],
  );

  const saveTeamUser = useCallback(
    (input: Omit<TeamUser, 'id' | 'createdAt' | 'avatarInitials'> & { id?: string }) => {
      const initials = input.name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join('');
      if (input.id) {
        setDb((prev) => ({
          ...prev,
          users: prev.users.map((u) =>
            u.id === input.id
              ? { ...u, ...input, avatarInitials: initials || u.avatarInitials }
              : u,
          ),
        }));
        pushToast({ type: 'success', title: `Updated ${input.name}'s access` });
        return;
      }
      const created: TeamUser = {
        ...input,
        id: generateId('usr'),
        avatarInitials: initials || 'PX',
        createdAt: new Date().toISOString(),
      };
      setDb((prev) => ({ ...prev, users: [...prev.users, created] }));
      pushToast({ type: 'success', title: `Created account for ${created.name}` });
    },
    [pushToast],
  );

  const toggleTeamUserActive = useCallback(
    (userId: string) => {
      if (userId === sessionUserId) {
        pushToast({ type: 'warning', title: 'You cannot deactivate your own active session' });
        return;
      }
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === userId ? { ...u, isActive: !u.isActive } : u)),
      }));
      pushToast({ type: 'info', title: 'Account status updated' });
    },
    [pushToast, sessionUserId],
  );

  const deleteTeamUser = useCallback(
    (userId: string) => {
      if (userId === sessionUserId) {
        pushToast({ type: 'warning', title: 'Cannot delete the currently logged-in user' });
        return;
      }
      setDb((prev) => ({ ...prev, users: prev.users.filter((u) => u.id !== userId) }));
      pushToast({ type: 'info', title: 'Team member removed' });
    },
    [pushToast, sessionUserId],
  );

  const approveDocument = useCallback(
    (docId: string) => {
      setDb((prev) => ({
        ...prev,
        documents: prev.documents.map((d) =>
          d.id === docId
            ? {
                ...d,
                approvalStatus: 'approved',
                approvedByName: currentUser?.name || 'Admin',
                updatedAt: new Date().toISOString(),
              }
            : d,
        ),
      }));
      pushToast({ type: 'success', title: 'Document approved for sending' });
    },
    [currentUser?.name, pushToast],
  );

  const updateCompany = useCallback(
    (company: CompanyProfile) => {
      setDb((prev) => ({ ...prev, company }));
      pushToast({ type: 'success', title: 'Company profile saved' });
    },
    [pushToast],
  );

  const updateProductPlan = useCallback(
    (productId: string, plan: ProductPlan) => {
      setDb((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId
            ? { ...p, plans: p.plans.map((pl) => (pl.id === plan.id ? plan : pl)) }
            : p,
        ),
      }));
      pushToast({ type: 'success', title: `Updated plan "${plan.name}"` });
    },
    [pushToast],
  );

  const triggerSubscriptionPurchase = useCallback(
    (input: {
      productId: string;
      planId: string;
      subscriberName: string;
      subscriberEmail: string;
      subscriberPhone?: string;
      gstin?: string;
      stateCode: string;
      stateName: string;
      country: string;
      isInternational: boolean;
      currencyCode: string;
      channel: PurchaseChannel;
      externalTransactionId?: string;
    }) => {
      const product = db.products.find((p) => p.id === input.productId);
      const plan = product?.plans.find((pl) => pl.id === input.planId);
      if (!product || !plan) return null;

      const startDate = todayISO();
      const amount = input.currencyCode === 'INR' ? plan.priceInr : plan.priceUsd;
      const txnId =
        input.externalTransactionId?.trim() ||
        (product.code === 'vakxo'
          ? `pay_VX${Date.now().toString(36).toUpperCase()}`
          : `GPA.${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(10000 + Math.random() * 90000)}`);

      const newSub: Subscription = {
        id: generateId('sub'),
        productId: product.id,
        productCode: product.code,
        planId: plan.id,
        planName: plan.name,
        subscriberName: input.subscriberName.trim(),
        subscriberEmail: input.subscriberEmail.trim(),
        subscriberPhone: input.subscriberPhone?.trim() || '',
        gstin: input.gstin?.trim().toUpperCase() || '',
        stateName: input.isInternational ? 'Outside India (Export)' : input.stateName,
        stateCode: input.isInternational ? '96' : input.stateCode,
        country: input.isInternational ? input.country || 'United States' : 'India',
        isInternational: input.isInternational,
        currencyCode: input.currencyCode,
        amount,
        gstRate: input.isInternational ? 0 : plan.gstRate,
        billingCycle: plan.billingCycle,
        channel: input.channel,
        externalTransactionId: txnId,
        status: 'active',
        startDate,
        nextRenewalDate: addDaysISO(startDate, plan.billingCycle === 'yearly' ? 365 : 30),
        autoSendInvoice: true,
        invoicesGeneratedCount: 1,
        createdAt: new Date().toISOString(),
      };

      const { invoice, emailLog, nextSeq } = buildSubscriptionInvoiceAndEmail({
        subscription: newSub,
        product,
        company: db.company,
        banks: db.banks,
        numbering: db.preferences.numbering,
        automation: db.automation,
        issueDate: startDate,
      });

      newSub.lastInvoiceId = invoice.id;
      newSub.lastInvoiceNumber = invoice.number;

      setDb((prev) => ({
        ...prev,
        subscriptions: [newSub, ...prev.subscriptions],
        documents: [invoice, ...prev.documents],
        emailLogs: [emailLog, ...prev.emailLogs],
        preferences: {
          ...prev.preferences,
          numbering: {
            ...prev.preferences.numbering,
            nextInvoiceSeq: nextSeq,
          },
        },
      }));

      pushToast({
        type: 'success',
        title: `${product.name} invoice ${invoice.number} auto-created`,
        description: `Email ${emailLog.status === 'sent' ? 'dispatched' : 'queued'} to ${newSub.subscriberEmail}`,
      });
      return { subscription: newSub, invoice };
    },
    [db.automation, db.banks, db.company, db.preferences.numbering, db.products, pushToast],
  );

  const renewSubscription = useCallback(
    (subscriptionId: string) => {
      const sub = db.subscriptions.find((s) => s.id === subscriptionId);
      if (!sub) return;
      const product = db.products.find((p) => p.id === sub.productId);
      if (!product) return;

      const txnId =
        sub.productCode === 'vakxo'
          ? `pay_VXRN${Date.now().toString(36).toUpperCase()}`
          : `GPA.RN-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(10000 + Math.random() * 90000)}`;

      const updatedSubBase: Subscription = {
        ...sub,
        status: 'active',
        externalTransactionId: txnId,
        nextRenewalDate: addDaysISO(todayISO(), sub.billingCycle === 'yearly' ? 365 : 30),
        invoicesGeneratedCount: sub.invoicesGeneratedCount + 1,
      };

      const { invoice, emailLog, nextSeq } = buildSubscriptionInvoiceAndEmail({
        subscription: updatedSubBase,
        product,
        company: db.company,
        banks: db.banks,
        numbering: db.preferences.numbering,
        automation: db.automation,
        issueDate: todayISO(),
      });

      updatedSubBase.lastInvoiceId = invoice.id;
      updatedSubBase.lastInvoiceNumber = invoice.number;

      setDb((prev) => ({
        ...prev,
        subscriptions: prev.subscriptions.map((s) =>
          s.id === sub.id ? updatedSubBase : s,
        ),
        documents: [invoice, ...prev.documents],
        emailLogs: [emailLog, ...prev.emailLogs],
        preferences: {
          ...prev.preferences,
          numbering: {
            ...prev.preferences.numbering,
            nextInvoiceSeq: nextSeq,
          },
        },
      }));

      pushToast({
        type: 'success',
        title: `Renewal invoice ${invoice.number} sent`,
        description: `Auto-emailed to ${sub.subscriberEmail}`,
      });
    },
    [db.automation, db.banks, db.company, db.preferences.numbering, db.products, db.subscriptions, pushToast],
  );

  const setSubscriptionStatus = useCallback(
    (subscriptionId: string, status: Subscription['status']) => {
      setDb((prev) => ({
        ...prev,
        subscriptions: prev.subscriptions.map((s) =>
          s.id === subscriptionId ? { ...s, status } : s,
        ),
      }));
      pushToast({ type: 'info', title: `Subscription marked ${status.toUpperCase()}` });
    },
    [pushToast],
  );

  const resendInvoiceEmail = useCallback(
    (invoiceId: string, overrideEmail?: string) => {
      const inv = db.documents.find((d) => d.id === invoiceId);
      if (!inv) return;
      const to = (overrideEmail || inv.clientSnapshot.email || '').trim();
      if (!to) {
        pushToast({ type: 'error', title: 'No recipient email found on this invoice' });
        return;
      }
      const totals = calculateDocumentTotals(inv);
      const emailLog = {
        id: generateId('eml'),
        invoiceId: inv.id,
        invoiceNumber: inv.number,
        recipientEmail: to,
        recipientName: inv.clientSnapshot.name || 'Customer',
        productCode:
          inv.revenueStream === 'vakxo' || inv.revenueStream === 'krocpdf'
            ? inv.revenueStream
            : undefined,
        planName: inv.planName,
        subject: `Invoice #${inv.number} from ${db.company.legalName}`,
        channel: inv.purchaseChannel || 'manual',
        status: 'sent' as const,
        mode: 'local_preview' as const,
        provider: db.automation.emailProvider,
        sentAt: new Date().toISOString(),
        amount: totals.grandTotal,
        currencyCode: inv.currencyCode,
        bodyText: `Hi ${inv.clientSnapshot.name || 'Customer'},\n\nPlease find your invoice #${inv.number} from ${db.company.legalName}.\nTotal Amount: ${inv.currencyCode} ${totals.grandTotal.toFixed(2)}\n\nThank you for your business!\n${db.company.legalName}`,
      };
      setDb((prev) => ({
        ...prev,
        emailLogs: [emailLog, ...prev.emailLogs],
        documents: prev.documents.map((d) =>
          d.id === invoiceId
            ? {
                ...d,
                emailDeliveryStatus: 'sent',
                lastEmailedAt: emailLog.sentAt,
                lastEmailedTo: to,
              }
            : d,
        ),
      }));
      pushToast({
        type: 'success',
        title: `Invoice ${inv.number} queued for ${to}`,
        description: 'View full preview inside Auto-Email & Webhooks.',
      });
    },
    [db.automation.emailProvider, db.company.legalName, db.documents, pushToast],
  );

  const updateAutomation = useCallback(
    (patch: Partial<AutomationSettings>) => {
      setDb((prev) => ({ ...prev, automation: { ...prev.automation, ...patch } }));
      pushToast({ type: 'success', title: 'Automation settings updated' });
    },
    [pushToast],
  );

  // ---------------- CRM, Scraping, Pipeline & Zero-LLM Automation Actions ----------------
  const createQuoteFromDeal = useCallback(
    (dealId: string): BillingDocument | null => {
      const deal = db.deals.find((d) => d.id === dealId);
      if (!deal) return null;
      const now = new Date().toISOString();
      const issueDate = todayISO();
      const seq = db.preferences.numbering.nextQuoteSeq;
      const number = formatDocumentNumber('quote', db.preferences.numbering, seq, issueDate);
      const defaultBank = db.banks.find((b) => b.isDefault) ?? db.banks[0] ?? null;

      const quote: BillingDocument = {
        id: generateId('qt'),
        type: 'quote',
        number,
        status: 'draft',
        issueDate,
        dueDate: addDaysISO(issueDate, 30),
        poNumber: '',
        projectTitle: deal.title,
        currencyCode: deal.currencyCode || 'INR',
        taxMode: 'exclusive',
        gstSupplyType: 'intra_state',
        placeOfSupplyStateName: db.company.stateName,
        placeOfSupplyStateCode: db.company.stateCode,
        reverseCharge: false,
        clientId: deal.clientId || null,
        clientSnapshot: {
          name: deal.accountName,
          contactPerson: deal.contactName,
          email: deal.contactEmail,
          phone: '',
          gstin: '',
          pan: '',
          addressLine1: '',
          addressLine2: '',
          city: '',
          stateName: db.company.stateName,
          stateCode: db.company.stateCode,
          postalCode: '',
          country: 'India',
          isInternational: false,
          defaultCurrency: 'INR',
          paymentTermsDays: 15,
        },
        sellerSnapshot: { ...db.company },
        bankId: defaultBank?.id ?? null,
        bankSnapshot: defaultBank
          ? {
              label: defaultBank.label,
              accountHolder: defaultBank.accountHolder,
              bankName: defaultBank.bankName,
              branch: defaultBank.branch,
              accountNumber: defaultBank.accountNumber,
              ifscCode: defaultBank.ifscCode,
              swiftCode: defaultBank.swiftCode,
              accountType: defaultBank.accountType,
              upiId: defaultBank.upiId,
              currencyCode: defaultBank.currencyCode,
            }
          : null,
        items: [
          {
            id: generateId('li'),
            name: deal.title,
            description: `Proposal generated from CRM Deal (${deal.revenueStream.toUpperCase()}).`,
            hsnSac: deal.revenueStream === 'services' ? '998314' : '998434',
            quantity: 1,
            unit: 'Project',
            rate: Math.round(deal.valueInr / 1.18),
            discountType: 'percent',
            discountValue: 0,
            taxRate: 18,
          },
        ],
        discountType: 'percent',
        discountValue: 0,
        shippingAmount: 0,
        surchargeLabel: '',
        surchargeAmount: 0,
        applyRoundOff: true,
        payments: [],
        notes: db.preferences.defaultInvoiceNotes,
        terms: db.preferences.defaultQuoteTerms,
        style: { ...db.preferences.defaultStyle, showUpiQr: false },
        dealId: deal.id,
        revenueStream: deal.revenueStream,
        purchaseChannel: 'manual',
        createdByUserId: currentUser?.id ?? deal.ownerUserId,
        createdByName: currentUser?.name ?? deal.ownerName,
        createdByRole: currentUser?.roleId,
        senderSnapshot: {
          userId: currentUser?.id ?? deal.ownerUserId,
          name: currentUser?.name ?? deal.ownerName,
          title: currentUser?.title ?? currentRole.title,
          email: currentUser?.email ?? '',
          signatureDataUrl: currentUser?.signatureDataUrl || '',
        },
        approvalStatus: currentUser?.roleId === 'sales_intern' ? 'pending_approval' : 'approved',
        createdAt: now,
        updatedAt: now,
      };

      setDb((prev) => ({
        ...prev,
        documents: [quote, ...prev.documents],
        deals: prev.deals.map((d) =>
          d.id === deal.id
            ? {
                ...d,
                linkedQuoteId: quote.id,
                linkedQuoteNumber: quote.number,
                updatedAt: now,
                activities: [
                  {
                    id: generateId('act'),
                    type: 'quote_created',
                    message: `Auto-drafted Quotation ${quote.number} (bound to ${quote.senderSnapshot?.name || 'sender'} signature).`,
                    actorName: currentUser?.name || 'Automation Engine',
                    timestamp: now,
                  },
                  ...d.activities,
                ],
              }
            : d,
        ),
        automationRuns: [
          {
            id: generateId('run'),
            ruleId: 'rule_proposal_quote',
            ruleName: 'Auto-Draft Quotation on Proposal Stage',
            entityLabel: `${deal.accountName} → ${quote.number}`,
            status: 'succeeded',
            detail: `Drafted quotation bound to ${quote.senderSnapshot?.name || 'sender'} signature.`,
            executedAt: now,
          },
          ...prev.automationRuns,
        ],
        preferences: {
          ...prev.preferences,
          numbering: {
            ...prev.preferences.numbering,
            nextQuoteSeq: prev.preferences.numbering.nextQuoteSeq + 1,
          },
        },
      }));

      pushToast({
        type: 'success',
        title: `Drafted Quotation ${number}`,
        description: `Synced directly from CRM Deal "${deal.title}".`,
      });
      return quote;
    },
    [currentRole.title, currentUser, db.banks, db.company, db.deals, db.preferences, pushToast],
  );

  const launchScrapingJob = useCallback(
    (params: {
      source: 'apollo_api' | 'gmaps_bulk' | 'gmb_extension';
      keyword: string;
      location: string;
      industry: string;
      missingWebsiteOnly: boolean;
      targetCount: number;
    }) => {
      const jobId = generateId('job');
      const now = new Date().toISOString();
      const job: ScrapingJob = {
        id: jobId,
        source: params.source,
        label: `${params.source === 'apollo_api' ? 'Apollo B2B' : params.source === 'gmb_extension' ? 'GMB Sync' : 'Outscraper'} — ${params.keyword}`,
        keyword: params.keyword,
        location: params.location,
        status: 'running',
        totalTarget: params.targetCount,
        totalScraped: 0,
        totalDeduped: 0,
        totalVerified: 0,
        createdByUserId: currentUser?.id || 'usr_admin_01',
        createdByName: currentUser?.name || 'System',
        createdAt: now,
      };
      setDb((prev) => ({ ...prev, scrapingJobs: [job, ...prev.scrapingJobs] }));
      pushToast({
        type: 'info',
        title: `Queued "${params.keyword}"`,
        description: 'Zero-LLM hygiene, MX check, dedup & scoring pipeline started.',
      });

      // Simulate asynchronous BullMQ worker completion cleanly
      window.setTimeout(() => {
        setDb((prev) => {
          const reps = prev.users.filter((u) =>
            ['sales_executive', 'senior_sales', 'sales_intern'].includes(u.roleId) && u.isActive,
          );
          let cursor = prev.roundRobinCursor;
          const samples = [
            { co: `${params.keyword.split(' ')[0] || 'Prime'} Care Studio`, contact: 'Dr. Vikram Seth', title: 'Founder & Owner', missing: params.missingWebsiteOnly || params.source !== 'apollo_api', rating: 4.8, reviews: 96, domain: '' },
            { co: `${params.location.split(',')[0] || 'Metro'} Tech Solutions`, contact: 'Sneha Kulkarni', title: 'CTO', missing: false, rating: 4.5, reviews: 42, domain: `${(params.keyword.replace(/\W+/g, '').slice(0, 8) || 'metro').toLowerCase()}labs.in` },
            { co: `Apex ${params.industry || 'Digital'} Group`, contact: 'Rohit Bansal', title: 'Director', missing: params.missingWebsiteOnly, rating: 4.7, reviews: 68, domain: params.missingWebsiteOnly ? '' : `apex${Math.floor(10 + Math.random() * 89)}.in` },
          ];

          const incoming: Lead[] = samples.map((s, idx) => {
            const { owner, nextCursor } = pickRoundRobinOwner(reps, cursor);
            cursor = nextCursor;
            const email = s.domain
              ? `${s.contact.split(' ')[0].toLowerCase()}@${s.domain}`
              : `contact${Math.floor(100 + Math.random() * 899)}@${s.co.toLowerCase().replace(/\W+/g, '').slice(0, 10)}.in`;
            const isValid = isValidEmailSyntax(email);
            const scored = scoreLeadDeterministic({
              missingWebsite: s.missing,
              gmbReviewCount: s.reviews,
              gmbRating: s.rating,
              emailStatus: isValid ? 'mx_valid' : 'unverified',
              phoneValid: true,
              industry: params.industry,
              jobTitle: s.title,
            });
            return {
              id: generateId(`ld${idx}`),
              source: params.source,
              scrapingJobId: jobId,
              ownerUserId: owner?.id ?? currentUser?.id,
              ownerName: owner?.name ?? currentUser?.name,
              companyName: s.co,
              contactName: s.contact,
              jobTitle: s.title,
              industry: params.industry || 'Technology',
              employeeBand: '11-50',
              email,
              phone: `+91 98${Math.floor(100 + Math.random() * 899)} ${Math.floor(10000 + Math.random() * 89999)}`,
              website: s.missing ? '' : `https://${s.domain}`,
              domain: normalizeDomain(s.domain),
              linkedinUrl: params.source === 'apollo_api' ? `https://linkedin.com/in/${s.contact.toLowerCase().replace(/\W+/g, '-')}` : '',
              city: params.location.split(',')[0] || 'New Delhi',
              stateName: 'Delhi',
              stateCode: '07',
              country: 'India',
              techStack: s.missing ? [] : ['WordPress'],
              gmbPlaceId: params.source === 'apollo_api' ? undefined : `ChIJ_${jobId}_${idx}`,
              gmbCategory: params.industry,
              gmbRating: params.source === 'apollo_api' ? undefined : s.rating,
              gmbReviewCount: params.source === 'apollo_api' ? undefined : s.reviews,
              missingWebsite: s.missing,
              dedupFingerprint: computeDedupFingerprint({
                domain: s.domain,
                email,
                companyName: s.co,
                city: params.location,
                gmbPlaceId: params.source === 'apollo_api' ? undefined : `ChIJ_${jobId}_${idx}`,
              }),
              emailStatus: isValid ? 'mx_valid' : 'unverified',
              phoneValid: true,
              leadScore: scored.score,
              scoreReasons: scored.reasons,
              status: 'enriched',
              doNotContact: false,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
            };
          });

          const { merged, addedCount, dedupedCount } = deduplicateIncomingLeads(prev.leads, incoming);

          // Queue Sellbird-style outbox draft for the highest-scoring new lead
          const topLead = incoming.sort((a, b) => b.leadScore - a.leadScore)[0];
          const newOutbox: OutboxMessage[] = topLead
            ? [
                {
                  id: generateId('obx'),
                  leadId: topLead.id,
                  recipientName: topLead.contactName,
                  recipientEmail: topLead.email,
                  companyName: topLead.companyName,
                  channel: 'email',
                  stepLabel: 'Step 1 · Auto-Queued Outreach',
                  subject: renderOutreachTemplate(
                    topLead.missingWebsite
                      ? 'Turning {{company}}’s {{reviews}} reviews into online bookings'
                      : 'Quick growth idea for {{company}}',
                    topLead,
                    topLead.ownerName || 'Pathixo Team',
                  ),
                  body: renderOutreachTemplate(
                    'Hi {{firstName}},\n\nI came across {{company}} in {{city}} and wanted to share a tailored idea from Pathixo Private Limited.\n\nWould a quick 5-minute walkthrough be helpful?\n\nBest,\n{{senderName}}\nPathixo Private Limited',
                    topLead,
                    topLead.ownerName || 'Pathixo Team',
                  ),
                  status: 'pending_approval',
                  ownerName: topLead.ownerName || 'Sales Team',
                  createdAt: new Date().toISOString(),
                },
                ...prev.outbox,
              ]
            : prev.outbox;

          return {
            ...prev,
            leads: merged,
            outbox: newOutbox,
            roundRobinCursor: cursor,
            scrapingJobs: prev.scrapingJobs.map((j) =>
              j.id === jobId
                ? {
                    ...j,
                    status: 'completed',
                    totalScraped: addedCount + dedupedCount,
                    totalDeduped: dedupedCount,
                    totalVerified: addedCount,
                    completedAt: new Date().toISOString(),
                  }
                : j,
            ),
            automationRuns: [
              {
                id: generateId('run'),
                ruleId: 'rule_gmb_route',
                ruleName: 'Zero-LLM Ingestion & Round-Robin Router',
                entityLabel: `${job.label} (+${addedCount} leads)`,
                status: 'succeeded',
                detail: `Deduplicated ${dedupedCount}, MX-verified ${addedCount}, and queued Step 1 draft in Outbox.`,
                executedAt: new Date().toISOString(),
              },
              ...prev.automationRuns,
            ],
          };
        });
        pushToast({
          type: 'success',
          title: 'Scraping job completed',
          description: 'New leads deduplicated, MX-verified, scored & routed.',
        });
      }, 950);
    },
    [currentUser, pushToast],
  );

  const ingestStreamedLead = useCallback(
    (payload: LiveLeadPayload, jobId?: string) => {
      const now = new Date().toISOString();
      const rawWebsite = (payload.website || '').trim();
      const missingWebsite =
        payload.missingWebsite ?? (!rawWebsite || /facebook\.com|instagram\.com|linktr\.ee/i.test(rawWebsite));
      const email = (payload.email || '').trim();
      const phone = normalizePhoneIN(payload.phone || '');
      const emailStatus =
        payload.emailStatus || (email && isValidEmailSyntax(email) ? 'syntax_ok' : 'unverified');
      const phoneValid = payload.phoneValid ?? phone.replace(/\D/g, '').length >= 8;

      setDb((prev) => {
        const reps = prev.users.filter(
          (u) => ['sales_executive', 'senior_sales', 'sales_intern'].includes(u.roleId) && u.isActive,
        );
        const { owner, nextCursor } = pickRoundRobinOwner(reps, prev.roundRobinCursor);
        const scored = scoreLeadDeterministic({
          missingWebsite,
          gmbReviewCount: payload.gmbReviewCount,
          gmbRating: payload.gmbRating,
          emailStatus,
          emailLabel: payload.emailLabel,
          phoneValid,
          industry: payload.industry,
          jobTitle: payload.jobTitle,
          buyingSignals: payload.buyingSignals,
        });

        const candidate: Lead = {
          id: generateId('ld'),
          source: payload.source,
          scrapingJobId: jobId,
          sourceTag: payload.sourceTag,
          sourceUrl: payload.sourceUrl,
          capturedAt: payload.capturedAt || now,
          fieldSources: payload.fieldSources,
          ownerUserId: owner?.id ?? currentUser?.id,
          ownerName: owner?.name ?? currentUser?.name,
          companyName: payload.companyName.trim(),
          contactName: (payload.contactName || '').trim(),
          jobTitle: (payload.jobTitle || '').trim(),
          industry: (payload.industry || 'Local Business').trim(),
          employeeBand: (payload.employeeBand || '').trim(),
          email,
          emailLabel: payload.emailLabel,
          emailReason: payload.emailReason,
          phone,
          website: rawWebsite,
          domain: payload.domain || normalizeDomain(rawWebsite),
          linkedinUrl: '',
          whatsappUrl: payload.whatsappUrl,
          socials: payload.socials,
          openingHours: payload.openingHours,
          buyingSignals: payload.buyingSignals,
          pathixoFit: payload.pathixoFit,
          pathixoFitReasons: payload.pathixoFitReasons,
          purpose: payload.purpose || 'B2B business discovery (DPDP Act 2023 public business record)',
          city: (payload.city || '').trim(),
          stateName: (payload.stateName || '').trim(),
          stateCode: (payload.stateCode || '').trim(),
          country: (payload.country || 'India').trim(),
          address: (payload.address || '').trim(),
          techStack: [],
          gmbPlaceId: payload.gmbPlaceId,
          gmbCategory: payload.gmbCategory,
          gmbRating: payload.gmbRating,
          gmbReviewCount: payload.gmbReviewCount,
          missingWebsite,
          dedupFingerprint: computeDedupFingerprint({
            gmbPlaceId: payload.gmbPlaceId,
            email,
            phone,
            domain: payload.domain || rawWebsite,
            companyName: payload.companyName,
            city: payload.city,
          }),
          emailStatus,
          phoneValid,
          leadScore: scored.score,
          scoreReasons: scored.reasons,
          status: payload.stage === 2 ? 'enriched' : 'enriching',
          doNotContact: false,
          createdAt: now,
          updatedAt: now,
        };

        const { merged, addedCount, dedupedCount } = deduplicateIncomingLeads(prev.leads, [candidate]);
        const targetLead = merged[0];

        // DPDP + Email Safety: NEVER auto-queue outreach to guess, invalid, or DNC leads
        const alreadyQueued = prev.outbox.some(
          (m) => m.recipientEmail.toLowerCase() === candidate.email.toLowerCase() && candidate.email.length > 0,
        );
        const safeToQueue =
          payload.stage === 2 &&
          !alreadyQueued &&
          candidate.leadScore >= 60 &&
          canSendOutreachToLead(targetLead || candidate);

        const nextOutbox: OutboxMessage[] = safeToQueue
          ? [
              {
                id: generateId('obx'),
                leadId: candidate.id,
                recipientName: candidate.contactName || candidate.companyName,
                recipientEmail: candidate.email,
                companyName: candidate.companyName,
                channel: 'email',
                stepLabel: 'Step 1 · Approval Required (DPDP Safe)',
                subject: renderOutreachTemplate(
                  candidate.missingWebsite
                    ? 'Helping {{company}} capture more online leads in {{city}}'
                    : 'Automation & growth idea for {{company}}',
                  candidate,
                  candidate.ownerName || 'Pathixo Team',
                ),
                body: renderOutreachTemplate(
                  `Hi {{firstName}},\n\nI found {{company}} in {{city}}.\n${candidate.pathixoFit ? `Quick note: ${candidate.pathixoFit}\n` : ''}\nWould a brief 5-minute walkthrough from Pathixo Private Limited be helpful?\n\nBest,\n{{senderName}}\nPathixo Private Limited\n(Reply STOP anytime to opt out.)`,
                  candidate,
                  candidate.ownerName || 'Pathixo Team',
                ),
                status: 'pending_approval',
                ownerName: candidate.ownerName || 'Sales Team',
                createdAt: now,
              },
              ...prev.outbox,
            ]
          : prev.outbox;

        return {
          ...prev,
          leads: merged,
          outbox: nextOutbox,
          roundRobinCursor: addedCount > 0 ? nextCursor : prev.roundRobinCursor,
          scrapingJobs: jobId
            ? prev.scrapingJobs.map((j) =>
                j.id === jobId
                  ? {
                      ...j,
                      totalScraped: j.totalScraped + (payload.stage === 1 ? 1 : 0),
                      totalDeduped: j.totalDeduped + dedupedCount,
                      totalVerified:
                        j.totalVerified +
                        (payload.emailLabel === 'verified' ? 1 : 0),
                    }
                  : j,
              )
            : prev.scrapingJobs,
        };
      });
    },
    [currentUser],
  );

  const deleteLeads = useCallback(
    (leadIds: string[]) => {
      const idSet = new Set(leadIds);
      setDb((prev) => ({
        ...prev,
        leads: prev.leads.filter((l) => !idSet.has(l.id)),
        outbox: prev.outbox.filter((m) => !m.leadId || !idSet.has(m.leadId)),
      }));
      pushToast({ type: 'success', title: `Deleted ${leadIds.length} lead(s) (DPDP erasure)` });
    },
    [pushToast],
  );

  const bulkAssignLeads = useCallback(
    (leadIds: string[], ownerUserId: string) => {
      const idSet = new Set(leadIds);
      setDb((prev) => {
        const owner = prev.users.find((u) => u.id === ownerUserId);
        if (!owner) return prev;
        return {
          ...prev,
          leads: prev.leads.map((l) =>
            idSet.has(l.id) ? { ...l, ownerUserId: owner.id, ownerName: owner.name, updatedAt: new Date().toISOString() } : l,
          ),
        };
      });
      pushToast({ type: 'success', title: `Assigned ${leadIds.length} lead(s)` });
    },
    [pushToast],
  );

  const bulkTagLeads = useCallback(
    (leadIds: string[], tag: string) => {
      const clean = tag.trim();
      if (!clean) return;
      const idSet = new Set(leadIds);
      setDb((prev) => ({
        ...prev,
        leads: prev.leads.map((l) =>
          idSet.has(l.id)
            ? { ...l, tags: Array.from(new Set([...(l.tags || []), clean])), updatedAt: new Date().toISOString() }
            : l,
        ),
      }));
      pushToast({ type: 'success', title: `Tagged ${leadIds.length} lead(s) with "${clean}"` });
    },
    [pushToast],
  );

  const toggleLeadDnc = useCallback((leadId: string) => {
    setDb((prev) => ({
      ...prev,
      leads: prev.leads.map((l) =>
        l.id === leadId ? { ...l, doNotContact: !l.doNotContact, sequencePaused: !l.doNotContact, updatedAt: new Date().toISOString() } : l,
      ),
      outbox: prev.outbox.map((m) =>
        m.leadId === leadId && m.status === 'pending_approval' ? { ...m, status: 'skipped' as const } : m,
      ),
    }));
  }, []);

  const mergeDuplicateLead = useCallback(
    (keepId: string, dropId: string) => {
      setDb((prev) => {
        const keep = prev.leads.find((l) => l.id === keepId);
        const drop = prev.leads.find((l) => l.id === dropId);
        if (!keep || !drop) return prev;
        const merged: Lead = {
          ...keep,
          email: keep.email || drop.email,
          emailLabel: keep.emailLabel || drop.emailLabel,
          phone: keep.phone || drop.phone,
          phoneValid: keep.phoneValid || drop.phoneValid,
          website: keep.website || drop.website,
          domain: keep.domain || drop.domain,
          contactName: keep.contactName || drop.contactName,
          address: keep.address || drop.address,
          whatsappUrl: keep.whatsappUrl || drop.whatsappUrl,
          socials: { ...(drop.socials || {}), ...(keep.socials || {}) },
          buyingSignals: Array.from(new Set([...(keep.buyingSignals || []), ...(drop.buyingSignals || [])])),
          pathixoFit: keep.pathixoFit || drop.pathixoFit,
          fieldSources: { ...(drop.fieldSources || {}), ...(keep.fieldSources || {}) },
          gmbRating: keep.gmbRating ?? drop.gmbRating,
          gmbReviewCount: keep.gmbReviewCount ?? drop.gmbReviewCount,
          updatedAt: new Date().toISOString(),
        };
        const rescored = scoreLeadDeterministic(merged);
        merged.leadScore = rescored.score;
        merged.scoreReasons = rescored.reasons;
        return {
          ...prev,
          leads: prev.leads.filter((l) => l.id !== dropId).map((l) => (l.id === keepId ? merged : l)),
        };
      });
      pushToast({ type: 'success', title: 'Duplicate leads merged cleanly' });
    },
    [pushToast],
  );

  const bulkConvertLeadsToPipeline = useCallback(
    (leadIds: string[]) => {
      const idSet = new Set(leadIds);
      const now = new Date().toISOString();
      let converted = 0;
      setDb((prev) => {
        const newDeals: Deal[] = [];
        const nextLeads = prev.leads.map((l) => {
          if (!idSet.has(l.id) || l.dealId) return l;
          const dealId = generateId('dl');
          converted += 1;
          newDeals.push({
            id: dealId,
            primaryLeadId: l.id,
            title: `${l.companyName} — ${l.missingWebsite ? 'Website & Automation' : 'AI Growth Suite'}`,
            accountName: l.companyName,
            contactName: l.contactName || l.companyName,
            contactEmail: l.email,
            revenueStream: 'services',
            stage: 'qualified',
            valueInr: l.missingWebsite ? 65000 : 120000,
            currencyCode: 'INR',
            probabilityPct: 25,
            ownerUserId: l.ownerUserId || currentUser?.id || 'usr_admin_01',
            ownerName: l.ownerName || currentUser?.name || 'Admin',
            expectedCloseDate: addDaysISO(todayISO(), 21),
            activities: [
              {
                id: generateId('act'),
                type: 'note',
                message: `Converted from Lead (${l.sourceTag || l.source}).`,
                actorName: currentUser?.name || 'System',
                timestamp: now,
              },
            ],
            createdAt: now,
            updatedAt: now,
          });
          return { ...l, dealId, status: 'converted' as const, updatedAt: now };
        });
        return { ...prev, leads: nextLeads, deals: [...newDeals, ...prev.deals] };
      });
      pushToast({ type: 'success', title: `Moved ${converted} lead(s) to CRM Pipeline` });
    },
    [currentUser, pushToast],
  );

  const importMappedLeads = useCallback(
    (rows: MappedPreviewRow[], source: LeadSource, sourceTag: string, skipDuplicates: boolean) => {
      const now = new Date().toISOString();
      const validRows = rows.filter((r) => r.companyName.trim() && (!skipDuplicates || !r.isDuplicate));
      if (validRows.length === 0) {
        pushToast({ type: 'warning', title: 'No importable rows remaining' });
        return;
      }

      setDb((prev) => {
        const reps = prev.users.filter(
          (u) => ['sales_executive', 'senior_sales', 'sales_intern'].includes(u.roleId) && u.isActive,
        );
        let cursor = prev.roundRobinCursor;

        const incoming: Lead[] = validRows.map((r) => {
          const { owner, nextCursor } = pickRoundRobinOwner(reps, cursor);
          cursor = nextCursor;
          const emailStatus = r.email && r.emailValid ? 'syntax_ok' : r.email ? 'invalid' : 'unverified';
          const scored = scoreLeadDeterministic({
            missingWebsite: r.missingWebsite,
            gmbReviewCount: r.gmbReviewCount,
            gmbRating: r.gmbRating,
            emailStatus,
            phoneValid: r.phoneValid,
            industry: r.industry,
            jobTitle: r.jobTitle,
          });
          return {
            id: generateId('ld'),
            source,
            sourceTag,
            ownerUserId: owner?.id ?? currentUser?.id,
            ownerName: owner?.name ?? currentUser?.name,
            companyName: r.companyName,
            contactName: r.contactName,
            jobTitle: r.jobTitle,
            industry: r.industry || 'Local Reference',
            employeeBand: r.employeeBand,
            email: r.email,
            phone: r.phone,
            website: r.website,
            domain: normalizeDomain(r.website),
            linkedinUrl: r.linkedinUrl,
            city: r.city,
            stateName: r.stateName,
            stateCode: '',
            country: r.country || 'India',
            address: r.address,
            techStack: [],
            gmbPlaceId: r.gmbPlaceId,
            gmbRating: r.gmbRating,
            gmbReviewCount: r.gmbReviewCount,
            missingWebsite: r.missingWebsite,
            dedupFingerprint: computeDedupFingerprint({
              gmbPlaceId: r.gmbPlaceId,
              email: r.email,
              domain: r.website,
              companyName: r.companyName,
              city: r.city,
            }),
            emailStatus,
            phoneValid: r.phoneValid,
            leadScore: scored.score,
            scoreReasons: scored.reasons,
            status: 'new',
            doNotContact: false,
            createdAt: now,
            updatedAt: now,
          };
        });

        const { merged, addedCount, dedupedCount } = deduplicateIncomingLeads(prev.leads, incoming);
        const job: ScrapingJob = {
          id: generateId('imp'),
          source: source === 'csv_import' ? 'csv_import' : source === 'json_import' ? 'json_import' : 'excel_import',
          label: `${sourceTag} (${validRows.length} rows)`,
          keyword: sourceTag,
          location: 'File Upload',
          status: 'completed',
          totalTarget: rows.length,
          totalScraped: validRows.length,
          totalDeduped: dedupedCount,
          totalVerified: addedCount,
          createdByUserId: currentUser?.id || 'usr_admin_01',
          createdByName: currentUser?.name || 'System',
          createdAt: now,
          completedAt: now,
        };

        return {
          ...prev,
          leads: merged,
          roundRobinCursor: cursor,
          scrapingJobs: [job, ...prev.scrapingJobs],
          automationRuns: [
            {
              id: generateId('run'),
              ruleId: 'rule_import_route',
              ruleName: 'Multi-Format Import & RBAC Router',
              entityLabel: `${sourceTag} (+${addedCount} leads)`,
              status: 'succeeded',
              detail: `Imported ${addedCount} new leads, skipped/merged ${dedupedCount} duplicates, scored & assigned via round-robin.`,
              executedAt: now,
            },
            ...prev.automationRuns,
          ],
        };
      });

      pushToast({
        type: 'success',
        title: `Imported ${validRows.length} lead(s)`,
        description: `Tagged "${sourceTag}", scored & routed to sales reps.`,
      });
    },
    [currentUser, pushToast],
  );

  const recordScrapingJobSummary = useCallback((job: ScrapingJob) => {
    setDb((prev) => {
      const exists = prev.scrapingJobs.some((j) => j.id === job.id);
      return {
        ...prev,
        scrapingJobs: exists
          ? prev.scrapingJobs.map((j) => (j.id === job.id ? { ...j, ...job } : j))
          : [job, ...prev.scrapingJobs],
      };
    });
  }, []);

  const ingestLeadQuick = useCallback(
    (input: {
      companyName: string;
      contactName: string;
      jobTitle: string;
      industry: string;
      email: string;
      phone: string;
      website: string;
      city: string;
      source: Lead['source'];
      gmbRating?: number;
      gmbReviewCount?: number;
    }) => {
      const missingWebsite = !input.website.trim() || /facebook\.com|instagram\.com/i.test(input.website);
      const emailStatus = isValidEmailSyntax(input.email) ? 'mx_valid' : 'unverified';
      const scored = scoreLeadDeterministic({
        missingWebsite,
        gmbRating: input.gmbRating,
        gmbReviewCount: input.gmbReviewCount,
        emailStatus,
        phoneValid: input.phone.replace(/\D/g, '').length >= 10,
        industry: input.industry,
        jobTitle: input.jobTitle,
      });
      const lead: Lead = {
        id: generateId('ld'),
        source: input.source,
        ownerUserId: currentUser?.id,
        ownerName: currentUser?.name,
        companyName: input.companyName.trim(),
        contactName: input.contactName.trim(),
        jobTitle: input.jobTitle.trim(),
        industry: input.industry.trim(),
        employeeBand: '11-50',
        email: input.email.trim(),
        phone: input.phone.trim(),
        website: input.website.trim(),
        domain: normalizeDomain(input.website),
        linkedinUrl: '',
        city: input.city.trim(),
        stateName: 'Delhi',
        stateCode: '07',
        country: 'India',
        techStack: [],
        gmbRating: input.gmbRating,
        gmbReviewCount: input.gmbReviewCount,
        missingWebsite,
        dedupFingerprint: computeDedupFingerprint({
          domain: input.website,
          email: input.email,
          phone: input.phone,
          companyName: input.companyName,
          city: input.city,
        }),
        emailStatus,
        phoneValid: input.phone.replace(/\D/g, '').length >= 10,
        leadScore: scored.score,
        scoreReasons: scored.reasons,
        status: 'new',
        doNotContact: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      setDb((prev) => {
        const { merged, addedCount, dedupedCount } = deduplicateIncomingLeads(prev.leads, [lead]);
        if (dedupedCount > 0 && addedCount === 0) {
          pushToast({ type: 'info', title: 'Duplicate merged cleanly', description: `${lead.companyName} updated existing lead.` });
        } else {
          pushToast({ type: 'success', title: `Lead captured (Score: ${scored.score})`, description: lead.companyName });
        }
        return { ...prev, leads: merged };
      });
    },
    [currentUser, pushToast],
  );

  const createDealFromLead = useCallback(
    (leadId: string): Deal | null => {
      const lead = db.leads.find((l) => l.id === leadId);
      if (!lead) return null;
      const now = new Date().toISOString();
      const deal: Deal = {
        id: generateId('dl'),
        title: `${lead.companyName} — ${lead.missingWebsite ? 'Website & Digital Build' : 'Engineering Engagement'}`,
        accountName: lead.companyName,
        contactName: lead.contactName || lead.companyName,
        contactEmail: lead.email,
        primaryLeadId: lead.id,
        ownerUserId: lead.ownerUserId || currentUser?.id || 'usr_admin_01',
        ownerName: lead.ownerName || currentUser?.name || 'Admin',
        revenueStream: 'services',
        stage: 'qualified',
        valueInr: lead.missingWebsite ? 85000 : 180000,
        currencyCode: 'INR',
        probabilityPct: 25,
        expectedCloseDate: addDaysISO(todayISO(), 14),
        activities: [
          {
            id: generateId('act'),
            type: 'note',
            message: `Converted from ${lead.source.toUpperCase()} lead (Score ${lead.leadScore}/100).`,
            actorName: currentUser?.name || 'User',
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      setDb((prev) => ({
        ...prev,
        deals: [deal, ...prev.deals],
        leads: prev.leads.map((l) => (l.id === lead.id ? { ...l, status: 'converted', dealId: deal.id } : l)),
      }));
      pushToast({ type: 'success', title: `Added "${deal.title}" to Pipeline` });
      return deal;
    },
    [currentUser, db.leads, pushToast],
  );

  const createDeal = useCallback(
    (input: {
      title: string;
      clientId?: string;
      accountName: string;
      contactName: string;
      contactEmail: string;
      revenueStream: Deal['revenueStream'];
      valueInr: number;
      stage: DealStage;
    }): Deal | null => {
      if (!currentUser) return null;
      const now = new Date().toISOString();
      const stageMeta = DEAL_STAGES.find((s) => s.id === input.stage) ?? DEAL_STAGES[0];
      const deal: Deal = {
        id: generateId('dl'),
        title: input.title,
        clientId: input.clientId,
        accountName: input.accountName,
        contactName: input.contactName,
        contactEmail: input.contactEmail,
        ownerUserId: currentUser.id,
        ownerName: currentUser.name,
        revenueStream: input.revenueStream,
        stage: input.stage,
        valueInr: input.valueInr,
        currencyCode: 'INR',
        probabilityPct: stageMeta.prob,
        expectedCloseDate: addDaysISO(todayISO(), 21),
        activities: [
          {
            id: generateId('act'),
            type: 'note',
            message: `Deal created in ${stageMeta.label}.`,
            actorName: currentUser.name,
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      setDb((prev) => ({ ...prev, deals: [deal, ...prev.deals] }));
      pushToast({ type: 'success', title: `Deal "${deal.title}" created` });
      return deal;
    },
    [currentUser, pushToast],
  );

  const updateDeal = useCallback(
    (
      dealId: string,
      patch: Partial<Pick<Deal, 'title' | 'valueInr' | 'expectedCloseDate' | 'lostReason' | 'revenueStream'>>,
    ) => {
      setDb((prev) => ({
        ...prev,
        deals: prev.deals.map((d) =>
          d.id === dealId ? { ...d, ...patch, updatedAt: new Date().toISOString() } : d,
        ),
      }));
      pushToast({ type: 'success', title: 'Deal details updated' });
    },
    [pushToast],
  );

  const moveDealStage = useCallback(
    (dealId: string, nextStage: DealStage) => {
      const target = db.deals.find((d) => d.id === dealId);
      if (!target || target.stage === nextStage) return;
      const stageMeta = DEAL_STAGES.find((s) => s.id === nextStage);
      const now = new Date().toISOString();

      setDb((prev) => ({
        ...prev,
        deals: prev.deals.map((d) =>
          d.id === dealId
            ? {
                ...d,
                stage: nextStage,
                probabilityPct: stageMeta?.prob ?? d.probabilityPct,
                updatedAt: now,
                activities: [
                  {
                    id: generateId('act'),
                    type: 'stage_change',
                    message: `Moved from ${target.stage.replace('_', ' ')} → ${stageMeta?.label || nextStage}.`,
                    actorName: currentUser?.name || 'System',
                    timestamp: now,
                  },
                  ...d.activities,
                ],
              }
            : d,
        ),
      }));

      // Automation trigger: Proposal stage auto-drafts Quotation if rule is active & unlinked!
      const proposalRule = db.automationRules.find((r) => r.id === 'rule_proposal_quote' && r.isActive);
      if (nextStage === 'proposal' && proposalRule && !target.linkedQuoteId) {
        window.setTimeout(() => createQuoteFromDeal(dealId), 50);
      } else {
        pushToast({ type: 'success', title: `Moved deal to ${stageMeta?.label || nextStage}` });
      }
    },
    [createQuoteFromDeal, currentUser?.name, db.automationRules, db.deals, pushToast],
  );

  const addDealNote = useCallback(
    (dealId: string, note: string) => {
      if (!note.trim()) return;
      setDb((prev) => ({
        ...prev,
        deals: prev.deals.map((d) =>
          d.id === dealId
            ? {
                ...d,
                updatedAt: new Date().toISOString(),
                activities: [
                  {
                    id: generateId('act'),
                    type: 'note',
                    message: note.trim(),
                    actorName: currentUser?.name || 'User',
                    timestamp: new Date().toISOString(),
                  },
                  ...d.activities,
                ],
              }
            : d,
        ),
      }));
      pushToast({ type: 'success', title: 'Activity note logged' });
    },
    [currentUser?.name, pushToast],
  );

  const approveOutboxMessage = useCallback(
    (id: string) => {
      setDb((prev) => ({
        ...prev,
        outbox: prev.outbox.map((m) => (m.id === id ? { ...m, status: 'sent' } : m)),
      }));
      pushToast({ type: 'success', title: 'Outbox email approved & dispatched (logged)' });
    },
    [pushToast],
  );

  const skipOutboxMessage = useCallback(
    (id: string) => {
      setDb((prev) => ({
        ...prev,
        outbox: prev.outbox.map((m) => (m.id === id ? { ...m, status: 'skipped' } : m)),
      }));
      pushToast({ type: 'info', title: 'Outreach draft skipped' });
    },
    [pushToast],
  );

  const simulateProspectReply = useCallback(
    (outboxId: string) => {
      const msg = db.outbox.find((m) => m.id === outboxId);
      if (!msg) return;
      const now = new Date().toISOString();
      setDb((prev) => ({
        ...prev,
        outbox: prev.outbox.map((m) => (m.id === outboxId ? { ...m, status: 'paused_replied' } : m)),
        leads: prev.leads.map((l) =>
          l.id === msg.leadId ? { ...l, status: 'replied', sequencePaused: true, updatedAt: now } : l,
        ),
        automationRuns: [
          {
            id: generateId('run'),
            ruleId: 'rule_reply_pause',
            ruleName: 'Auto-Pause Outreach on Reply',
            entityLabel: msg.companyName,
            status: 'succeeded',
            detail: `Detected reply from ${msg.recipientEmail} via IMAP header match; paused follow-up sequence.`,
            executedAt: now,
          },
          ...prev.automationRuns,
        ],
      }));
      pushToast({
        type: 'success',
        title: `Reply detected from ${msg.recipientName}`,
        description: 'Sequence auto-paused & Lead marked Replied (zero LLM).',
      });
    },
    [db.outbox, pushToast],
  );

  const toggleAutomationRule = useCallback(
    (ruleId: string) => {
      setDb((prev) => ({
        ...prev,
        automationRules: prev.automationRules.map((r) =>
          r.id === ruleId ? { ...r, isActive: !r.isActive } : r,
        ),
      }));
      pushToast({ type: 'success', title: 'Automation rule toggled' });
    },
    [pushToast],
  );

  const addAutomationRule = useCallback(
    (rule: Omit<AutomationRule, 'id' | 'runsCount'>) => {
      setDb((prev) => ({
        ...prev,
        automationRules: [{ ...rule, id: generateId('rule'), runsCount: 0 }, ...prev.automationRules],
      }));
      pushToast({ type: 'success', title: `Added rule "${rule.name}"` });
    },
    [pushToast],
  );

  const rotateExtApiKey = useCallback(() => {
    const key = `px_ext_${generateId('k').replace(/[^a-zA-Z0-9]/g, '')}`;
    setDb((prev) => ({ ...prev, extApiKey: key }));
    pushToast({ type: 'success', title: 'Rotated GMB Extension API key' });
  }, [pushToast]);

  const updatePreferences = useCallback(
    (patch: Partial<AppPreferences>) => {
      setDb((prev) => ({
        ...prev,
        preferences: { ...prev.preferences, ...patch },
      }));
    },
    [],
  );

  const toggleTheme = useCallback(() => {
    setDb((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        theme: prev.preferences.theme === 'dark' ? 'light' : 'dark',
      },
    }));
  }, []);

  const replaceDatabase = useCallback(
    (nextDb: AppDatabase) => {
      setDb(nextDb);
      setEditingDocId(null);
      pushToast({ type: 'success', title: 'Backup restored successfully' });
    },
    [pushToast],
  );

  const resetToSeed = useCallback(() => {
    setDb(createSeedDatabase());
    setEditingDocId(null);
    pushToast({ type: 'success', title: 'Reset to Pathixo sample workspace' });
  }, [pushToast]);

  const clearAllDocuments = useCallback(() => {
    setDb((prev) => ({
      ...prev,
      documents: [],
      preferences: {
        ...prev.preferences,
        numbering: {
          ...prev.preferences.numbering,
          nextInvoiceSeq: 1,
          nextQuoteSeq: 1,
        },
      },
    }));
    setEditingDocId(null);
    pushToast({ type: 'info', title: 'All invoices & quotes cleared' });
  }, [pushToast]);

  const value = useMemo<AppContextValue>(
    () => ({
      db,
      activeNav,
      setActiveNav,
      editingDocId,
      openDocumentEditor,
      closeDocumentEditor,
      commandPaletteOpen,
      setCommandPaletteOpen,
      createDocument,
      updateDocument,
      deleteDocument,
      duplicateDocument,
      convertQuoteToInvoice,
      setDocumentStatus,
      recordPayment,
      deletePayment,
      saveClient,
      importClients,
      deleteClient,
      saveCatalogItem,
      deleteCatalogItem,
      saveBankAccount,
      setDefaultBank,
      deleteBankAccount,
      updateProductPlan,
      triggerSubscriptionPurchase,
      renewSubscription,
      setSubscriptionStatus,
      resendInvoiceEmail,
      updateAutomation,
      launchScrapingJob,
      ingestLeadQuick,
      ingestStreamedLead,
      deleteLeads,
      bulkAssignLeads,
      bulkTagLeads,
      toggleLeadDnc,
      bulkConvertLeadsToPipeline,
      mergeDuplicateLead,
      importMappedLeads,
      recordScrapingJobSummary,
      createDealFromLead,
      createDeal,
      updateDeal,
      moveDealStage,
      addDealNote,
      createQuoteFromDeal,
      approveOutboxMessage,
      skipOutboxMessage,
      simulateProspectReply,
      toggleAutomationRule,
      addAutomationRule,
      rotateExtApiKey,
      currentUser,
      currentRole,
      subordinates,
      login,
      logout,
      can,
      saveTeamUser,
      updateMyProfile,
      toggleRolePermission,
      addTask,
      updateTaskStatus,
      deleteTask,
      toggleTeamUserActive,
      deleteTeamUser,
      approveDocument,
      updateCompany,
      updatePreferences,
      toggleTheme,
      replaceDatabase,
      resetToSeed,
      clearAllDocuments,
      toasts,
      pushToast,
      dismissToast,
    }),
    [
      db,
      activeNav,
      setActiveNav,
      editingDocId,
      openDocumentEditor,
      closeDocumentEditor,
      commandPaletteOpen,
      createDocument,
      updateDocument,
      deleteDocument,
      duplicateDocument,
      convertQuoteToInvoice,
      setDocumentStatus,
      recordPayment,
      deletePayment,
      saveClient,
      importClients,
      deleteClient,
      saveCatalogItem,
      deleteCatalogItem,
      saveBankAccount,
      setDefaultBank,
      deleteBankAccount,
      updateProductPlan,
      triggerSubscriptionPurchase,
      renewSubscription,
      setSubscriptionStatus,
      resendInvoiceEmail,
      updateAutomation,
      launchScrapingJob,
      ingestLeadQuick,
      ingestStreamedLead,
      deleteLeads,
      bulkAssignLeads,
      bulkTagLeads,
      toggleLeadDnc,
      bulkConvertLeadsToPipeline,
      mergeDuplicateLead,
      importMappedLeads,
      recordScrapingJobSummary,
      createDealFromLead,
      createDeal,
      updateDeal,
      moveDealStage,
      addDealNote,
      createQuoteFromDeal,
      approveOutboxMessage,
      skipOutboxMessage,
      simulateProspectReply,
      toggleAutomationRule,
      addAutomationRule,
      rotateExtApiKey,
      currentUser,
      currentRole,
      subordinates,
      login,
      logout,
      can,
      saveTeamUser,
      updateMyProfile,
      toggleRolePermission,
      addTask,
      updateTaskStatus,
      deleteTask,
      toggleTeamUserActive,
      deleteTeamUser,
      approveDocument,
      updateCompany,
      updatePreferences,
      toggleTheme,
      replaceDatabase,
      resetToSeed,
      clearAllDocuments,
      toasts,
      pushToast,
      dismissToast,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
