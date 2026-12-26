import type { RoleId, RolePermissionOverrides, TeamUser } from './auth';
import type { AutomationRule, AutomationRun, Deal, Lead, OutboxMessage, ScrapingJob } from './crm';

export interface SenderSnapshot {
  userId: string;
  name: string;
  title: string;
  email: string;
  signatureDataUrl: string;
}

export interface SalesTask {
  id: string;
  title: string;
  description: string;
  assigneeUserId: string;
  assigneeName: string;
  assignedByUserId: string;
  assignedByName: string;
  clientName?: string;
  dealValueInr?: number;
  stage: 'lead' | 'proposal' | 'negotiation' | 'closing';
  priority: 'high' | 'medium' | 'low';
  status: 'todo' | 'in_progress' | 'done';
  dueDate: string;
  createdAt: string;
}

// Core Domain Contracts & DTOs for Pathixo Private Limited Billing System

export type DocumentType = 'invoice' | 'quote';

export type DocumentStatus =
  | 'draft'
  | 'sent'
  | 'partial'
  | 'paid'
  | 'overdue'
  | 'cancelled'
  | 'accepted'
  | 'declined';

export type TaxMode = 'exclusive' | 'inclusive';

export type GstSupplyType = 'intra_state' | 'inter_state' | 'export' | 'none';

export type DiscountType = 'percent' | 'fixed';

export type PaymentMethod =
  | 'bank_transfer'
  | 'upi'
  | 'card'
  | 'cash'
  | 'cheque'
  | 'paypal'
  | 'stripe'
  | 'wise';

export type TemplateId = 'modern' | 'classic' | 'minimal' | 'executive';

export type PageSize = 'A4' | 'LETTER';

export type RevenueStream = 'services' | 'vakxo' | 'krocpdf';

export type ProductCode = 'vakxo' | 'krocpdf';

export type BillingCycle = 'monthly' | 'yearly';

export type PurchaseChannel =
  | 'manual'
  | 'website'
  | 'google_play'
  | 'app_store'
  | 'api_webhook';

export interface ProductPlan {
  id: string;
  productId: string;
  name: string;
  priceInr: number;
  priceUsd: number;
  billingCycle: BillingCycle;
  gstRate: number;
  features: string[];
  badge?: string;
}

export interface SaaSProduct {
  id: string;
  code: ProductCode;
  name: string;
  platform: 'Desktop Application' | 'Mobile Application';
  channelLabel: string;
  defaultChannel: PurchaseChannel;
  description: string;
  hsnSac: string;
  accentColor: string;
  websiteUrl: string;
  plans: ProductPlan[];
}

export interface Subscription {
  id: string;
  productId: string;
  productCode: ProductCode;
  planId: string;
  planName: string;
  subscriberName: string;
  subscriberEmail: string;
  subscriberPhone: string;
  gstin: string;
  stateName: string;
  stateCode: string;
  country: string;
  isInternational: boolean;
  currencyCode: string;
  amount: number;
  gstRate: number;
  billingCycle: BillingCycle;
  channel: PurchaseChannel;
  externalTransactionId: string;
  status: 'active' | 'past_due' | 'cancelled' | 'trial';
  startDate: string;
  nextRenewalDate: string;
  autoSendInvoice: boolean;
  invoicesGeneratedCount: number;
  lastInvoiceId?: string;
  lastInvoiceNumber?: string;
  createdAt: string;
}

export interface EmailDeliveryLog {
  id: string;
  invoiceId: string;
  invoiceNumber: string;
  recipientEmail: string;
  recipientName: string;
  productCode?: ProductCode;
  planName?: string;
  subject: string;
  channel: PurchaseChannel;
  status: 'sent' | 'queued' | 'failed';
  mode: 'local_preview' | 'webhook_live';
  provider: 'resend' | 'sendgrid' | 'ses' | 'smtp';
  sentAt: string;
  amount: number;
  currencyCode: string;
  errorMessage?: string;
  bodyText: string;
}

export interface AutomationSettings {
  autoGenerateOnPurchase: boolean;
  autoEmailInvoice: boolean;
  emailProvider: 'resend' | 'sendgrid' | 'ses' | 'smtp';
  senderEmail: string;
  replyToEmail: string;
  bccAccountsEmail: string;
  emailSubjectTemplate: string;
  attachPdf: boolean;
  vakxoWebhookUrl: string;
  krocpdfWebhookUrl: string;
  webhookSecretHint: string;
}

export interface CurrencyConfig {
  code: string;
  symbol: string;
  name: string;
  locale: string;
  numberSystem: 'indian' | 'international';
  decimals: number;
  majorUnit: string;
  majorUnitPlural: string;
  minorUnit: string;
  minorUnitPlural: string;
}

export interface IndianState {
  code: string; // e.g., '07' for Delhi
  name: string;
}

export interface CompanyProfile {
  id: string;
  legalName: string;
  tradeName: string;
  tagline: string;
  email: string;
  phone: string;
  website: string;
  cin: string;
  gstin: string;
  pan: string;
  lutNumber: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  stateName: string;
  stateCode: string;
  postalCode: string;
  country: string;
  logoDataUrl: string; // URL or base64 data URL
  signatureDataUrl: string; // base64 PNG from upload or SignaturePad
  authorizedSignatory: string;
  signatoryTitle: string;
}

export interface BankAccount {
  id: string;
  label: string;
  accountHolder: string;
  bankName: string;
  branch: string;
  accountNumber: string;
  ifscCode: string;
  swiftCode: string;
  accountType: 'Current' | 'Savings' | 'Checking' | 'Multi-Currency';
  upiId: string;
  currencyCode: string;
  isDefault: boolean;
}

export interface Client {
  id: string;
  name: string;
  contactPerson: string;
  email: string;
  phone: string;
  gstin: string;
  pan: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  stateName: string;
  stateCode: string;
  postalCode: string;
  country: string;
  isInternational: boolean;
  defaultCurrency: string;
  paymentTermsDays: number;
  notes: string;
  // Phase 2: 360° Account & Firmographic Metadata
  domain?: string;
  industry?: string;
  employeeBand?: string;
  techStack?: string[];
  gmbRating?: number;
  gmbReviewCount?: number;
  missingWebsite?: boolean;
  ownerUserId?: string;
  // Ownership, RBAC Attribution & Approvals
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: RoleId;
  approvalStatus?: 'approved' | 'pending_approval';
  approvedByName?: string;

  createdAt: string;
  updatedAt: string;
}

export interface CatalogItem {
  id: string;
  name: string;
  description: string;
  category: string;
  sku: string;
  hsnSac: string;
  unit: string;
  defaultRate: number;
  defaultTaxRate: number;
  // Ownership, RBAC Attribution & Approvals
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: RoleId;
  approvalStatus?: 'approved' | 'pending_approval';
  approvedByName?: string;

  createdAt: string;
  updatedAt: string;
}

export interface LineItem {
  id: string;
  catalogItemId?: string;
  name: string;
  description: string;
  hsnSac: string;
  quantity: number;
  unit: string;
  rate: number;
  discountType: DiscountType;
  discountValue: number;
  taxRate: number; // GST / Tax percentage (e.g., 18, 12, 5, 0)
}

export interface PaymentRecord {
  id: string;
  date: string; // ISO YYYY-MM-DD
  amount: number;
  method: PaymentMethod;
  reference: string;
  note: string;
}

export interface DocumentStyleConfig {
  templateId: TemplateId;
  accentColor: string;
  pageSize: PageSize;
  showLogo: boolean;
  showHsnSac: boolean;
  showTaxBreakdown: boolean;
  showBankDetails: boolean;
  showUpiQr: boolean;
  showAmountInWords: boolean;
  showSignature: boolean;
  showStatusStamp: boolean;
  showDiscountColumn: boolean;
  showNotesAndTerms: boolean;
  showPlaceOfSupply: boolean;
}

export interface BillingDocument {
  id: string;
  type: DocumentType;
  number: string;
  status: DocumentStatus;
  issueDate: string; // ISO YYYY-MM-DD
  dueDate: string; // ISO YYYY-MM-DD (Valid Until for quotes)
  poNumber: string;
  projectTitle: string;
  currencyCode: string;
  taxMode: TaxMode;
  gstSupplyType: GstSupplyType;
  placeOfSupplyStateName: string;
  placeOfSupplyStateCode: string;
  reverseCharge: boolean;

  // Entity references + immutable historical snapshots
  clientId: string | null;
  clientSnapshot: Omit<Client, 'id' | 'createdAt' | 'updatedAt' | 'notes'>;
  sellerSnapshot: CompanyProfile;
  bankId: string | null;
  bankSnapshot: Omit<BankAccount, 'id' | 'isDefault'> | null;

  // Line items & adjustments
  items: LineItem[];
  discountType: DiscountType;
  discountValue: number;
  shippingAmount: number;
  surchargeLabel: string;
  surchargeAmount: number;
  applyRoundOff: boolean;

  // Payments (for invoices)
  payments: PaymentRecord[];

  // Metadata & copy
  notes: string;
  terms: string;
  style: DocumentStyleConfig;

  // Traceability
  dealId?: string;
  convertedFromQuoteId?: string;
  convertedFromQuoteNumber?: string;
  convertedToInvoiceId?: string;

  // Product & Subscription Attribution
  revenueStream?: RevenueStream;
  purchaseChannel?: PurchaseChannel;
  subscriptionId?: string;
  productName?: string;
  planName?: string;
  emailDeliveryStatus?: 'not_sent' | 'queued' | 'sent' | 'failed';
  lastEmailedAt?: string;
  lastEmailedTo?: string;

  // Ownership, RBAC Attribution, Dynamic Sender & Approvals
  createdByUserId?: string;
  createdByName?: string;
  createdByRole?: RoleId;
  senderSnapshot?: SenderSnapshot;
  approvalStatus?: 'approved' | 'pending_approval';
  approvedByName?: string;

  createdAt: string;
  updatedAt: string;
}

export interface NumberingSettings {
  invoicePrefix: string;
  quotePrefix: string;
  separator: string;
  includeFinancialYear: boolean;
  paddingDigits: number;
  nextInvoiceSeq: number;
  nextQuoteSeq: number;
}

export interface AppPreferences {
  theme: 'light' | 'dark';
  defaultCurrency: string;
  defaultTaxRate: number;
  defaultTaxMode: TaxMode;
  defaultPaymentTermsDays: number;
  defaultInvoiceNotes: string;
  defaultInvoiceTerms: string;
  defaultQuoteTerms: string;
  defaultStyle: DocumentStyleConfig;
  numbering: NumberingSettings;
  categories: string[];
  units: string[];
}

export interface AppDatabase {
  schemaVersion: number;
  company: CompanyProfile;
  banks: BankAccount[];
  clients: Client[];
  catalog: CatalogItem[];
  products: SaaSProduct[];
  subscriptions: Subscription[];
  emailLogs: EmailDeliveryLog[];
  automation: AutomationSettings;
  users: TeamUser[];
  tasks: SalesTask[];
  leads: Lead[];
  scrapingJobs: ScrapingJob[];
  deals: Deal[];
  automationRules: AutomationRule[];
  automationRuns: AutomationRun[];
  outbox: OutboxMessage[];
  roundRobinCursor: number;
  extApiKey: string;
  rolePermissionOverrides?: RolePermissionOverrides;
  documents: BillingDocument[];
  preferences: AppPreferences;
  lastUpdatedAt: string;
}

export interface CalculatedLineItem {
  id: string;
  grossAmount: number;
  discountAmount: number;
  taxableAmount: number;
  taxRate: number;
  taxAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  lineTotal: number;
}

export interface TaxRateBucket {
  rate: number;
  taxableAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  totalTax: number;
}

export interface DocumentTotals {
  lines: CalculatedLineItem[];
  itemsGrossTotal: number;
  itemsDiscountTotal: number;
  subtotal: number; // After line discounts, before doc discount & tax
  docDiscountAmount: number;
  taxableTotal: number;
  totalTax: number;
  totalCgst: number;
  totalSgst: number;
  totalIgst: number;
  taxBuckets: TaxRateBucket[];
  shippingAmount: number;
  surchargeAmount: number;
  preRoundTotal: number;
  roundOffAmount: number;
  grandTotal: number;
  totalPaid: number;
  balanceDue: number;
}
