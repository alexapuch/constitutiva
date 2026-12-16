import React, { useRef } from 'react';
import JSZip from 'jszip';
import { Upload, FileText, Trash2, ArrowUp, ArrowDown, AlertTriangle } from 'lucide-react';
import {
  BANK_DOCUMENT_SLOTS,
  BankDocSlotId,
  BankUploadedDocument,
  classifyUploadedBankDocument
} from '../../utils/pipcBankTypes';

interface BankDocumentsUploaderProps {
  documents: BankUploadedDocument[];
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
  onChange
}: BankDocumentsUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFiles = async (fileList: FileList | null) => {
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
              slotId: classifyUploadedBankDocument(baseName),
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
          slotId: classifyUploadedBankDocument(file.name),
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

  const moveDoc = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= documents.length) return;
    const copy = [...documents];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    onChange(copy);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700">
        <div>
          <h5 className="text-xs sm:text-sm font-bold text-[#0f294a] dark:text-blue-200">
            Carga documental (individual, múltiple o ZIP)
          </h5>
          <p className="text-[11px] text-slate-500">
            Clasifica automáticamente por nombre y permite ajustar el destino. Conserva firmas digitales intactas (no altera documentos oficiales).
          </p>
        </div>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0f294a] hover:bg-[#1a3d6b] text-white text-xs font-bold"
        >
          <Upload className="w-3.5 h-3.5" /> Subir PDF / Imágenes / ZIP
        </button>
        <input
          ref={inputRef}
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

      {documents.length === 0 ? (
        <div className="border-2 border-dashed border-slate-300 dark:border-gray-700 rounded-xl p-6 text-center text-xs text-slate-500">
          Aún no hay documentos adjuntos. Puedes subir PDFs sueltos o un archivo `.zip` completo.
        </div>
      ) : (
        <div className="space-y-2">
          {documents.map((d, idx) => (
            <div
              key={d.id}
              className="flex flex-col md:flex-row md:items-center justify-between gap-2 p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <FileText className="w-4 h-4 text-[#0f294a] dark:text-blue-300 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate text-slate-800 dark:text-gray-200">
                    {d.fileName}
                  </div>
                  <div className="text-[10px] text-slate-500 flex items-center gap-2">
                    <span>{Math.round(d.sizeBytes / 1024)} KB</span>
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
                </div>
              </div>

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
                  className="min-w-0 flex-1 sm:flex-initial max-w-full px-2 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-semibold"
                >
                  {BANK_DOCUMENT_SLOTS.map((slot) => (
                    <option key={slot.id} value={slot.id}>
                      {slot.label} (Pág. {slot.refPage})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveDoc(idx, -1)}
                  className="p-1 rounded border border-slate-200 disabled:opacity-30"
                  title="Subir"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === documents.length - 1}
                  onClick={() => moveDoc(idx, 1)}
                  className="p-1 rounded border border-slate-200 disabled:opacity-30"
                  title="Bajar"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onChange(documents.filter((x) => x.id !== d.id))}
                  className="p-1 rounded text-red-600 hover:bg-red-50"
                  title="Eliminar"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
