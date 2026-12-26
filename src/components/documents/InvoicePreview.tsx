import React from 'react';
import {
  amountToWords,
  calculateDocumentTotals,
  formatCurrency,
  resolveEffectiveStatus,
} from '../../domain/calculations';
import { formatDateDisplay } from '../../domain/id';
import type { BillingDocument } from '../../domain/types';
import { UpiQrCode } from '../ui/UpiQrCode';

interface InvoicePreviewProps {
  doc: BillingDocument;
}

const STAMP_COLORS: Record<string, { border: string; text: string; bg: string }> = {
  paid: { border: '#10B981', text: '#047857', bg: '#ECFDF5' },
  accepted: { border: '#0D9488', text: '#0F766E', bg: '#F0FDFA' },
  overdue: { border: '#F43F5E', text: '#BE123C', bg: '#FFF1F2' },
  declined: { border: '#F43F5E', text: '#BE123C', bg: '#FFF1F2' },
  partial: { border: '#F59E0B', text: '#B45309', bg: '#FFFBEB' },
  sent: { border: '#0284C7', text: '#0369A1', bg: '#F0F9FF' },
  cancelled: { border: '#71717A', text: '#52525B', bg: '#F4F4F5' },
  draft: { border: '#94A3B8', text: '#475569', bg: '#F8FAFC' },
};

/**
 * Pixel-accurate printable A4 / US Letter invoice sheet.
 * Uses explicit hex/inline colors so it ALWAYS renders crisply on white paper
 * and exports cleanly even when the surrounding app shell is in Dark Mode.
 */
export const InvoicePreview: React.FC<InvoicePreviewProps> = ({ doc }) => {
  const totals = calculateDocumentTotals(doc);
  const status = resolveEffectiveStatus(doc);
  const seller = doc.sellerSnapshot;
  const client = doc.clientSnapshot;
  const bank = doc.bankSnapshot;
  const style = doc.style;
  const accent = style.accentColor || '#083254';
  const stamp = STAMP_COLORS[status] || STAMP_COLORS.draft;

  const isLetter = style.pageSize === 'LETTER';
  const docTitle =
    doc.type === 'quote'
      ? 'QUOTATION'
      : doc.gstSupplyType === 'export'
        ? 'EXPORT INVOICE'
        : 'TAX INVOICE';

  const isIntra = doc.gstSupplyType === 'intra_state';
  const isExport = doc.gstSupplyType === 'export';
  const showTaxCol = doc.gstSupplyType !== 'none';

  // Template visual variants
  const isClassic = style.templateId === 'classic';
  const isMinimal = style.templateId === 'minimal';
  const isExecutive = style.templateId === 'executive';

  return (
    <div
      className="print-sheet invoice-paper-shadow relative mx-auto flex flex-col justify-between overflow-hidden rounded-lg bg-white text-[#0f172a]"
      style={{
        width: isLetter ? '215.9mm' : '210mm',
        minHeight: isLetter ? '279.4mm' : '297mm',
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      {/* Top Accent Chrome */}
      {!isExecutive && !isMinimal && (
        <div style={{ height: isClassic ? '3px' : '6px', backgroundColor: accent }} />
      )}

      {/* Executive Full-Bleed Header Band */}
      {isExecutive && (
        <div
          className="flex items-start justify-between gap-6 px-10 py-8 text-white"
          style={{ backgroundColor: accent }}
        >
          <div className="flex items-start gap-4">
            {style.showLogo && seller.logoDataUrl && (
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-white p-1.5 shadow-sm">
                <img
                  src={seller.logoDataUrl}
                  alt={seller.legalName}
                  className="h-full w-full object-contain"
                />
              </div>
            )}
            <div>
              <h1
                className="text-xl font-extrabold tracking-tight text-white"
                style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
              >
                {seller.legalName}
              </h1>
              {seller.tagline && (
                <p className="mt-0.5 text-[11px] text-white/80">{seller.tagline}</p>
              )}
              <p className="mt-2 text-[10.5px] leading-relaxed text-white/80">
                {[seller.addressLine1, seller.addressLine2].filter(Boolean).join(', ')}
                <br />
                {[seller.city, seller.stateName, seller.postalCode].filter(Boolean).join(', ')}
                {seller.country ? `, ${seller.country}` : ''}
              </p>
            </div>
          </div>

          <div className="text-right">
            <p className="text-[22px] font-extrabold tracking-tight text-white">{docTitle}</p>
            <p className="mt-1 font-mono text-xs font-semibold text-white/90">#{doc.number}</p>
            {style.showStatusStamp && (
              <span className="mt-2 inline-block rounded-full bg-white/18 px-3 py-0.5 text-[10px] font-bold tracking-widest text-white uppercase">
                {status}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Body Padding Wrapper */}
      <div className={`flex flex-1 flex-col ${isExecutive ? 'px-10 py-8' : 'px-10 py-9'}`}>
        {/* Standard Header (Modern, Classic, Minimal) */}
        {!isExecutive && (
          <div
            className={`flex items-start justify-between gap-6 pb-6 ${
              isClassic ? 'border-b-2 border-[#0f172a]' : 'border-b border-[#e2e8f0]'
            }`}
          >
            <div className="flex items-start gap-4">
              {style.showLogo && seller.logoDataUrl && (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl border border-[#e2e8f0] bg-white p-1.5">
                  <img
                    src={seller.logoDataUrl}
                    alt={seller.legalName}
                    className="h-full w-full object-contain"
                  />
                </div>
              )}
              <div>
                <h1
                  className="text-[19px] font-extrabold tracking-tight text-[#0f172a]"
                  style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
                >
                  {seller.legalName}
                </h1>
                {seller.tagline && (
                  <p className="text-[10.5px] font-medium" style={{ color: accent }}>
                    {seller.tagline}
                  </p>
                )}
                <div className="mt-1.5 space-y-0.5 text-[10.5px] leading-snug text-[#475569]">
                  <p>{[seller.addressLine1, seller.addressLine2].filter(Boolean).join(', ')}</p>
                  <p>
                    {[seller.city, seller.stateName, seller.postalCode].filter(Boolean).join(', ')}
                    {seller.country ? `, ${seller.country}` : ''}
                  </p>
                  <p>
                    {[
                      seller.email,
                      seller.phone,
                      seller.website?.replace(/^https?:\/\//, ''),
                    ]
                      .filter(Boolean)
                      .join('  ·  ')}
                  </p>
                  <p className="pt-0.5 font-mono text-[9.5px] text-[#334155]">
                    {[
                      seller.cin ? `CIN: ${seller.cin}` : '',
                      seller.gstin ? `GSTIN: ${seller.gstin}` : '',
                      seller.pan ? `PAN: ${seller.pan}` : '',
                      isExport && seller.lutNumber ? `LUT: ${seller.lutNumber}` : '',
                    ]
                      .filter(Boolean)
                      .join('   |   ')}
                  </p>
                </div>
              </div>
            </div>

            <div className="shrink-0 text-right">
              <p
                className="text-[24px] leading-none font-extrabold tracking-tight"
                style={{
                  color: isMinimal ? '#0f172a' : accent,
                  fontFamily: "'Plus Jakarta Sans', sans-serif",
                }}
              >
                {docTitle}
              </p>
              <p className="mt-2 font-mono text-xs font-bold text-[#0f172a]">#{doc.number}</p>
              {style.showStatusStamp && (
                <div className="mt-2 flex justify-end">
                  <span
                    className="inline-block rounded-full border px-2.5 py-0.5 text-[9.5px] font-bold tracking-widest uppercase"
                    style={{
                      borderColor: stamp.border,
                      color: stamp.text,
                      backgroundColor: stamp.bg,
                    }}
                  >
                    {status}
                  </span>
                </div>
              )}
              {doc.convertedFromQuoteNumber && (
                <p className="mt-1.5 text-[9.5px] text-[#64748b]">
                  Ref Quote: {doc.convertedFromQuoteNumber}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Executive Seller Tax Meta Strip */}
        {isExecutive && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#f8fafc] px-4 py-2 text-[10px] text-[#475569]">
            <span>
              {[seller.email, seller.phone, seller.website?.replace(/^https?:\/\//, '')]
                .filter(Boolean)
                .join('  ·  ')}
            </span>
            <span className="font-mono font-medium text-[#1e293b]">
              {[
                seller.cin ? `CIN: ${seller.cin}` : '',
                seller.gstin ? `GSTIN: ${seller.gstin}` : '',
                seller.pan ? `PAN: ${seller.pan}` : '',
              ]
                .filter(Boolean)
                .join('  |  ')}
            </span>
          </div>
        )}

        {/* Bill To & Document Metadata */}
        <div className={`grid grid-cols-12 gap-6 ${isExecutive ? 'mt-1' : 'mt-6'} pb-6`}>
          <div className="col-span-7">
            <p
              className="text-[9.5px] font-bold tracking-widest uppercase"
              style={{ color: isMinimal ? '#64748b' : accent }}
            >
              {doc.type === 'quote' ? 'Prepared For' : 'Bill To'}
            </p>
            <p className="mt-1 text-[13.5px] font-bold text-[#0f172a]">
              {client.name || 'Client Name'}
            </p>
            <div className="mt-1 space-y-0.5 text-[10.5px] leading-relaxed text-[#475569]">
              {client.contactPerson && <p>Attn: {client.contactPerson}</p>}
              {(client.addressLine1 || client.addressLine2) && (
                <p>{[client.addressLine1, client.addressLine2].filter(Boolean).join(', ')}</p>
              )}
              {(client.city || client.stateName || client.postalCode || client.country) && (
                <p>
                  {[client.city, client.stateName, client.postalCode].filter(Boolean).join(', ')}
                  {client.country ? `, ${client.country}` : ''}
                </p>
              )}
              {(client.email || client.phone) && (
                <p>{[client.email, client.phone].filter(Boolean).join('  ·  ')}</p>
              )}
              {(client.gstin || client.pan) && (
                <p className="pt-0.5 font-mono text-[9.5px] font-medium text-[#334155]">
                  {[
                    client.gstin ? `GSTIN: ${client.gstin}` : '',
                    client.pan ? `PAN: ${client.pan}` : '',
                  ]
                    .filter(Boolean)
                    .join('   |   ')}
                </p>
              )}
            </div>
          </div>

          <div className="col-span-5">
            <div className="rounded-xl border border-[#e2e8f0] bg-[#f8fafc]/80 p-3.5 text-[10.5px]">
              <dl className="space-y-1.5">
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748b]">Issue Date</dt>
                  <dd className="font-semibold text-[#0f172a]">
                    {formatDateDisplay(doc.issueDate)}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748b]">
                    {doc.type === 'quote' ? 'Valid Until' : 'Due Date'}
                  </dt>
                  <dd className="font-semibold text-[#0f172a]">{formatDateDisplay(doc.dueDate)}</dd>
                </div>
                {doc.poNumber && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#64748b]">PO / Reference</dt>
                    <dd className="font-mono text-[10px] font-semibold text-[#0f172a]">
                      {doc.poNumber}
                    </dd>
                  </div>
                )}
                {style.showPlaceOfSupply && doc.placeOfSupplyStateName && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#64748b]">Place of Supply</dt>
                    <dd className="text-right font-semibold text-[#0f172a]">
                      {doc.placeOfSupplyStateName}
                      {doc.placeOfSupplyStateCode ? ` (${doc.placeOfSupplyStateCode})` : ''}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between gap-2">
                  <dt className="text-[#64748b]">Currency</dt>
                  <dd className="font-semibold text-[#0f172a]">{doc.currencyCode}</dd>
                </div>
                {doc.reverseCharge && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-[#64748b]">Reverse Charge</dt>
                    <dd className="font-bold text-[#b45309]">Applicable</dd>
                  </div>
                )}
              </dl>
            </div>
          </div>
        </div>

        {/* Optional Project / Engagement Subject */}
        {doc.projectTitle && (
          <div className="mb-4 flex items-center gap-2 border-l-3 pl-3 text-[11px]" style={{ borderColor: accent }}>
            <span className="font-bold tracking-wide text-[#64748b] uppercase">Subject:</span>
            <span className="font-semibold text-[#0f172a]">{doc.projectTitle}</span>
          </div>
        )}

        {/* Line Items Table */}
        <div className="overflow-hidden rounded-lg border border-[#e2e8f0]">
          <table className="w-full border-collapse text-left text-[10.5px]">
            <thead>
              <tr
                style={{
                  backgroundColor: isMinimal ? '#f8fafc' : accent,
                  color: isMinimal ? '#0f172a' : '#ffffff',
                }}
                className={isMinimal ? 'border-b border-[#cbd5e1]' : ''}
              >
                <th className="w-8 px-2.5 py-2.5 text-center text-[9.5px] font-bold uppercase">#</th>
                <th className="px-3 py-2.5 text-[9.5px] font-bold uppercase">Item &amp; Description</th>
                {style.showHsnSac && (
                  <th className="px-2.5 py-2.5 text-center text-[9.5px] font-bold uppercase">
                    SAC/HSN
                  </th>
                )}
                <th className="px-2.5 py-2.5 text-right text-[9.5px] font-bold uppercase">Qty</th>
                <th className="px-2.5 py-2.5 text-right text-[9.5px] font-bold uppercase">Rate</th>
                {style.showDiscountColumn && (
                  <th className="px-2.5 py-2.5 text-right text-[9.5px] font-bold uppercase">Disc.</th>
                )}
                {showTaxCol && (
                  <th className="px-2.5 py-2.5 text-right text-[9.5px] font-bold uppercase">
                    {isExport ? 'Tax' : 'GST'}
                  </th>
                )}
                <th className="px-3 py-2.5 text-right text-[9.5px] font-bold uppercase">Amount</th>
              </tr>
            </thead>
            <tbody>
              {doc.items.map((item, idx) => {
                const calc = totals.lines[idx];
                return (
                  <tr
                    key={item.id}
                    className={`border-b border-[#f1f5f9] last:border-b-0 ${
                      idx % 2 === 1 && !isMinimal ? 'bg-[#f8fafc]/70' : 'bg-white'
                    }`}
                  >
                    <td className="px-2.5 py-3 text-center align-top text-[#64748b]">{idx + 1}</td>
                    <td className="px-3 py-3 align-top">
                      <p className="font-semibold text-[#0f172a]">{item.name || 'Service Item'}</p>
                      {item.description && (
                        <p className="mt-0.5 text-[9.5px] leading-snug text-[#64748b]">
                          {item.description}
                        </p>
                      )}
                    </td>
                    {style.showHsnSac && (
                      <td className="px-2.5 py-3 text-center align-top font-mono text-[9.5px] text-[#475569]">
                        {item.hsnSac || '—'}
                      </td>
                    )}
                    <td className="tabular-nums px-2.5 py-3 text-right align-top whitespace-nowrap text-[#334155]">
                      {item.quantity} <span className="text-[9.5px] text-[#64748b]">{item.unit}</span>
                    </td>
                    <td className="tabular-nums px-2.5 py-3 text-right align-top whitespace-nowrap text-[#334155]">
                      {formatCurrency(item.rate, doc.currencyCode)}
                    </td>
                    {style.showDiscountColumn && (
                      <td className="tabular-nums px-2.5 py-3 text-right align-top whitespace-nowrap text-[#475569]">
                        {calc.discountAmount > 0
                          ? item.discountType === 'percent'
                            ? `${item.discountValue}%`
                            : formatCurrency(calc.discountAmount, doc.currencyCode)
                          : '—'}
                      </td>
                    )}
                    {showTaxCol && (
                      <td className="tabular-nums px-2.5 py-3 text-right align-top whitespace-nowrap text-[#475569]">
                        {calc.taxRate}%
                      </td>
                    )}
                    <td className="tabular-nums px-3 py-3 text-right align-top whitespace-nowrap font-semibold text-[#0f172a]">
                      {formatCurrency(calc.lineTotal, doc.currencyCode)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Summary & Tax Breakdown Row */}
        <div className="mt-6 grid grid-cols-12 gap-6">
          {/* Left: Amount in words + GST Breakdown table */}
          <div className="col-span-7 space-y-4">
            {style.showAmountInWords && (
              <div className="rounded-lg bg-[#f8fafc] p-3">
                <p className="text-[9px] font-bold tracking-widest text-[#64748b] uppercase">
                  Total Amount in Words
                </p>
                <p className="mt-1 text-[10.5px] font-medium text-[#1e293b] italic">
                  {amountToWords(totals.grandTotal, doc.currencyCode)}
                </p>
              </div>
            )}

            {style.showTaxBreakdown && totals.taxBuckets.some((b) => b.totalTax > 0) && (
              <div>
                <p className="mb-1.5 text-[9px] font-bold tracking-widest text-[#64748b] uppercase">
                  GST Tax Summary ({isIntra ? 'Intra-State' : 'Inter-State'})
                </p>
                <table className="w-full border-collapse overflow-hidden rounded-md border border-[#e2e8f0] text-[9.5px]">
                  <thead>
                    <tr className="bg-[#f1f5f9] text-[#475569]">
                      <th className="px-2 py-1.5 text-left font-bold">Rate</th>
                      <th className="px-2 py-1.5 text-right font-bold">Taxable Value</th>
                      {isIntra ? (
                        <>
                          <th className="px-2 py-1.5 text-right font-bold">CGST</th>
                          <th className="px-2 py-1.5 text-right font-bold">SGST</th>
                        </>
                      ) : (
                        <th className="px-2 py-1.5 text-right font-bold">IGST</th>
                      )}
                      <th className="px-2 py-1.5 text-right font-bold">Total Tax</th>
                    </tr>
                  </thead>
                  <tbody>
                    {totals.taxBuckets.map((b) => (
                      <tr key={b.rate} className="border-t border-[#e2e8f0] text-[#334155]">
                        <td className="px-2 py-1.5 font-semibold">{b.rate}%</td>
                        <td className="tabular-nums px-2 py-1.5 text-right">
                          {formatCurrency(b.taxableAmount, doc.currencyCode)}
                        </td>
                        {isIntra ? (
                          <>
                            <td className="tabular-nums px-2 py-1.5 text-right">
                              {formatCurrency(b.cgstAmount, doc.currencyCode)}
                            </td>
                            <td className="tabular-nums px-2 py-1.5 text-right">
                              {formatCurrency(b.sgstAmount, doc.currencyCode)}
                            </td>
                          </>
                        ) : (
                          <td className="tabular-nums px-2 py-1.5 text-right">
                            {formatCurrency(b.igstAmount, doc.currencyCode)}
                          </td>
                        )}
                        <td className="tabular-nums px-2 py-1.5 text-right font-semibold text-[#0f172a]">
                          {formatCurrency(b.totalTax, doc.currencyCode)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {isExport && (
              <p className="rounded-lg border border-dashed border-[#cbd5e1] bg-[#f8fafc] px-3 py-2 text-[9.5px] font-medium text-[#475569]">
                Supply meant for export of services under Letter of Undertaking without payment of
                IGST (Zero-Rated Supply).
              </p>
            )}
          </div>

          {/* Right: Totals Card */}
          <div className="col-span-5">
            <div className="space-y-1.5 text-[10.5px]">
              <div className="flex justify-between text-[#475569]">
                <span>Subtotal</span>
                <span className="tabular-nums font-medium text-[#0f172a]">
                  {formatCurrency(totals.subtotal, doc.currencyCode)}
                </span>
              </div>

              {totals.docDiscountAmount > 0 && (
                <div className="flex justify-between text-[#047857]">
                  <span>
                    Discount{doc.discountType === 'percent' ? ` (${doc.discountValue}%)` : ''}
                  </span>
                  <span className="tabular-nums font-medium">
                    - {formatCurrency(totals.docDiscountAmount, doc.currencyCode)}
                  </span>
                </div>
              )}

              {doc.taxMode === 'inclusive' && totals.totalTax > 0 && (
                <div className="flex justify-between text-[9.5px] text-[#64748b]">
                  <span>Includes Tax (Inclusive Pricing)</span>
                  <span className="tabular-nums">
                    {formatCurrency(totals.totalTax, doc.currencyCode)}
                  </span>
                </div>
              )}

              {isIntra && totals.totalTax > 0 && (
                <>
                  <div className="flex justify-between text-[#475569]">
                    <span>CGST</span>
                    <span className="tabular-nums font-medium text-[#0f172a]">
                      {formatCurrency(totals.totalCgst, doc.currencyCode)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#475569]">
                    <span>SGST</span>
                    <span className="tabular-nums font-medium text-[#0f172a]">
                      {formatCurrency(totals.totalSgst, doc.currencyCode)}
                    </span>
                  </div>
                </>
              )}

              {!isIntra && !isExport && doc.gstSupplyType !== 'none' && totals.totalTax > 0 && (
                <div className="flex justify-between text-[#475569]">
                  <span>IGST</span>
                  <span className="tabular-nums font-medium text-[#0f172a]">
                    {formatCurrency(totals.totalIgst, doc.currencyCode)}
                  </span>
                </div>
              )}

              {totals.shippingAmount > 0 && (
                <div className="flex justify-between text-[#475569]">
                  <span>Shipping / Handling</span>
                  <span className="tabular-nums font-medium text-[#0f172a]">
                    {formatCurrency(totals.shippingAmount, doc.currencyCode)}
                  </span>
                </div>
              )}

              {totals.surchargeAmount > 0 && (
                <div className="flex justify-between text-[#475569]">
                  <span>{doc.surchargeLabel || 'Surcharge'}</span>
                  <span className="tabular-nums font-medium text-[#0f172a]">
                    {formatCurrency(totals.surchargeAmount, doc.currencyCode)}
                  </span>
                </div>
              )}

              {totals.roundOffAmount !== 0 && (
                <div className="flex justify-between text-[#64748b]">
                  <span>Round Off</span>
                  <span className="tabular-nums">
                    {totals.roundOffAmount > 0 ? '+' : ''}
                    {formatCurrency(totals.roundOffAmount, doc.currencyCode)}
                  </span>
                </div>
              )}

              <div
                className="mt-2.5 flex items-center justify-between rounded-lg px-3.5 py-2.5 text-white"
                style={{ backgroundColor: isMinimal ? '#0f172a' : accent }}
              >
                <span className="text-[11px] font-bold tracking-wide uppercase">Grand Total</span>
                <span className="tabular-nums text-[14px] font-extrabold">
                  {formatCurrency(totals.grandTotal, doc.currencyCode)}
                </span>
              </div>

              {doc.type === 'invoice' && totals.totalPaid > 0 && (
                <div className="space-y-1 pt-1.5">
                  <div className="flex justify-between text-[#047857]">
                    <span>Amount Paid</span>
                    <span className="tabular-nums font-semibold">
                      - {formatCurrency(totals.totalPaid, doc.currencyCode)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#e2e8f0] pt-1.5 text-[11px] font-bold">
                    <span style={{ color: totals.balanceDue > 0 ? '#be123c' : '#047857' }}>
                      Balance Due
                    </span>
                    <span
                      className="tabular-nums"
                      style={{ color: totals.balanceDue > 0 ? '#be123c' : '#047857' }}
                    >
                      {formatCurrency(totals.balanceDue, doc.currencyCode)}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Spacer pushes bank/signature/footer cleanly toward bottom */}
        <div className="flex-1" />

        {/* Bank + QR + Signature Row */}
        <div className="mt-8 flex items-end justify-between gap-6 border-t border-[#e2e8f0] pt-5">
          <div className="flex items-start gap-4">
            {style.showBankDetails && bank && (
              <div className="text-[9.5px] leading-relaxed text-[#475569]">
                <p
                  className="mb-1 text-[9px] font-bold tracking-widest uppercase"
                  style={{ color: isMinimal ? '#64748b' : accent }}
                >
                  Payment &amp; Bank Details
                </p>
                <p>
                  <span className="text-[#64748b]">Account Name:</span>{' '}
                  <strong className="text-[#0f172a]">{bank.accountHolder}</strong>
                </p>
                <p>
                  <span className="text-[#64748b]">Bank:</span> {bank.bankName}
                  {bank.branch ? ` · ${bank.branch}` : ''}
                </p>
                <p className="font-mono text-[9.5px]">
                  <span className="font-sans text-[#64748b]">A/C No.:</span>{' '}
                  <strong className="text-[#0f172a]">{bank.accountNumber}</strong>
                </p>
                <p className="font-mono text-[9.5px]">
                  {bank.ifscCode && (
                    <>
                      <span className="font-sans text-[#64748b]">IFSC:</span> {bank.ifscCode}
                    </>
                  )}
                  {bank.ifscCode && bank.swiftCode && '  ·  '}
                  {bank.swiftCode && (
                    <>
                      <span className="font-sans text-[#64748b]">SWIFT:</span> {bank.swiftCode}
                    </>
                  )}
                </p>
                {bank.upiId && doc.currencyCode === 'INR' && (
                  <p className="font-mono text-[9.5px]">
                    <span className="font-sans text-[#64748b]">UPI:</span> {bank.upiId}
                  </p>
                )}
              </div>
            )}

            {style.showUpiQr &&
              doc.type === 'invoice' &&
              doc.currencyCode === 'INR' &&
              bank?.upiId &&
              totals.balanceDue > 0 && (
                <UpiQrCode
                  upiId={bank.upiId}
                  payeeName={seller.legalName}
                  amount={totals.balanceDue}
                  note={`Invoice ${doc.number}`}
                  size={74}
                />
              )}
          </div>

          {style.showSignature && (
            <div className="w-[190px] shrink-0 text-right">
              <p className="text-[9.5px] font-medium text-[#64748b]">For {seller.legalName}</p>
              <div className="my-1.5 flex h-12 items-end justify-end">
                {(doc.senderSnapshot?.signatureDataUrl) ? (
                  <img
                    src={doc.senderSnapshot.signatureDataUrl}
                    alt={`${doc.senderSnapshot.name} signature`}
                    className="max-h-12 max-w-[155px] object-contain"
                  />
                ) : (
                  <div className="h-6" />
                )}
              </div>
              <div className="border-t border-[#94a3b8] pt-1">
                <p className="text-[10.5px] font-bold text-[#0f172a]">
                  {doc.senderSnapshot?.name || doc.createdByName || 'Authorized Signatory'}
                </p>
                <p className="text-[9px] text-[#64748b]">
                  {doc.senderSnapshot?.title || 'Authorized Representative'}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Notes & Terms */}
        {style.showNotesAndTerms && (doc.notes || doc.terms) && (
          <div className="mt-5 grid grid-cols-1 gap-4 rounded-lg bg-[#f8fafc] p-3.5 text-[9.5px] leading-relaxed text-[#475569] sm:grid-cols-2">
            {doc.notes && (
              <div>
                <p className="mb-1 text-[8.5px] font-bold tracking-widest text-[#64748b] uppercase">
                  Notes
                </p>
                <p className="whitespace-pre-line">{doc.notes}</p>
              </div>
            )}
            {doc.terms && (
              <div>
                <p className="mb-1 text-[8.5px] font-bold tracking-widest text-[#64748b] uppercase">
                  Terms &amp; Conditions
                </p>
                <p className="whitespace-pre-line">{doc.terms}</p>
              </div>
            )}
          </div>
        )}

        {/* Computer-generated footer */}
        <div className="mt-5 flex items-center justify-between border-t border-[#f1f5f9] pt-3 text-[8.5px] text-[#94a3b8]">
          <span>
            Computer-generated {doc.type === 'quote' ? 'quotation' : 'invoice'} — {seller.legalName}
          </span>
          <span>{seller.website?.replace(/^https?:\/\//, '') || 'pathixo.com'}</span>
        </div>
      </div>
    </div>
  );
};
