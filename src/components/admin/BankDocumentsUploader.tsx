import React, { useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  Upload,
  FileText,
  Trash2,
  ArrowUp,
  ArrowDown,
  AlertTriangle,
  FolderOpen,
  CheckCircle2,
  FolderArchive
} from 'lucide-react';
import {
  BANK_DOCUMENT_SLOTS,
  BankDocSlotId,
  BankUploadedDocument,
  classifyUploadedBankDocument
} from '../../utils/pipcBankTypes';

interface BankDocumentsUploaderProps {
  documents: BankUploadedDocument[];
  disabledSlots?: BankDocSlotId[];
  onToggleSlot?: (slotId: BankDocSlotId, enabled: boolean) => void;
  onChange: (next: BankUploadedDocument[]) => void;
}

function fileToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export default function BankDocumentsUploader({
  documents,
  disabledSlots = [],
  onToggleSlot,
  onChange
}: BankDocumentsUploaderProps) {
  const bulkInputRef = useRef<HTMLInputElement>(null);
  const [filterMode, setFilterMode] = useState<'todos' | 'cargados' | 'pendientes'>('todos');
  const disabledSet = new Set(disabledSlots);

  const handleFiles = async (fileList: FileList | null, forcedSlotId?: BankDocSlotId) => {
    if (!fileList || fileList.length === 0) return;
    const added: BankUploadedDocument[] = [];

    for (const file of Array.from(fileList)) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.zip')) {
        try {
          const zip = await JSZip.loadAsync(await file.arrayBuffer());
          for (const [entryName, zipEntry] of Object.entries(zip.files)) {
            if (zipEntry.dir) continue;
            const baseName = entryName.split('/').pop() || entryName;
            const ext = baseName.toLowerCase();
            if (!/\.(pdf|png|jpe?g)$/.test(ext)) continue;
            const blob = await zipEntry.async('blob');
            const mime = ext.endsWith('.pdf')
              ? 'application/pdf'
              : ext.endsWith('.png')
                ? 'image/png'
                : 'image/jpeg';
            const dataUrl = await fileToDataUrl(blob);
            added.push({
              id: `bdoc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              slotId: forcedSlotId || classifyUploadedBankDocument(baseName),
              fileName: baseName,
              mimeType: mime,
              sizeBytes: blob.size,
              dataUrl
            });
          }
        } catch {
          // ignore invalid zip
        }
        continue;
      }

      if (/\.(pdf|png|jpe?g)$/i.test(file.name)) {
        const dataUrl = await fileToDataUrl(file);
        added.push({
          id: `bdoc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          slotId: forcedSlotId || classifyUploadedBankDocument(file.name),
          fileName: file.name,
          mimeType: file.type || (lower.endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
          sizeBytes: file.size,
          dataUrl
        });
      }
    }

    if (added.length > 0) {
      onChange([...documents, ...added]);
    }
  };

  const moveDocInSlot = (docId: string, slotId: BankDocSlotId, dir: -1 | 1) => {
    const slotIndices = documents
      .map((d, i) => (d.slotId === slotId ? i : -1))
      .filter((i) => i >= 0);
    const currentGlobalIdx = documents.findIndex((d) => d.id === docId);
    const posInSlot = slotIndices.indexOf(currentGlobalIdx);
    const targetPosInSlot = posInSlot + dir;
    if (posInSlot < 0 || targetPosInSlot < 0 || targetPosInSlot >= slotIndices.length) return;
    const targetGlobalIdx = slotIndices[targetPosInSlot];
    const copy = [...documents];
    [copy[currentGlobalIdx], copy[targetGlobalIdx]] = [copy[targetGlobalIdx], copy[currentGlobalIdx]];
    onChange(copy);
  };

  const totalLoaded = documents.length;
  const filledSlots = BANK_DOCUMENT_SLOTS.filter((s) =>
    documents.some((d) => d.slotId === s.id)
  ).length;

  return (
    <div className="space-y-3">
      {/* Cabecera + Subida masiva opcional */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700">
        <div>
          <h5 className="text-xs sm:text-sm font-bold text-[#0f294a] dark:text-blue-200">
            Carpetas por documento ({filledSlots}/{BANK_DOCUMENT_SLOTS.length} apartados · {totalLoaded} archivos)
          </h5>
          <p className="text-[11px] text-slate-500 dark:text-gray-400">
            Sube cada PDF o imagen directamente en su carpeta correspondiente para insertarlo en la sección exacta del PIPC.
          </p>
        </div>
        <button
          type="button"
          onClick={() => bulkInputRef.current?.click()}
          className="shrink-0 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white dark:bg-gray-900 border border-slate-300 dark:border-gray-600 hover:bg-slate-100 text-[#0f294a] dark:text-blue-200 text-xs font-bold touch-manipulation"
        >
          <FolderArchive className="w-3.5 h-3.5" /> Subir ZIP / lote auto
        </button>
        <input
          ref={bulkInputRef}
          type="file"
          multiple
          accept=".pdf,.zip,image/*"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>

      {/* Filtro rápido: Todos | Cargados | Pendientes */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'todos', label: `Todos (${BANK_DOCUMENT_SLOTS.length})` },
            { id: 'cargados', label: `Cargados (${filledSlots})` },
            {
              id: 'pendientes',
              label: `Pendientes (${
                BANK_DOCUMENT_SLOTS.filter(
                  (s) => !disabledSet.has(s.id) && !documents.some((d) => d.slotId === s.id)
                ).length
              })`
            }
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => setFilterMode(f.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors touch-manipulation ${
              filterMode === f.id
                ? 'bg-[#0f294a] text-white border-[#0f294a]'
                : 'bg-white dark:bg-gray-900 text-slate-600 dark:text-gray-300 border-slate-200 dark:border-gray-700 hover:bg-slate-50'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Carpetas específicas para cada documento */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {BANK_DOCUMENT_SLOTS.filter((slot) => {
          const isEnabled = !disabledSet.has(slot.id);
          const hasFiles = documents.some((d) => d.slotId === slot.id);
          if (filterMode === 'cargados') return hasFiles;
          if (filterMode === 'pendientes') return isEnabled && !hasFiles;
          return true;
        }).map((slot) => {
          const isEnabled = !disabledSet.has(slot.id);
          const slotDocs = documents.filter((d) => d.slotId === slot.id);
          const hasFiles = slotDocs.length > 0;
          return (
            <div
              key={slot.id}
              className={`rounded-xl border p-3 transition-colors space-y-2 ${
                !isEnabled
                  ? 'bg-slate-100/80 dark:bg-gray-900/40 border-slate-200 dark:border-gray-800 opacity-65'
                  : hasFiles
                    ? 'bg-emerald-50/40 dark:bg-emerald-950/15 border-emerald-300 dark:border-emerald-800'
                    : 'bg-white dark:bg-gray-900 border-slate-200 dark:border-gray-700'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={isEnabled}
                    onChange={(e) => onToggleSlot?.(slot.id, e.target.checked)}
                    className="mt-0.5 w-4 h-4 rounded accent-[#0f294a] cursor-pointer shrink-0"
                    title="Incluir o no esta sección en el PIPC"
                  />
                  {hasFiles && isEnabled ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <FolderOpen className="w-4 h-4 text-[#0f294a] dark:text-blue-300 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-slate-800 dark:text-gray-100 leading-tight">
                      {slot.label}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-gray-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span>Ref. Pág. {slot.refPage}</span>
                      <span>·</span>
                      {!isEnabled ? (
                        <span className="text-slate-500 font-semibold italic">
                          Omitida (no se incluirá)
                        </span>
                      ) : (
                        <span className={hasFiles ? 'text-emerald-700 dark:text-emerald-300 font-bold' : ''}>
                          {slotDocs.length === 0
                            ? 'Sin archivos'
                            : `${slotDocs.length} archivo${slotDocs.length > 1 ? 's' : ''}`}
                        </span>
                      )}
                      {slot.hasExpiry && isEnabled && (
                        <span className="px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 font-semibold">
                          Con vigencia
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {isEnabled && (
                  <label className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0f294a] hover:bg-[#1a3d6b] text-white text-[11px] font-bold cursor-pointer touch-manipulation">
                    <Upload className="w-3 h-3" />
                    <span>Subir</span>
                    <input
                      type="file"
                      multiple
                      accept=".pdf,image/*"
                      onChange={(e) => {
                        handleFiles(e.target.files, slot.id);
                        e.target.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {slotDocs.length > 0 && (
                <div className="space-y-1.5 pt-1 border-t border-slate-200/70 dark:border-gray-700/70">
                  {slotDocs.map((d, idx) => (
                    <div
                      key={d.id}
                      className="flex flex-col gap-1.5 p-2 rounded-lg bg-white dark:bg-gray-800 border border-slate-200 dark:border-gray-700"
                    >
                      <div className="flex items-center justify-between gap-2 min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <FileText className="w-3.5 h-3.5 text-[#0f294a] dark:text-blue-300 shrink-0" />
                          <span className="text-[11px] font-bold truncate text-slate-800 dark:text-gray-200">
                            {d.fileName}
                          </span>
                        </div>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {Math.round(d.sizeBytes / 1024)} KB
                        </span>
                      </div>

                      {(!d.dataUrl || d.needsReview) && (
                        <div className="text-[10px] flex flex-wrap items-center gap-2">
                          {!d.dataUrl && (
                            <span className="text-amber-600 font-bold">
                              Recargar archivo para incluir en el PDF
                            </span>
                          )}
                          {d.needsReview && (
                            <span className="inline-flex items-center gap-0.5 text-amber-700 font-bold">
                              <AlertTriangle className="w-3 h-3" /> Revisar vigencia
                            </span>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 min-w-0">
                        <select
                          value={d.slotId}
                          onChange={(e) =>
                            onChange(
                              documents.map((x) =>
                                x.id === d.id
                                  ? { ...x, slotId: e.target.value as BankDocSlotId, needsReview: false }
                                  : x
                              )
                            )
                          }
                          className="min-w-0 flex-1 px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-900 text-[11px] font-semibold"
                        >
                          {BANK_DOCUMENT_SLOTS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label} (Pág. {opt.refPage})
                            </option>
                          ))}
                        </select>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveDocInSlot(d.id, slot.id, -1)}
                            className="p-1.5 rounded border border-slate-200 dark:border-gray-700 disabled:opacity-30 touch-manipulation"
                            title="Subir"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === slotDocs.length - 1}
                            onClick={() => moveDocInSlot(d.id, slot.id, 1)}
                            className="p-1.5 rounded border border-slate-200 dark:border-gray-700 disabled:opacity-30 touch-manipulation"
                            title="Bajar"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onChange(documents.filter((x) => x.id !== d.id))}
                            className="p-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 touch-manipulation"
                            title="Eliminar"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
