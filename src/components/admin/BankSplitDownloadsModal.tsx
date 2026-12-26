import React, { useMemo, useRef, useState } from 'react';
import { X, Download, FolderArchive, Search, Loader2, CheckCircle2 } from 'lucide-react';
import Swal from 'sweetalert2';
import { BANK_PROFILES, BankPIPCData } from '../../utils/pipcBankTypes';
import {
  BANK_SPLIT_SECTIONS,
  BankSplitSectionDef,
  downloadAllSplitSectionsZip,
  downloadSingleSplitSection,
  formatSplitSectionFileName,
  resolveSectionPageIndices
} from '../../utils/bankSplitSections';

interface BankSplitDownloadsModalProps {
  isOpen: boolean;
  onClose: () => void;
  data: BankPIPCData;
  mapsApiKey: string;
}

export default function BankSplitDownloadsModal({
  isOpen,
  onClose,
  data,
  mapsApiKey
}: BankSplitDownloadsModalProps) {
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [statusText, setStatusText] = useState('');
  const [cachedInfo, setCachedInfo] = useState<{
    signature: string;
    rawBytes: Uint8Array;
    v15PageGroups: Record<number, number[]>;
    totalPages: number;
  } | null>(null);
  const buildingRef = useRef<Promise<{ rawBytes: Uint8Array; v15PageGroups: Record<number, number[]>; totalPages: number }> | null>(null);

  const dataSignature = useMemo(
    () => `${data.bankId}:${data.municipalityId}:${data.sirh}:${data.ejercicio}:${data.sucursal}`,
    [data.bankId, data.municipalityId, data.sirh, data.ejercicio, data.sucursal]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return BANK_SPLIT_SECTIONS;
    return BANK_SPLIT_SECTIONS.filter(
      (s) =>
        s.label.toLowerCase().includes(q) ||
        s.filePrefix.toLowerCase().includes(q) ||
        s.category.toLowerCase().includes(q)
    );
  }, [search]);

  if (!isOpen) return null;

  const ensureMasterPdf = async () => {
    if (cachedInfo && cachedInfo.signature === dataSignature) {
      return cachedInfo;
    }
    if (buildingRef.current) return buildingRef.current;

    const promise = (async () => {
      setStatusText('Preparando documento base...');
      const { generateBankPIPCPDF } = await import('../../utils/generateBankPIPCPDF');
      const res = await generateBankPIPCPDF(data, {
        preview: true,
        returnRawBytes: true,
        mapsApiKey,
        onProgress: (txt) => setStatusText(txt)
      });
      if (!res.rawBytes || !res.v15PageGroups) {
        throw new Error('No se pudieron obtener las páginas del programa.');
      }
      const next = {
        signature: dataSignature,
        rawBytes: res.rawBytes,
        v15PageGroups: res.v15PageGroups,
        totalPages: res.totalPages
      };
      setCachedInfo(next);
      setStatusText('');
      return next;
    })();

    buildingRef.current = promise;
    try {
      return await promise;
    } finally {
      buildingRef.current = null;
    }
  };

  const handleDownloadOne = async (sec: BankSplitSectionDef) => {
    setBusyId(sec.id);
    try {
      const master = await ensureMasterPdf();
      setStatusText(`Extrayendo ${sec.label}...`);
      const count = await downloadSingleSplitSection(
        master.rawBytes,
        master.v15PageGroups,
        sec,
        data
      );
      if (count === 0) {
        Swal.fire(
          'Sección sin páginas',
          `"${sec.label}" no tiene páginas en este programa (revisa si la carpeta tiene archivo o está activa).`,
          'info'
        );
      }
    } catch (err) {
      Swal.fire('Error', err instanceof Error ? err.message : 'No se pudo descargar la sección.', 'error');
    } finally {
      setBusyId(null);
      setStatusText('');
    }
  };

  const handleDownloadAllZip = async () => {
    setBusyId('__ALL__');
    try {
      const master = await ensureMasterPdf();
      const count = await downloadAllSplitSectionsZip(
        master.rawBytes,
        master.v15PageGroups,
        data,
        (lbl, pct) => setStatusText(`Empaquetando (${pct}%): ${lbl}`)
      );
      Swal.fire({
        icon: 'success',
        title: 'ZIP descargado',
        text: `Se generaron ${count} archivos PDF individuales en un solo .zip.`,
        timer: 2200,
        showConfirmButton: false
      });
    } catch (err) {
      Swal.fire('Error', err instanceof Error ? err.message : 'No se pudo generar el ZIP.', 'error');
    } finally {
      setBusyId(null);
      setStatusText('');
    }
  };

  const profile = BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex;
  const codeLabel = profile.branchCodeLabel || 'SIRH';

  return (
    <div
      className="fixed inset-0 z-[10050] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-3"
      onClick={() => !busyId && onClose()}
    >
      <div
        className="w-full max-w-3xl max-h-[88dvh] bg-white dark:bg-gray-900 rounded-2xl border border-slate-200 dark:border-gray-800 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-gray-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
              Descargar programa por partes (Cancún / Individual)
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
              {profile.name} · {data.sucursal || 'Sucursal'} · {codeLabel} {data.sirh || '---'} · {BANK_SPLIT_SECTIONS.length} secciones
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(busyId)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800 disabled:opacity-40"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 sm:px-5 py-3 border-b border-slate-100 dark:border-gray-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar sección (ej. organigrama, cronograma, croquis)..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800 text-xs"
            />
          </div>
          <button
            type="button"
            onClick={handleDownloadAllZip}
            disabled={Boolean(busyId)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#004650] hover:bg-[#005a67] text-white text-xs font-bold shadow-xs disabled:opacity-50 shrink-0"
          >
            {busyId === '__ALL__' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <FolderArchive className="w-4 h-4" />
            )}
            <span>Descargar TODO (.ZIP)</span>
          </button>
        </div>

        {statusText && (
          <div className="px-4 sm:px-5 py-2 bg-teal-50 dark:bg-teal-950/30 border-b border-teal-100 dark:border-teal-900/50 text-[11px] font-semibold text-[#004650] dark:text-teal-300 flex items-center gap-2">
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span className="truncate">{statusText}</span>
          </div>
        )}

        {cachedInfo && cachedInfo.signature === dataSignature && !statusText && (
          <div className="px-4 sm:px-5 py-1.5 bg-emerald-50/70 dark:bg-emerald-950/20 border-b border-emerald-100 dark:border-emerald-900/40 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>Documento listo en caché ({cachedInfo.totalPages} págs.) — las descargas individuales ahora son instantáneas.</span>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-3 sm:p-4 space-y-2">
          {filtered.map((sec) => {
            const pageCount =
              cachedInfo && cachedInfo.signature === dataSignature
                ? resolveSectionPageIndices(sec, cachedInfo.v15PageGroups).length
                : null;
            const isBusy = busyId === sec.id;
            return (
              <div
                key={sec.id}
                className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border border-slate-200 dark:border-gray-800 bg-white dark:bg-gray-900 hover:border-slate-300 transition-colors"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                      {sec.label}
                    </span>
                    <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-slate-100 dark:bg-gray-800 text-[10px] font-semibold text-slate-500">
                      {sec.category}
                    </span>
                    {pageCount !== null && (
                      <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                        pageCount > 0 ? 'bg-teal-50 text-[#004650]' : 'bg-amber-50 text-amber-700'
                      }`}>
                        {pageCount > 0 ? `${pageCount} pág.` : 'Sin págs.'}
                      </span>
                    )}
                  </div>
                  <div className="text-[10.5px] text-slate-400 truncate mt-0.5">
                    {formatSplitSectionFileName(sec, data)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleDownloadOne(sec)}
                  disabled={Boolean(busyId)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800 hover:bg-[#004650] hover:text-white hover:border-[#004650] text-[11px] font-bold text-slate-700 dark:text-gray-200 transition-colors disabled:opacity-40 shrink-0"
                >
                  {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
                  <span>PDF</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
