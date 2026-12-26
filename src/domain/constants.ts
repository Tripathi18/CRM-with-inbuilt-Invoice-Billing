import type { CurrencyConfig, DocumentStyleConfig, IndianState } from './types';

export const SCHEMA_VERSION = 6;
export const STORAGE_KEY = 'pathixo_billing_db_v1';
export const SESSION_KEY = 'pathixo_session_user_id_v2';

export const STREAM_META: Record<
  'services' | 'vakxo' | 'krocpdf',
  { label: string; shortLabel: string; color: string; bg: string; text: string; border: string }
> = {
  services: {
    label: 'Studio Services',
    shortLabel: 'Services',
    color: '#008B94',
    bg: 'bg-teal-50 dark:bg-teal-950/60',
    text: 'text-teal-700 dark:text-teal-300',
    border: 'border-teal-200 dark:border-teal-800/70',
  },
  vakxo: {
    label: 'VAKXO (Desktop App)',
    shortLabel: 'VAKXO',
    color: '#7C3AED',
    bg: 'bg-violet-50 dark:bg-violet-950/60',
    text: 'text-violet-700 dark:text-violet-300',
    border: 'border-violet-200 dark:border-violet-800/70',
  },
  krocpdf: {
    label: 'KrocPDF (Mobile App)',
    shortLabel: 'KrocPDF',
    color: '#EA580C',
    bg: 'bg-orange-50 dark:bg-orange-950/60',
    text: 'text-orange-700 dark:text-orange-300',
    border: 'border-orange-200 dark:border-orange-800/70',
  },
};

export const CHANNEL_LABELS: Record<string, string> = {
  manual: 'Direct / Manual',
  website: 'Website Checkout',
  google_play: 'Google Play Billing',
  app_store: 'App Store (iOS)',
  api_webhook: 'Payment Webhook API',
};

export const CURRENCIES: CurrencyConfig[] = [
  {
    code: 'INR',
    symbol: '₹',
    name: 'Indian Rupee',
    locale: 'en-IN',
    numberSystem: 'indian',
    decimals: 2,
    majorUnit: 'Rupee',
    majorUnitPlural: 'Rupees',
    minorUnit: 'Paisa',
    minorUnitPlural: 'Paise',
  },
  {
    code: 'USD',
    symbol: '$',
    name: 'US Dollar',
    locale: 'en-US',
    numberSystem: 'international',
    decimals: 2,
    majorUnit: 'Dollar',
    majorUnitPlural: 'Dollars',
    minorUnit: 'Cent',
    minorUnitPlural: 'Cents',
  },
  {
    code: 'EUR',
    symbol: '€',
    name: 'Euro',
    locale: 'en-IE',
    numberSystem: 'international',
    decimals: 2,
    majorUnit: 'Euro',
    majorUnitPlural: 'Euros',
    minorUnit: 'Cent',
    minorUnitPlural: 'Cents',
  },
  {
    code: 'GBP',
    symbol: '£',
    name: 'British Pound',
    locale: 'en-GB',
    numberSystem: 'international',
    decimals: 2,
    majorUnit: 'Pound',
    majorUnitPlural: 'Pounds',
    minorUnit: 'Penny',
    minorUnitPlural: 'Pence',
  },
  {
    code: 'AED',
    symbol: 'AED ',
    name: 'UAE Dirham',
    locale: 'en-AE',
    numberSystem: 'international',
    decimals: 2,
    majorUnit: 'Dirham',
    majorUnitPlural: 'Dirhams',
    minorUnit: 'Fils',
    minorUnitPlural: 'Fils',
  },
  {
    code: 'SGD',
    symbol: 'S$',
    name: 'Singapore Dollar',
    locale: 'en-SG',
    numberSystem: 'international',
    decimals: 2,
    majorUnit: 'Singapore Dollar',
    majorUnitPlural: 'Singapore Dollars',
    minorUnit: 'Cent',
    minorUnitPlural: 'Cents',
  },
  {
    code: 'CAD',
    symbol: 'C$',
    name: 'Canadian Dollar',
    locale: 'en-CA',
    numberSystem: 'international',
    decimals: 2,
    majorUnit: 'Canadian Dollar',
    majorUnitPlural: 'Canadian Dollars',
    minorUnit: 'Cent',
    minorUnitPlural: 'Cents',
  },
  {
    code: 'AUD',
    symbol: 'A$',
    name: 'Australian Dollar',
    locale: 'en-AU',
    numberSystem: 'international',
    decimals: 2,
    majorUnit: 'Australian Dollar',
    majorUnitPlural: 'Australian Dollars',
    minorUnit: 'Cent',
    minorUnitPlural: 'Cents',
  },
];

export const CURRENCY_MAP: Record<string, CurrencyConfig> = Object.fromEntries(
  CURRENCIES.map((c) => [c.code, c]),
);

export const INDIAN_STATES: IndianState[] = [
  { code: '01', name: 'Jammu and Kashmir' },
  { code: '02', name: 'Himachal Pradesh' },
  { code: '03', name: 'Punjab' },
  { code: '04', name: 'Chandigarh' },
  { code: '05', name: 'Uttarakhand' },
  { code: '06', name: 'Haryana' },
  { code: '07', name: 'Delhi' },
  { code: '08', name: 'Rajasthan' },
  { code: '09', name: 'Uttar Pradesh' },
  { code: '10', name: 'Bihar' },
  { code: '11', name: 'Sikkim' },
  { code: '12', name: 'Arunachal Pradesh' },
  { code: '13', name: 'Nagaland' },
  { code: '14', name: 'Manipur' },
  { code: '15', name: 'Mizoram' },
  { code: '16', name: 'Tripura' },
  { code: '17', name: 'Meghalaya' },
  { code: '18', name: 'Assam' },
  { code: '19', name: 'West Bengal' },
  { code: '20', name: 'Jharkhand' },
  { code: '21', name: 'Odisha' },
  { code: '22', name: 'Chhattisgarh' },
  { code: '23', name: 'Madhya Pradesh' },
  { code: '24', name: 'Gujarat' },
  { code: '26', name: 'Dadra and Nagar Haveli and Daman and Diu' },
  { code: '27', name: 'Maharashtra' },
  { code: '28', name: 'Andhra Pradesh (Old)' },
  { code: '29', name: 'Karnataka' },
  { code: '30', name: 'Goa' },
  { code: '31', name: 'Lakshadweep' },
  { code: '32', name: 'Kerala' },
  { code: '33', name: 'Tamil Nadu' },
  { code: '34', name: 'Puducherry' },
  { code: '35', name: 'Andaman and Nicobar Islands' },
  { code: '36', name: 'Telangana' },
  { code: '37', name: 'Andhra Pradesh' },
  { code: '38', name: 'Ladakh' },
];

export const GST_RATE_PRESETS = [0, 5, 12, 18, 28];

export const DEFAULT_UNITS = [
  'Hours',
  'Days',
  'Sprint',
  'Milestone',
  'Project',
  'Month',
  'License',
  'Seat',
  'Unit',
];

export const DEFAULT_CATEGORIES = [
  'Web Development',
  'Mobile Development',
  'Cloud & DevOps',
  'AI & Automation',
  'UI/UX Design',
  'Consulting & Advisory',
  'Maintenance & SLA',
  'Licensing',
];

export const ACCENT_SWATCHES = [
  { name: 'Pathixo Navy', hex: '#083254' },
  { name: 'Pathixo Teal', hex: '#008B94' },
  { name: 'Slate Ink', hex: '#0F172A' },
  { name: 'Indigo Studio', hex: '#3730A3' },
  { name: 'Emerald Trust', hex: '#047857' },
  { name: 'Pathixo Violet', hex: '#7C3AED' },
  { name: 'Graphite', hex: '#334155' },
  { name: 'Burgundy', hex: '#881337' },
];

export const DEFAULT_STYLE_CONFIG: DocumentStyleConfig = {
  templateId: 'modern',
  accentColor: '#083254',
  pageSize: 'A4',
  showLogo: true,
  showHsnSac: true,
  showTaxBreakdown: true,
  showBankDetails: true,
  showUpiQr: true,
  showAmountInWords: true,
  showSignature: true,
  showStatusStamp: true,
  showDiscountColumn: false,
  showNotesAndTerms: true,
  showPlaceOfSupply: true,
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  bank_transfer: 'Bank Transfer (NEFT/RTGS/IMPS/Wire)',
  upi: 'UPI',
  card: 'Credit / Debit Card',
  cash: 'Cash',
  cheque: 'Cheque',
  paypal: 'PayPal',
  stripe: 'Stripe',
  wise: 'Wise',
};

export const STATUS_META: Record<
  string,
  { label: string; bg: string; text: string; dot: string; border: string }
> = {
  draft: {
    label: 'Draft',
    bg: 'bg-slate-100 dark:bg-slate-800/80',
    text: 'text-slate-700 dark:text-slate-300',
    dot: 'bg-slate-400',
    border: 'border-slate-200 dark:border-slate-700',
  },
  sent: {
    label: 'Sent',
    bg: 'bg-sky-50 dark:bg-sky-950/60',
    text: 'text-sky-700 dark:text-sky-300',
    dot: 'bg-sky-500',
    border: 'border-sky-200 dark:border-sky-800',
  },
  partial: {
    label: 'Partial',
    bg: 'bg-amber-50 dark:bg-amber-950/60',
    text: 'text-amber-700 dark:text-amber-300',
    dot: 'bg-amber-500',
    border: 'border-amber-200 dark:border-amber-800',
  },
  paid: {
    label: 'Paid',
    bg: 'bg-emerald-50 dark:bg-emerald-950/60',
    text: 'text-emerald-700 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    border: 'border-emerald-200 dark:border-emerald-800',
  },
  overdue: {
    label: 'Overdue',
    bg: 'bg-rose-50 dark:bg-rose-950/60',
    text: 'text-rose-700 dark:text-rose-300',
    dot: 'bg-rose-500',
    border: 'border-rose-200 dark:border-rose-800',
  },
  cancelled: {
    label: 'Cancelled',
    bg: 'bg-zinc-100 dark:bg-zinc-800/80',
    text: 'text-zinc-500 dark:text-zinc-400',
    dot: 'bg-zinc-400',
    border: 'border-zinc-200 dark:border-zinc-700',
  },
  accepted: {
    label: 'Accepted',
    bg: 'bg-teal-50 dark:bg-teal-950/60',
    text: 'text-teal-700 dark:text-teal-300',
    dot: 'bg-teal-500',
    border: 'border-teal-200 dark:border-teal-800',
  },
  declined: {
    label: 'Declined',
    bg: 'bg-rose-50 dark:bg-rose-950/60',
    text: 'text-rose-700 dark:text-rose-300',
    dot: 'bg-rose-500',
    border: 'border-rose-200 dark:border-rose-800',
  },
};
