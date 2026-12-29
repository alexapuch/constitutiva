import React, { useEffect, useRef, useState } from 'react';
import {
  Upload,
  ClipboardPaste,
  Undo2,
  Redo2,
  Trash2,
  ZoomIn,
  ZoomOut,
  Plus,
  Check,
  RotateCcw,
  RotateCw,
  Layers
} from 'lucide-react';
import * as pdfjs from 'pdfjs-dist';
import Swal from 'sweetalert2';
import {
  BANK_PROFILES,
  BankPIPCData,
  BankPlanLevel,
  PLAN_LAYERS,
  PlanLayerId,
  PlanPlacedElement,
  getEffectiveLayerElements,
  syncInventoriesFromPlanElements
} from '../../utils/pipcBankTypes';
import { loadCrossOriginImage } from '../../utils/generateCroquis250mImage';

interface BankPlanEditorProps {
  data: BankPIPCData;
  onChange: (patch: Partial<BankPIPCData>) => void;
  onCompressFile: (file: File) => Promise<string>;
}

const SIGNAL_PALETTE: { type: string; label: string; imgUrl?: string; badgeColor?: string }[] = [
  { type: 'extintor', label: 'Extintor', imgUrl: '/senales/extintor.png' },
  { type: 'detector_humo', label: 'Detector de humo', imgUrl: '/senales/detector_humo.png' },
  { type: 'lampara_emergencia', label: 'Lámpara de emergencia', imgUrl: '/senales/lampara_emergencia.png' },
  { type: 'botiquin', label: 'Botiquín', imgUrl: '/senales/botiquin.png' },
  { type: 'ruta_evacuacion', label: 'Ruta de evacuación (der.)', imgUrl: '/senales/ruta_evacuacion.png' },
  { type: 'ruta_evacuacion_izq', label: 'Ruta de evacuación (izq.)', imgUrl: '/senales/ruta_evacuacion_izq.png' },
  { type: 'salida_emergencia', label: 'Salida de emergencia', imgUrl: '/senales/salida_emergencia.png' },
  { type: 'no_fumar', label: 'No fumar', imgUrl: '/senales/no_fumar.png' },
  { type: 'no_pasar', label: 'No pasar', imgUrl: '/senales/no_pasar.png' },
  { type: 'que_hacer_emergencia', label: 'Qué hacer en caso de sismo / incendio', imgUrl: '/senales/que_hacer_emergencia.jpg' },
  { type: 'riesgo_electrico', label: 'Riesgo eléctrico', imgUrl: '/senales/riesgo_electrico.png' },
  { type: 'punto_reunion', label: 'Punto de reunión', imgUrl: '/senales/punto_reunion.png' },
  { type: 'zona_segura', label: 'Zona segura', imgUrl: '/senales/zona_segura.png' }
];

export default function BankPlanEditor({
  data,
  onChange,
  onCompressFile
}: BankPlanEditorProps) {
  const [activeLayer, setActiveLayer] = useState<PlanLayerId>('zonas_principales');
  const [activeLevelIdx, setActiveLevelIdx] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [selectedElId, setSelectedElId] = useState<string | null>(null);
  const [customAreaMode, setCustomAreaMode] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [undoStack, setUndoStack] = useState<PlanPlacedElement[][]>([]);
  const [redoStack, setRedoStack] = useState<PlanPlacedElement[][]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [draftElements, setDraftElements] = useState<PlanPlacedElement[] | null>(null);
  const draftElementsRef = useRef<PlanPlacedElement[] | null>(null);
  draftElementsRef.current = draftElements;
  const dragOriginRef = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const [exporting, setExporting] = useState(false);

  const canvasBoxRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentLevel = data.planLevels[activeLevelIdx] || null;
  const allElements = draftElements ?? data.planElements;
  const layerElements = getEffectiveLayerElements(allElements, activeLayer, activeLevelIdx);
  const selectedEl = layerElements.find((el) => el.id === selectedElId) || null;
  const bankLabels = BANK_PROFILES[data.bankId]?.zoneLabels || [];

  const pushElements = (next: PlanPlacedElement[]) => {
    const latest = dataRef.current;
    setUndoStack((u) => [...u.slice(-19), latest.planElements]);
    setRedoStack([]);
    const synced = syncInventoriesFromPlanElements(next, latest);
    onChange({ planElements: next, ...synced });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack((r) => [...r, data.planElements]);
    setUndoStack((u) => u.slice(0, -1));
    onChange({ planElements: prev });
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack((u) => [...u, data.planElements]);
    setRedoStack((r) => r.slice(0, -1));
    onChange({ planElements: next });
  };

  const addPlanFromImageUrl = (
    dataUrl: string,
    name: string,
    width = 1200,
    height = 850,
    replaceActive = true
  ) => {
    const latest = dataRef.current;
    if (replaceActive && latest.planLevels.length > 0) {
      const targetIdx = Math.min(activeLevelIdx, latest.planLevels.length - 1);
      const nextLevels = latest.planLevels.map((lvl, idx) =>
        idx === targetIdx
          ? { ...lvl, imageDataUrl: dataUrl, width, height }
          : lvl
      );
      // Conservar todas las señaléticas/elementos ya colocados y limpiar solo imágenes exportadas obsoletas
      onChange({ planLevels: nextLevels, exportedLayerImages: {} });
      return;
    }
    const lvl: BankPlanLevel = {
      id: `lvl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      imageDataUrl: dataUrl,
      width,
      height
    };
    const nextLevels = [...latest.planLevels, lvl];
    onChange({ planLevels: nextLevels });
    setActiveLevelIdx(nextLevels.length - 1);
  };

  const handleClearCurrentLayer = async () => {
    const layerLabel = PLAN_LAYERS.find((l) => l.id === activeLayer)?.label || activeLayer;
    const directCount = data.planElements.filter(
      (el) => el.layer === activeLayer && el.levelIndex === activeLevelIdx
    ).length;
    if (directCount === 0) return;
    const res = await Swal.fire({
      icon: 'warning',
      title: `¿Limpiar "${layerLabel}"?`,
      text: `Se eliminarán ${directCount} elemento(s) colocados en esta pestaña para el nivel actual.`,
      showCancelButton: true,
      confirmButtonText: 'Sí, limpiar capa',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc2626'
    });
    if (!res.isConfirmed) return;
    const next = data.planElements.filter(
      (el) => !(el.layer === activeLayer && el.levelIndex === activeLevelIdx)
    );
    setUndoStack((u) => [...u.slice(-19), data.planElements]);
    setRedoStack([]);
    setSelectedElId(null);
    const nextExported = { ...(data.exportedLayerImages || {}) };
    delete nextExported[activeLayer];
    const synced = syncInventoriesFromPlanElements(next, data);
    onChange({ planElements: next, exportedLayerImages: nextExported, ...synced });
  };

  const handleClearAllElements = async () => {
    if (data.planElements.length === 0) return;
    const res = await Swal.fire({
      icon: 'warning',
      title: '¿Eliminar todas las señaléticas?',
      text: `Se eliminarán los ${data.planElements.length} elementos colocados en todas las pestañas y niveles de croquis.`,
      showCancelButton: true,
      confirmButtonText: 'Sí, eliminar todo',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc2626'
    });
    if (!res.isConfirmed) return;
    setUndoStack((u) => [...u.slice(-19), data.planElements]);
    setRedoStack([]);
    setSelectedElId(null);
    const synced = syncInventoriesFromPlanElements([], data);
    onChange({ planElements: [], exportedLayerImages: {}, ...synced });
  };

  const handlePlanUpload = async (file?: File) => {
    if (!file) return;
    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const buf = await file.arrayBuffer();
      const pdfDoc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
      const total = Math.min(pdfDoc.numPages, 5);
      for (let p = 1; p <= total; p++) {
        const page = await pdfDoc.getPage(p);
        const vp = page.getViewport({ scale: 2.0 });
        const c = document.createElement('canvas');
        c.width = vp.width;
        c.height = vp.height;
        await page.render({ canvasContext: c.getContext('2d')!, canvas: c, viewport: vp }).promise;
        addPlanFromImageUrl(
          c.toDataURL('image/jpeg', 0.9),
          total > 1 ? `Nivel ${data.planLevels.length + p}` : `Nivel ${data.planLevels.length + 1}`,
          vp.width,
          vp.height,
          p === 1
        );
      }
      return;
    }

    if (file.type.startsWith('image/')) {
      const dataUrl = await onCompressFile(file);
      addPlanFromImageUrl(dataUrl, `Nivel ${data.planLevels.length + 1}`, 1200, 850, true);
    }
  };

  const handlePaste = async (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData?.items || []);
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          await handlePlanUpload(file);
          break;
        }
      }
    }
  };

  const addElement = (partial: Omit<PlanPlacedElement, 'id' | 'layer' | 'levelIndex'>) => {
    const el: PlanPlacedElement = {
      id: `pel-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      layer: activeLayer,
      levelIndex: activeLevelIdx,
      ...partial
    };
    pushElements([...data.planElements, el]);
    setSelectedElId(el.id);
  };

  // Listeners globales de puntero mientras se arrastra un elemento (funciona en PC, iPhone Safari y Chrome sin trabarse)
  useEffect(() => {
    if (!draggingId) return;
    const onMove = (ev: PointerEvent) => {
      if (!canvasBoxRef.current) return;
      if (dragOriginRef.current && !dragOriginRef.current.active) {
        const dist = Math.hypot(ev.clientX - dragOriginRef.current.x, ev.clientY - dragOriginRef.current.y);
        if (dist < 5) return;
        dragOriginRef.current.active = true;
      }
      const rect = canvasBoxRef.current.getBoundingClientRect();
      const xPct = Math.max(3, Math.min(97, ((ev.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.max(3, Math.min(97, ((ev.clientY - rect.top) / rect.height) * 100));
      const source = draftElementsRef.current ?? dataRef.current.planElements;
      const next = source.map((el) => (el.id === draggingId ? { ...el, xPct, yPct } : el));
      draftElementsRef.current = next;
      setDraftElements(next);
    };
    const onUp = () => {
      const finalEls = draftElementsRef.current;
      if (finalEls) {
        onChange({ planElements: finalEls });
      }
      dragOriginRef.current = null;
      draftElementsRef.current = null;
      setDraggingId(null);
      setDraftElements(null);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draggingId]);

  // Pegado global (Ctrl+V / Cmd+V) sin necesitar tabIndex={0} en el contenedor (evita saltos de scroll al hacer clic)
  useEffect(() => {
    const onWindowPaste = async (e: ClipboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      const items = Array.from(e.clipboardData?.items || []);
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            await handlePlanUpload(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onWindowPaste);
    return () => window.removeEventListener('paste', onWindowPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-exportar la capa activa cada vez que cambian los elementos o el plano (cancelando promesas obsoletas para no revertir rotaciones rápidas)
  useEffect(() => {
    if (!currentLevel || draggingId) return;
    let cancelled = false;
    const t = window.setTimeout(() => {
      exportSingleLayer(activeLayer).then((url) => {
        if (cancelled) return;
        const latest = dataRef.current;
        if (url && latest.exportedLayerImages[activeLayer] !== url) {
          onChange({
            planElements: latest.planElements,
            exportedLayerImages: {
              ...latest.exportedLayerImages,
              [activeLayer]: url
            }
          });
        }
      });
    }, 450);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeLayer, activeLevelIdx, data.planElements, data.planLevels, draggingId]);

  const exportSingleLayer = async (layerId: PlanLayerId): Promise<string | null> => {
    if (!currentLevel) return null;
    const baseImg = await loadCrossOriginImage(currentLevel.imageDataUrl);
    if (!baseImg) return null;

    const W = 1400;
    const H = Math.round((baseImg.naturalHeight / (baseImg.naturalWidth || 1)) * W) || 950;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.drawImage(baseImg, 0, 0, W, H);

    const els = getEffectiveLayerElements(dataRef.current.planElements, layerId, activeLevelIdx);

    // Precargar imágenes de señales usadas en esta capa
    const sigImgs: Record<string, HTMLImageElement> = {};
    for (const el of els) {
      if (el.kind === 'signal' && el.signalType) {
        const pal = SIGNAL_PALETTE.find((s) => s.type === el.signalType);
        if (pal?.imgUrl && !sigImgs[el.signalType]) {
          const im = await loadCrossOriginImage(pal.imgUrl);
          if (im) sigImgs[el.signalType] = im;
        }
      }
    }

    for (const el of els) {
      const cx = (el.xPct / 100) * W;
      const cy = (el.yPct / 100) * H;
      const sc = el.scale || 1;
      ctx.save();
      ctx.translate(cx, cy);
      if (el.rotation) ctx.rotate((el.rotation * Math.PI) / 180);

      if (el.kind === 'label') {
        const text = (el.label || '').toUpperCase();
        ctx.font = `bold ${Math.round(20 * sc)}px Arial, sans-serif`;
        const tw = ctx.measureText(text).width;
        const bw = tw + 24 * sc;
        const bh = 34 * sc;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#1d4ed8';
        ctx.lineWidth = 3 * sc;
        ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
        ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
        ctx.fillStyle = '#0f294a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, 0, 1);
      } else if (el.kind === 'arrow') {
        const len = 54 * sc;
        ctx.fillStyle = el.color || '#dc2626';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-len / 2, -8 * sc);
        ctx.lineTo(len / 6, -8 * sc);
        ctx.lineTo(len / 6, -18 * sc);
        ctx.lineTo(len / 2, 0);
        ctx.lineTo(len / 6, 18 * sc);
        ctx.lineTo(len / 6, 8 * sc);
        ctx.lineTo(-len / 2, 8 * sc);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (el.kind === 'highlight') {
        const bw = 96 * sc;
        const bh = 54 * sc;
        const col = el.color || '#16a34a';
        ctx.save();
        ctx.globalAlpha = 0.28;
        ctx.fillStyle = col;
        ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = col;
        ctx.lineWidth = 4 * sc;
        ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
        if (el.label) {
          const txt = el.label.toUpperCase();
          ctx.font = `bold ${Math.round(13 * sc)}px Arial, sans-serif`;
          const tw = ctx.measureText(txt).width + 14 * sc;
          const th = 22 * sc;
          ctx.fillStyle = col;
          ctx.fillRect(-tw / 2, -bh / 2 - th - 2, tw, th);
          ctx.fillStyle = '#ffffff';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(txt, 0, -bh / 2 - th / 2 - 2);
        }
        ctx.restore();
      } else if (el.kind === 'signal') {
        const sz = 46 * sc;
        const im = el.signalType ? sigImgs[el.signalType] : null;
        if (im) {
          const nw = im.naturalWidth || im.width || sz;
          const nh = im.naturalHeight || im.height || sz;
          const ratio = Math.min(sz / nw, sz / nh);
          const dw = nw * ratio;
          const dh = nh * ratio;
          ctx.drawImage(im, -dw / 2, -dh / 2, dw, dh);
        } else {
          const pal = SIGNAL_PALETTE.find((s) => s.type === el.signalType);
          ctx.fillStyle = pal?.badgeColor || '#16a34a';
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, sz / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#ffffff';
          ctx.font = `bold ${Math.round(16 * sc)}px Arial, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(el.signalType === 'detector_humo' ? 'DH' : 'PR', 0, 1);
        }
      }
      ctx.restore();
    }

    return c.toDataURL('image/jpeg', 0.91);
  };

  const handleExportAllLayers = async () => {
    if (!currentLevel) return;
    setExporting(true);
    try {
      const exported: Partial<Record<PlanLayerId, string>> = { ...data.exportedLayerImages };
      for (const layer of PLAN_LAYERS) {
        const url = await exportSingleLayer(layer.id);
        if (url) exported[layer.id] = url;
      }
      onChange({ exportedLayerImages: exported });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div onPaste={handlePaste} style={{ overflowAnchor: 'none' }} className="space-y-4">
      {/* Barra superior: carga de plano y niveles */}
      <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f294a] text-white text-xs font-bold"
          >
            <Upload className="w-3.5 h-3.5" /> Cargar plano (PDF/JPG/PNG)
          </button>
          <span className="inline-flex items-center gap-1 text-[11px] text-blue-700 dark:text-blue-300 font-semibold">
            <ClipboardPaste className="w-3.5 h-3.5" /> o pega con Ctrl+V / Cmd+V
          </span>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf,image/*"
            onChange={(e) => {
              handlePlanUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {data.planLevels.map((lvl, i) => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => {
                setActiveLevelIdx(i);
                setSelectedElId(null);
              }}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                activeLevelIdx === i
                  ? 'bg-[#0f294a] text-white'
                  : 'bg-white dark:bg-gray-900 border border-slate-200 text-slate-700 dark:text-gray-300'
              }`}
            >
              {lvl.name}
            </button>
          ))}
          {data.planElements.length > 0 && (
            <button
              type="button"
              onClick={handleClearAllElements}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold"
              title="Eliminar todas las señaléticas, flechas y etiquetas de todas las capas y croquis"
            >
              <Trash2 className="w-3.5 h-3.5" /> Limpiar todo ({data.planElements.length})
            </button>
          )}
        </div>
      </div>

      {/* Selector de capas */}
      <div className="flex flex-nowrap overflow-x-auto pb-1 sm:flex-wrap sm:overflow-visible gap-1.5">
        {PLAN_LAYERS.map((layer) => {
          const layerEls = getEffectiveLayerElements(data.planElements, layer.id, activeLevelIdx);
          const count = layerEls.length;
          const missingAreaCount = layerEls.filter((el) => el.kind === 'signal' && !el.area?.trim()).length;
          return (
            <button
              key={layer.id}
              type="button"
              onClick={() => {
                setActiveLayer(layer.id);
                setSelectedElId(null);
              }}
              className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors touch-manipulation ${
                activeLayer === layer.id
                  ? 'bg-[#0f294a] text-white border-[#0f294a]'
                  : 'bg-white dark:bg-gray-900 text-slate-700 dark:text-gray-300 border-slate-200 dark:border-gray-700 hover:bg-slate-100'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>{layer.label}</span>
              <span className="text-[10px] opacity-75">({layer.refPage})</span>
              {count > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-emerald-500 text-white text-[10px]">
                  {count}
                </span>
              )}
              {missingAreaCount > 0 && (
                <span
                  title={`${missingAreaCount} señalética(s) sin ubicación asignada`}
                  className="px-1.5 py-0.2 rounded-full bg-red-600 text-white text-[10px] font-black"
                >
                  ! {missingAreaCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Paleta de herramientas según capa */}
      <div className="p-3 rounded-xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => addElement({ kind: 'arrow', xPct: 50, yPct: 50, rotation: 0, scale: 1, color: '#16a34a' })}
              className="px-2.5 py-1.5 rounded bg-emerald-600 text-white text-xs font-bold inline-flex items-center gap-1 touch-manipulation"
            >
              <Plus className="w-3.5 h-3.5" /> Flecha ruta (verde)
            </button>
            <button
              type="button"
              onClick={() => addElement({ kind: 'arrow', xPct: 50, yPct: 50, rotation: 0, scale: 1, color: '#dc2626' })}
              className="px-2.5 py-1.5 rounded bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1 touch-manipulation"
            >
              <Plus className="w-3.5 h-3.5" /> Flecha roja
            </button>
            <button type="button" disabled={undoStack.length === 0} onClick={handleUndo} className="p-1.5 rounded border border-slate-200 disabled:opacity-40" title="Deshacer">
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button type="button" disabled={redoStack.length === 0} onClick={handleRedo} className="p-1.5 rounded border border-slate-200 disabled:opacity-40" title="Rehacer">
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(1)))} className="p-1.5 rounded border border-slate-200" title="Zoom +">
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => setZoom((z) => Math.max(0.8, +(z - 0.2).toFixed(1)))} className="p-1.5 rounded border border-slate-200" title="Zoom -">
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {data.planElements.some((el) => el.layer === activeLayer && el.levelIndex === activeLevelIdx) && (
              <button
                type="button"
                onClick={handleClearCurrentLayer}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold"
                title="Eliminar todas las señaléticas de esta pestaña"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Limpiar esta capa</span>
              </button>
            )}
            <button
              type="button"
              disabled={!currentLevel || exporting}
              onClick={handleExportAllLayers}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-40"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{exporting ? 'Exportando capas...' : 'Exportar croquis de todas las capas'}</span>
            </button>
          </div>
        </div>

        {/* Etiquetas precargadas de zonas (Pág. 17) */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-500 mr-1">Etiquetas:</span>
          {bankLabels.map((lbl) => (
            <button
              key={lbl}
              type="button"
              onClick={() => addElement({ kind: 'label', xPct: 45, yPct: 45, label: lbl, scale: 1 })}
              className="px-2 py-0.5 rounded bg-white border border-blue-600 text-[#0f294a] text-[10px] font-bold hover:bg-blue-50"
            >
              + {lbl}
            </button>
          ))}
          <div className="inline-flex items-center gap-1 ml-1">
            <input
              type="text"
              value={customLabel}
              onChange={(e) => setCustomLabel(e.target.value)}
              placeholder="Otra etiqueta..."
              className="px-2 py-0.5 rounded border border-slate-300 text-[11px] w-28"
            />
            <button
              type="button"
              disabled={!customLabel.trim()}
              onClick={() => {
                addElement({ kind: 'label', xPct: 50, yPct: 50, label: customLabel.trim().toUpperCase(), scale: 1 });
                setCustomLabel('');
              }}
              className="px-2 py-0.5 rounded bg-[#0f294a] text-white text-[10px] font-bold disabled:opacity-40"
            >
              Agregar
            </button>
          </div>
        </div>

        {/* Señaléticas NOM-003 */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-bold text-slate-500 mr-1">Señaléticas:</span>
          {SIGNAL_PALETTE.map((sig) => (
            <button
              key={sig.type}
              type="button"
              onClick={() => addElement({ kind: 'signal', xPct: 50, yPct: 50, signalType: sig.type, scale: 1, rotation: 0 })}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800 text-[11px] font-semibold hover:bg-slate-100"
            >
              {sig.imgUrl ? (
                <img src={sig.imgUrl} alt={sig.label} className="w-4 h-4 object-contain" />
              ) : (
                <span className="w-3.5 h-3.5 rounded-full inline-block" style={{ backgroundColor: sig.badgeColor }} />
              )}
              <span>{sig.label}</span>
            </button>
          ))}
        </div>

        {/* Resaltadores de Salidas de Emergencia (destacados en su tab propio y disponibles siempre) */}
        <div className={`flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-gray-800 ${activeLayer === 'salidas_emergencia' ? 'bg-emerald-50/60 dark:bg-emerald-950/20 p-2 rounded-lg border border-emerald-200 dark:border-emerald-800' : ''}`}>
          <span className="text-[11px] font-bold text-slate-600 dark:text-gray-300 mr-1">Resaltar salidas:</span>
          <button
            type="button"
            onClick={() =>
              addElement({
                kind: 'highlight',
                xPct: 50,
                yPct: 75,
                label: 'SALIDA PRINCIPAL',
                area: 'Acceso principal / Fachada',
                color: '#16a34a',
                scale: 1,
                rotation: 0
              })
            }
            className="px-2.5 py-1 rounded border border-emerald-600 bg-emerald-50 text-emerald-800 text-[11px] font-bold hover:bg-emerald-100"
          >
            + Salida Principal (2.20×1.80 m)
          </button>
          <button
            type="button"
            onClick={() =>
              addElement({
                kind: 'highlight',
                xPct: 50,
                yPct: 45,
                label: 'SALIDA PASILLOS INTERNOS',
                area: 'PASILLOS INTERNOS',
                color: '#0284c7',
                scale: 1,
                rotation: 0
              })
            }
            className="px-2.5 py-1 rounded border border-sky-600 bg-sky-50 text-sky-800 text-[11px] font-bold hover:bg-sky-100"
          >
            + Salida Pasillos Internos (2.10×0.90 m)
          </button>
        </div>
      </div>

      {/* Lienzo interactivo (fijo arriba de los controles para que seleccionar una señalética nunca mueva ni suba la página) */}
      <div
        style={{ overflowAnchor: 'none' }}
        className={`border border-slate-300 dark:border-gray-700 rounded-xl bg-slate-100 dark:bg-gray-950 p-2 ${
          zoom > 1 ? 'overflow-auto max-h-[75vh]' : 'overflow-visible'
        }`}
      >
        {!currentLevel ? (
          <div className="py-16 text-center text-xs text-slate-500">
            Carga o pega aquí el plano arquitectónico (PDF, JPG o PNG) para empezar a colocar etiquetas, flechas y señaléticas.
          </div>
        ) : (
          <div
            ref={canvasBoxRef}
            onDragStart={(e) => e.preventDefault()}
            style={zoom > 1 ? { width: `${Math.round(100 * zoom)}%` } : undefined}
            className={`relative mx-auto bg-white shadow select-none touch-none ${
              zoom > 1 ? '' : 'w-fit max-w-full'
            }`}
          >
            {currentLevel.imageDataUrl ? (
              <img
                src={currentLevel.imageDataUrl}
                alt={currentLevel.name}
                draggable={false}
                className={
                  zoom > 1
                    ? 'w-full h-auto block pointer-events-none select-none'
                    : 'w-auto max-w-full max-h-[72vh] h-auto block pointer-events-none select-none'
                }
              />
            ) : (
              <div className="min-h-[260px] flex flex-col items-center justify-center gap-3 p-6 text-center bg-slate-50 border-2 border-dashed border-amber-300">
                <p className="text-xs font-bold text-amber-800 max-w-md">
                  La imagen del plano se liberó de la sincronización remota para ahorrar espacio.
                  Tus señaléticas siguen guardadas en sus posiciones: vuelve a cargar o pegar (Ctrl+V) la imagen del plano para verla aquí.
                </p>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f294a] text-white text-xs font-bold"
                >
                  <Upload className="w-3.5 h-3.5" /> Cargar imagen del plano
                </button>
              </div>
            )}
            {layerElements.map((el) => {
              const isSel = selectedElId === el.id;
              const sigMeta = el.signalType ? SIGNAL_PALETTE.find((s) => s.type === el.signalType) : null;
              return (
                <div
                  key={el.id}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    dragOriginRef.current = { x: e.clientX, y: e.clientY, active: false };
                    setSelectedElId(el.id);
                    setDraggingId(el.id);
                  }}
                  style={{
                    left: `${el.xPct}%`,
                    top: `${el.yPct}%`,
                    transform: `translate(-50%, -50%) rotate(${el.rotation || 0}deg) scale(${el.scale || 1})`
                  }}
                  className={`absolute cursor-move touch-none select-none ${isSel ? 'ring-2 ring-amber-400 ring-offset-1 z-20' : 'z-10'}`}
                >
                  {el.kind === 'label' && (
                    <div className="px-1.5 py-0.5 bg-white border-2 border-blue-700 text-[#0f294a] text-[9px] sm:text-xs font-extrabold whitespace-nowrap shadow-xs pointer-events-none">
                      {el.label}
                    </div>
                  )}
                  {el.kind === 'arrow' && (
                    <svg
                      width="34"
                      height="24"
                      viewBox="0 0 34 24"
                      className="drop-shadow-[0_1px_1px_rgba(255,255,255,0.95)] pointer-events-none"
                    >
                      <polygon
                        points="2,8 20,8 20,2 32,12 20,22 20,16 2,16"
                        fill={el.color || '#16a34a'}
                        stroke="#ffffff"
                        strokeWidth="1.5"
                      />
                    </svg>
                  )}
                  {el.kind === 'highlight' && (
                    <div className="relative pointer-events-none select-none flex flex-col items-center">
                      {el.label && (
                        <div
                          className="px-1.5 py-0.5 rounded text-white text-[9px] font-extrabold whitespace-nowrap shadow mb-0.5"
                          style={{ backgroundColor: el.color || '#16a34a' }}
                        >
                          {el.label}
                        </div>
                      )}
                      <div
                        className="w-16 h-9 rounded border-2"
                        style={{
                          borderColor: el.color || '#16a34a',
                          backgroundColor: `${el.color || '#16a34a'}40`
                        }}
                      />
                    </div>
                  )}
                  {el.kind === 'signal' && (
                    <div className="relative pointer-events-none select-none">
                      {sigMeta?.imgUrl ? (
                        <img
                          src={sigMeta.imgUrl}
                          alt={sigMeta.label}
                          draggable={false}
                          className="w-8 h-8 sm:w-7 sm:h-7 object-contain pointer-events-none select-none drop-shadow-[0_1px_1px_rgba(255,255,255,0.85)]"
                        />
                      ) : (
                        <div
                          className="w-8 h-8 sm:w-7 sm:h-7 rounded-full border-2 border-white text-white text-[9px] font-black flex items-center justify-center shadow pointer-events-none select-none"
                          style={{ backgroundColor: sigMeta?.badgeColor || '#16a34a' }}
                        >
                          {el.signalType === 'detector_humo' ? 'DH' : 'PR'}
                        </div>
                      )}
                      {!el.area?.trim() && (
                        <span
                          title="Falta asignar ubicación / área"
                          style={{ transform: `rotate(${-(el.rotation || 0)}deg)` }}
                          className="absolute -top-2 -right-2 w-4 h-4 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center border border-white shadow-sm leading-none pointer-events-none"
                        >
                          !
                        </span>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Controles del elemento seleccionado (ubicados debajo del lienzo para evitar saltos de scroll al hacer clic) */}
      <div className="min-h-[52px] flex items-center">
      {!selectedEl ? (
        <div className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-gray-900/60 border border-slate-200 dark:border-gray-800 text-[11px] text-slate-500 dark:text-gray-400">
          Haz clic o toca un elemento sobre el plano para moverlo, rotarlo (−45° / +45°), cambiar su tamaño o asignar su área.
        </div>
      ) : (
        <div className="w-full flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/30 border-2 border-amber-300 dark:border-amber-700 text-xs shadow-xs">
          <span className="font-extrabold text-amber-900 dark:text-amber-200 truncate max-w-full inline-flex items-center gap-1.5 flex-wrap">
            <span>
              Editando: {selectedEl.label || selectedEl.signalType || 'Flecha'}{selectedEl.area ? ` · ${selectedEl.area}` : ''} ({Math.round((selectedEl.scale || 1) * 100)}% · {selectedEl.rotation || 0}°)
            </span>
            {selectedEl.kind === 'signal' && !selectedEl.area?.trim() && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-bold">
                ! Falta asignar ubicación
              </span>
            )}
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(selectedEl.kind === 'signal' || selectedEl.kind === 'arrow') && (() => {
              const presetAreas = Array.from(
                new Set([
                  ...bankLabels,
                  'ZONA ASEO',
                  'PASILLOS INTERNOS',
                  ...dataRef.current.planElements
                    .filter((x) => x.kind === 'label' && x.label)
                    .map((x) => x.label!),
                  ...dataRef.current.planElements
                    .map((x) => x.area)
                    .filter((a): a is string => Boolean(a && a.trim()))
                ])
              );
              const isCustom = customAreaMode || Boolean(selectedEl.area && !presetAreas.includes(selectedEl.area));
              return isCustom ? (
                <div className="inline-flex items-center gap-1">
                  <input
                    type="text"
                    value={selectedEl.area || ''}
                    onChange={(e) =>
                      pushElements(
                        dataRef.current.planElements.map((el) =>
                          el.id === selectedEl.id ? { ...el, area: e.target.value } : el
                        )
                      )
                    }
                    placeholder="Escribe nueva área..."
                    className="px-2 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-300 font-bold text-slate-800 dark:text-gray-100 w-36"
                  />
                  <button
                    type="button"
                    onClick={() => setCustomAreaMode(false)}
                    className="px-1.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-300 text-[10px] font-bold"
                    title="Volver a lista de áreas"
                  >
                    Lista
                  </button>
                </div>
              ) : (
                <select
                  value={selectedEl.area || ''}
                  onChange={(e) => {
                    if (e.target.value === '__CUSTOM__') {
                      setCustomAreaMode(true);
                      pushElements(
                        dataRef.current.planElements.map((el) =>
                          el.id === selectedEl.id ? { ...el, area: '' } : el
                        )
                      );
                      return;
                    }
                    pushElements(
                      dataRef.current.planElements.map((el) =>
                        el.id === selectedEl.id ? { ...el, area: e.target.value } : el
                      )
                    );
                  }}
                  aria-label="Ubicación o área"
                  className="px-2 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-300 font-bold text-slate-800 dark:text-gray-100 max-w-[180px]"
                >
                  <option value="">Ubicación / Área...</option>
                  {presetAreas.map((areaOpt) => (
                    <option key={areaOpt} value={areaOpt}>
                      {areaOpt}
                    </option>
                  ))}
                  <option value="__CUSTOM__">+ Escribir otra área...</option>
                </select>
              );
            })()}
            <button
              type="button"
              onClick={() =>
                pushElements(
                  dataRef.current.planElements.map((el) =>
                    el.id === selectedEl.id ? { ...el, rotation: ((el.rotation || 0) - 45 + 360) % 360 } : el
                  )
                )
              }
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-300 inline-flex items-center gap-1 font-bold touch-manipulation"
              title="Rotar 45° a la izquierda"
            >
              <RotateCcw className="w-3.5 h-3.5" /> −45°
            </button>
            <button
              type="button"
              onClick={() =>
                pushElements(
                  dataRef.current.planElements.map((el) =>
                    el.id === selectedEl.id ? { ...el, rotation: ((el.rotation || 0) + 45) % 360 } : el
                  )
                )
              }
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-300 inline-flex items-center gap-1 font-bold touch-manipulation"
              title="Rotar 45° a la derecha"
            >
              <RotateCw className="w-3.5 h-3.5" /> +45°
            </button>
            <button
              type="button"
              onClick={() =>
                pushElements(
                  data.planElements.map((el) =>
                    el.id === selectedEl.id ? { ...el, scale: Math.max(0.25, +((el.scale || 1) - 0.1).toFixed(2)) } : el
                  )
                )
              }
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-300 font-extrabold touch-manipulation"
            >
              − Chico
            </button>
            <button
              type="button"
              onClick={() =>
                pushElements(
                  data.planElements.map((el) =>
                    el.id === selectedEl.id ? { ...el, scale: Math.min(2.5, +((el.scale || 1) + 0.1).toFixed(2)) } : el
                  )
                )
              }
              className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-300 font-extrabold touch-manipulation"
            >
              + Grande
            </button>
            {selectedEl.kind === 'arrow' && (
              <button
                type="button"
                onClick={() =>
                  pushElements(
                    data.planElements.map((el) =>
                      el.id === selectedEl.id
                        ? { ...el, color: el.color === '#dc2626' ? '#16a34a' : '#dc2626' }
                        : el
                    )
                  )
                }
                className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-300 font-bold inline-flex items-center gap-1 touch-manipulation"
              >
                <span
                  className="w-3 h-3 rounded-full inline-block"
                  style={{ backgroundColor: selectedEl.color === '#dc2626' ? '#16a34a' : '#dc2626' }}
                />
                {selectedEl.color === '#dc2626' ? 'A verde' : 'A roja'}
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                pushElements(data.planElements.filter((el) => el.id !== selectedEl.id));
                setSelectedElId(null);
              }}
              className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white inline-flex items-center gap-1 font-bold touch-manipulation"
            >
              <Trash2 className="w-3.5 h-3.5" /> Borrar
            </button>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
