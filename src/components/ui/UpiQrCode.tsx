import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { buildUpiUri } from '../../domain/calculations';

interface UpiQrCodeProps {
  upiId: string;
  payeeName: string;
  amount?: number;
  note?: string;
  size?: number;
}

export const UpiQrCode: React.FC<UpiQrCodeProps> = ({
  upiId,
  payeeName,
  amount,
  note,
  size = 82,
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    if (!upiId?.trim()) {
      setDataUrl('');
      return;
    }
    const uri = buildUpiUri({ upiId, payeeName, amount, note });
    QRCode.toDataURL(uri, {
      width: size * 2,
      margin: 1,
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [upiId, payeeName, amount, note, size]);

  if (!dataUrl) return null;

  return (
    <div className="inline-flex flex-col items-center rounded-lg border border-slate-200 bg-white p-1.5">
      <img
        src={dataUrl}
        alt={`UPI QR code for ${upiId}`}
        style={{ width: size, height: size }}
        className="block rounded"
      />
      <span className="mt-1 text-[8px] font-bold tracking-wider text-slate-600 uppercase">
        Scan to Pay (UPI)
      </span>
    </div>
  );
};
