import React, { useEffect, useRef, useState } from 'react';
import {
  Compass,
  Navigation,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  Check,
  ZoomIn,
  ZoomOut,
  Camera,
  ClipboardPaste
} from 'lucide-react';
import { BANK_PROFILES, BankPIPCData, SatelliteArrow } from '../../utils/pipcBankTypes';
import { loadCrossOriginImage } from '../../utils/generateCroquis250mImage';

interface BankAccessibilityEditorProps {
  data: BankPIPCData;
  onChange: (patch: Partial<BankPIPCData>) => void;
  mapsApiKey: string;
  onCompressFile: (file: File) => Promise<string>;
}

const HEADING_OPTIONS = [
  { label: 'Norte (0°)', deg: 0 },
  { label: 'Noreste (45°)', deg: 45 },
  { label: 'Este (90°)', deg: 90 },
  { label: 'Sureste (135°)', deg: 135 },
  { label: 'Sur (180°)', deg: 180 },
  { label: 'Suroeste (225°)', deg: 225 },
  { label: 'Oeste (270°)', deg: 270 },
  { label: 'Noroeste (315°)', deg: 315 }
];

export default function BankAccessibilityEditor({
  data,
  onChange,
  mapsApiKey,
  onCompressFile
}: BankAccessibilityEditorProps) {
  const [undoStack, setUndoStack] = useState<SatelliteArrow[][]>([]);
  const [selectedArrowId, setSelectedArrowId] = useState<string | null>(null);
  const [draggingHandle, setDraggingHandle] = useState<{
    id: string;
    end: 'start' | 'end';
  } | null>(null);
  const [draftArrows, setDraftArrows] = useState<SatelliteArrow[] | null>(null);
  const visibleArrows = draftArrows ?? data.accessibilityArrows;
  const [satImgUrl, setSatImgUrl] = useState<string>('');
  const [loadingSat, setLoadingSat] = useState(false);
  const [loadingStreet, setLoadingStreet] = useState(false);
  const mapContainerRef = useRef<HTMLDivElement>(null);

  const centerLat = data.sateliteCenterLat ?? data.lat;
  const centerLng = data.sateliteCenterLng ?? data.lng;
  const zoom = data.sateliteZoom || 18;

  const refreshSatellitePreview = async () => {
    if (!mapsApiKey || isNaN(centerLat) || isNaN(centerLng)) return;
    setLoadingSat(true);
    try {
      const url = `https://maps.googleapis.com/maps/api/staticmap?center=${centerLat},${centerLng}&zoom=${zoom}&size=640x420&scale=2&maptype=hybrid&markers=color:red%7C${data.lat},${data.lng}&key=${mapsApiKey}`;
      const img = await loadCrossOriginImage(url);
      if (img) {
        const c = document.createElement('canvas');
        c.width = 640;
        c.height = 420;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0, 640, 420);
        const rawUrl = c.toDataURL('image/jpeg', 0.92);
        setSatImgUrl(rawUrl);
        onChange({ sateliteMapDataUrl: rawUrl });
      }
    } finally {
      setLoadingSat(false);
    }
  };

  useEffect(() => {
    if (mapsApiKey && !isNaN(centerLat) && !isNaN(centerLng)) {
      refreshSatellitePreview();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mapsApiKey, centerLat, centerLng, zoom]);

  const exportSatelliteWithArrows = async (arrowsToDraw: SatelliteArrow[] = data.accessibilityArrows) => {
    if (!satImgUrl) return;
    const baseImg = await loadCrossOriginImage(satImgUrl);
    if (!baseImg) return;
    const W = 1280;
    const H = 840;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(baseImg, 0, 0, W, H);

    // Dibujar flechas rojas de acceso
    for (const arr of arrowsToDraw) {
      const x1 = (arr.x1Pct / 100) * W;
      const y1 = (arr.y1Pct / 100) * H;
      const x2 = (arr.x2Pct / 100) * W;
      const y2 = (arr.y2Pct / 100) * H;
      const lw = Math.max(12, (arr.strokeWidth || 6) * 2.4);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      const headLen = Math.max(30, lw * 2.6);

      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = lw + 5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.fillStyle = '#dc2626';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Atribución discreta de Google Maps preservada
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.fillRect(W - 210, H - 22, 204, 18);
    ctx.fillStyle = '#1f2937';
    ctx.font = '11px Arial, sans-serif';
    ctx.fillText('Imágenes © Google Maps', W - 200, H - 9);

    onChange({
      accessibilityArrows: arrowsToDraw,
      accessibilitySateliteExportUrl: c.toDataURL('image/jpeg', 0.92)
    });
  };

  const pushArrows = (next: SatelliteArrow[]) => {
    setUndoStack((u) => [...u.slice(-14), data.accessibilityArrows]);
    setDraftArrows(null);
    onChange({ accessibilityArrows: next, accessibilitySateliteExportUrl: undefined });
    exportSatelliteWithArrows(next);
  };

  const handleAddArrow = () => {
    const base = visibleArrows;
    const offset = (base.length % 4) * 8;
    const newArr: SatelliteArrow = {
      id: `arr-${Date.now()}`,
      x1Pct: 22 + offset,
      y1Pct: 28 + offset,
      x2Pct: 46,
      y2Pct: 48,
      strokeWidth: 7
    };
    pushArrows([...base, newArr]);
    setSelectedArrowId(newArr.id);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingHandle || !mapContainerRef.current) return;
    const rect = mapContainerRef.current.getBoundingClientRect();
    const xPct = Math.max(2, Math.min(98, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(2, Math.min(98, ((e.clientY - rect.top) / rect.height) * 100));
    const source = draftArrows ?? data.accessibilityArrows;
    const next = source.map((a) => {
      if (a.id !== draggingHandle.id) return a;
      return draggingHandle.end === 'start'
        ? { ...a, x1Pct: xPct, y1Pct: yPct }
        : { ...a, x2Pct: xPct, y2Pct: yPct };
    });
    setDraftArrows(next);
  };

  const handlePointerUp = () => {
    if (draggingHandle) {
      const finalArrows = draftArrows ?? data.accessibilityArrows;
      setDraggingHandle(null);
      setDraftArrows(null);
      onChange({ accessibilityArrows: finalArrows, accessibilitySateliteExportUrl: undefined });
      exportSatelliteWithArrows(finalArrows);
    }
  };

  const fetchStreetViewImage = async (
    target: 'facade' | 'surroundings',
    heading: number,
    latOffset = 0,
    lngOffset = 0
  ) => {
    if (!mapsApiKey) return;
    setLoadingStreet(true);
    try {
      const qLat = (target === 'surroundings' && data.surroundingsLat ? data.surroundingsLat : data.lat) + latOffset;
      const qLng = (target === 'surroundings' && data.surroundingsLng ? data.surroundingsLng : data.lng) + lngOffset;
      const url = `https://maps.googleapis.com/maps/api/streetview?size=640x400&location=${qLat},${qLng}&heading=${heading}&pitch=${target === 'facade' ? data.facadePitch : 0}&fov=90&key=${mapsApiKey}`;
      const img = await loadCrossOriginImage(url);
      if (img) {
        const c = document.createElement('canvas');
        c.width = 640;
        c.height = 400;
        c.getContext('2d')!.drawImage(img, 0, 0, 640, 400);
        const dataUrl = c.toDataURL('image/jpeg', 0.9);
        if (target === 'facade') {
          onChange({ facadeHeading: heading, facadePhotoDataUrl: dataUrl });
        } else {
          onChange({ surroundingsHeading: heading, surroundingsPhotoDataUrl: dataUrl });
        }
      }
    } finally {
      setLoadingStreet(false);
    }
  };

  const handleManualPhoto = async (
    target: 'facade' | 'surroundings',
    file?: File
  ) => {
    if (!file) return;
    const dataUrl = await onCompressFile(file);
    if (target === 'facade') onChange({ facadePhotoDataUrl: dataUrl });
    else onChange({ surroundingsPhotoDataUrl: dataUrl });
  };

  const handlePasteEvent = async (
    target: 'facade' | 'surroundings',
    e: React.ClipboardEvent
  ) => {
    const items = Array.from(e.clipboardData?.items || []);
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await handleManualPhoto(target, file);
          break;
        }
      }
    }
  };

  const handleClipboardButton = async (target: 'facade' | 'surroundings') => {
    try {
      if (navigator.clipboard && 'read' in navigator.clipboard) {
        const clipItems = await navigator.clipboard.read();
        for (const ci of clipItems) {
          const imgType = ci.types.find((t) => t.startsWith('image/'));
          if (imgType) {
            const blob = await ci.getType(imgType);
            const file = new File([blob], `pegado.${imgType.split('/')[1] || 'png'}`, { type: imgType });
            await handleManualPhoto(target, file);
            return;
          }
        }
      }
    } catch {
      // Fallback: el usuario puede presionar Ctrl+V / Cmd+V sobre la tarjeta
    }
  };

  const bankProfile = BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex;
  const accessDescPreview = `El acceso a ${bankProfile.commercialNameFormat(data.sucursal, data.sirh)} se puede realizar ${
    data.calleAcceso1Confirmed && data.calleAcceso1
      ? `por la calle ${data.calleAcceso1}${
          data.calleAcceso2Confirmed && data.calleAcceso2 ? ` y la calle ${data.calleAcceso2}` : ''
        }.`
      : '(pendiente confirmar calles de acceso).'
  }`;

  return (
    <div className="space-y-5">
      {/* IMAGEN 1: Vista satelital con flechas rojas */}
      <div className="border border-slate-200 dark:border-gray-700 rounded-xl p-3.5 bg-white dark:bg-gray-900 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h5 className="text-xs sm:text-sm font-bold text-[#0f294a] dark:text-blue-200">
              Imagen 1: Vista satelital con flechas de acceso (Pág. 15)
            </h5>
            <p className="text-[11px] text-slate-500">
              Agrega flechas rojas y arrastra sus extremos para señalar las vialidades de acceso de emergencia.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleAddArrow}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-bold"
            >
              <Plus className="w-3.5 h-3.5" /> Flecha roja
            </button>
            <button
              type="button"
              disabled={undoStack.length === 0}
              onClick={() => {
                const prev = undoStack[undoStack.length - 1];
                if (!prev) return;
                setUndoStack((u) => u.slice(0, -1));
                onChange({ accessibilityArrows: prev, accessibilitySateliteExportUrl: undefined });
                exportSatelliteWithArrows(prev);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-gray-800 text-xs font-semibold disabled:opacity-40"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Deshacer
            </button>
            <button
              type="button"
              onClick={() => onChange({ sateliteZoom: Math.min(20, zoom + 1) })}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-gray-800"
              title="Acercar zoom"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChange({ sateliteZoom: Math.max(15, zoom - 1) })}
              className="p-1.5 rounded-lg bg-slate-100 dark:bg-gray-800"
              title="Alejar zoom"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => exportSatelliteWithArrows(data.accessibilityArrows)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0f294a] text-white text-xs font-bold"
            >
              <Check className="w-3.5 h-3.5" /> Guardar mapa
            </button>
          </div>
        </div>

        <div
          ref={mapContainerRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="relative w-full max-w-2xl mx-auto aspect-[640/420] rounded-lg overflow-hidden border border-slate-300 bg-slate-900 select-none touch-none"
        >
          {satImgUrl ? (
            <img src={satImgUrl} alt="Vista satelital" className="w-full h-full object-cover pointer-events-none" />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs text-slate-300">
              {loadingSat ? 'Cargando vista satelital...' : 'Captura coordenadas válidas para cargar la vista satelital.'}
            </div>
          )}

          <svg className="absolute inset-0 w-full h-full" viewBox="0 0 100 100" preserveAspectRatio="none">
            <defs>
              <marker id="banamex-red-head" markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto">
                <polygon points="0 0, 4 2, 0 4" fill="#dc2626" />
              </marker>
            </defs>
            {visibleArrows.map((arr) => (
              <g key={arr.id} onClick={() => setSelectedArrowId(arr.id)}>
                <line
                  x1={arr.x1Pct}
                  y1={arr.y1Pct}
                  x2={arr.x2Pct}
                  y2={arr.y2Pct}
                  stroke="#ffffff"
                  strokeWidth="2.1"
                  strokeLinecap="round"
                />
                <line
                  x1={arr.x1Pct}
                  y1={arr.y1Pct}
                  x2={arr.x2Pct}
                  y2={arr.y2Pct}
                  stroke="#dc2626"
                  strokeWidth="1.3"
                  strokeLinecap="round"
                  markerEnd="url(#banamex-red-head)"
                />
              </g>
            ))}
          </svg>

          {visibleArrows.map((arr) => (
            <React.Fragment key={`handles-${arr.id}`}>
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  setSelectedArrowId(arr.id);
                  setDraggingHandle({ id: arr.id, end: 'start' });
                }}
                style={{ left: `${arr.x1Pct}%`, top: `${arr.y1Pct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 sm:w-4 sm:h-4 rounded-full bg-white border-2 border-red-600 cursor-grab shadow touch-none"
                title="Arrastrar origen"
              />
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  e.currentTarget.setPointerCapture?.(e.pointerId);
                  setSelectedArrowId(arr.id);
                  setDraggingHandle({ id: arr.id, end: 'end' });
                }}
                style={{ left: `${arr.x2Pct}%`, top: `${arr.y2Pct}%` }}
                className="absolute -translate-x-1/2 -translate-y-1/2 w-6 h-6 sm:w-4 sm:h-4 rounded-full bg-red-600 border-2 border-white cursor-grab shadow touch-none"
                title="Arrastrar punta"
              />
            </React.Fragment>
          ))}
        </div>

        {selectedArrowId && (
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                pushArrows(data.accessibilityArrows.filter((a) => a.id !== selectedArrowId));
                setSelectedArrowId(null);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-50 text-red-700 text-xs font-bold"
            >
              <Trash2 className="w-3.5 h-3.5" /> Eliminar flecha seleccionada
            </button>
          </div>
        )}

        {/* Confirmación explícita de calles de acceso */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700 dark:text-gray-300">Calle de acceso 1</label>
            <input
              type="text"
              value={data.calleAcceso1}
              onChange={(e) => onChange({ calleAcceso1: e.target.value })}
              placeholder="Ej. Calle 60"
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
            />
            <label className="flex items-center gap-2 text-[11px] font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={data.calleAcceso1Confirmed}
                onChange={(e) => onChange({ calleAcceso1Confirmed: e.target.checked })}
              />
              <span>Confirmar como acceso efectivo para rescate</span>
            </label>
          </div>

          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700 dark:text-gray-300">Calle de acceso 2 (opcional)</label>
            <input
              type="text"
              value={data.calleAcceso2}
              onChange={(e) => onChange({ calleAcceso2: e.target.value })}
              placeholder="Ej. Calle 59"
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
            />
            <label className="flex items-center gap-2 text-[11px] font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={data.calleAcceso2Confirmed}
                onChange={(e) => onChange({ calleAcceso2Confirmed: e.target.checked })}
              />
              <span>Confirmar como acceso efectivo</span>
            </label>
          </div>
        </div>
        <p className="text-[11px] bg-blue-50 dark:bg-blue-900/20 text-blue-900 dark:text-blue-200 px-3 py-2 rounded-lg border border-blue-200 dark:border-blue-800">
          <strong>Texto generado Pág. 15:</strong> {accessDescPreview}
        </p>
      </div>

      {/* IMAGEN 2 Y 3: Street View Fachada (P14 y P15) y Alrededores (P15) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Fachada */}
        <div className="border border-slate-200 dark:border-gray-700 rounded-xl p-3.5 bg-white dark:bg-gray-900 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h5 className="text-xs sm:text-sm font-bold text-[#0f294a] dark:text-blue-200 flex items-center gap-1.5">
              <Camera className="w-4 h-4" /> Imagen 2: Fachada (Pág. 14 y 15)
            </h5>
            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-gray-800 text-[11px] font-bold cursor-pointer hover:bg-slate-200">
              <Upload className="w-3 h-3" /> Subir manual
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleManualPhoto('facade', e.target.files?.[0])}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={data.facadeHeading}
              onChange={(e) => fetchStreetViewImage('facade', Number(e.target.value))}
              className="flex-1 px-2 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
            >
              {HEADING_OPTIONS.map((h) => (
                <option key={h.deg} value={h.deg}>
                  Street View: {h.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={loadingStreet || !mapsApiKey}
              onClick={() => fetchStreetViewImage('facade', data.facadeHeading)}
              className="px-2.5 py-1.5 rounded bg-[#0f294a] text-white text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1"
            >
              <Compass className="w-3.5 h-3.5" /> Obtener
            </button>
          </div>

          <div
            tabIndex={0}
            onPaste={(e) => handlePasteEvent('facade', e)}
            className="aspect-[16/10] bg-slate-100 dark:bg-gray-800 rounded-lg overflow-hidden border border-slate-200 flex flex-col items-center justify-center relative group focus:outline-none focus:ring-2 focus:ring-[#004650]/40"
          >
            {data.facadePhotoDataUrl ? (
              <img src={data.facadePhotoDataUrl} alt="Fachada" className="w-full h-full object-cover" />
            ) : (
              <span className="text-[11px] text-slate-400 px-3 text-center">
                Selecciona orientación en Street View, sube manual o haz clic aquí y pega con Ctrl+V / Cmd+V.
              </span>
            )}
            <button
              type="button"
              onClick={() => handleClipboardButton('facade')}
              className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/95 dark:bg-gray-900/95 border border-slate-200 dark:border-gray-700 text-[11px] font-bold text-[#0f294a] dark:text-blue-200 shadow-sm hover:bg-white touch-manipulation"
              title="Pegar imagen del portapapeles (Ctrl+V / Cmd+V)"
            >
              <ClipboardPaste className="w-3 h-3" /> Pegar
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-gray-300 mb-1">
              Texto de acceso vehículos de emergencia (precargado):
            </label>
            <textarea
              rows={2}
              value={data.emergencyAccessNote}
              onChange={(e) => onChange({ emergencyAccessNote: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
            />
          </div>
        </div>

        {/* Alrededores */}
        <div className="border border-slate-200 dark:border-gray-700 rounded-xl p-3.5 bg-white dark:bg-gray-900 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h5 className="text-xs sm:text-sm font-bold text-[#0f294a] dark:text-blue-200 flex items-center gap-1.5">
              <Navigation className="w-4 h-4" /> Imagen 3: Alrededores (Pág. 15)
            </h5>
            <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 dark:bg-gray-800 text-[11px] font-bold cursor-pointer hover:bg-slate-200">
              <Upload className="w-3 h-3" /> Subir manual
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleManualPhoto('surroundings', e.target.files?.[0])}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={data.surroundingsHeading}
              onChange={(e) => fetchStreetViewImage('surroundings', Number(e.target.value))}
              className="flex-1 px-2 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
            >
              {HEADING_OPTIONS.map((h) => (
                <option key={h.deg} value={h.deg}>
                  Street View: {h.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={loadingStreet || !mapsApiKey}
              onClick={() => fetchStreetViewImage('surroundings', data.surroundingsHeading, 0.00018, 0.00018)}
              className="px-2.5 py-1.5 rounded bg-[#0f294a] text-white text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1"
            >
              <Compass className="w-3.5 h-3.5" /> Obtener
            </button>
          </div>

          <div
            tabIndex={0}
            onPaste={(e) => handlePasteEvent('surroundings', e)}
            className="aspect-[16/10] bg-slate-100 dark:bg-gray-800 rounded-lg overflow-hidden border border-slate-200 flex flex-col items-center justify-center relative group focus:outline-none focus:ring-2 focus:ring-[#004650]/40"
          >
            {data.surroundingsPhotoDataUrl ? (
              <img src={data.surroundingsPhotoDataUrl} alt="Alrededores" className="w-full h-full object-cover" />
            ) : (
              <span className="text-[11px] text-slate-400 px-3 text-center">
                Selecciona orientación, sube manual o haz clic aquí y pega con Ctrl+V / Cmd+V.
              </span>
            )}
            <button
              type="button"
              onClick={() => handleClipboardButton('surroundings')}
              className="absolute bottom-2 right-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/95 dark:bg-gray-900/95 border border-slate-200 dark:border-gray-700 text-[11px] font-bold text-[#0f294a] dark:text-blue-200 shadow-sm hover:bg-white touch-manipulation"
              title="Pegar imagen del portapapeles (Ctrl+V / Cmd+V)"
            >
              <ClipboardPaste className="w-3 h-3" /> Pegar
            </button>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-gray-300 mb-1">
              Texto de alrededores (precargado):
            </label>
            <input
              type="text"
              value={data.surroundingsCaption}
              onChange={(e) => onChange({ surroundingsCaption: e.target.value })}
              className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
