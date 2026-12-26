import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import {
  amountToWords,
  buildUpiUri,
  calculateDocumentTotals,
  formatNumber,
  resolveEffectiveStatus,
} from './calculations';
import { CURRENCY_MAP } from './constants';
import { formatDateDisplay } from './id';
import type { BillingDocument } from './types';

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [8, 50, 84];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function pdfCurrency(amount: number, code: string): string {
  // jsPDF built-in Helvetica lacks the ₹ glyph, so use ASCII-safe "INR " for INR
  const cfg = CURRENCY_MAP[code];
  const prefix = code === 'INR' ? 'Rs. ' : cfg?.symbol || `${code} `;
  return `${prefix}${formatNumber(amount, code, cfg?.decimals ?? 2)}`;
}

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/')) return url;
  try {
    const res = await fetch(url);
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function exportDocumentToPdf(doc: BillingDocument): Promise<void> {
  const format = doc.style.pageSize === 'LETTER' ? 'letter' : 'a4';
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const accent = hexToRgb(doc.style.accentColor || '#083254');
  const seller = doc.sellerSnapshot;
  const client = doc.clientSnapshot;
  const totals = calculateDocumentTotals(doc);
  const status = resolveEffectiveStatus(doc);

  // Top accent bar
  pdf.setFillColor(...accent);
  pdf.rect(0, 0, pageW, 3.5, 'F');

  let y = 14;

  // Logo + Company Block (Left)
  let textStartX = margin;
  if (doc.style.showLogo && seller.logoDataUrl) {
    const logoData = await loadImageAsDataUrl(seller.logoDataUrl);
    if (logoData) {
      try {
        pdf.addImage(logoData, 'PNG', margin, y - 1, 14, 14);
        textStartX = margin + 18;
      } catch {
        // Ignore invalid image format
      }
    }
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.setTextColor(15, 23, 42);
  pdf.text(seller.legalName || 'Pathixo Private Limited', textStartX, y + 3.5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.2);
  pdf.setTextColor(71, 85, 105);
  let sellerY = y + 8;
  const sellerLines = [
    [seller.addressLine1, seller.addressLine2].filter(Boolean).join(', '),
    [seller.city, seller.stateName, seller.postalCode].filter(Boolean).join(', ') +
      (seller.country ? `, ${seller.country}` : ''),
    [seller.email, seller.phone, seller.website?.replace(/^https?:\/\//, '')]
      .filter(Boolean)
      .join('  |  '),
    [
      seller.cin ? `CIN: ${seller.cin}` : '',
      seller.gstin ? `GSTIN: ${seller.gstin}` : '',
      seller.pan ? `PAN: ${seller.pan}` : '',
    ]
      .filter(Boolean)
      .join('  |  '),
  ].filter(Boolean);

  for (const line of sellerLines) {
    pdf.text(line, textStartX, sellerY);
    sellerY += 4;
  }

  // Document Title Block (Right)
  const docLabel =
    doc.type === 'quote'
      ? 'QUOTATION'
      : doc.gstSupplyType === 'export'
        ? 'EXPORT INVOICE'
        : 'TAX INVOICE';

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(19);
  pdf.setTextColor(...accent);
  pdf.text(docLabel, pageW - margin, y + 4, { align: 'right' });

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(15, 23, 42);
  pdf.text(`#${doc.number}`, pageW - margin, y + 10, { align: 'right' });

  if (doc.style.showStatusStamp) {
    const statusText = status.toUpperCase();
    const badgeW = Math.max(20, pdf.getTextWidth(statusText) + 6);
    pdf.setFillColor(...(status === 'paid' || status === 'accepted' ? [220, 252, 231] : status === 'overdue' || status === 'declined' ? [255, 228, 230] : [241, 245, 249]) as [number, number, number]);
    pdf.roundedRect(pageW - margin - badgeW, y + 12.5, badgeW, 5.5, 1.2, 1.2, 'F');
    pdf.setFontSize(7.5);
    pdf.setTextColor(...(status === 'paid' || status === 'accepted' ? [21, 128, 61] : status === 'overdue' || status === 'declined' ? [190, 18, 60] : [51, 65, 85]) as [number, number, number]);
    pdf.text(statusText, pageW - margin - badgeW / 2, y + 16.2, { align: 'center' });
  }

  y = Math.max(sellerY + 4, y + 25);

  // Subtle divider
  pdf.setDrawColor(226, 232, 240);
  pdf.setLineWidth(0.3);
  pdf.line(margin, y, pageW - margin, y);
  y += 6;

  // Bill To (Left) & Invoice Meta (Right)
  const metaX = pageW - margin - 66;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.5);
  pdf.setTextColor(100, 116, 139);
  pdf.text(doc.type === 'quote' ? 'PREPARED FOR' : 'BILL TO', margin, y);

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.setTextColor(15, 23, 42);
  pdf.text(client.name || 'Client Name', margin, y + 5);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8.3);
  pdf.setTextColor(71, 85, 105);
  let cy = y + 9.2;
  const clientLines = [
    client.contactPerson ? `Attn: ${client.contactPerson}` : '',
    [client.addressLine1, client.addressLine2].filter(Boolean).join(', '),
    [client.city, client.stateName, client.postalCode, client.country].filter(Boolean).join(', '),
    [client.email, client.phone].filter(Boolean).join('  |  '),
    client.gstin ? `GSTIN: ${client.gstin}` : '',
    client.pan ? `PAN: ${client.pan}` : '',
  ].filter(Boolean);
  for (const line of clientLines) {
    pdf.text(line, margin, cy);
    cy += 4;
  }

  const metaRows: [string, string][] = [
    ['Issue Date', formatDateDisplay(doc.issueDate)],
    [doc.type === 'quote' ? 'Valid Until' : 'Due Date', formatDateDisplay(doc.dueDate)],
  ];
  if (doc.poNumber) metaRows.push(['PO / Ref No.', doc.poNumber]);
  if (doc.projectTitle) metaRows.push(['Project', doc.projectTitle.slice(0, 28)]);
  if (doc.style.showPlaceOfSupply && doc.placeOfSupplyStateName) {
    metaRows.push([
      'Place of Supply',
      `${doc.placeOfSupplyStateName}${doc.placeOfSupplyStateCode ? ` (${doc.placeOfSupplyStateCode})` : ''}`,
    ]);
  }
  metaRows.push(['Currency', doc.currencyCode]);

  let my = y;
  for (const [k, v] of metaRows) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text(k, metaX, my + 1);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(15, 23, 42);
    pdf.text(v, pageW - margin, my + 1, { align: 'right' });
    my += 4.6;
  }

  y = Math.max(cy, my) + 6;

  // Line Items Table
  const headCols: string[] = ['#', 'Item & Description'];
  if (doc.style.showHsnSac) headCols.push('HSN/SAC');
  headCols.push('Qty', 'Rate');
  if (doc.style.showDiscountColumn) headCols.push('Disc.');
  if (doc.gstSupplyType !== 'none') headCols.push('Tax');
  headCols.push('Amount');

  const bodyRows = doc.items.map((item, idx) => {
    const calc = totals.lines[idx];
    const row: string[] = [
      String(idx + 1),
      item.description ? `${item.name}\n${item.description}` : item.name,
    ];
    if (doc.style.showHsnSac) row.push(item.hsnSac || '-');
    row.push(`${item.quantity} ${item.unit || ''}`.trim());
    row.push(pdfCurrency(item.rate, doc.currencyCode));
    if (doc.style.showDiscountColumn) {
      row.push(calc.discountAmount > 0 ? pdfCurrency(calc.discountAmount, doc.currencyCode) : '-');
    }
    if (doc.gstSupplyType !== 'none') {
      row.push(`${calc.taxRate}%`);
    }
    row.push(pdfCurrency(calc.lineTotal, doc.currencyCode));
    return row;
  });

  autoTable(pdf, {
    startY: y,
    head: [headCols],
    body: bodyRows,
    margin: { left: margin, right: margin },
    theme: 'striped',
    headStyles: {
      fillColor: accent,
      textColor: 255,
      fontSize: 8,
      fontStyle: 'bold',
      cellPadding: 3,
    },
    bodyStyles: {
      fontSize: 8,
      textColor: [30, 41, 59],
      cellPadding: 3,
      valign: 'top',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      [headCols.length - 1]: { halign: 'right', fontStyle: 'bold' },
    },
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  y = (pdf as any).lastAutoTable.finalY + 6;

  // Check page break before summary
  if (y > pageH - 85) {
    pdf.addPage();
    y = 16;
  }

  // Left side: Amount in words & Tax breakdown; Right side: Totals summary
  const summaryW = 72;
  const summaryX = pageW - margin - summaryW;
  const leftColW = contentW - summaryW - 8;

  let leftY = y;
  if (doc.style.showAmountInWords) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text('AMOUNT IN WORDS', margin, leftY + 2);
    pdf.setFont('helvetica', 'italic');
    pdf.setFontSize(8.5);
    pdf.setTextColor(15, 23, 42);
    const wrappedWords = pdf.splitTextToSize(
      amountToWords(totals.grandTotal, doc.currencyCode),
      leftColW,
    );
    pdf.text(wrappedWords, margin, leftY + 6.5);
    leftY += 7 + wrappedWords.length * 4;
  }

  if (doc.style.showTaxBreakdown && totals.taxBuckets.some((b) => b.totalTax > 0)) {
    const isIntra = doc.gstSupplyType === 'intra_state';
    const taxHead = isIntra
      ? ['GST %', 'Taxable', 'CGST', 'SGST']
      : ['GST %', 'Taxable', 'IGST'];
    const taxBody = totals.taxBuckets.map((b) =>
      isIntra
        ? [
            `${b.rate}%`,
            pdfCurrency(b.taxableAmount, doc.currencyCode),
            pdfCurrency(b.cgstAmount, doc.currencyCode),
            pdfCurrency(b.sgstAmount, doc.currencyCode),
          ]
        : [
            `${b.rate}%`,
            pdfCurrency(b.taxableAmount, doc.currencyCode),
            pdfCurrency(b.igstAmount, doc.currencyCode),
          ],
    );
    autoTable(pdf, {
      startY: leftY + 1,
      head: [taxHead],
      body: taxBody,
      margin: { left: margin, right: pageW - margin - leftColW },
      tableWidth: leftColW,
      theme: 'grid',
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [51, 65, 85],
        fontSize: 7,
        fontStyle: 'bold',
        cellPadding: 2,
      },
      bodyStyles: {
        fontSize: 7,
        textColor: [51, 65, 85],
        cellPadding: 2,
      },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    leftY = (pdf as any).lastAutoTable.finalY + 4;
  }

  // Totals Card (Right)
  const totalLines: [string, string, boolean?][] = [
    ['Subtotal', pdfCurrency(totals.subtotal, doc.currencyCode)],
  ];
  if (totals.docDiscountAmount > 0) {
    totalLines.push([
      `Discount${doc.discountType === 'percent' ? ` (${doc.discountValue}%)` : ''}`,
      `- ${pdfCurrency(totals.docDiscountAmount, doc.currencyCode)}`,
    ]);
  }
  if (doc.gstSupplyType === 'intra_state' && totals.totalTax > 0) {
    totalLines.push(['CGST', pdfCurrency(totals.totalCgst, doc.currencyCode)]);
    totalLines.push(['SGST', pdfCurrency(totals.totalSgst, doc.currencyCode)]);
  } else if (doc.gstSupplyType === 'inter_state' && totals.totalTax > 0) {
    totalLines.push(['IGST', pdfCurrency(totals.totalIgst, doc.currencyCode)]);
  } else if (doc.gstSupplyType === 'export') {
    totalLines.push(['Tax (Export / Zero-Rated)', pdfCurrency(0, doc.currencyCode)]);
  }
  if (totals.shippingAmount > 0) {
    totalLines.push(['Shipping / Handling', pdfCurrency(totals.shippingAmount, doc.currencyCode)]);
  }
  if (totals.surchargeAmount > 0) {
    totalLines.push([
      doc.surchargeLabel || 'Surcharge',
      pdfCurrency(totals.surchargeAmount, doc.currencyCode),
    ]);
  }
  if (totals.roundOffAmount !== 0) {
    totalLines.push(['Round Off', pdfCurrency(totals.roundOffAmount, doc.currencyCode)]);
  }

  let ry = y;
  pdf.setFontSize(8.3);
  for (const [label, val] of totalLines) {
    pdf.setFont('helvetica', 'normal');
    pdf.setTextColor(71, 85, 105);
    pdf.text(label, summaryX, ry + 2);
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(15, 23, 42);
    pdf.text(val, pageW - margin, ry + 2, { align: 'right' });
    ry += 5;
  }

  // Grand total strip
  ry += 1;
  pdf.setFillColor(...accent);
  pdf.roundedRect(summaryX - 2, ry - 1, summaryW + 2, 9, 1.5, 1.5, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.setTextColor(255, 255, 255);
  pdf.text('Grand Total', summaryX + 1.5, ry + 5);
  pdf.text(pdfCurrency(totals.grandTotal, doc.currencyCode), pageW - margin - 1.5, ry + 5, {
    align: 'right',
  });
  ry += 12;

  if (doc.type === 'invoice' && totals.totalPaid > 0) {
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8.2);
    pdf.setTextColor(21, 128, 61);
    pdf.text('Paid Amount', summaryX, ry);
    pdf.text(`- ${pdfCurrency(totals.totalPaid, doc.currencyCode)}`, pageW - margin, ry, {
      align: 'right',
    });
    ry += 4.8;
    pdf.setFont('helvetica', 'bold');
    pdf.setTextColor(totals.balanceDue > 0 ? 190 : 21, totals.balanceDue > 0 ? 18 : 128, totals.balanceDue > 0 ? 60 : 61);
    pdf.text('Balance Due', summaryX, ry);
    pdf.text(pdfCurrency(totals.balanceDue, doc.currencyCode), pageW - margin, ry, {
      align: 'right',
    });
    ry += 5;
  }

  y = Math.max(leftY, ry) + 6;

  // Bank Details + UPI QR + Signature row
  if (y > pageH - 60) {
    pdf.addPage();
    y = 16;
  }

  pdf.setDrawColor(226, 232, 240);
  pdf.setLineWidth(0.3);
  pdf.line(margin, y, pageW - margin, y);
  y += 6;

  const bank = doc.bankSnapshot;
  let bottomLeftY = y;
  if (doc.style.showBankDetails && bank) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text('BANK & PAYMENT DETAILS', margin, bottomLeftY);
    bottomLeftY += 4.5;

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(30, 41, 59);
    const bLines = [
      `Account Name: ${bank.accountHolder}`,
      `Bank: ${bank.bankName}${bank.branch ? ` (${bank.branch})` : ''}`,
      `Account No.: ${bank.accountNumber}`,
      bank.ifscCode ? `IFSC: ${bank.ifscCode}` : '',
      bank.swiftCode ? `SWIFT: ${bank.swiftCode}` : '',
      bank.upiId && doc.currencyCode === 'INR' ? `UPI ID: ${bank.upiId}` : '',
    ].filter(Boolean);
    for (const line of bLines) {
      pdf.text(line, margin, bottomLeftY);
      bottomLeftY += 3.9;
    }
  }

  // Optional UPI QR code (only for INR invoices with UPI ID)
  if (
    doc.style.showUpiQr &&
    doc.type === 'invoice' &&
    doc.currencyCode === 'INR' &&
    bank?.upiId &&
    totals.balanceDue > 0
  ) {
    try {
      const qrUri = buildUpiUri({
        upiId: bank.upiId,
        payeeName: seller.legalName,
        amount: totals.balanceDue,
        note: `Invoice ${doc.number}`,
      });
      const qrData = await QRCode.toDataURL(qrUri, { margin: 1, width: 160 });
      const qrX = pageW - margin - 68;
      pdf.addImage(qrData, 'PNG', qrX, y - 1, 22, 22);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(6.5);
      pdf.setTextColor(71, 85, 105);
      pdf.text('SCAN TO PAY (UPI)', qrX + 11, y + 24, { align: 'center' });
    } catch {
      // Skip QR on failure
    }
  }

  // Dynamic Sender Signature block (strictly bound to document sender, NO hardcoded Admin fallback)
  if (doc.style.showSignature) {
    const sigX = pageW - margin;
    const senderName = doc.senderSnapshot?.name || doc.createdByName || 'Authorized Signatory';
    const senderTitle = doc.senderSnapshot?.title || 'Authorized Representative';
    const senderSig = doc.senderSnapshot?.signatureDataUrl || '';

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.5);
    pdf.setTextColor(100, 116, 139);
    pdf.text(`For ${seller.legalName}`, sigX, y, { align: 'right' });

    if (senderSig) {
      try {
        pdf.addImage(senderSig, 'PNG', sigX - 38, y + 2, 36, 12);
      } catch {
        // Ignore invalid sig
      }
    }
    pdf.setDrawColor(148, 163, 184);
    pdf.line(sigX - 42, y + 17, sigX, y + 17);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(15, 23, 42);
    pdf.text(senderName, sigX, y + 21, { align: 'right' });
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7.2);
    pdf.setTextColor(100, 116, 139);
    pdf.text(senderTitle, sigX, y + 24.5, { align: 'right' });
  }

  // Notes & Terms
  if (doc.style.showNotesAndTerms && (doc.notes || doc.terms)) {
    const ntY = Math.max(bottomLeftY, y + 28) + 4;
    if (ntY < pageH - 22) {
      pdf.setFontSize(7.5);
      if (doc.notes) {
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(100, 116, 139);
        pdf.text('NOTES', margin, ntY);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(71, 85, 105);
        const nl = pdf.splitTextToSize(doc.notes, contentW);
        pdf.text(nl, margin, ntY + 3.8);
        const afterNotes = ntY + 4 + nl.length * 3.4 + 2;
        if (doc.terms && afterNotes < pageH - 14) {
          pdf.setFont('helvetica', 'bold');
          pdf.setTextColor(100, 116, 139);
          pdf.text('TERMS & CONDITIONS', margin, afterNotes);
          pdf.setFont('helvetica', 'normal');
          pdf.setTextColor(71, 85, 105);
          const tl = pdf.splitTextToSize(doc.terms, contentW);
          pdf.text(tl, margin, afterNotes + 3.8);
        }
      } else if (doc.terms) {
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(100, 116, 139);
        pdf.text('TERMS & CONDITIONS', margin, ntY);
        pdf.setFont('helvetica', 'normal');
        pdf.setTextColor(71, 85, 105);
        const tl = pdf.splitTextToSize(doc.terms, contentW);
        pdf.text(tl, margin, ntY + 3.8);
      }
    }
  }

  // Footer
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.setTextColor(148, 163, 184);
  pdf.text(
    `This is a computer-generated ${doc.type === 'quote' ? 'quotation' : 'invoice'} issued by ${seller.legalName}.  •  ${seller.website || 'pathixo.com'}`,
    pageW / 2,
    pageH - 7,
    { align: 'center' },
  );

  const safeFileName = `${doc.number.replace(/[/\\:*?"<>|]/g, '-')}_${(client.name || 'Client').replace(/[^a-zA-Z0-9]+/g, '_').slice(0, 28)}.pdf`;
  pdf.save(safeFileName);
}
