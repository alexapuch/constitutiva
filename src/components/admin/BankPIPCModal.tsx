import React, { useEffect, useState } from 'react';
import { Landmark, X, Eye, Download } from 'lucide-react';
import {
  BankPIPCData,
  createDefaultBankPIPCData,
  fetchBankPIPCFromServer,
  loadBankPIPCFromLocal,
  saveBankPIPCToLocal
} from '../../utils/pipcBankTypes';
import { generatePdfName } from '../../utils/pdfNameGenerator';

async function compressImageFile(file: File): Promise<string> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const maxDim = 2048;
      let outW = bitmap.width;
      let outH = bitmap.height;
      if (outW > maxDim || outH > maxDim) {
        if (outW > outH) {
          outH = Math.round((outH * maxDim) / outW);
          outW = maxDim;
        } else {
          outW = Math.round((outW * maxDim) / outH);
          outH = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, outW, outH);
        ctx.drawImage(bitmap, 0, 0, outW, outH);
        const compressed = canvas.toDataURL('image/jpeg', 0.86);
        canvas.width = 0;
        canvas.height = 0;
        bitmap.close();
        return compressed;
      }
      bitmap.close();
    } catch {
      // Fallback to FileReader below
    }
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Error al leer imagen'));
    reader.readAsDataURL(file);
  });
}

const BankPIPCModalSection = React.lazy(() => import('./BankPIPCModalSection'));

interface BankPIPCModalProps {
  isOpen: boolean;
  onClose: () => void;
  docInfo: any;
  employees: any[];
  onPreview: (url: string, name: string) => void;
}

export default function BankPIPCModal({
  isOpen,
  onClose,
  docInfo,
  employees,
  onPreview
}: BankPIPCModalProps) {
  const [bankData, setBankData] = useState<BankPIPCData | null>(null);
  const [mapsApiKey, setMapsApiKey] = useState<string>('');
  const [generating, setGenerating] = useState<boolean>(false);
  const [progressText, setProgressText] = useState<string>('');
  const [progressPercent, setProgressPercent] = useState<number>(0);

  const activeKey = docInfo?.id || 'standalone_banamex';
  const hasEditedRef = React.useRef<boolean>(false);

  useEffect(() => {
    if (!isOpen) {
      hasEditedRef.current = false;
      return;
    }
    const saved = loadBankPIPCFromLocal(activeKey);
    setBankData(saved || createDefaultBankPIPCData(docInfo || {}, employees || []));

    if (docInfo?.id) {
      fetchBankPIPCFromServer(docInfo.id).then((cloudBank) => {
        if (cloudBank && !hasEditedRef.current) {
          setBankData(cloudBank);
          saveBankPIPCToLocal(activeKey, cloudBank);
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, activeKey]);

  useEffect(() => {
    if (isOpen && !mapsApiKey) {
      fetch('/api/maps-key')
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d?.key) setMapsApiKey(d.key);
        })
        .catch(() => {});
    }
  }, [isOpen, mapsApiKey]);

  if (!isOpen) return null;

  const handlePreviewPDF = async () => {
    if (!bankData) return;
    setGenerating(true);
    setProgressText('Iniciando armado de PIPC Bancario...');
    setProgressPercent(2);
    try {
      const { generateBankPIPCPDF } = await import('../../utils/generateBankPIPCPDF');
      const res = await generateBankPIPCPDF(bankData, {
        preview: true,
        docDate: docInfo?.date,
        onProgress: (txt, pct) => {
          setProgressText(txt);
          setProgressPercent(pct);
        }
      });
      if (res.blobUrl) {
        const pdfName = generatePdfName(
          `PIPC BANAMEX ${bankData.sucursal || ''} SIRH ${bankData.sirh || ''}`,
          bankData.sucursal || docInfo?.commercial_name || 'BANAMEX',
          docInfo?.date
        );
        onPreview(res.blobUrl, pdfName);
      }
    } finally {
      setGenerating(false);
    }
  };

  const handleDownloadPDF = async () => {
    if (!bankData) return;
    setGenerating(true);
    setProgressText('Iniciando armado de PIPC Bancario...');
    setProgressPercent(2);
    try {
      const { generateBankPIPCPDF } = await import('../../utils/generateBankPIPCPDF');
      await generateBankPIPCPDF(bankData, {
        preview: false,
        docDate: docInfo?.date,
        onProgress: (txt, pct) => {
          setProgressText(txt);
          setProgressPercent(pct);
        }
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[10000] bg-black/65 backdrop-blur-xs flex items-center justify-center p-0 sm:p-4"
      onClick={generating ? undefined : onClose}
    >
      <div
        className="bg-white dark:bg-gray-900 w-full h-[100dvh] sm:h-[92dvh] sm:max-w-5xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden border border-gray-200 dark:border-gray-800"
        onClick={(e) => e.stopPropagation()}
      >
        <style>{`
          @media (max-width: 639px) {
            .bank-pipc-scope input,
            .bank-pipc-scope select,
            .bank-pipc-scope textarea {
              font-size: 16px !important;
            }
          }
        `}</style>
        {/* Header */}
        <div
          className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-[#0f294a] to-[#1a3e6e] text-white flex items-center justify-between gap-3 shrink-0"
          style={{ paddingTop: 'max(0.875rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Landmark className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold tracking-tight truncate">
                PIPC Bancario — Banamex · Mérida (V15)
              </h2>
              <p className="text-[11px] text-blue-100 truncate">
                {bankData?.sucursal
                  ? `BANAMEX SUC. ${bankData.sucursal.toUpperCase()} SIRH ${bankData.sirh || '---'}`
                  : 'Machote Bancario 135 páginas · Arquitectura multi-banco'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={generating}
            className="p-2 rounded-lg hover:bg-white/15 transition-colors disabled:opacity-50"
            title="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="bank-pipc-scope flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5 bg-slate-50 dark:bg-gray-950">
          {bankData ? (
            <React.Suspense
              fallback={
                <div className="p-8 text-center text-xs text-slate-500">
                  Cargando módulo PIPC Bancario...
                </div>
              }
            >
              <BankPIPCModalSection
                data={bankData}
                onChange={(nextBank) => {
                  hasEditedRef.current = true;
                  setBankData(nextBank);
                  saveBankPIPCToLocal(activeKey, nextBank);
                }}
                mapsApiKey={mapsApiKey}
                onCompressFile={compressImageFile}
                onPreviewPDF={handlePreviewPDF}
                onDownloadPDF={handleDownloadPDF}
                generating={generating}
              />
            </React.Suspense>
          ) : null}
        </div>

        {/* Progress Bar */}
        {generating && (
          <div className="px-4 sm:px-6 py-2.5 bg-blue-50 dark:bg-gray-800 border-t border-blue-200 dark:border-gray-700 space-y-1.5 shrink-0">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0f294a] dark:text-blue-300">
              <span className="truncate">{progressText}</span>
              <span className="shrink-0">{progressPercent}%</span>
            </div>
            <div className="w-full h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#0f294a] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Footer */}
        <div
          className="px-3.5 sm:px-5 pt-3 bg-gray-50 dark:bg-gray-800/95 border-t border-gray-200 dark:border-gray-700 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 shrink-0"
          style={{ paddingBottom: 'max(0.875rem, env(safe-area-inset-bottom))' }}
        >
          <button
            type="button"
            onClick={onClose}
            disabled={generating}
            className="hidden sm:inline-flex items-center justify-center px-4 py-2 text-sm font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 rounded-lg transition-colors disabled:opacity-50"
          >
            Cerrar
          </button>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handlePreviewPDF}
              disabled={generating || !bankData}
              className="px-3 sm:px-4 py-2.5 sm:py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl sm:rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 min-h-[44px] touch-manipulation"
            >
              <Eye className="w-4 h-4 shrink-0" />
              <span className="truncate">{generating ? 'Ensamblando...' : 'Vista Previa'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={generating || !bankData}
              className="px-3 sm:px-5 py-2.5 sm:py-2 bg-[#0f294a] hover:bg-[#1a3e6e] text-white rounded-xl sm:rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 shadow-md transition-colors disabled:opacity-50 min-h-[44px] touch-manipulation"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span className="truncate">{generating ? 'Generando...' : 'Descargar PIPC Bancario'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
