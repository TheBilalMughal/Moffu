import { useRef, useCallback } from 'react';
import { QRCodeSVG, QRCodeCanvas } from 'qrcode.react';
import { useOrgStore } from '@/features/onboarding/org.store';

function DownloadIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
    </svg>
  );
}

function PrintIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
    </svg>
  );
}

export function LoyaltyPage() {
  const orgId = useOrgStore((s) => s.orgId);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const qrValue = orgId ? `moffu_org_${orgId}` : '';

  const handleDownload = useCallback(() => {
    // Find the hidden canvas rendered by QRCodeCanvas
    const canvas = document.getElementById('qr-canvas') as HTMLCanvasElement | null;
    if (!canvas) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = 'moffu-qr-code.png';
    a.click();
  }, []);

  const handlePrint = useCallback(() => {
    const svg = document.getElementById('qr-svg');
    if (!svg) return;
    const svgData = new XMLSerializer().serializeToString(svg);
    const win = window.open('', '_blank');
    if (!win) return;
    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Moffu QR Code</title>
          <style>
            body { display:flex; flex-direction:column; align-items:center; justify-content:center; min-height:100vh; margin:0; font-family:system-ui,sans-serif; }
            svg { width:300px; height:300px; }
            p { margin-top:16px; font-size:14px; color:#6B7280; }
            @media print { body { margin:0; } }
          </style>
        </head>
        <body>
          ${svgData}
          <p>Scan with the Moffu app to earn points</p>
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
  }, []);

  const handleCopy = useCallback(() => {
    if (!qrValue) return;
    navigator.clipboard.writeText(qrValue).catch(() => {});
  }, [qrValue]);

  if (!orgId) {
    return (
      <div className="flex items-center justify-center h-64">
        <p className="text-sm text-[#9CA3AF]">Loading...</p>
      </div>
    );
  }

  return (
    <div className="px-6 py-8 max-w-2xl">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-[#111827]">Loyalty QR Code</h1>
        <p className="mt-1 text-sm text-[#6B7280]">
          Display this QR code at your business. Customers scan it with the Moffu app to earn loyalty points.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row gap-8 items-start">
        {/* QR Card */}
        <div className="flex-shrink-0 bg-white border border-[#E5E7EB] rounded-2xl p-6 shadow-sm flex flex-col items-center gap-4">
          <QRCodeSVG
            id="qr-svg"
            value={qrValue}
            size={220}
            level="H"
            fgColor="#111827"
            bgColor="#FFFFFF"
            imageSettings={{
              src: '',
              height: 0,
              width: 0,
              excavate: false,
            }}
          />
          {/* Hidden canvas for PNG download */}
          <QRCodeCanvas
            id="qr-canvas"
            value={qrValue}
            size={600}
            level="H"
            fgColor="#111827"
            bgColor="#FFFFFF"
            style={{ display: 'none' }}
          />
          <p className="text-xs text-[#9CA3AF] text-center leading-relaxed">
            Scan with the Moffu app<br />to earn loyalty points
          </p>
        </div>

        {/* Actions + Info */}
        <div className="flex-1 min-w-0 space-y-4">
          {/* Actions */}
          <div className="space-y-2">
            <button
              onClick={handleDownload}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-[#E5E7EB] text-sm font-medium text-[#374151] hover:border-[#6C55E8] hover:text-[#6C55E8] transition-colors bg-white"
            >
              <DownloadIcon />
              Download PNG
            </button>
            <button
              onClick={handlePrint}
              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border border-[#E5E7EB] text-sm font-medium text-[#374151] hover:border-[#6C55E8] hover:text-[#6C55E8] transition-colors bg-white"
            >
              <PrintIcon />
              Print QR Code
            </button>
          </div>

          {/* QR value row */}
          <div className="rounded-xl border border-[#E5E7EB] bg-[#F9FAFB] p-3">
            <p className="text-xs text-[#6B7280] mb-1 font-medium">QR Value</p>
            <div className="flex items-center gap-2">
              <code className="flex-1 text-xs text-[#374151] font-mono break-all leading-relaxed">
                {qrValue}
              </code>
              <button
                onClick={handleCopy}
                title="Copy"
                className="flex-shrink-0 p-1.5 rounded-lg text-[#9CA3AF] hover:text-[#6C55E8] hover:bg-[#EDE9FE]/40 transition-colors"
              >
                <CopyIcon />
              </button>
            </div>
          </div>

          {/* Instructions */}
          <div className="rounded-xl border border-[#E5E7EB] bg-white p-4 space-y-3">
            <p className="text-sm font-semibold text-[#111827]">How it works</p>
            {[
              { n: '1', text: 'Print or display this QR code at your counter or entrance.' },
              { n: '2', text: 'Customers open the Moffu app and go to the Scan tab.' },
              { n: '3', text: 'They scan the code and points are awarded instantly.' },
              { n: '4', text: 'Each customer can earn points once per business per day.' },
            ].map(({ n, text }) => (
              <div key={n} className="flex gap-3">
                <span className="flex-shrink-0 w-5 h-5 rounded-full bg-[#EDE9FE] text-[#6C55E8] text-xs font-bold flex items-center justify-center">
                  {n}
                </span>
                <p className="text-sm text-[#6B7280] leading-snug">{text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
