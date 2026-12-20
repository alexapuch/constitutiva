import React, { useRef } from 'react';
import { ClipboardPaste, Upload, Trash2, ArrowLeft, ArrowRight, Image as ImageIcon } from 'lucide-react';
import { PastedEvidenceImage } from '../../utils/pipcBankTypes';

export interface AreaPresetOption {
  label: string;
  description: string;
}

interface BankImagePasteGridProps {
  title: string;
  subtitle?: string;
  images: PastedEvidenceImage[];
  onChange: (next: PastedEvidenceImage[]) => void;
  onCompressFile: (file: File) => Promise<string>;
  showAreaFields?: boolean;
  areaPresets?: AreaPresetOption[];
  maxImages?: number;
}

export default function BankImagePasteGrid({
  title,
  subtitle,
  images,
  onChange,
  onCompressFile,
  showAreaFields = false,
  areaPresets,
  maxImages = 40
}: BankImagePasteGridProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addBlobList = async (blobs: File[]) => {
    const added: PastedEvidenceImage[] = [];
    for (const file of blobs) {
      if (images.length + added.length >= maxImages) break;
      if (!file.type.startsWith('image/')) continue;
      try {
        const dataUrl = await onCompressFile(file);
        added.push({
          id: `img-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          dataUrl,
          area: '',
          description: ''
        });
      } catch {
        // ignore invalid image
      }
    }
    if (added.length > 0) {
      onChange([...images, ...added]);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageFiles: File[] = [];
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) imageFiles.push(f);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      await addBlobList(imageFiles);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) {
      await addBlobList(files);
    }
    e.target.value = '';
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= images.length) return;
    const copy = [...images];
    [copy[idx], copy[target]] = [copy[target], copy[idx]];
    onChange(copy);
  };

  const removeImage = (id: string) => {
    onChange(images.filter((i) => i.id !== id));
  };

  const updateMeta = (id: string, patch: Partial<PastedEvidenceImage>) => {
    onChange(images.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  };

  return (
    <div
      tabIndex={0}
      onPaste={handlePaste}
      className="border border-slate-200 dark:border-gray-700 rounded-xl p-3.5 bg-slate-50/70 dark:bg-gray-800/50 focus:outline-none focus:ring-2 focus:ring-blue-500/40 space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h5 className="text-xs sm:text-sm font-bold text-[#0f294a] dark:text-blue-200">{title}</h5>
          {subtitle && <p className="text-[11px] text-slate-500 dark:text-gray-400">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-[11px] font-semibold border border-blue-200 dark:border-blue-800">
            <ClipboardPaste className="w-3.5 h-3.5" />
            Haz clic aquí y pega con Ctrl+V / Cmd+V
          </span>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f294a] hover:bg-[#1a3d6b] text-white text-xs font-bold"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Subir imágenes</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      </div>

      {images.length === 0 ? (
        <div className="border-2 border-dashed border-slate-300 dark:border-gray-600 rounded-lg p-6 text-center text-xs text-slate-500 dark:text-gray-400">
          <ImageIcon className="w-7 h-7 mx-auto mb-1.5 text-slate-400" />
          No hay imágenes cargadas. Pega capturas directamente con <strong>Ctrl+V</strong> / <strong>Cmd+V</strong> o súbelas desde tu dispositivo.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {images.map((img, idx) => (
            <div
              key={img.id}
              className="bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-lg p-2 space-y-2 shadow-xs"
            >
              <div className="relative aspect-[4/3] bg-slate-100 dark:bg-gray-800 rounded overflow-hidden">
                <img
                  src={img.dataUrl}
                  alt={`Evidencia ${idx + 1}`}
                  className="w-full h-full object-contain"
                />
                <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/65 text-white text-[10px] font-bold">
                  #{idx + 1}
                </span>
              </div>

              {showAreaFields && (
                <div className="space-y-1.5">
                  {areaPresets && areaPresets.length > 0 && (
                    <select
                      value={areaPresets.some((p) => p.label === img.area) ? img.area : ''}
                      onChange={(e) => {
                        const preset = areaPresets.find((p) => p.label === e.target.value);
                        if (preset) {
                          updateMeta(img.id, {
                            area: preset.label,
                            description: preset.description
                          });
                        }
                      }}
                      className="w-full px-2 py-1 text-xs font-semibold rounded border border-[#004650]/30 dark:border-teal-700 bg-teal-50/50 dark:bg-gray-800 text-[#0f294a] dark:text-teal-200"
                    >
                      <option value="">Selecciona un área (autocompleta)...</option>
                      {areaPresets.map((p) => (
                        <option key={p.label} value={p.label}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  )}
                  <input
                    type="text"
                    value={img.area || ''}
                    onChange={(e) => updateMeta(img.id, { area: e.target.value })}
                    placeholder="Área (ej. Sala de espera, Cajas)"
                    className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                  />
                  <textarea
                    rows={2}
                    value={img.description || ''}
                    onChange={(e) => updateMeta(img.id, { description: e.target.value })}
                    placeholder="Descripción breve..."
                    className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 resize-y"
                  />
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <div className="flex gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveImage(idx, -1)}
                    className="p-1 rounded border border-slate-200 dark:border-gray-700 disabled:opacity-30 hover:bg-slate-100"
                    title="Mover antes"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === images.length - 1}
                    onClick={() => moveImage(idx, 1)}
                    className="p-1 rounded border border-slate-200 dark:border-gray-700 disabled:opacity-30 hover:bg-slate-100"
                    title="Mover después"
                  >
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => removeImage(img.id)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-red-600 hover:bg-red-50 text-[11px] font-bold"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Quitar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
