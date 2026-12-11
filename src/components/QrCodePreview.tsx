import { Download, RefreshCw } from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useRef, useState } from 'react';

interface QrCodePreviewProps {
  qrToken: string;
  registrationCode: string;
  confirmationSecret: string;
  studentName: string;
}

export function QrCodePreview({
  qrToken,
  registrationCode,
  confirmationSecret,
  studentName,
}: QrCodePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [renderError, setRenderError] = useState(false);

  const renderCanvas = async () => {
    setRenderError(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      await QRCode.toCanvas(canvas, qrToken, {
        width: 220,
        margin: 2,
        color: { dark: '#0F172A', light: '#FFFFFF' },
        errorCorrectionLevel: 'M',
      });
    } catch {
      setRenderError(true);
    }
  };

  useEffect(() => {
    void renderCanvas();
  }, [qrToken]);

  return (
    <div className="flex flex-col items-center text-center space-y-4">
      <div className="bg-white p-3 rounded-xl border border-slate-200 inline-flex items-center justify-center">
        {renderError ? (
          <div className="w-[220px] h-[220px] flex flex-col items-center justify-center gap-3 text-sm text-slate-600">
            <span>Unable to render QR preview.</span>
            <button
              type="button"
              onClick={() => void renderCanvas()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <canvas
            ref={canvasRef}
            width={220}
            height={220}
            aria-label={`QR Entry Pass for ${studentName} (${registrationCode})`}
            data-testid="student-qr-canvas"
          />
        )}
      </div>

      <div className="space-y-1">
        <div className="text-xs font-medium uppercase tracking-wider text-slate-500">QR Pass Token</div>
        <div className="font-mono text-xs text-slate-700 bg-slate-100 px-2.5 py-1 rounded-md select-all">
          {qrToken}
        </div>
      </div>

      <a
        href={`/api/public/qr/${encodeURIComponent(confirmationSecret)}`}
        download={`${registrationCode}-pass.png`}
        className="inline-flex items-center justify-center gap-2 w-full sm:w-auto px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>Download QR Pass (PNG)</span>
      </a>
    </div>
  );
}
