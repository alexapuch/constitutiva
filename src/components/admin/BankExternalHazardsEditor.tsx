import React, { useMemo, useRef, useState } from 'react';
import { Trash2, RotateCcw, MapPin } from 'lucide-react';
import { BankPIPCData, ExternalHazardMarker, ExternalHazardType } from '../../utils/pipcBankTypes';

interface Props {
  data: BankPIPCData;
  onChange: (patch: Partial<BankPIPCData>) => void;
  mapsApiKey?: string;
}

export const EXTERNAL_HAZARD_CATALOG: {
  type: ExternalHazardType;
  shortLabel: string;
  legendLabel: string;
  bg: string;
  border: string;
  emoji: string;
}[] = [
  {
    type: 'pin_sucursal',
    shortLabel: 'Sucursal',
    legendLabel: 'Ubicación de la sucursal',
    bg: '#dc2626',
    border: '#991b1b',
    emoji: '📍'
  },
  {
    type: 'riesgo_electrico',
    shortLabel: 'Riesgo eléctrico',
    legendLabel: 'Riesgo eléctrico por postes de luz que pueden caer',
    bg: '#facc15',
    border: '#854d0e',
    emoji: '⚡'
  },
  {
    type: 'manifestaciones',
    shortLabel: 'Manifestaciones',
    legendLabel: 'Riesgo de manifestaciones por inconformidades',
    bg: '#4f46e5',
    border: '#312e81',
    emoji: '📣'
  },
  {
    type: 'gas_lp',
    shortLabel: 'Gas LP',
    legendLabel: 'Riesgo de fuga / explosión de gas LP',
    bg: '#ef4444',
    border: '#7f1d1d',
    emoji: '🛢️'
  },
  {
    type: 'colision',
    shortLabel: 'Colisión vehicular',
    legendLabel: 'Riesgo de colisión en calles con tránsito frecuente',
    bg: '#f97316',
    border: '#9a3412',
    emoji: '🚧'
  }
];

function HazardMarkerSvg({ type, size = 28 }: { type: ExternalHazardType; size?: number }) {
  if (type === 'pin_sucursal') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" className="drop-shadow-md">
        <path
          d="M16 2C10.5 2 6 6.5 6 12c0 7.5 10 18 10 18s10-10.5 10-18c0-5.5-4.5-10-10-10z"
          fill="#dc2626"
          stroke="#ffffff"
          strokeWidth="2"
        />
        <circle cx="16" cy="12" r="4" fill="#ffffff" />
      </svg>
    );
  }
  if (type === 'riesgo_electrico') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" className="drop-shadow-md">
        <polygon points="16,3 30,28 2,28" fill="#facc15" stroke="#111827" strokeWidth="2" strokeLinejoin="round" />
        <polygon points="17.5,10 12,19 16,19 14.5,26 21,16 17,16" fill="#111827" />
      </svg>
    );
  }
  if (type === 'gas_lp') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" className="drop-shadow-md">
        <rect x="9" y="8" width="14" height="20" rx="5" fill="#dc2626" stroke="#ffffff" strokeWidth="1.8" />
        <rect x="12" y="4" width="8" height="4" rx="1.5" fill="#b91c1c" stroke="#ffffff" strokeWidth="1.2" />
        <rect x="13.5" y="2" width="5" height="2.5" rx="1" fill="#374151" />
        <text x="16" y="20.5" textAnchor="middle" fontSize="6.5" fontWeight="bold" fill="#ffffff" fontFamily="Arial, sans-serif">
          GAS
        </text>
      </svg>
    );
  }
  if (type === 'colision') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" className="drop-shadow-md">
        <polygon points="16,4 25,26 7,26" fill="#f97316" stroke="#ffffff" strokeWidth="1.8" strokeLinejoin="round" />
        <rect x="11.5" y="13" width="9" height="3" fill="#ffffff" />
        <rect x="9.5" y="19" width="13" height="3" fill="#ffffff" />
        <rect x="4" y="25.5" width="24" height="3.5" rx="1.5" fill="#ea580c" stroke="#ffffff" strokeWidth="1.2" />
      </svg>
    );
  }
  // manifestaciones
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" className="drop-shadow-md">
      <circle cx="16" cy="16" r="13.5" fill="#4f46e5" stroke="#ffffff" strokeWidth="2" />
      <circle cx="11" cy="13" r="2.6" fill="#ffffff" />
      <circle cx="21" cy="13" r="2.6" fill="#ffffff" />
      <circle cx="16" cy="11.5" r="3" fill="#fde047" />
      <path d="M6.5 22c0-3 2-5 4.5-5s4.5 2 4.5 5M16.5 22c0-3 2-5 4.5-5s4.5 2 4.5 5M11.5 23c0-3.5 2-5.5 4.5-5.5s4.5 2 4.5 5.5" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export default function BankExternalHazardsEditor({ data, onChange, mapsApiKey }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const markers = data.externalHazardMarkers || [];

  const mapUrl = useMemo(() => {
    if (data.sateliteMapDataUrl) return data.sateliteMapDataUrl;
    if (mapsApiKey && data.lat && data.lng) {
      return `https://maps.googleapis.com/maps/api/staticmap?center=${data.lat},${data.lng}&zoom=${data.sateliteZoom || 18}&size=640x480&scale=2&maptype=satellite&key=${mapsApiKey}`;
    }
    return '';
  }, [data.sateliteMapDataUrl, data.lat, data.lng, data.sateliteZoom, mapsApiKey]);

  const addMarker = (type: ExternalHazardType) => {
    const offset = (markers.length % 5) * 4;
    const next: ExternalHazardMarker = {
      id: `hz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type,
      xPct: type === 'pin_sucursal' ? 50 : Math.min(88, 34 + offset),
      yPct: type === 'pin_sucursal' ? 50 : Math.min(84, 34 + offset)
    };
    onChange({ externalHazardMarkers: [...markers, next] });
    setSelectedId(next.id);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingId || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const xPct = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(5, Math.min(95, ((e.clientY - rect.top) / rect.height) * 100));
    onChange({
      externalHazardMarkers: markers.map((m) =>
        m.id === draggingId ? { ...m, xPct, yPct } : m
      )
    });
  };

  const handlePointerUp = () => {
    if (draggingId) setDraggingId(null);
  };

  const removeSelected = () => {
    if (!selectedId) return;
    onChange({ externalHazardMarkers: markers.filter((m) => m.id !== selectedId) });
    setSelectedId(null);
  };

  return (
    <div className="p-3 rounded-xl bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-[#0f294a] dark:text-blue-200 flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-red-600" />
            Croquis de situaciones de riesgo externo (Gas LP, postes, manifestaciones, colisión)
          </div>
          <p className="text-[11px] text-slate-500 dark:text-gray-400">
            Agrega íconos y arrástralos sobre la vista satelital. Se dibujarán con su simbología en una página propia del PDF.
          </p>
        </div>
        {markers.length > 0 && (
          <button
            type="button"
            onClick={() => {
              onChange({ externalHazardMarkers: [] });
              setSelectedId(null);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-[10px] font-bold text-slate-600 hover:bg-red-50 hover:text-red-600"
          >
            <RotateCcw className="w-3 h-3" /> Limpiar
          </button>
        )}
      </div>

      {/* Paleta de íconos */}
      <div className="flex flex-wrap gap-1.5">
        {EXTERNAL_HAZARD_CATALOG.map((item) => (
          <button
            key={item.type}
            type="button"
            onClick={() => addMarker(item.type)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 hover:border-[#004650] text-[11px] font-bold text-slate-700 dark:text-gray-200 shadow-2xs touch-manipulation"
          >
            <HazardMarkerSvg type={item.type} size={16} />
            <span>+ {item.shortLabel}</span>
          </button>
        ))}
        {selectedId && (
          <button
            type="button"
            onClick={removeSelected}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 border border-red-200 text-red-700 text-[11px] font-bold hover:bg-red-100 touch-manipulation"
          >
            <Trash2 className="w-3.5 h-3.5" /> Quitar seleccionado
          </button>
        )}
      </div>

      {/* Mapa interactivo */}
      {!mapUrl ? (
        <div className="p-6 text-center text-xs text-slate-500 border-2 border-dashed border-slate-300 rounded-lg bg-white dark:bg-gray-900">
          Confirma las coordenadas arriba para cargar la vista satelital y colocar los íconos de riesgo externo.
        </div>
      ) : (
        <div
          ref={containerRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
          className="relative w-full aspect-[4/3] max-w-[680px] mx-auto rounded-lg overflow-hidden border border-[#004650]/40 bg-slate-200 select-none touch-none"
        >
          <img
            src={mapUrl}
            alt="Vista satelital de riesgos externos"
            draggable={false}
            className="w-full h-full object-cover pointer-events-none"
          />
          {markers.map((m) => {
            const isSel = selectedId === m.id;
            return (
              <div
                key={m.id}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
                  setSelectedId(m.id);
                  setDraggingId(m.id);
                }}
                style={{
                  left: `${m.xPct}%`,
                  top: `${m.yPct}%`,
                  transform: 'translate(-50%, -50%)'
                }}
                className={`absolute cursor-grab active:cursor-grabbing p-0.5 rounded-full transition-shadow ${
                  isSel ? 'ring-2 ring-white ring-offset-2 ring-offset-[#004650] z-20' : 'z-10'
                }`}
                title={EXTERNAL_HAZARD_CATALOG.find((c) => c.type === m.type)?.legendLabel}
              >
                <HazardMarkerSvg type={m.type} size={30} />
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
