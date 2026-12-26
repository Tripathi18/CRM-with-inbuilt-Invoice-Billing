/**
 * Production Webhook Handler Reference for Pathixo Private Limited
 * ----------------------------------------------------------------
 * Handles automatic GST/Export invoice creation & PDF email dispatch for:
 *   1. VAKXO (Desktop App) — Website checkout webhook (Razorpay / Stripe)
 *   2. KrocPDF (Mobile App) — Google Play Billing RTDN / App Store Server Notifications
 *
 * Deployment target: Node.js/Express server, Vercel Serverless, or Supabase Edge Function.
 * Required env vars (NEVER put in Vite frontend!):
 *   - RESEND_API_KEY
 *   - RAZORPAY_WEBHOOK_SECRET
 *   - DATABASE_URL (PostgreSQL)
 */

export interface SubscriptionWebhookEvent {
  productCode: 'vakxo' | 'krocpdf';
  productName: 'VAKXO' | 'KrocPDF';
  planName: string;
  billingCycle: 'monthly' | 'yearly';
  channel: 'website' | 'google_play' | 'app_store';
  paymentId: string;
  customerName: string;
  customerEmail: string;
  amount: number;
  currency: 'INR' | 'USD';
  buyerStateCode: string; // '07' Delhi, '29' Karnataka, '96' Export
  isExport: boolean;
  gstin?: string;
}

export async function processSubscriptionWebhook(
  event: SubscriptionWebhookEvent,
  deps: {
    verifySignature: () => void;
    insertInvoiceAtomic: (payload: SubscriptionWebhookEvent) => Promise<{
      invoiceNumber: string;
      pdfBuffer: Uint8Array;
    }>;
    sendEmail: (opts: {
      from: string;
      to: string;
      bcc: string;
      subject: string;
      text: string;
      attachmentName: string;
      attachmentBytes: Uint8Array;
    }) => Promise<void>;
  },
) {
  deps.verifySignature();
  const { invoiceNumber, pdfBuffer } = await deps.insertInvoiceAtomic(event);

  const safeFilename = `${invoiceNumber.replace(/[/\\]/g, '-')}.pdf`;
  await deps.sendEmail({
    from: 'Pathixo Billing <billing@pathixo.com>',
    to: event.customerEmail,
    bcc: 'accounts@pathixo.com',
    subject: `Your ${event.productName} Invoice #${invoiceNumber} — Pathixo Private Limited`,
    text: [
      `Hi ${event.customerName},`,
      '',
      `Thank you for your ${event.productName} — ${event.planName} subscription!`,
      `Payment Ref: ${event.paymentId}`,
      `Amount Paid: ${event.currency} ${event.amount.toFixed(2)}${event.isExport ? ' (Export 0% GST)' : ' (Incl. 18% GST)'}`,
      '',
      'Your official GST tax invoice PDF is attached.',
      '',
      'Warm regards,',
      'Pathixo Private Limited',
    ].join('\n'),
    attachmentName: safeFilename,
    attachmentBytes: pdfBuffer,
  });

  return { ok: true, invoiceNumber, emailedTo: event.customerEmail };
}
