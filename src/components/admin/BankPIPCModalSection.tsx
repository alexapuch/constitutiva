import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Building2,
  MapPin,
  Sparkles,
  Users,
  Layers,
  HeartPulse,
  ShieldAlert,
  Camera,
  FolderArchive,
  CheckCircle2,
  AlertTriangle,
  CopyPlus,
  Download,
  Eye,
  Plus,
  RefreshCw,
  Trash2,
  Upload
} from 'lucide-react';
import Swal from 'sweetalert2';
import {
  BANK_PROFILES,
  BANK_SOLIDS_PRELIMINARY_KG_PER_M2,
  BankInstitutionId,
  BankMunicipalityId,
  BankPIPCData,
  DEFAULT_BANK_EXIT_DOORS,
  FireSolidsBreakdown,
  MUNICIPALITY_PROFILES,
  SimulacroScheduleEntry,
  computeBankCapacities,
  computeBankFireRiskEvaluation,
  getEffectiveSimulacroSchedule,
  computeBankFireRiskFromM2,
  computeBankSolidsEstimate,
  computeBankSolidsGlobalEstimate,
  buildColindanciaDescription,
  detectImmediateColindancias,
  discoverNearbyPoolForPicker,
  duplicateBankPIPCForNewYear,
  findNearestAlternateBankBranch,
  getRegisteredFixedPopulation,
  inferColindanciaRisk,
  searchCustomSurroundingPlace,
  syncInventoriesFromPlanElements,
  detectGasStationInSurroundingRisks,
  syncPlanFromInventoryEdits,
  translatePlaceToSpanishCategory,
  validateBankPIPCData
} from '../../utils/pipcBankTypes';
import {
  COLINDANCIA_TYPES,
  COLINDANCIA_TYPE_DESCRIPTIONS,
  isAtmOnlyOrInvalidAlternateBranch,
  resolveBankAreasForBranch,
  resolveMeetingPointHasSignage
} from '../../utils/bankCatalogs';
import {
  BANK_WORKSPACE_BLOCKS,
  mapIssueToBlockAndSub
} from '../../utils/bankPIPCProgress';
import {
  discoverSurroundingRisksForCoords,
  generateCroquis250mDataUrl
} from '../../utils/generateCroquis250mImage';
import PIPCBotiquinesPanel from './PIPCBotiquinesPanel';
import { createEmptyBotiquinRecord } from '../../utils/pipcBotiquines';
import BankAccessibilityEditor from './BankAccessibilityEditor';
import BankExternalHazardsEditor from './BankExternalHazardsEditor';
import BankExternalMatricesPanel from './BankExternalMatricesPanel';
import BankPlanEditor from './BankPlanEditor';
import BankImagePasteGrid from './BankImagePasteGrid';
import BankDocumentsUploader from './BankDocumentsUploader';
import { clearSessionDocumentBinaries } from '../../utils/bankBranchStore';

interface BankPIPCModalSectionProps {
  data: BankPIPCData;
  onChange: (next: BankPIPCData) => void;
  mapsApiKey: string;
  onCompressFile: (file: File) => Promise<string>;
  onPreviewPDF: () => void;
  onDownloadPDF: () => void;
  generating: boolean;
  controlledSubSection?: number;
  onNavigateSubSection?: (subId: number) => void;
}

function AutoExpandTextarea({
  value,
  onChange,
  placeholder,
  className = ''
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  className?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(120, el.scrollHeight)}px`;
  }, [value]);

  return (
    <textarea
      ref={ref}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      rows={4}
      className={`w-full min-h-[120px] px-3 py-2.5 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm leading-relaxed resize-none overflow-hidden focus:outline-none focus:ring-2 focus:ring-[#004650]/25 ${className}`}
    />
  );
}

export default function BankPIPCModalSection({
  data,
  onChange,
  mapsApiKey,
  onCompressFile,
  onPreviewPDF,
  onDownloadPDF,
  generating,
  controlledSubSection,
  onNavigateSubSection
}: BankPIPCModalSectionProps) {
  const [openSec, setOpenSec] = useState<number>(1);
  const [busyGeo, setBusyGeo] = useState(false);
  const [showSolidsBreakdown, setShowSolidsBreakdown] = useState(false);
  const [showAreasPanel, setShowAreasPanel] = useState(false);
  const [riskSearchQuery, setRiskSearchQuery] = useState('');
  const [riskSearchResults, setRiskSearchResults] = useState<BankPIPCData['surroundingRisks']>([]);
  const [riskSearching, setRiskSearching] = useState(false);
  const [nearbyPool, setNearbyPool] = useState<BankPIPCData['surroundingRisks']>([]);
  const [loadingPool, setLoadingPool] = useState(false);

  const ensureNearbyPool = async (): Promise<BankPIPCData['surroundingRisks']> => {
    if (nearbyPool.length > 0) return nearbyPool;
    if (!mapsApiKey || !data.lat || !data.lng) return data.surroundingRisks || [];
    setLoadingPool(true);
    try {
      const pool = await discoverNearbyPoolForPicker(data.lat, data.lng, mapsApiKey);
      // Unir sin duplicar con los riesgos actuales
      const merged: BankPIPCData['surroundingRisks'] = [];
      const seen = new Set<string>();
      for (const item of [...(data.surroundingRisks || []), ...pool]) {
        const k = (item.name || '').toLowerCase().trim();
        if (!k || seen.has(k)) continue;
        seen.add(k);
        merged.push(item);
      }
      setNearbyPool(merged);
      return merged;
    } finally {
      setLoadingPool(false);
    }
  };
  const isControlled = typeof controlledSubSection === 'number';
  const activeSec = controlledSubSection ?? openSec;

  const patch = (p: Partial<BankPIPCData>) => onChange({ ...data, ...p });

  // Si la sucursal tenía guardada la capacidad máxima con la fórmula vieja (100% de m² / 9.3, ej. 97 en 893.59 m²),
  // migrar automáticamente al cálculo bancario realista (60% área útil) únicamente si el usuario NO la editó manualmente.
  useEffect(() => {
    if (data.manualCapacidadMaxima || data.manualCapacidadHabitual || data.manualPoblacionFlotante) return;
    const m2 = Math.max(0, parseFloat(String(data.superficieConstruida || '0').replace(/,/g, '')) || 0);
    if (m2 <= 0) return;
    const munCfg = MUNICIPALITY_PROFILES[data.municipalityId] || MUNICIPALITY_PROFILES.merida;
    const bankCfg = BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex;
    const factorM2 = munCfg.ocupacionM2PorPersona || 9.3;
    const oldMax = Math.ceil(m2 / factorM2);
    const curMax = parseInt(String(data.capacidadMaxima || '0'), 10) || 0;
    if (curMax === oldMax && oldMax > 0) {
      const caps = computeBankCapacities({
        superficieConstruida: m2,
        poblacionFija: data.poblacionFija || getRegisteredFixedPopulation(data),
        m2PerPerson: factorM2,
        habitualFactor: bankCfg.ocupacionHabitualFactor
      });
      if (caps.capacidadMaxima !== String(curMax)) {
        patch(caps);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.superficieConstruida, data.capacidadMaxima]);

  // Invalidación selectiva de sedes alternas antiguas que corresponden únicamente a cajeros/ATM
  useEffect(() => {
    if (
      !data.alternateBranchIsManual &&
      data.alternateBranchName &&
      isAtmOnlyOrInvalidAlternateBranch(data.alternateBranchName, data.sucursal, data.bankId)
    ) {
      patch({
        alternateBranchName: '',
        alternateBranchDistance: '',
        alternateBranchAuthorized: false
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.alternateBranchName, data.alternateBranchIsManual, data.bankId]);

  // Mantener población fija siempre sincronizada con el personal registrado en el acta / brigadas
  useEffect(() => {
    const regFixed = getRegisteredFixedPopulation(data);
    if (regFixed > 0 && String(data.poblacionFija || '').trim() !== String(regFixed)) {
      patch({ poblacionFija: String(regFixed) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.titularNombre, data.suplenteNombre, data.personnel, data.poblacionFija]);
  const toggleSec = (n: number) => setOpenSec((cur) => (cur === n ? 0 : n));
  const profile = BANK_PROFILES[data.bankId];
  const issues = validateBankPIPCData(data);
  const errorCount = issues.filter((i) => i.severity === 'error').length;

  const parseCoordsOnly = (raw: string): { lat: number; lng: number } | null => {
    const m = String(raw || '').match(/(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/);
    if (!m) return null;
    const lat = parseFloat(m[1]);
    const lng = parseFloat(m[2]);
    if (isNaN(lat) || isNaN(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
    return { lat, lng };
  };

  const handleFetchFromCoords = async () => {
    const parsed = parseCoordsOnly(data.coordsInput);
    if (!parsed) {
      Swal.fire(
        'Coordenadas inválidas',
        'Escribe o pega coordenadas válidas en formato Latitud, Longitud (ej. 20.96737, -89.592586).',
        'warning'
      );
      return;
    }
    if (!mapsApiKey) {
      Swal.fire('Sin clave de Maps', 'No se encontró la clave de Google Maps.', 'warning');
      return;
    }
    const { lat, lng } = parsed;
    const coordsChanged =
      Math.abs(lat - (data.lat || 0)) > 0.00001 || Math.abs(lng - (data.lng || 0)) > 0.00001;

    setBusyGeo(true);
    try {
      const [risks, nearestAlt] = await Promise.all([
        discoverSurroundingRisksForCoords(lat, lng, mapsApiKey),
        findNearestAlternateBankBranch(lat, lng, mapsApiKey, BANK_PROFILES[data.bankId]?.name || 'Banamex')
      ]);
      const autoColindancias = await detectImmediateColindancias(lat, lng, mapsApiKey, data.sucursal, risks);
      const six = risks.slice(0, 6).map((r) => ({
        name: r.name,
        category: translatePlaceToSpanishCategory(
          r.types,
          (r as { riskType?: string; type?: string }).riskType || (r as { type?: string }).type,
          r.name
        )
      }));
      const croqUrl = await generateCroquis250mDataUrl({
        lat,
        lng,
        places: risks,
        mapsApiKey
      });
      // Fallback: sucursal del banco activo en el radio de 250 m si Places Text Search no devolvió resultado (excluyendo cajeros/ATM)
      const altRegex =
        data.bankId === 'bbva'
          ? /\bbbva\b|bancomer/i
          : data.bankId === 'hsbc'
            ? /\bhsbc\b/i
            : /banamex|citibanamex/i;
      const altMatch250 = risks.find(
        (r) =>
          altRegex.test(r.name) &&
          !/cajero|atm|practicaja/i.test(r.name) &&
          parseInt(String(r.distance || '0'), 10) > 80
      );
      const altName =
        nearestAlt?.name ||
        (altMatch250 ? altMatch250.name : coordsChanged ? '' : data.alternateBranchName);
      const altDist =
        nearestAlt?.distanceKm ||
        (altMatch250
          ? `${(parseInt(String(altMatch250.distance || '0'), 10) / 1000).toFixed(2)} km`
          : coordsChanged
            ? ''
            : data.alternateBranchDistance);
      patch({
        lat,
        lng,
        sateliteCenterLat: lat,
        sateliteCenterLng: lng,
        ...(coordsChanged
          ? {
              sateliteMapDataUrl: undefined,
              accessibilitySateliteExportUrl: undefined,
              facadePhotoDataUrl: undefined,
              surroundingsPhotoDataUrl: undefined
            }
          : {}),
        surroundingRisks: risks,
        nearbySixPlaces: six,
        croquis200mDataUrl: croqUrl || (coordsChanged ? undefined : data.croquis200mDataUrl),
        alternateBranchName: altName,
        alternateBranchDistance: altDist,
        ...(nearestAlt
          ? {
              alternateBranchAddress: nearestAlt.address || data.alternateBranchAddress,
              alternateBranchPhone: nearestAlt.phone || data.alternateBranchPhone,
              alternateBranchLat: nearestAlt.lat ?? data.alternateBranchLat,
              alternateBranchLng: nearestAlt.lng ?? data.alternateBranchLng,
              alternateBranchPlaceId: nearestAlt.placeId || data.alternateBranchPlaceId
            }
          : {}),
        ...(autoColindancias
          ? {
              colindancias: {
                norte: !coordsChanged && data.colindancias?.norte?.predio?.trim() ? data.colindancias.norte : autoColindancias.norte,
                sur: !coordsChanged && data.colindancias?.sur?.predio?.trim() ? data.colindancias.sur : autoColindancias.sur,
                este: !coordsChanged && data.colindancias?.este?.predio?.trim() ? data.colindancias.este : autoColindancias.este,
                oeste: !coordsChanged && data.colindancias?.oeste?.predio?.trim() ? data.colindancias.oeste : autoColindancias.oeste
              }
            }
          : {})
      });
    } finally {
      setBusyGeo(false);
    }
  };

  const handleDuplicateYear = async () => {
    const nextYear = String((parseInt(data.ejercicio, 10) || 2026) + 1);
    const res = await Swal.fire({
      title: `¿Duplicar sucursal para ${nextYear}?`,
      text: 'Se conservarán datos, planos y personal, y se marcarán los documentos con vigencia para revisión.',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: `Sí, preparar ${nextYear}`,
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#0f294a'
    });
    if (res.isConfirmed) {
      onChange(duplicateBankPIPCForNewYear(data, nextYear));
    }
  };

  const SecHeader = ({
    num,
    title,
    icon: Icon,
    badge
  }: {
    num: number;
    title: string;
    icon: any;
    badge?: string;
  }) =>
    isControlled ? null : (
      <button
        type="button"
        onClick={() => toggleSec(num)}
        className="w-full flex items-center justify-between px-4 py-3 bg-slate-50 dark:bg-gray-800/80 hover:bg-slate-100 dark:hover:bg-gray-800 text-left transition-colors"
      >
        <div className="flex items-center gap-2.5">
          <span className="w-6 h-6 rounded-full bg-[#0f294a] text-white text-xs font-extrabold flex items-center justify-center">
            {num}
          </span>
          <Icon className="w-4 h-4 text-[#0f294a] dark:text-blue-300" />
          <span className="text-xs sm:text-sm font-extrabold text-[#0f294a] dark:text-blue-100">
            {title}
          </span>
        </div>
        <div className="flex items-center gap-2">
          {badge && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-100 text-blue-800">
              {badge}
            </span>
          )}
          {activeSec === num ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
        </div>
      </button>
    );

  return (
    <div className="space-y-3">
      {/* Selector de institución bancaria y perfil municipal */}
      {(!isControlled || activeSec === 1) && (
      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-gray-900 border border-slate-200 dark:border-gray-800 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
        <div>
          <label className="block text-[11px] font-bold text-[#0f294a] dark:text-blue-200 mb-1">
            Institución bancaria
          </label>
          <div className="flex items-center gap-2">
            <select
              value={data.bankId}
              onChange={(e) => {
                const id = e.target.value as BankInstitutionId;
                const nextProfile = BANK_PROFILES[id];
                if (!nextProfile?.available) return;
                patch({
                  bankId: id,
                  razonSocial: nextProfile.razonSocial,
                  propietario: nextProfile.razonSocial,
                  telefonoInstitucional: nextProfile.telefonoInstitucional,
                  horario: nextProfile.horario,
                  representanteLegal: nextProfile.representanteLegalDefault,
                  ...(Array.isArray(data.areas) && data.areas.length > 0
                    ? {}
                    : { areas: nextProfile.areasBase.map((a) => ({ ...a })) })
                });
              }}
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white dark:bg-gray-900 text-xs font-bold"
            >
              {Object.values(BANK_PROFILES).map((b) => (
                <option key={b.id} value={b.id} disabled={!b.available}>
                  {b.name}
                </option>
              ))}
            </select>
            {BANK_PROFILES[data.bankId]?.logoUrl && (
              <div className="px-2 py-1 rounded-lg bg-white border border-slate-200 shrink-0 flex items-center">
                <img
                  src={BANK_PROFILES[data.bankId].logoUrl}
                  alt={BANK_PROFILES[data.bankId].name}
                  className="h-5 w-auto object-contain"
                />
              </div>
            )}
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-bold text-[#0f294a] dark:text-blue-200 mb-1">
            Perfil municipal
          </label>
          <select
            value={data.municipalityId}
            onChange={(e) => {
              const id = e.target.value as BankMunicipalityId;
              const m = MUNICIPALITY_PROFILES[id];
              if (m?.available) {
                patch({
                  municipalityId: id,
                  municipio: m.name,
                  estado: m.state
                });
              }
            }}
            className="w-full px-2.5 py-1.5 rounded-lg border border-blue-200 bg-white dark:bg-gray-900 text-xs font-bold"
          >
            {Object.values(MUNICIPALITY_PROFILES).map((m) => (
              <option key={m.id} value={m.id} disabled={!m.available}>
                {m.name} ({m.state})
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleDuplicateYear}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-300 dark:border-gray-700 text-slate-700 dark:text-blue-200 text-xs font-bold hover:bg-slate-100"
        >
          <CopyPlus className="w-3.5 h-3.5" /> Duplicar para nuevo ejercicio
        </button>
      </div>
      )}

      {/* 1. Datos generales */}
      {(!isControlled || activeSec === 1) && (
      <div className="border border-slate-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
        <SecHeader num={1} title="Datos generales" icon={Building2} badge={`${profile.branchCodeLabel} ${data.sirh || '—'}`} />
        {activeSec === 1 && (
          <div className="p-4 space-y-3 border-t border-slate-200 dark:border-gray-700">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold mb-1">Nombre de la sucursal *</label>
                <input
                  type="text"
                  value={data.sucursal}
                  onChange={(e) => patch({ sucursal: e.target.value.toUpperCase() })}
                  placeholder="Ej. PASEO DE MONTEJO"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">{profile.branchCodeLabel} *</label>
                <input
                  type="text"
                  value={data.sirh}
                  onChange={(e) => patch({ sirh: e.target.value.toUpperCase() })}
                  placeholder="Ej. 0412"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Ejercicio *</label>
                <input
                  type="text"
                  value={data.ejercicio}
                  onChange={(e) => patch({ ejercicio: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 text-xs"
                />
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-gray-800 text-xs">
              <strong>Nombre comercial automático:</strong>{' '}
              <span className="text-[#0f294a] dark:text-blue-300 font-bold">
                {profile.commercialNameFormat(data.sucursal, data.sirh)}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-bold mb-1">Domicilio completo *</label>
                <input
                  type="text"
                  value={data.domicilio}
                  onChange={(e) => patch({ domicilio: e.target.value })}
                  placeholder="Calle, número, cruzamientos, colonia, C.P."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Fecha de elaboración</label>
                <input
                  type="text"
                  value={data.fechaElaboracion}
                  onChange={(e) => patch({ fechaElaboracion: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold mb-1">Propietario del inmueble</label>
                <input
                  type="text"
                  value={data.propietario}
                  onChange={(e) => patch({ propietario: e.target.value })}
                  placeholder="Ej. Banco Nacional de México, S.A."
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Representante legal</label>
                {(BANK_PROFILES[data.bankId]?.representantesLegales?.length || 0) > 1 && (
                  <div className="flex flex-wrap gap-1.5 mb-1.5">
                    {BANK_PROFILES[data.bankId].representantesLegales.map((repName) => {
                      const selected =
                        (data.representanteLegal || '').trim().toUpperCase() === repName.toUpperCase();
                      return (
                        <label
                          key={repName}
                          className={`inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[10.5px] font-bold cursor-pointer transition-colors ${
                            selected
                              ? 'bg-[#004481] text-white border-[#004481]'
                              : 'bg-slate-50 dark:bg-gray-800 text-slate-700 dark:text-gray-200 border-slate-300 dark:border-gray-600 hover:bg-slate-100'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={selected}
                            onChange={() => patch({ representanteLegal: repName })}
                            className="accent-white"
                          />
                          <span>{repName}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
                <input
                  type="text"
                  value={data.representanteLegal}
                  onChange={(e) => patch({ representanteLegal: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Teléfono institucional</label>
                <input
                  type="text"
                  value={data.telefonoInstitucional}
                  onChange={(e) => patch({ telefonoInstitucional: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 text-xs"
                />
              </div>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-gray-800/70 border border-slate-200 dark:border-gray-700 space-y-2">
              <label className="flex items-start gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={Boolean(data.incluirResponsableElaboracion)}
                  onChange={(e) => patch({ incluirResponsableElaboracion: e.target.checked })}
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#0f294a] focus:ring-[#0f294a]"
                />
                <span className="text-xs leading-snug">
                  <strong className="text-slate-800 dark:text-gray-100">
                    Incluir Responsable de elaboración (Jorge Humberto Meza Contreras)
                  </strong>
                  <span className="block text-[11px] text-slate-500 dark:text-gray-400">
                    Si está desmarcado (ej. entrega en Protección Civil de Mérida), se omite de la tabla de Identificación y datos generales y de la Carta de responsabilidad/corresponsabilidad, dejando únicamente al representante legal.
                  </span>
                </span>
              </label>
              {data.incluirResponsableElaboracion && (
                <div>
                  <label className="block text-[11px] font-bold mb-1">Nombre del responsable de elaboración</label>
                  <input
                    type="text"
                    value={data.responsableElaboracion || 'Jorge Humberto Meza Contreras'}
                    onChange={(e) => patch({ responsableElaboracion: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                  />
                </div>
              )}
            </div>

            {(() => {
              const baseAreasList =
                Array.isArray(data.areas) && data.areas.length > 0
                  ? data.areas
                  : profile.areasBase.map((a) => ({ ...a }));
              return (
                <details className="p-2.5 rounded-lg bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-xs">
                  <summary className="font-bold cursor-pointer">
                    Información corporativa precargada {profile.name} y áreas base ({baseAreasList.filter((a) => a.active).length} activas)
                  </summary>
                  <div className="mt-2 space-y-2 text-[11px] text-slate-600 dark:text-gray-300">
                    <p><strong>Razón social:</strong> {data.razonSocial}</p>
                    <p><strong>Giro:</strong> {data.giro} | <strong>Horario:</strong> {data.horario}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                      {baseAreasList.map((area) => (
                        <label key={area.id} className="flex items-start gap-2 p-1.5 bg-white dark:bg-gray-900 rounded border border-slate-200 dark:border-gray-700">
                          <input
                            type="checkbox"
                            checked={area.active}
                            onChange={(e) =>
                              patch({
                                areas: baseAreasList.map((a) =>
                                  a.id === area.id ? { ...a, active: e.target.checked } : a
                                )
                              })
                            }
                          />
                          <span><strong>{area.name}:</strong> {area.description}</span>
                        </label>
                      ))}
                    </div>
                    <input
                      type="text"
                      value={data.areasAdicionales}
                      onChange={(e) => patch({ areasAdicionales: e.target.value })}
                      placeholder="Áreas adicionales o particularidades (Pág. 9)..."
                      className="w-full px-2.5 py-1.5 rounded border border-slate-200 bg-white dark:bg-gray-900 text-xs"
                    />
                  </div>
                </details>
              );
            })()}
          </div>
        )}
      </div>
      )}

      {/* 2. Características del inmueble */}
      {(!isControlled || activeSec === 2) && (
      <div className="border border-slate-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
        <SecHeader num={2} title="Características del inmueble" icon={Building2} />
        {activeSec === 2 && (
          <div className="p-4 sm:p-5 space-y-5 border-t border-slate-200 dark:border-gray-700">
            {/* Bloque 1: Superficies */}
            <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-gray-800/40 border border-slate-200 dark:border-gray-700 space-y-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#004650] dark:text-teal-300">
                Superficies
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-gray-200 mb-1.5">
                    Superficie total (m²) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={data.superficieTotal}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const clean = raw === '' ? '' : String(Math.max(0, parseFloat(raw) || 0));
                      patch({ superficieTotal: clean });
                    }}
                    placeholder="Ej. 350"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-gray-200 mb-1.5">
                    Superficie construida (m²) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={data.superficieConstruida}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const clean = raw === '' ? '' : String(Math.max(0, parseFloat(raw) || 0));
                      const munCfg = MUNICIPALITY_PROFILES[data.municipalityId] || MUNICIPALITY_PROFILES.merida;
                      const bankCfg = BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex;
                      const regFixed = getRegisteredFixedPopulation(data);
                      const currentFixed =
                        data.poblacionFija !== '' && parseInt(data.poblacionFija, 10) >= 0
                          ? data.poblacionFija
                          : String(regFixed);
                      const caps = computeBankCapacities({
                        superficieConstruida: clean || '0',
                        poblacionFija: currentFixed,
                        m2PerPerson: munCfg.ocupacionM2PorPersona,
                        habitualFactor: bankCfg.ocupacionHabitualFactor
                      });
                      const workersForFire = Math.max(0, parseInt(currentFixed || '0', 10) || regFixed);
                      const autoFire = computeBankFireRiskFromM2(
                        clean || '0',
                        workersForFire,
                        data.fireSolidsMethod || 'global_20kg_m2'
                      );
                      const nextFire =
                        data.fireSolidsMethod === 'confirmado'
                          ? {
                              fireRiskGrade: (computeBankFireRiskEvaluation({ ...data, superficieConstruida: clean }).status === 'Alto' ? 'Alto' : 'Ordinario') as 'Ordinario' | 'Alto'
                            }
                          : {
                              fireSolidsKg: autoFire.fireSolidsKg,
                              fireSolidsBreakdown: autoFire.fireSolidsBreakdown,
                              fireSolidsIsEstimate: true,
                              fireSolidsMethod: autoFire.fireSolidsMethod,
                              fireRiskGrade: (computeBankFireRiskEvaluation({
                                ...data,
                                superficieConstruida: clean,
                                fireSolidsKg: autoFire.fireSolidsKg,
                                fireSolidsIsEstimate: true,
                                fireSolidsMethod: autoFire.fireSolidsMethod
                              }).status === 'Alto' ? 'Alto' : 'Ordinario') as 'Ordinario' | 'Alto'
                            };
                      patch({
                        superficieConstruida: clean,
                        ...caps,
                        ...nextFire
                      });
                    }}
                    placeholder="Ej. 280"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-semibold"
                  />
                </div>
              </div>
            </div>

            {/* Bloque 2: Capacidades y población */}
            <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-gray-800/40 border border-slate-200 dark:border-gray-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#004650] dark:text-teal-300">
                  Capacidades y población
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {getRegisteredFixedPopulation(data) > 0 && (
                    <span className="text-[11px] text-slate-500">
                      Personal registrado: <strong>{getRegisteredFixedPopulation(data)}</strong>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const munCfg = MUNICIPALITY_PROFILES[data.municipalityId] || MUNICIPALITY_PROFILES.merida;
                      const bankCfg = BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex;
                      const caps = computeBankCapacities({
                        superficieConstruida: data.superficieConstruida,
                        poblacionFija: data.poblacionFija || getRegisteredFixedPopulation(data),
                        m2PerPerson: munCfg.ocupacionM2PorPersona,
                        habitualFactor: bankCfg.ocupacionHabitualFactor
                      });
                      patch(caps);
                    }}
                    className="px-2 py-0.5 rounded bg-white dark:bg-gray-900 border border-slate-300 dark:border-gray-600 text-[10px] font-bold text-[#004650] dark:text-teal-300 hover:bg-teal-50 touch-manipulation"
                  >
                    Recalcular según m²
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-gray-200">
                      Capacidad máxima
                    </label>
                    {data.manualCapacidadMaxima && (
                      <button
                        type="button"
                        onClick={() => {
                          const munCfg = MUNICIPALITY_PROFILES[data.municipalityId] || MUNICIPALITY_PROFILES.merida;
                          const bankCfg = BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex;
                          const caps = computeBankCapacities({
                            superficieConstruida: data.superficieConstruida || '0',
                            poblacionFija: data.poblacionFija || getRegisteredFixedPopulation(data),
                            m2PerPerson: munCfg.ocupacionM2PorPersona,
                            habitualFactor: bankCfg.ocupacionHabitualFactor
                          });
                          patch({
                            capacidadMaxima: caps.capacidadMaxima,
                            manualCapacidadMaxima: false
                          });
                        }}
                        className="text-[10px] font-bold text-[#004650] dark:text-teal-300 hover:underline"
                        title="Restablecer cálculo automático"
                      >
                        Auto
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={data.capacidadMaxima}
                    onChange={(e) => {
                      const val = e.target.value === '' ? '' : String(Math.max(0, parseInt(e.target.value, 10) || 0));
                      patch({
                        capacidadMaxima: val,
                        manualCapacidadMaxima: true
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-semibold"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-gray-200">
                      Capacidad habitual
                    </label>
                    {data.manualCapacidadHabitual && (
                      <button
                        type="button"
                        onClick={() => {
                          const munCfg = MUNICIPALITY_PROFILES[data.municipalityId] || MUNICIPALITY_PROFILES.merida;
                          const bankCfg = BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex;
                          const caps = computeBankCapacities({
                            superficieConstruida: data.superficieConstruida || '0',
                            poblacionFija: data.poblacionFija || getRegisteredFixedPopulation(data),
                            m2PerPerson: munCfg.ocupacionM2PorPersona,
                            habitualFactor: bankCfg.ocupacionHabitualFactor
                          });
                          patch({
                            capacidadHabitual: caps.capacidadHabitual,
                            manualCapacidadHabitual: false
                          });
                        }}
                        className="text-[10px] font-bold text-[#004650] dark:text-teal-300 hover:underline"
                        title="Restablecer cálculo automático"
                      >
                        Auto
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={data.capacidadHabitual}
                    onChange={(e) => {
                      const val = e.target.value === '' ? '' : String(Math.max(0, parseInt(e.target.value, 10) || 0));
                      patch({
                        capacidadHabitual: val,
                        manualCapacidadHabitual: true
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-gray-200 mb-1.5">
                    Población fija
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={data.poblacionFija}
                    onChange={(e) => {
                      const habNum = Math.max(0, parseInt(data.capacidadHabitual || '0', 10) || 0);
                      const rawFixed = e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0);
                      const floatNum = Math.max(0, habNum - rawFixed);
                      const fireUpdate =
                        data.fireSolidsMethod === 'desglose_personal' && data.superficieConstruida
                          ? (() => {
                              const recalc = computeBankFireRiskFromM2(
                                data.superficieConstruida,
                                rawFixed,
                                'desglose_personal'
                              );
                              return {
                                fireSolidsKg: recalc.fireSolidsKg,
                                fireSolidsBreakdown: recalc.fireSolidsBreakdown,
                                fireRiskGrade: (computeBankFireRiskEvaluation({
                                  ...data,
                                  fireSolidsKg: recalc.fireSolidsKg
                                }).status === 'Alto' ? 'Alto' : 'Ordinario') as 'Ordinario' | 'Alto'
                              };
                            })()
                          : {};
                      patch({
                        poblacionFija: e.target.value === '' ? '' : String(rawFixed),
                        ...(data.manualPoblacionFlotante ? {} : { poblacionFlotante: String(floatNum) }),
                        ...fireUpdate
                      });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-semibold"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-gray-200">
                      Población flotante
                    </label>
                    {data.manualPoblacionFlotante && (
                      <button
                        type="button"
                        onClick={() => {
                          const habNum = Math.max(0, parseInt(data.capacidadHabitual || '0', 10) || 0);
                          const fixedNum = Math.max(0, parseInt(data.poblacionFija || '0', 10) || 0);
                          patch({
                            poblacionFlotante: String(Math.max(0, habNum - fixedNum)),
                            manualPoblacionFlotante: false
                          });
                        }}
                        className="text-[10px] font-bold text-[#004650] dark:text-teal-300 hover:underline"
                        title="Restablecer cálculo automático"
                      >
                        Auto
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    min={0}
                    value={data.poblacionFlotante}
                    onChange={(e) => {
                      const rawFloat = e.target.value === '' ? '' : String(Math.max(0, parseInt(e.target.value, 10) || 0));
                      patch({ poblacionFlotante: rawFloat, manualPoblacionFlotante: true });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-semibold"
                  />
                </div>
              </div>
              {(() => {
                const maxN = parseInt(data.capacidadMaxima || '0', 10) || 0;
                const regFix = getRegisteredFixedPopulation(data);
                const fixN = regFix > 0 ? regFix : parseInt(data.poblacionFija || '0', 10) || 0;
                const floN = parseInt(data.poblacionFlotante || '0', 10) || 0;
                if (maxN > 0 && fixN + floN > maxN) {
                  return (
                    <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      Aviso: la suma de población fija y flotante ({fixN + floN}) supera la capacidad máxima simultánea ({maxN}). Si corresponde a afluencia total durante la jornada, puedes conservarlo así.
                    </p>
                  );
                }
                return null;
              })()}
              <p className="text-[11px] text-slate-500 dark:text-gray-400">
                La capacidad máxima sugerida deberá confirmarse considerando las condiciones de evacuación y el aforo autorizado de la sucursal, cuando exista.
              </p>
            </div>

            {/* Bloque 3: Accesos y evacuación */}
            <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-gray-800/40 border border-slate-200 dark:border-gray-700 space-y-3.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#004650] dark:text-teal-300">
                Accesos y evacuación
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-gray-200 mb-1.5">
                    Número de niveles
                  </label>
                  <input
                    type="text"
                    value={data.numNiveles}
                    onChange={(e) => patch({ numNiveles: e.target.value })}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-gray-200 mb-1.5">
                    Número de salidas
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={data.numSalidas}
                    onChange={(e) => {
                      const raw = e.target.value === '' ? '' : String(Math.max(0, parseInt(e.target.value, 10) || 0));
                      patch({ numSalidas: raw });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm font-semibold"
                  />
                </div>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-gray-200 mb-1.5">
                    Descripción de salidas al exterior
                  </label>
                  <AutoExpandTextarea
                    value={data.salidasDescripcion}
                    onChange={(val) => patch({ salidasDescripcion: val })}
                    placeholder="Describe número, ubicación y características de las salidas hacia el exterior..."
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-gray-200 mb-1.5">
                    Escaleras interiores y exteriores
                  </label>
                  <AutoExpandTextarea
                    value={data.escalerasDescripcion}
                    onChange={(val) => patch({ escalerasDescripcion: val })}
                    placeholder="Describe si existen escaleras interiores o exteriores, material, barandales..."
                  />
                </div>
                <div className="pt-2 border-t border-slate-200 dark:border-gray-700 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-gray-200">
                      Salidas de emergencia y medidas (Pág. 74)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const cur = data.exitDoors?.length ? data.exitDoors : DEFAULT_BANK_EXIT_DOORS;
                        patch({
                          exitDoors: [
                            ...cur,
                            {
                              id: `exit-${Date.now()}`,
                              name: `Salida ${cur.length + 1}`,
                              dimensions: '2.10 m de alto × 0.90 m de ancho',
                              swingAndType: 'Pasillos internos',
                              signalAndStatus: 'Salida de evacuación señalizada.'
                            }
                          ]
                        });
                      }}
                      className="text-[11px] font-bold text-[#004650] dark:text-teal-300 hover:underline"
                    >
                      + Agregar salida
                    </button>
                  </div>
                  {(data.exitDoors?.length ? data.exitDoors : DEFAULT_BANK_EXIT_DOORS).map((door, idx) => (
                    <div key={door.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-xs">
                      <input
                        value={door.name}
                        onChange={(e) => {
                          const base = data.exitDoors?.length ? data.exitDoors : DEFAULT_BANK_EXIT_DOORS;
                          patch({ exitDoors: base.map((d, i) => (i === idx ? { ...d, name: e.target.value } : d)) });
                        }}
                        placeholder="Salida"
                        className="px-2 py-1 rounded border border-slate-200 dark:border-gray-700 font-bold"
                      />
                      <input
                        value={door.swingAndType}
                        onChange={(e) => {
                          const base = data.exitDoors?.length ? data.exitDoors : DEFAULT_BANK_EXIT_DOORS;
                          patch({ exitDoors: base.map((d, i) => (i === idx ? { ...d, swingAndType: e.target.value } : d)) });
                        }}
                        placeholder="Zona / Ubicación"
                        className="px-2 py-1 rounded border border-slate-200 dark:border-gray-700"
                      />
                      <input
                        value={door.dimensions}
                        onChange={(e) => {
                          const base = data.exitDoors?.length ? data.exitDoors : DEFAULT_BANK_EXIT_DOORS;
                          patch({ exitDoors: base.map((d, i) => (i === idx ? { ...d, dimensions: e.target.value } : d)) });
                        }}
                        placeholder="Medidas (Alto × Ancho)"
                        className="px-2 py-1 rounded border border-slate-200 dark:border-gray-700"
                      />
                      <input
                        value={door.signalAndStatus}
                        onChange={(e) => {
                          const base = data.exitDoors?.length ? data.exitDoors : DEFAULT_BANK_EXIT_DOORS;
                          patch({ exitDoors: base.map((d, i) => (i === idx ? { ...d, signalAndStatus: e.target.value } : d)) });
                        }}
                        placeholder="Descripción breve"
                        className="px-2 py-1 rounded border border-slate-200 dark:border-gray-700"
                      />
                    </div>
                  ))}
                  <div className="pt-2">
                    <BankImagePasteGrid
                      title="Fotografías de salidas de emergencia (Pág. 75)"
                      subtitle="Pega (Ctrl+V) o sube las fotografías de la salida principal y salidas de emergencia."
                      images={data.exitPhotos || []}
                      onChange={(exitPhotos) => patch({ exitPhotos })}
                      onCompressFile={onCompressFile}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Bloque 3b: Áreas del establecimiento (depuración manual, inicialmente contraído) */}
            {(() => {
              const currentAreas =
                Array.isArray(data.customAreasConfig) && data.customAreasConfig.length > 0
                  ? data.customAreasConfig
                  : resolveBankAreasForBranch({ ...data, customAreasConfig: undefined }).map((a, i) => ({
                      id: `area-${i}-${a.name.slice(0, 8)}`,
                      name: a.name,
                      description: a.description,
                      included: true
                    }));
              const selectedCount = currentAreas.filter((a) => a.included).length;
              const setAreas = (next: typeof currentAreas) => patch({ customAreasConfig: next });
              return (
                <div className="rounded-xl bg-slate-50/80 dark:bg-gray-800/40 border border-slate-200 dark:border-gray-700 overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setShowAreasPanel((v) => !v)}
                    className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-slate-100/70 dark:hover:bg-gray-800/70 transition-colors"
                  >
                    <span className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#004650] dark:text-teal-300">
                      {showAreasPanel ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                      Áreas del establecimiento — {selectedCount} seleccionadas
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-gray-400">
                      Solo afecta la tabla descriptiva
                    </span>
                  </button>
                  {showAreasPanel && (
                    <div className="p-3.5 border-t border-slate-200 dark:border-gray-700 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setAreas(currentAreas.map((a) => ({ ...a, included: true })))}
                          className="px-2.5 py-1 rounded bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800 text-[#004650] dark:text-teal-200 font-bold text-[11px]"
                        >
                          Seleccionar todas
                        </button>
                        <button
                          type="button"
                          onClick={() => setAreas(currentAreas.map((a) => ({ ...a, included: false })))}
                          className="px-2.5 py-1 rounded bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 font-semibold text-[11px]"
                        >
                          Deseleccionar todas
                        </button>
                        <button
                          type="button"
                          onClick={() => patch({ customAreasConfig: undefined })}
                          className="px-2.5 py-1 rounded bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 font-semibold text-[11px]"
                        >
                          Restablecer detectadas
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setAreas([
                              ...currentAreas,
                              {
                                id: `area-${Date.now()}`,
                                name: 'NUEVA ÁREA',
                                description: 'Descripción técnica de la función del área dentro de la sucursal.',
                                included: true
                              }
                            ])
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0f294a] text-white font-bold text-[11px]"
                        >
                          <Plus className="w-3 h-3" /> Agregar área
                        </button>
                      </div>
                      <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                        {currentAreas.map((area, idx) => (
                          <div
                            key={area.id}
                            className={`p-2.5 rounded-lg border space-y-1.5 ${
                              area.included
                                ? 'bg-white dark:bg-gray-900 border-slate-200 dark:border-gray-700'
                                : 'bg-slate-100/70 dark:bg-gray-800/40 border-slate-200/70 dark:border-gray-700/60 opacity-70'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={area.included}
                                onChange={(e) =>
                                  setAreas(
                                    currentAreas.map((a, i) =>
                                      i === idx ? { ...a, included: e.target.checked } : a
                                    )
                                  )
                                }
                                className="rounded border-slate-300 text-[#004650]"
                              />
                              <input
                                type="text"
                                value={area.name}
                                onChange={(e) =>
                                  setAreas(
                                    currentAreas.map((a, i) =>
                                      i === idx ? { ...a, name: e.target.value } : a
                                    )
                                  )
                                }
                                className="flex-1 px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 font-bold text-[11px]"
                              />
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => {
                                  const next = [...currentAreas];
                                  [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                  setAreas(next);
                                }}
                                className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] font-bold disabled:opacity-30"
                                title="Subir"
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                disabled={idx === currentAreas.length - 1}
                                onClick={() => {
                                  const next = [...currentAreas];
                                  [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                  setAreas(next);
                                }}
                                className="px-1.5 py-0.5 rounded border border-slate-200 text-[10px] font-bold disabled:opacity-30"
                                title="Bajar"
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                onClick={() => setAreas(currentAreas.filter((_, i) => i !== idx))}
                                className="text-red-600 p-0.5"
                                title="Eliminar del listado descriptivo"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <textarea
                              rows={2}
                              value={area.description}
                              onChange={(e) =>
                                setAreas(
                                  currentAreas.map((a, i) =>
                                    i === idx ? { ...a, description: e.target.value } : a
                                  )
                                )
                              }
                              className="w-full px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[10.5px] resize-y"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Bloque 4: Sistemas de alarma */}
            <div className="p-4 rounded-xl bg-slate-50/80 dark:bg-gray-800/40 border border-slate-200 dark:border-gray-700 space-y-3.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-[#004650] dark:text-teal-300">
                Sistemas de alarma
              </div>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-gray-200 mb-1.5">
                    Descripción precargada — Diagnóstico del inmueble (Pág. 12)
                  </label>
                  <AutoExpandTextarea
                    value={data.alarmasP12}
                    onChange={(val) => patch({ alarmasP12: val })}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-gray-200 mb-1.5">
                    Descripción precargada — Entorno y sistemas de aviso (Pág. 16)
                  </label>
                  <AutoExpandTextarea
                    value={data.alarmasP16}
                    onChange={(val) => patch({ alarmasP16: val })}
                  />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* 3. Google Maps y riesgos circundantes */}
      {(!isControlled || activeSec === 3) && (
      <div className="border border-slate-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
        <SecHeader num={3} title="Google Maps y riesgos circundantes" icon={MapPin} badge={`${data.nearbySixPlaces.length} lugares`} />
        {activeSec === 3 && (
          <div className="p-4 space-y-3 border-t border-slate-200 dark:border-gray-700">
            <div className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-end">
              <div className="flex-1">
                <label className="block text-[11px] font-bold mb-1">
                  Coordenadas (Lat, Lng)
                  {(() => {
                    const p = parseCoordsOnly(data.coordsInput);
                    if (
                      p &&
                      (Math.abs(p.lat - data.lat) > 0.00001 || Math.abs(p.lng - data.lng) > 0.00001)
                    ) {
                      return (
                        <span className="ml-2 text-[10px] font-bold text-amber-600">
                          Ubicación sin confirmar — presiona Consultar Maps para actualizar
                        </span>
                      );
                    }
                    return null;
                  })()}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={data.coordsInput ?? ''}
                    onChange={(e) => patch({ coordsInput: e.target.value })}
                    placeholder="20.96737, -89.592586"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
                  />
                  {data.coordsInput && (
                    <button
                      type="button"
                      onClick={() => patch({ coordsInput: '' })}
                      className="shrink-0 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold touch-manipulation"
                      title="Limpiar coordenadas"
                    >
                      Limpiar
                    </button>
                  )}
                </div>
              </div>
              <button
                type="button"
                disabled={busyGeo || !mapsApiKey}
                onClick={handleFetchFromCoords}
                className="px-3.5 py-1.5 rounded-lg bg-[#0f294a] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-40 touch-manipulation"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{busyGeo ? 'Consultando Maps...' : 'Confirmar y consultar Maps'}</span>
              </button>
            </div>

            {(() => {
              const autoGas = detectGasStationInSurroundingRisks(data);
              const isManual = typeof data.hasGasStationRisk === 'boolean';
              const effectiveGas = isManual ? Boolean(data.hasGasStationRisk) : autoGas;
              const hasMismatch = isManual && Boolean(data.hasGasStationRisk) !== autoGas;
              return (
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#0f294a] dark:text-blue-200">
                        Gasolineras en el entorno del inmueble
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-gray-400">
                        Indicar si se identificaron estaciones de servicio o almacenamiento/despacho de combustibles que representen riesgo externo.
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => patch({ hasGasStationRisk: true })}
                        className={`px-2.5 py-1 rounded border text-[11px] font-bold transition-colors ${
                          effectiveGas
                            ? 'bg-[#C8102E] text-white border-[#C8102E]'
                            : 'bg-white dark:bg-gray-900 text-slate-600 dark:text-gray-300 border-slate-300 dark:border-gray-600 hover:bg-slate-100'
                        }`}
                      >
                        Sí
                      </button>
                      <button
                        type="button"
                        onClick={() => patch({ hasGasStationRisk: false })}
                        className={`px-2.5 py-1 rounded border text-[11px] font-bold transition-colors ${
                          !effectiveGas
                            ? 'bg-[#004650] text-white border-[#004650]'
                            : 'bg-white dark:bg-gray-900 text-slate-600 dark:text-gray-300 border-slate-300 dark:border-gray-600 hover:bg-slate-100'
                        }`}
                      >
                        No
                      </button>
                      {isManual && (
                        <button
                          type="button"
                          onClick={() => patch({ hasGasStationRisk: undefined })}
                          className="px-2 py-1 rounded border border-slate-300 dark:border-gray-600 bg-slate-100 dark:bg-gray-800 text-[10px] font-semibold text-slate-600 dark:text-gray-300 hover:bg-slate-200"
                          title="Restablecer detección automática desde riesgos circundantes"
                        >
                          Auto
                        </button>
                      )}
                    </div>
                  </div>
                  {hasMismatch && (
                    <div className="text-[10.5px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 border border-amber-200 dark:border-amber-700/50 rounded px-2 py-1">
                      Nota: tu selección manual ({effectiveGas ? 'Sí' : 'No'}) difiere de lo detectado automáticamente en riesgos circundantes ({autoGas ? 'Sí' : 'No'}). Se respetará tu elección al generar el PDF.
                    </div>
                  )}
                </div>
              );
            })()}

            {data.nearbySixPlaces.length > 0 && (
              <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-gray-800 border border-slate-200 dark:border-gray-700 text-xs space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold">6 establecimientos cercanos (Pág. 16, nombre y categoría):</div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={loadingPool || !mapsApiKey || !data.lat || !data.lng}
                      onClick={async () => {
                        const pool = await ensureNearbyPool();
                        Swal.fire({
                          icon: 'success',
                          title: 'Lista cargada',
                          text: `Ahora puedes elegir entre ${pool.length} establecimientos reales cercanos en cada menú desplegable o con el botón ↻.`,
                          timer: 2000,
                          showConfirmButton: false
                        });
                      }}
                      className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/40 border border-blue-300 dark:border-blue-700 text-[10px] font-bold text-[#0f294a] dark:text-blue-200 hover:bg-blue-100 disabled:opacity-50"
                    >
                      {loadingPool ? 'Cargando opciones...' : `Cargar más opciones (${Math.max(nearbyPool.length, data.surroundingRisks.length)})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const pool = nearbyPool.length > 0 ? nearbyPool : data.surroundingRisks;
                        const existingByName = new Map(
                          (data.surroundingRisks || []).map((r) => [(r.name || '').trim().toLowerCase(), r])
                        );
                        const poolByName = new Map(
                          pool.map((r) => [(r.name || '').trim().toLowerCase(), r])
                        );
                        const synced = data.nearbySixPlaces
                          .filter((pl) => pl.name?.trim())
                          .map((pl) => {
                            const key = pl.name.trim().toLowerCase();
                            const existing = existingByName.get(key);
                            if (existing) return existing;
                            const fromPool = poolByName.get(key);
                            if (fromPool) return fromPool;
                            return {
                              name: pl.name.trim(),
                              distance: '—',
                              riskLevel: 'Bajo' as const,
                              riskDescription: pl.category || '',
                              types: []
                            };
                          });
                        patch({ surroundingRisks: synced });
                        Swal.fire({
                          icon: 'success',
                          title: 'Fotos sincronizadas',
                          text: `La evidencia fotográfica ahora coincide con los ${synced.length} establecimientos de la lista.`,
                          timer: 1600,
                          showConfirmButton: false
                        });
                      }}
                      className="px-2 py-0.5 rounded bg-[#004650] text-white text-[10px] font-bold hover:bg-[#00353d] touch-manipulation"
                    >
                      Sincronizar con fotos
                    </button>
                    {data.nearbySixPlaces.length < 6 && (nearbyPool.length > 0 || data.surroundingRisks.length > 0) && (
                      <button
                        type="button"
                        onClick={async () => {
                          const pool = nearbyPool.length > 0 ? nearbyPool : data.surroundingRisks;
                          const used = new Set(data.nearbySixPlaces.map((p) => (p.name || '').toLowerCase()));
                          const nextCandidate =
                            pool.find((r) => !used.has((r.name || '').toLowerCase())) || pool[0];
                          if (!nextCandidate) return;
                          const nextSix = [
                            ...data.nearbySixPlaces,
                            {
                              name: nextCandidate.name,
                              category: translatePlaceToSpanishCategory(nextCandidate.types, undefined, nextCandidate.name)
                            }
                          ];
                          const alreadyInRisks = (data.surroundingRisks || []).some(
                            (r) => (r.name || '').toLowerCase() === (nextCandidate.name || '').toLowerCase()
                          );
                          const nextRisks = alreadyInRisks
                            ? data.surroundingRisks
                            : [...(data.surroundingRisks || []), nextCandidate];
                          patch({
                            nearbySixPlaces: nextSix,
                            surroundingRisks: nextRisks
                          });
                        }}
                        className="px-2 py-0.5 rounded bg-white dark:bg-gray-900 border border-slate-300 dark:border-gray-600 text-[10px] font-bold text-[#004650] dark:text-teal-300 hover:bg-teal-50"
                      >
                        + Agregar espacio ({data.nearbySixPlaces.length}/6)
                      </button>
                    )}
                  </div>
                </div>
                {(() => {
                  const poolForSelect = nearbyPool.length > 0 ? nearbyPool : data.surroundingRisks;
                  return data.nearbySixPlaces.map((pl, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-1.5 items-center">
                    <div className="flex flex-col gap-1">
                      {poolForSelect.length > 0 && (
                        <select
                          aria-label={`Elegir establecimiento ${idx + 1}`}
                          onFocus={() => {
                            if (nearbyPool.length === 0 && !loadingPool) {
                              ensureNearbyPool();
                            }
                          }}
                          value={
                            poolForSelect.some((r) => r.name === pl.name) ? pl.name : ''
                          }
                          onChange={(e) => {
                            const pickedName = e.target.value;
                            if (!pickedName) return;
                            const found = poolForSelect.find((r) => r.name === pickedName);
                            if (!found) return;
                            const nextCat = translatePlaceToSpanishCategory(found.types, undefined, found.name);
                            const nextSix = data.nearbySixPlaces.map((x, i) =>
                              i === idx ? { name: found.name, category: nextCat } : x
                            );
                            const nextRisks = [...(data.surroundingRisks || [])];
                            if (idx < nextRisks.length) {
                              nextRisks[idx] = found;
                            } else {
                              nextRisks.push(found);
                            }
                            patch({
                              nearbySixPlaces: nextSix,
                              surroundingRisks: nextRisks
                            });
                          }}
                          className="px-2 py-1 rounded border border-blue-200 dark:border-blue-800 bg-blue-50/40 dark:bg-gray-900 text-[11px] font-semibold text-[#0f294a] dark:text-blue-200"
                        >
                          <option value="">Elegir de la lista ({poolForSelect.length} lugares)...</option>
                          {poolForSelect.map((rk, ri) => (
                            <option key={`${rk.name}-${ri}`} value={rk.name}>
                              {rk.name} ({rk.distance || '—'})
                            </option>
                          ))}
                        </select>
                      )}
                      <input
                        type="text"
                        value={pl.name}
                        onChange={(e) => {
                          const newName = e.target.value;
                          const prevName = (pl.name || '').trim().toLowerCase();
                          const nextSix = data.nearbySixPlaces.map((x, i) =>
                            i === idx ? { ...x, name: newName } : x
                          );
                          const nextRisks = (data.surroundingRisks || []).map((r, i) => {
                            if (prevName && (r.name || '').trim().toLowerCase() === prevName) {
                              return { ...r, name: newName };
                            }
                            if (!prevName && i === idx) {
                              return { ...r, name: newName };
                            }
                            return r;
                          });
                          patch({
                            nearbySixPlaces: nextSix,
                            surroundingRisks: nextRisks
                          });
                        }}
                        placeholder="Nombre del establecimiento"
                        className="px-2 py-1 rounded border border-slate-200 bg-white dark:bg-gray-900 text-[11px]"
                      />
                    </div>
                    <input
                      type="text"
                      value={pl.category}
                      onChange={(e) =>
                        patch({
                          nearbySixPlaces: data.nearbySixPlaces.map((x, i) =>
                            i === idx ? { ...x, category: e.target.value } : x
                          )
                        })
                      }
                      placeholder="Categoría en español"
                      className="px-2 py-1 rounded border border-slate-200 bg-white dark:bg-gray-900 text-[11px] h-fit self-end"
                    />
                    <div className="flex items-center gap-1 self-end">
                      <button
                        type="button"
                        disabled={loadingPool}
                        title="Cambiar este establecimiento por otro nuevo de Google Maps (Reroll individual)"
                        onClick={async () => {
                          const pool = await ensureNearbyPool();
                          const used = new Set(
                            data.nearbySixPlaces
                              .filter((_, i) => i !== idx)
                              .map((x) => (x.name || '').toLowerCase())
                          );
                          const candidates = pool.filter(
                            (r) => !used.has((r.name || '').toLowerCase()) && r.name !== pl.name
                          );
                          const finalPool =
                            candidates.length > 0
                              ? candidates
                              : pool.filter((r) => r.name !== pl.name);
                          if (finalPool.length === 0) return;
                          const pick = finalPool[Math.floor(Math.random() * finalPool.length)];
                          const nextCat = translatePlaceToSpanishCategory(pick.types, undefined, pick.name);
                          const nextSix = data.nearbySixPlaces.map((x, i) =>
                            i === idx ? { name: pick.name, category: nextCat } : x
                          );
                          const nextRisks = [...(data.surroundingRisks || [])];
                          if (idx < nextRisks.length) {
                            nextRisks[idx] = pick;
                          } else {
                            nextRisks.push(pick);
                          }
                          patch({
                            nearbySixPlaces: nextSix,
                            surroundingRisks: nextRisks
                          });
                        }}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 hover:bg-slate-100 text-[11px] font-bold text-[#0f294a] dark:text-blue-200 disabled:opacity-50 touch-manipulation"
                      >
                        {loadingPool ? '...' : '↻'}
                      </button>
                    </div>
                  </div>
                ));
                })()}
              </div>
            )}

            {data.surroundingRisks && data.surroundingRisks.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-gray-800/50 border border-slate-200 dark:border-gray-700 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#0f294a] dark:text-blue-200">
                    Evidencia fotográfica de riesgos circundantes (cambia foto, agrega o rerollea)
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busyGeo || !data.lat || !data.lng}
                      onClick={async () => {
                        if (!mapsApiKey) return;
                        setBusyGeo(true);
                        try {
                          const pool = await ensureNearbyPool();
                          if (pool.length > 0) {
                            const currentNames = new Set(
                              (data.surroundingRisks || []).map((r) => (r.name || '').toLowerCase())
                            );
                            const unused = pool.filter((r) => !currentNames.has((r.name || '').toLowerCase()));
                            const base = unused.length >= 6 ? unused : pool;
                            const shuffled = [...base].sort(() => Math.random() - 0.5).slice(0, 6);
                            const six = shuffled.map((r) => ({
                              name: r.name,
                              category: translatePlaceToSpanishCategory(r.types, undefined, r.name)
                            }));
                            patch({ surroundingRisks: shuffled, nearbySixPlaces: six });
                            Swal.fire({
                              icon: 'success',
                              title: 'Reroll listo',
                              text: `Se eligieron ${shuffled.length} establecimientos distintos de un catálogo de ${pool.length} lugares cercanos.`,
                              timer: 1900,
                              showConfirmButton: false
                            });
                          }
                        } finally {
                          setBusyGeo(false);
                        }
                      }}
                      className="px-2 py-1 rounded bg-white dark:bg-gray-900 border border-slate-300 dark:border-gray-600 text-[10px] font-bold text-[#0f294a] dark:text-blue-200 hover:bg-slate-100 disabled:opacity-50 touch-manipulation"
                    >
                      Reroll / Otros lugares
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const six = data.surroundingRisks.slice(0, 6).map((r) => ({
                          name: r.name,
                          category: translatePlaceToSpanishCategory(r.types, undefined, r.name)
                        }));
                        patch({ nearbySixPlaces: six });
                        Swal.fire({
                          icon: 'success',
                          title: 'Actualizado',
                          text: 'Se copiaron los primeros 6 establecimientos a la tabla de la Pág. 16.',
                          timer: 1600,
                          showConfirmButton: false
                        });
                      }}
                      className="px-2 py-1 rounded bg-[#004650] text-white text-[10px] font-bold hover:bg-[#00353d] touch-manipulation"
                    >
                      Usar estos en Pág. 16
                    </button>
                  </div>
                </div>

                {/* Buscador manual de establecimiento cercano */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    type="text"
                    value={riskSearchQuery}
                    onChange={(e) => setRiskSearchQuery(e.target.value)}
                    onKeyDown={async (e) => {
                      if (e.key !== 'Enter' || !riskSearchQuery.trim() || !mapsApiKey) return;
                      e.preventDefault();
                      setRiskSearching(true);
                      try {
                        const found = await searchCustomSurroundingPlace(data.lat, data.lng, riskSearchQuery, mapsApiKey);
                        setRiskSearchResults(found);
                      } finally {
                        setRiskSearching(false);
                      }
                    }}
                    placeholder="Buscar lugar cercano (ej. Oxxo, Gasolinera, Starbucks, Farmacia...)"
                    className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-900 text-xs"
                  />
                  <button
                    type="button"
                    disabled={riskSearching || !riskSearchQuery.trim() || !mapsApiKey}
                    onClick={async () => {
                      setRiskSearching(true);
                      try {
                        const found = await searchCustomSurroundingPlace(data.lat, data.lng, riskSearchQuery, mapsApiKey);
                        setRiskSearchResults(found);
                      } finally {
                        setRiskSearching(false);
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0f294a] text-white text-xs font-bold disabled:opacity-50 touch-manipulation"
                  >
                    {riskSearching ? 'Buscando...' : 'Buscar'}
                  </button>
                </div>

                {riskSearchResults.length > 0 && (
                  <div className="p-2 rounded-lg bg-white dark:bg-gray-900 border border-blue-200 dark:border-blue-800 space-y-1.5 max-h-56 overflow-y-auto">
                    <div className="flex items-center justify-between text-[10px] font-bold text-slate-500">
                      <span>Resultados encontrados ({riskSearchResults.length}) — elige cuál agregar:</span>
                      <button
                        type="button"
                        onClick={() => setRiskSearchResults([])}
                        className="text-red-600 hover:underline"
                      >
                        Cerrar
                      </button>
                    </div>
                    {riskSearchResults.map((cand, ci) => {
                      const already = data.surroundingRisks.some(
                        (r) => (r.name || '').toLowerCase() === (cand.name || '').toLowerCase()
                      );
                      return (
                        <div
                          key={`${cand.name}-${ci}`}
                          className="flex items-center justify-between gap-2 p-1.5 rounded border border-slate-100 dark:border-gray-800 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-800 dark:text-gray-100 truncate">{cand.name}</div>
                            <div className="text-[10px] text-slate-500 truncate">
                              {translatePlaceToSpanishCategory(cand.types, undefined, cand.name).split('—')[0].trim()} · {cand.distance} · Riesgo {cand.riskLevel}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={already}
                            onClick={() => {
                              const nextRisks = [cand, ...data.surroundingRisks];
                              const nextSix = nextRisks.slice(0, 6).map((r) => ({
                                name: r.name,
                                category: translatePlaceToSpanishCategory(r.types, undefined, r.name)
                              }));
                              patch({ surroundingRisks: nextRisks, nearbySixPlaces: nextSix });
                              Swal.fire({
                                icon: 'success',
                                title: 'Agregado',
                                text: `${cand.name} se añadió y sincronizó en ambas listas.`,
                                timer: 1400,
                                showConfirmButton: false
                              });
                            }}
                            className="shrink-0 px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold disabled:opacity-40"
                          >
                            {already ? 'Agregado' : '+ Agregar'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {data.surroundingRisks.map((rk, idx) => (
                    <div
                      key={`${rk.name}-${idx}`}
                      tabIndex={0}
                      onPaste={async (e) => {
                        const items = Array.from(e.clipboardData?.items || []);
                        for (const item of items) {
                          if (item.type.startsWith('image/')) {
                            const file = item.getAsFile();
                            if (file) {
                              e.preventDefault();
                              const dataUrl = await onCompressFile(file);
                              patch({
                                surroundingRisks: data.surroundingRisks.map((x, i) =>
                                  i === idx ? { ...x, photoUri: dataUrl } : x
                                )
                              });
                              break;
                            }
                          }
                        }
                      }}
                      className="relative rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 overflow-hidden focus:border-[#004650] focus:outline-none"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          const removedName = (rk.name || '').trim().toLowerCase();
                          const nextRisks = data.surroundingRisks.filter((_, i) => i !== idx);
                          const nextSix = removedName
                            ? data.nearbySixPlaces.filter(
                                (p) => (p.name || '').trim().toLowerCase() !== removedName
                              )
                            : data.nearbySixPlaces.filter((_, i) => i !== idx);
                          patch({
                            surroundingRisks: nextRisks,
                            nearbySixPlaces: nextSix
                          });
                        }}
                        title="Quitar este establecimiento"
                        className="absolute top-1.5 right-1.5 z-10 w-5 h-5 rounded-full bg-red-600/90 hover:bg-red-700 text-white flex items-center justify-center shadow"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                      <div className="aspect-[16/10] bg-slate-100 dark:bg-gray-800 flex items-center justify-center overflow-hidden">
                        {rk.photoUri ? (
                          <img
                            src={rk.photoUri}
                            alt={rk.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-[10px] text-slate-400 px-2 text-center">Sin fotografía</span>
                        )}
                      </div>
                      <div className="p-2 space-y-1.5">
                        <div className="text-[11px] font-bold text-slate-800 dark:text-gray-100 truncate" title={rk.name}>
                          {rk.name || `Establecimiento ${idx + 1}`}
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {rk.distance || '—'} · {rk.riskLevel || 'Bajo'}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <label className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-[10px] font-bold text-slate-700 dark:text-gray-200 cursor-pointer touch-manipulation">
                            <Upload className="w-3 h-3" />
                            <span>{rk.photoUri ? 'Cambiar' : 'Subir'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const dataUrl = await onCompressFile(file);
                                patch({
                                  surroundingRisks: data.surroundingRisks.map((x, i) =>
                                    i === idx ? { ...x, photoUri: dataUrl } : x
                                  )
                                });
                                e.target.value = '';
                              }}
                              className="hidden"
                            />
                          </label>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const clipItems = await navigator.clipboard.read();
                                for (const ci of clipItems) {
                                  const imgType = ci.types.find((t) => t.startsWith('image/'));
                                  if (imgType) {
                                    const blob = await ci.getType(imgType);
                                    const file = new File([blob], `riesgo-${idx}-${Date.now()}.png`, { type: imgType });
                                    const dataUrl = await onCompressFile(file);
                                    patch({
                                      surroundingRisks: data.surroundingRisks.map((x, i) =>
                                        i === idx ? { ...x, photoUri: dataUrl } : x
                                      )
                                    });
                                    return;
                                  }
                                }
                                Swal.fire({
                                  icon: 'info',
                                  title: 'Sin imagen en portapapeles',
                                  text: 'Copia una imagen primero y vuelve a presionar Pegar.',
                                  timer: 2200,
                                  showConfirmButton: false
                                });
                              } catch {
                                Swal.fire({
                                  icon: 'info',
                                  title: 'Usa Ctrl+V / Cmd+V',
                                  text: 'Haz clic en la tarjeta de este establecimiento y presiona Ctrl+V (o Cmd+V) para pegar la imagen.',
                                  timer: 2600,
                                  showConfirmButton: false
                                });
                              }
                            }}
                            className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded bg-[#004650] hover:bg-[#00353d] text-[10px] font-bold text-white touch-manipulation"
                            title="Pegar imagen desde el portapapeles"
                          >
                            <span>Pegar</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] text-slate-500">
                  Tip: también puedes hacer clic en la tarjeta de un lugar y pegar una foto con <strong>Ctrl+V / Cmd+V</strong>.
                </p>
              </div>
            )}

            <BankExternalHazardsEditor
              data={data}
              onChange={patch}
              mapsApiKey={mapsApiKey}
            />

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-[11px] font-bold">Sede alterna {profile.name} cercana</label>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!mapsApiKey) {
                          Swal.fire('Sin clave de Maps', 'Configura la clave de Google Maps para actualizar la sede alterna.', 'info');
                          return;
                        }
                        try {
                          const found = await findNearestAlternateBankBranch(
                            data.lat,
                            data.lng,
                            mapsApiKey,
                            BANK_PROFILES[data.bankId]?.name || 'Banamex'
                          );
                          if (found && !isAtmOnlyOrInvalidAlternateBranch(found.name, data.sucursal, data.bankId)) {
                            patch({
                              alternateBranchName: found.name,
                              alternateBranchDistance: found.distanceKm,
                              alternateBranchAddress: found.address || '',
                              alternateBranchPhone: found.phone || '',
                              alternateBranchLat: found.lat,
                              alternateBranchLng: found.lng,
                              alternateBranchPlaceId: found.placeId || '',
                              alternateBranchIsManual: false,
                              alternateBranchAuthorized: false
                            });
                          } else {
                            Swal.fire(
                              'Sin sucursal encontrada',
                              `No se encontró una sucursal ${profile.name} presencial cercana distinta a un cajero automático.`,
                              'info'
                            );
                          }
                        } catch (err: any) {
                          Swal.fire('Error', err?.message || 'No se pudo actualizar la sede alterna.', 'error');
                        }
                      }}
                      className="text-[10px] font-bold text-[#004650] dark:text-teal-300 hover:underline"
                    >
                      Actualizar sede alterna
                    </button>
                  </div>
                  <input
                    type="text"
                    value={data.alternateBranchName}
                    onChange={(e) => patch({ alternateBranchName: e.target.value, alternateBranchIsManual: true })}
                    placeholder={`Ej. ${profile.name.toUpperCase()} SUC. CENTRO ${(data.municipio || 'MÉRIDA').toUpperCase()} (sujeta a validación)`}
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Distancia / autorización</label>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={data.alternateBranchDistance}
                      onChange={(e) => patch({ alternateBranchDistance: e.target.value, alternateBranchIsManual: true })}
                      placeholder="Ej. 1.4 km"
                      className="w-28 px-2.5 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                    />
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold">
                      <input
                        type="checkbox"
                        checked={data.alternateBranchAuthorized}
                        onChange={(e) => patch({ alternateBranchAuthorized: e.target.checked })}
                      />
                      Autorizada institucionalmente
                    </label>
                  </div>
                </div>
              </div>

              {/* Colindancias inmediatas (Norte, Sur, Este, Oeste) */}
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-gray-800/40 border border-slate-200 dark:border-gray-700 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#004650] dark:text-teal-300">
                    Colindancias inmediatas del inmueble
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={loadingPool || !mapsApiKey || !data.lat || !data.lng}
                      onClick={async () => {
                        const pool = await ensureNearbyPool();
                        Swal.fire({
                          toast: true,
                          position: 'top-end',
                          icon: 'success',
                          title: `${pool.length} lugares cercanos disponibles para elegir`,
                          showConfirmButton: false,
                          timer: 2000
                        });
                      }}
                      className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/40 border border-blue-200 dark:border-blue-700 text-[#0f294a] dark:text-blue-200 hover:bg-blue-100 disabled:opacity-50"
                    >
                      {loadingPool
                        ? 'Cargando...'
                        : `Cargar lugares cercanos (${Math.max(nearbyPool.length, (data.surroundingRisks || []).length)})`}
                    </button>
                    <button
                      type="button"
                      disabled={busyGeo || !data.lat || !data.lng}
                      onClick={async () => {
                        if (!mapsApiKey) {
                          Swal.fire('Sin clave de Maps', 'Configura la clave de Google Maps para detectar colindancias.', 'info');
                          return;
                        }
                        setBusyGeo(true);
                        try {
                          const detected = await detectImmediateColindancias(
                            data.lat,
                            data.lng,
                            mapsApiKey,
                            data.sucursal,
                            data.surroundingRisks || []
                          );
                          if (detected) {
                            patch({ colindancias: detected });
                            Swal.fire({
                              toast: true,
                              position: 'top-end',
                              icon: 'success',
                              title: 'Colindancias detectadas automáticamente',
                              showConfirmButton: false,
                              timer: 2200
                            });
                          } else {
                            Swal.fire('Sin resultados', 'No se pudieron obtener colindancias para estas coordenadas.', 'info');
                          }
                        } finally {
                          setBusyGeo(false);
                        }
                      }}
                      className="text-[10px] font-bold text-[#004650] dark:text-teal-300 hover:underline disabled:opacity-50"
                    >
                      Autodetectar con coordenadas
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {(['norte', 'sur', 'este', 'oeste'] as const).map((dir) => {
                    const labels = { norte: 'Norte', sur: 'Sur', este: 'Este', oeste: 'Oeste' };
                    const cur = data.colindancias?.[dir] || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' };
                    const updateCol = (field: 'predio' | 'giro' | 'descripcion' | 'riesgo', val: string) =>
                      patch({
                        colindancias: {
                          norte: data.colindancias?.norte || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' },
                          sur: data.colindancias?.sur || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' },
                          este: data.colindancias?.este || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' },
                          oeste: data.colindancias?.oeste || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' },
                          [dir]: { ...cur, [field]: val }
                        }
                      });
                    return (
                      <div key={dir} className="p-2 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 space-y-1.5 text-[11px]">
                        <div className="font-bold text-[#0f294a] dark:text-teal-200">{labels[dir]}</div>
                        {(() => {
                          const pool = nearbyPool.length > 0 ? nearbyPool : data.surroundingRisks || [];
                          if (pool.length === 0) return null;
                          return (
                            <select
                              value=""
                              onChange={(e) => {
                                const pickedName = e.target.value;
                                if (!pickedName) return;
                                const picked = pool.find((item) => item.name === pickedName);
                                if (!picked) return;
                                const typesArr = Array.isArray((picked as any).types) ? (picked as any).types : [];
                                const giro = translatePlaceToSpanishCategory(typesArr, picked.name);
                                const rawRisk =
                                  picked.riskLevel && !/^bajo$/i.test(String(picked.riskLevel).trim())
                                    ? String(picked.riskLevel)
                                    : inferColindanciaRisk(typesArr, picked.name, giro);
                                const riesgo =
                                  /alto/i.test(rawRisk) ? 'Alto' : /medio|moderado|intermedio/i.test(rawRisk) ? 'Medio' : 'Bajo';
                                const distM = typeof picked.distance === 'number' ? Math.round(picked.distance) : undefined;
                                const descripcion = buildColindanciaDescription({
                                  label: labels[dir],
                                  predio: picked.name,
                                  giro,
                                  riesgo,
                                  distM
                                });
                                patch({
                                  colindancias: {
                                    norte: data.colindancias?.norte || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' },
                                    sur: data.colindancias?.sur || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' },
                                    este: data.colindancias?.este || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' },
                                    oeste: data.colindancias?.oeste || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' },
                                    [dir]: {
                                      ...cur,
                                      predio: picked.name,
                                      giro,
                                      riesgo,
                                      descripcion
                                    }
                                  }
                                });
                              }}
                              className="w-full px-2 py-1 rounded border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/30 font-semibold text-[#0f294a] dark:text-blue-200"
                            >
                              <option value="">Elegir establecimiento cercano ({pool.length})...</option>
                              {pool.map((item, idx) => (
                                <option key={`${dir}-${(item as any).placeId || item.name}-${idx}`} value={item.name}>
                                  {item.name}
                                  {typeof item.distance === 'number' ? ` (${Math.round(item.distance)} m)` : ''}
                                </option>
                              ))}
                            </select>
                          );
                        })()}
                        <select
                          value={cur.tipo || ''}
                          onChange={(e) => {
                            const nextTipo = e.target.value;
                            const nextDesc = nextTipo ? COLINDANCIA_TYPE_DESCRIPTIONS[nextTipo] || cur.descripcion : cur.descripcion;
                            patch({
                              colindancias: {
                                norte: data.colindancias?.norte || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' },
                                sur: data.colindancias?.sur || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' },
                                este: data.colindancias?.este || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' },
                                oeste: data.colindancias?.oeste || { predio: '', giro: '', descripcion: '', riesgo: 'Bajo' },
                                [dir]: {
                                  ...cur,
                                  tipo: nextTipo,
                                  giro: nextTipo || cur.giro,
                                  descripcion: nextDesc
                                }
                              }
                            });
                          }}
                          className="w-full px-2 py-1 rounded border border-teal-200 dark:border-teal-800 bg-teal-50/40 dark:bg-teal-950/30 font-semibold"
                        >
                          <option value="">Tipo de colindancia...</option>
                          {COLINDANCIA_TYPES.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={cur.predio}
                          onChange={(e) => updateCol('predio', e.target.value)}
                          placeholder="Nombre de vialidad o inmueble"
                          className="w-full px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                        />
                        <div className="grid grid-cols-2 gap-1.5">
                          <input
                            type="text"
                            value={cur.giro}
                            onChange={(e) => updateCol('giro', e.target.value)}
                            placeholder="Giro / actividad"
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                          />
                          <select
                            value={cur.riesgo || 'Bajo'}
                            onChange={(e) => updateCol('riesgo', e.target.value)}
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 font-semibold"
                          >
                            <option value="Bajo">Bajo</option>
                            <option value="Medio">Medio</option>
                            <option value="Alto">Alto</option>
                          </select>
                        </div>
                        <textarea
                          rows={2}
                          value={cur.descripcion || ''}
                          onChange={(e) => updateCol('descripcion', e.target.value)}
                          placeholder="Descripción técnica de la colindancia"
                          className="w-full px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 resize-y text-[10.5px]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
      )}

      {/* 4. Accesibilidad y fotografías exteriores */}
      {(!isControlled || activeSec === 4) && (
      <div className="border border-slate-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
        <SecHeader num={4} title="Accesibilidad y fotografías exteriores" icon={Camera} />
        {activeSec === 4 && (
          <div className="p-4 space-y-4 border-t border-slate-200 dark:border-gray-700">
            <BankAccessibilityEditor
              data={data}
              onChange={patch}
              mapsApiKey={mapsApiKey}
              onCompressFile={onCompressFile}
            />
            <BankImagePasteGrid
              title="Evidencia general del establecimiento (Pág. 10)"
              subtitle="Fotografía general del inmueble y áreas representativas. Selecciona el área para autocompletar su descripción."
              images={data.generalEvidenceImages}
              onChange={(imgs) => patch({ generalEvidenceImages: imgs })}
              onCompressFile={onCompressFile}
              showAreaFields
              areaPresets={[
                {
                  label: 'Entrada principal',
                  description:
                    'Acceso peatonal principal de la sucursal, con puerta de cristal, señalización preventiva y control de ingreso para clientes y personal.'
                },
                {
                  label: 'Sala de espera',
                  description:
                    'Área destinada a la permanencia temporal de clientes previo a su atención en ventanilla o con ejecutivos, equipada con sillería y señalización de seguridad.'
                },
                {
                  label: 'Ejecutivos',
                  description:
                    'Módulos de atención personalizada donde los ejecutivos atienden trámites bancarios, aperturas de cuenta, créditos y asesoría financiera.'
                },
                {
                  label: 'Cajas',
                  description:
                    'Área operativa de ventanillas donde se realizan depósitos, retiros, pagos y operaciones en efectivo bajo medidas de seguridad bancaria.'
                }
              ]}
            />
          </div>
        )}
      </div>
      )}

      {/* 5. Personal y brigadas */}
      {(!isControlled || activeSec === 5) && (
      <div className="border border-slate-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
        <SecHeader num={5} title="Personal y brigadas" icon={Users} badge={`${data.personnel.length} personas`} />
        {activeSec === 5 && (
          <div className="p-4 space-y-3 border-t border-slate-200 dark:border-gray-700">
            {/* Mes programado de capacitación (sincroniza Pág. 34 y Cronograma de Capacitación Pág. 86) */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700">
              <div>
                <div className="text-[11px] font-bold text-slate-800 dark:text-gray-100">
                  Mes programado de capacitación
                </div>
                <div className="text-[10px] text-slate-500 dark:text-gray-400">
                  Actualiza automáticamente el Cronograma de Capacitación (Pág. 86) y el Cronograma General (Pág. 34).
                </div>
              </div>
              <select
                value={typeof data.capacitacionMonth === 'number' ? data.capacitacionMonth : 4}
                onChange={(e) => patch({ capacitacionMonth: Number(e.target.value) })}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs font-bold"
              >
                {['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'].map((mName, idx) => (
                  <option key={mName} value={idx}>{mName}</option>
                ))}
              </select>
            </div>
            {/* Programación manual de simulacros (fuente única para Cronograma de actividades y Calendario de simulacros) */}
            {(() => {
              const mShort = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
              const mFull = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
              const sched = getEffectiveSimulacroSchedule(data);
              const updateSched = (next: Partial<typeof sched>) => {
                patch({
                  simulacroSchedule: {
                    brigadasMonths: next.brigadasMonths ?? sched.brigadasMonths,
                    gabineteMonths: next.gabineteMonths ?? sched.gabineteMonths,
                    generalMonths: next.generalMonths ?? sched.generalMonths,
                    entries: next.entries ?? sched.entries
                  }
                });
              };
              const toggleMonth = (key: 'brigadasMonths' | 'gabineteMonths' | 'generalMonths', idx: number) => {
                const cur = sched[key];
                const has = cur.includes(idx);
                const updated = has ? cur.filter((x) => x !== idx) : [...cur, idx].sort((a, b) => a - b);
                updateSched({ [key]: updated });
              };
              const fireStatus = computeBankFireRiskEvaluation(data).status;
              const minFireDrills = fireStatus === 'Alto' ? 2 : 1;
              const isQRooMun = (data.estado || '').toLowerCase().includes('quintana') || ['cancun', 'playa_del_carmen', 'tulum'].includes(data.municipalityId || '');
              const totalGeneralCount = sched.generalMonths.length;
              const showPeriodWarning = isQRooMun ? totalGeneralCount < 2 : totalGeneralCount < minFireDrills;
              return (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-extrabold text-slate-800 dark:text-gray-100 uppercase tracking-wide">
                        Programación de simulacros
                      </div>
                      <div className="text-[10px] text-slate-500 dark:text-gray-400">
                        Fuente única para Cronograma de actividades y Calendario de simulacros. Independiente de las cédulas y evidencias anexadas.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const newEntry: SimulacroScheduleEntry = {
                          id: `sim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                          month: 2,
                          type: 'interno',
                          modality: 'general',
                          label: ''
                        };
                        updateSched({ entries: [...sched.entries, newEntry] });
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#004650] text-white text-[10px] font-bold flex items-center gap-1 hover:opacity-90"
                    >
                      <Plus className="w-3 h-3" /> Agregar fecha
                    </button>
                  </div>

                  {([
                    { key: 'brigadasMonths' as const, label: 'Actualización de brigadas' },
                    { key: 'gabineteMonths' as const, label: 'Simulacro de gabinete' },
                    { key: 'generalMonths' as const, label: 'Simulacro general' }
                  ]).map((row) => (
                    <div key={row.key} className="space-y-1">
                      <div className="text-[10px] font-bold text-slate-700 dark:text-gray-200">{row.label}</div>
                      <div className="grid grid-cols-6 sm:grid-cols-12 gap-1">
                        {mShort.map((mn, idx) => {
                          const active = sched[row.key].includes(idx);
                          return (
                            <button
                              key={mn}
                              type="button"
                              onClick={() => toggleMonth(row.key, idx)}
                              className={`py-1 rounded text-[10px] font-bold border transition ${
                                active
                                  ? 'bg-[#004650] text-white border-[#004650]'
                                  : 'bg-white dark:bg-gray-900 text-slate-500 border-slate-200 dark:border-gray-700 hover:bg-slate-100'
                              }`}
                            >
                              {mn}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}

                  {sched.entries.length > 0 && (
                    <div className="space-y-1.5 pt-1 border-t border-slate-200 dark:border-gray-700">
                      <div className="text-[10px] font-bold text-slate-600 dark:text-gray-300">
                        Simulacros detallados (opcional: fecha exacta, tipo y modalidad)
                      </div>
                      {sched.entries.map((entry) => (
                        <div key={entry.id} className="flex flex-wrap items-center gap-1.5 p-2 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700">
                          <select
                            value={entry.month}
                            onChange={(e) => {
                              const mIdx = Number(e.target.value);
                              updateSched({
                                entries: sched.entries.map((it) => (it.id === entry.id ? { ...it, month: mIdx } : it))
                              });
                            }}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-gray-700 text-[10px] font-semibold bg-white dark:bg-gray-800"
                          >
                            {mFull.map((mf, i) => (
                              <option key={mf} value={i}>{mf}</option>
                            ))}
                          </select>
                          <input
                            type="date"
                            value={entry.date || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              const derivedMonth = val ? Number(val.split('-')[1]) - 1 : entry.month;
                              updateSched({
                                entries: sched.entries.map((it) =>
                                  it.id === entry.id
                                    ? { ...it, date: val, month: Number.isInteger(derivedMonth) && derivedMonth >= 0 && derivedMonth <= 11 ? derivedMonth : it.month }
                                    : it
                                )
                              });
                            }}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-gray-700 text-[10px] bg-white dark:bg-gray-800"
                          />
                          <select
                            value={entry.type}
                            onChange={(e) => {
                              const val = e.target.value as 'interno' | 'autoridad';
                              updateSched({
                                entries: sched.entries.map((it) => (it.id === entry.id ? { ...it, type: val } : it))
                              });
                            }}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-gray-700 text-[10px] bg-white dark:bg-gray-800"
                          >
                            <option value="interno">Interno</option>
                            <option value="autoridad">Convocado por autoridad</option>
                          </select>
                          <select
                            value={entry.modality}
                            onChange={(e) => {
                              const val = e.target.value as 'gabinete' | 'general';
                              updateSched({
                                entries: sched.entries.map((it) => (it.id === entry.id ? { ...it, modality: val } : it))
                              });
                            }}
                            className="px-2 py-1 rounded border border-slate-200 dark:border-gray-700 text-[10px] bg-white dark:bg-gray-800"
                          >
                            <option value="general">General</option>
                            <option value="gabinete">Gabinete</option>
                          </select>
                          <input
                            type="text"
                            placeholder="Hipótesis / nota (opcional)"
                            value={entry.label || ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateSched({
                                entries: sched.entries.map((it) => (it.id === entry.id ? { ...it, label: val } : it))
                              });
                            }}
                            className="flex-1 min-w-[120px] px-2 py-1 rounded border border-slate-200 dark:border-gray-700 text-[10px] bg-white dark:bg-gray-800"
                          />
                          <button
                            type="button"
                            onClick={() => updateSched({ entries: sched.entries.filter((it) => it.id !== entry.id) })}
                            className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                            title="Eliminar simulacro"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {showPeriodWarning && (
                    <div className="flex items-start gap-1.5 p-2 rounded-lg bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 text-[10px] text-amber-800 dark:text-amber-200">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>
                        Aviso informativo: tienes {totalGeneralCount} simulacro(s) general(es) programado(s).
                        {isQRooMun
                          ? ' La normativa aplicable (Art. 73 Ley PC Quintana Roo y Art. 64 Reglamento Benito Juárez cuando corresponda) recomienda al menos 2 simulacros al año.'
                          : ` Con clasificación de riesgo de incendio ${fireStatus || 'no definida'} (NOM-002-STPS-2010, numeral 5.7), se recomienda al menos ${minFireDrills} simulacro(s) de incendio al año.`}
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}
            {/* Jefe de Inmueble / Titular UIPC y Suplente */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-800">
              <div>
                <label className="block text-[11px] font-extrabold text-[#004650] dark:text-teal-200 mb-1">
                  Jefe de Inmueble / Titular UIPC
                </label>
                <input
                  type="text"
                  value={data.titularNombre ?? (data.personnel.find((p) => p.brigadeRole === 'titular')?.name || '')}
                  onChange={(e) => patch({ titularNombre: e.target.value })}
                  placeholder="Nombre completo del Titular / Gerente"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
                />
                <input
                  type="text"
                  value={data.titularPuesto ?? 'GERENTE DE SUCURSAL'}
                  onChange={(e) => patch({ titularPuesto: e.target.value })}
                  placeholder="Puesto (ej. GERENTE DE SUCURSAL)"
                  className="w-full mt-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px]"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold text-[#004650] dark:text-teal-200 mb-1">
                  Suplente del Jefe de Inmueble
                </label>
                <input
                  type="text"
                  value={data.suplenteNombre ?? (data.personnel.find((p) => p.brigadeRole === 'suplente')?.name || '')}
                  onChange={(e) => patch({ suplenteNombre: e.target.value })}
                  placeholder="Nombre completo del Suplente"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
                />
                <input
                  type="text"
                  value={data.suplentePuesto ?? 'SUBGERENTE / EJECUTIVO'}
                  onChange={(e) => patch({ suplentePuesto: e.target.value })}
                  placeholder="Puesto (ej. SUBGERENTE)"
                  className="w-full mt-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px]"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3 text-xs">
                <label className="flex items-center gap-1.5 font-bold">
                  <input
                    type="radio"
                    checked={data.brigadeMode === 'multifuncional'}
                    onChange={() => patch({ brigadeMode: 'multifuncional' })}
                  />
                  Brigada multifuncional
                </label>
                <label className="flex items-center gap-1.5 font-bold">
                  <input
                    type="radio"
                    checked={data.brigadeMode === 'independientes'}
                    onChange={() => patch({ brigadeMode: 'independientes' })}
                  />
                  Brigadas independientes
                </label>
              </div>
              <button
                type="button"
                onClick={() =>
                  patch({
                    personnel: [
                      ...data.personnel,
                      {
                        id: `pers-${Date.now()}`,
                        name: '',
                        puesto: 'EJECUTIVO',
                        brigadeRole: data.brigadeMode === 'multifuncional' ? 'multifuncional' : 'evacuacion',
                        officePhone: data.telefonoInstitucional,
                        authorizedPhone: data.telefonoInstitucional
                      }
                    ]
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#0f294a] text-white text-xs font-bold"
              >
                <Plus className="w-3.5 h-3.5" /> Agregar integrante
              </button>
            </div>

            <div className="space-y-2">
              {data.personnel.map((person) => (
                <div key={person.id} className="p-2 rounded-lg border border-slate-200 dark:border-gray-700 text-xs space-y-1.5">
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={person.name}
                      onChange={(e) =>
                        patch({
                          personnel: data.personnel.map((p) =>
                            p.id === person.id ? { ...p, name: e.target.value } : p
                          )
                        })
                      }
                      placeholder="Nombre completo"
                      className="sm:col-span-4 px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                    />
                    <input
                      type="text"
                      value={person.puesto}
                      onChange={(e) =>
                        patch({
                          personnel: data.personnel.map((p) =>
                            p.id === person.id ? { ...p, puesto: e.target.value } : p
                          )
                        })
                      }
                      placeholder="Puesto"
                      className="sm:col-span-3 px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                    />
                    <select
                      value={person.brigadeRole}
                      onChange={(e) =>
                        patch({
                          personnel: data.personnel.map((p) =>
                            p.id === person.id ? { ...p, brigadeRole: e.target.value as any } : p
                          )
                        })
                      }
                      className="sm:col-span-2 px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                    >
                      <option value="titular">Titular / Jefe</option>
                      <option value="suplente">Suplencia</option>
                      <option value="multifuncional">Multifuncional</option>
                      <option value="evacuacion">Evacuación</option>
                      <option value="primeros_auxilios">Primeros auxilios</option>
                      <option value="incendios">Combate incendios</option>
                    </select>
                    <input
                      type="text"
                      value={person.authorizedPhone}
                      onChange={(e) =>
                        patch({
                          personnel: data.personnel.map((p) =>
                            p.id === person.id ? { ...p, authorizedPhone: e.target.value } : p
                          )
                        })
                      }
                      placeholder="Tel. autorizado"
                      className="sm:col-span-2 px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                    />
                    <button
                      type="button"
                      onClick={() => patch({ personnel: data.personnel.filter((p) => p.id !== person.id) })}
                      className="sm:col-span-1 text-red-600 p-1 justify-self-center"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-0.5">
                    <span className="text-[10px] font-bold text-[#004650] dark:text-teal-300 uppercase tracking-wide">
                      Encargado / Especialidad asignada:
                    </span>
                    <select
                      value={person.specialtyBrigade || 'ninguna'}
                      onChange={(e) =>
                        patch({
                          personnel: data.personnel.map((p) =>
                            p.id === person.id
                              ? { ...p, specialtyBrigade: e.target.value as any }
                              : p
                          )
                        })
                      }
                      className="px-2 py-1 rounded border border-teal-200 dark:border-teal-800 bg-teal-50/50 dark:bg-teal-950/30 text-[11px] font-semibold text-slate-800 dark:text-gray-100"
                    >
                      <option value="ninguna">Sin especialidad específica (Multibrigada general)</option>
                      <option value="evacuacion">Encargado de Evacuación de Inmuebles</option>
                      <option value="busqueda_rescate">Encargado de Búsqueda y Rescate</option>
                      <option value="primeros_auxilios">Encargado de Primeros Auxilios</option>
                      <option value="incendios">Encargado de Prevención y Combate de Incendios</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      )}

      {/* 6. Editor de planos y croquis */}
      {(!isControlled || activeSec === 6) && (
      <div className="border border-slate-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
        <SecHeader num={6} title="Editor de planos y croquis por capas" icon={Layers} />
        {activeSec === 6 && (
          <div className="p-4 border-t border-slate-200 dark:border-gray-700">
            <BankPlanEditor data={data} onChange={patch} onCompressFile={onCompressFile} />
          </div>
        )}
      </div>
      )}

      {/* 7. Inventarios y botiquines */}
      {(!isControlled || activeSec === 7) && (
      <div className="border border-slate-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
        <SecHeader num={7} title="Inventarios, extintores, detectores y botiquines" icon={HeartPulse} />
        {activeSec === 7 && (
          <div className="p-4 space-y-5 border-t border-slate-200 dark:border-gray-700">
            <PIPCBotiquinesPanel
              data={data.botiquines}
              onChange={(nextBot) => patch(syncPlanFromInventoryEdits({ botiquines: nextBot }, data))}
              onSyncFromInventory={() => {
                const synced = syncInventoriesFromPlanElements(data.planElements || [], data);
                const count = synced.botiquines?.items?.length || 0;
                if (count > 0) {
                  patch(synced);
                  Swal.fire({
                    icon: 'success',
                    title: 'Botiquines sincronizados',
                    text: `Se sincronizaron ${count} botiquín(es) con su contenido fijo prellenado.`,
                    timer: 2200,
                    showConfirmButton: false
                  });
                } else {
                  const fallbackItem = createEmptyBotiquinRecord('fijo', 'Área operativa / Atención al cliente', true);
                  patch({
                    botiquines: {
                      ...data.botiquines,
                      noBotiquinesConfirmed: false,
                      items: [fallbackItem]
                    }
                  });
                  Swal.fire({
                    icon: 'success',
                    title: 'Botiquín fijo prellenado',
                    text: 'No había un ícono de botiquín en el croquis, por lo que se creó 1 Botiquín Fijo con sus insumos estándar prellenados.',
                    timer: 2600,
                    showConfirmButton: false
                  });
                }
              }}
              onCompressImageFile={onCompressFile}
            />

            <BankImagePasteGrid
              title="Instructivos de emergencia (Pág. 65)"
              subtitle="Pega fotografías legibles de los instructivos de emergencia colocados."
              images={data.instructivosImages}
              onChange={(imgs) => patch({ instructivosImages: imgs })}
              onCompressFile={onCompressFile}
            />

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-gray-800/50 border border-slate-200 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold">Extintores (Pág. 72–73)</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const synced = syncInventoriesFromPlanElements(data.planElements || [], data);
                      const count = synced.extinguishers?.length || 0;
                      if (count > 0) {
                        patch(synced);
                        Swal.fire({
                          icon: 'success',
                          title: 'Extintores sincronizados',
                          text: `Se sincronizaron ${count} extintor(es) desde el croquis.`,
                          timer: 1800,
                          showConfirmButton: false
                        });
                      } else {
                        Swal.fire('Sin extintores en croquis', 'Primero coloca los extintores en el editor de planos.', 'info');
                      }
                    }}
                    className="px-2.5 py-1 rounded border border-[#0f294a]/30 bg-white dark:bg-gray-900 text-[#0f294a] dark:text-sky-300 text-xs font-bold inline-flex items-center gap-1 hover:bg-slate-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" /> Sincronizar del croquis
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      patch(
                        syncPlanFromInventoryEdits(
                          {
                            extinguishers: [
                              ...data.extinguishers,
                              {
                                id: `ext-${Date.now()}`,
                                code: `EXT-${data.extinguishers.length + 1}`,
                                area: '',
                                provider: '',
                                agentType: 'PQS ABC',
                                capacityKg: '4.5',
                                rechargeDate: '',
                                hydrostaticDate: '',
                                status: 'Vigente / Bueno'
                              }
                            ]
                          },
                          data
                        )
                      )
                    }
                    className="px-2.5 py-1 rounded bg-[#0f294a] text-white text-xs font-bold inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Agregar extintor
                  </button>
                </div>
              </div>
              <datalist id="bank-areas-datalist">
                {(BANK_PROFILES[data.bankId]?.zoneLabels || []).map((z) => (
                  <option key={z} value={z} />
                ))}
              </datalist>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-gray-300 mb-1">
                    Proveedor de mantenimiento / recarga de extintores
                  </label>
                  <input
                    value={data.extinguisherProvider || ''}
                    onChange={(e) => patch({ extinguisherProvider: e.target.value })}
                    placeholder="Ej. Extintores del Sureste S.A. de C.V."
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                  />
                </div>
                {data.extinguishers.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-gray-300 mb-1">
                      Aplicar misma fecha de recarga a todos
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        id="bank-ext-batch-date"
                        type="date"
                        defaultValue={
                          data.extinguishers.find((x) => /^\d{4}-\d{2}-\d{2}$/.test(x.rechargeDate || ''))?.rechargeDate || ''
                        }
                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const input = document.getElementById('bank-ext-batch-date') as HTMLInputElement | null;
                          const val = (input?.value || '').trim();
                          const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val);
                          if (!m) {
                            Swal.fire({
                              icon: 'info',
                              title: 'Selecciona una fecha',
                              text: 'Elige primero la fecha de última recarga para aplicarla a todos los extintores.',
                              timer: 2200,
                              showConfirmButton: false
                            });
                            return;
                          }
                          const next = `${Number(m[1]) + 1}-${m[2]}-${m[3]}`;
                          patch({
                            extinguishers: data.extinguishers.map((x) => ({
                              ...x,
                              rechargeDate: val,
                              hydrostaticDate: next
                            }))
                          });
                          Swal.fire({
                            icon: 'success',
                            title: 'Fecha aplicada',
                            text: `Se actualizó la recarga de ${data.extinguishers.length} extintor(es) (próx. recarga: ${next.split('-').reverse().join('/')}).`,
                            timer: 1800,
                            showConfirmButton: false
                          });
                        }}
                        className="shrink-0 px-2.5 py-1.5 rounded bg-[#004650] hover:bg-[#00353d] text-white text-[11px] font-bold touch-manipulation"
                      >
                        Aplicar a todos
                      </button>
                    </div>
                  </div>
                )}
              </div>
              {data.extinguishers.map((ext) => {
                const nextYear = (() => {
                  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec((ext.rechargeDate || '').trim());
                  return m ? `${Number(m[1]) + 1}-${m[2]}-${m[3]}` : '';
                })();
                return (
                <div key={ext.id} className="grid grid-cols-2 sm:grid-cols-7 gap-2 text-xs items-center">
                  <input value={ext.code} onChange={(e) => patch({ extinguishers: data.extinguishers.map((x) => x.id === ext.id ? { ...x, code: e.target.value } : x) })} placeholder="ID" className="px-2 py-1 rounded border border-slate-200" />
                  <input list="bank-areas-datalist" value={ext.area} onChange={(e) => patch(syncPlanFromInventoryEdits({ extinguishers: data.extinguishers.map((x) => x.id === ext.id ? { ...x, area: e.target.value } : x) }, data))} placeholder="Área / Zona" className="px-2 py-1 rounded border border-slate-200" />
                  <input value={ext.agentType} onChange={(e) => patch({ extinguishers: data.extinguishers.map((x) => x.id === ext.id ? { ...x, agentType: e.target.value } : x) })} placeholder="Tipo (PQS/CO2)" className="px-2 py-1 rounded border border-slate-200" />
                  <input value={ext.capacityKg} onChange={(e) => patch({ extinguishers: data.extinguishers.map((x) => x.id === ext.id ? { ...x, capacityKg: e.target.value } : x) })} placeholder="kg" className="px-2 py-1 rounded border border-slate-200" />
                  <input
                    type="date"
                    title="Última recarga"
                    value={/^\d{4}-\d{2}-\d{2}$/.test(ext.rechargeDate || '') ? ext.rechargeDate : ''}
                    onChange={(e) => {
                      const val = e.target.value;
                      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(val);
                      const next = m ? `${Number(m[1]) + 1}-${m[2]}-${m[3]}` : '';
                      patch({
                        extinguishers: data.extinguishers.map((x) =>
                          x.id === ext.id ? { ...x, rechargeDate: val, hydrostaticDate: next } : x
                        )
                      });
                    }}
                    className="px-2 py-1 rounded border border-slate-200"
                  />
                  <div className="px-2 py-1 rounded bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 text-[11px] text-slate-600 dark:text-gray-300 truncate" title="Próxima recarga (automática +1 año)">
                    {nextYear ? `Próx: ${nextYear.split('-').reverse().join('/')}` : (ext.hydrostaticDate || 'Próx: +1 año')}
                  </div>
                  <button type="button" onClick={() => patch(syncPlanFromInventoryEdits({ extinguishers: data.extinguishers.filter((x) => x.id !== ext.id) }, data))} className="text-red-600 text-xs font-bold">Eliminar</button>
                </div>
                );
              })}
              <div className="pt-2">
                <BankImagePasteGrid
                  title="Fotografías de extintores (Pág. 72–73)"
                  subtitle="Pega (Ctrl+V) o sube las fotografías de los extintores. Se acomodan automáticamente en tabla de 2 columnas en el PDF."
                  images={data.extinguisherPhotos || []}
                  onChange={(extinguisherPhotos) => patch({ extinguisherPhotos })}
                  onCompressFile={onCompressFile}
                />
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-gray-800/50 border border-slate-200 dark:border-gray-700 space-y-3">
              <div className="text-xs font-bold text-[#0f294a] dark:text-blue-200">
                Punto de reunión (Pág. 78)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold mb-1">Ubicación</label>
                  <input
                    value={data.meetingPointLocation}
                    onChange={(e) => patch({ meetingPointLocation: e.target.value })}
                    placeholder="Ej. Explanada o estacionamiento exterior"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold mb-1">Dimensiones / Medidas</label>
                  <input
                    value={data.meetingPointDimensions}
                    onChange={(e) => patch({ meetingPointDimensions: e.target.value })}
                    placeholder="Ej. 6.00 m x 4.00 m (24 m²)"
                    className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Características y función del punto de reunión</label>
                <textarea
                  rows={3}
                  value={data.meetingPointCharacteristics}
                  onChange={(e) => patch({ meetingPointCharacteristics: e.target.value })}
                  placeholder="Zona segura exterior, previamente definida y señalizada, donde el personal, clientes y visitantes se concentran y resguardan tras una evacuación para realizar el conteo y verificar la integridad de todos los ocupantes, alejada de cables eléctricos, estructuras inestables, caída de objetos y tránsito vehicular."
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs resize-y"
                />
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <span className="font-bold text-slate-700 dark:text-gray-200">
                  ¿Cuenta con señalización física?
                </span>
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="radio"
                    checked={resolveMeetingPointHasSignage(data) === true}
                    onChange={() => patch({ meetingPointHasSignage: true })}
                  />
                  Sí
                </label>
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="radio"
                    checked={resolveMeetingPointHasSignage(data) === false}
                    onChange={() => patch({ meetingPointHasSignage: false })}
                  />
                  No
                </label>
              </div>
              <div className="pt-1">
                <BankImagePasteGrid
                  title="Evidencia fotográfica del punto de reunión (Pág. 78)"
                  subtitle="Pega (Ctrl+V) o sube fotografías del área designada como punto de reunión."
                  images={data.meetingPointPhotos || []}
                  onChange={(meetingPointPhotos) => patch({ meetingPointPhotos })}
                  onCompressFile={onCompressFile}
                />
              </div>
            </div>

            {/* Inventario condicional de lámparas de emergencia */}
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-gray-800/50 border border-slate-200 dark:border-gray-700 space-y-3">
              <label className="flex items-center gap-2 text-xs font-bold text-[#0f294a] dark:text-blue-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(data.hasEmergencyLamps)}
                  onChange={(e) => patch({ hasEmergencyLamps: e.target.checked })}
                  className="rounded border-slate-300 text-[#004650]"
                />
                La sucursal cuenta con lámparas de emergencia
              </label>
              {data.hasEmergencyLamps && (
                <div className="space-y-2.5 pt-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-600 dark:text-gray-300">
                      {(data.emergencyLamps || []).length} lámpara(s) registrada(s)
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const list = data.emergencyLamps || [];
                        patch({
                          emergencyLamps: [
                            ...list,
                            {
                              id: `le-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                              code: `LE-${String(list.length + 1).padStart(2, '0')}`,
                              area: '',
                              lampType: 'Lámpara autónoma de emergencia',
                              physicalState: 'Bueno',
                              functioning: 'Operativa'
                            }
                          ]
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#0f294a] hover:bg-[#1a3d6b] text-white text-[11px] font-bold"
                    >
                      <Plus className="w-3 h-3" /> Agregar lámpara
                    </button>
                  </div>
                  {(data.emergencyLamps || []).map((lamp, idx) => (
                    <div
                      key={lamp.id}
                      onPaste={async (e) => {
                        const items = e.clipboardData?.items;
                        if (!items) return;
                        for (let i = 0; i < items.length; i++) {
                          const it = items[i];
                          if (it.type.startsWith('image/')) {
                            e.preventDefault();
                            const file = it.getAsFile();
                            if (!file) return;
                            const url = await onCompressFile(file);
                            patch({
                              emergencyLamps: (data.emergencyLamps || []).map((l) =>
                                l.id === lamp.id ? { ...l, photoDataUrl: url } : l
                              )
                            });
                            break;
                          }
                        }
                      }}
                      className="p-2.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 space-y-2 text-[11px]"
                    >
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                        <span className="sm:col-span-1 font-extrabold text-[#004650] dark:text-teal-300">
                          {lamp.code || `LE-${String(idx + 1).padStart(2, '0')}`}
                        </span>
                        <input
                          type="text"
                          value={lamp.area}
                          onChange={(e) =>
                            patch({
                              emergencyLamps: (data.emergencyLamps || []).map((l) =>
                                l.id === lamp.id ? { ...l, area: e.target.value } : l
                              )
                            })
                          }
                          placeholder="Ubicación (ej. Tableros eléctricos)"
                          className="sm:col-span-3 px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                        />
                        <select
                          value={lamp.lampType}
                          onChange={(e) =>
                            patch({
                              emergencyLamps: (data.emergencyLamps || []).map((l) =>
                                l.id === lamp.id ? { ...l, lampType: e.target.value } : l
                              )
                            })
                          }
                          className="sm:col-span-3 px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                        >
                          <option value="Lámpara autónoma de emergencia">Lámpara autónoma de emergencia</option>
                          <option value="Lámpara fija recargable">Lámpara fija recargable</option>
                          <option value="Luminaria de emergencia">Luminaria de emergencia</option>
                          <option value="Otro">Otro</option>
                        </select>
                        <select
                          value={lamp.physicalState}
                          onChange={(e) =>
                            patch({
                              emergencyLamps: (data.emergencyLamps || []).map((l) =>
                                l.id === lamp.id ? { ...l, physicalState: e.target.value } : l
                              )
                            })
                          }
                          className="sm:col-span-2 px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                        >
                          <option value="Bueno">Bueno</option>
                          <option value="Regular">Regular</option>
                          <option value="Malo">Malo</option>
                        </select>
                        <select
                          value={lamp.functioning}
                          onChange={(e) =>
                            patch({
                              emergencyLamps: (data.emergencyLamps || []).map((l) =>
                                l.id === lamp.id ? { ...l, functioning: e.target.value } : l
                              )
                            })
                          }
                          className="sm:col-span-2 px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800"
                        >
                          <option value="Operativa">Operativa</option>
                          <option value="Fuera de servicio">Fuera de servicio</option>
                          <option value="Pendiente de comprobación">Pendiente</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            patch({
                              emergencyLamps: (data.emergencyLamps || [])
                                .filter((l) => l.id !== lamp.id)
                                .map((l, i) => ({ ...l, code: `LE-${String(i + 1).padStart(2, '0')}` }))
                            })
                          }
                          className="sm:col-span-1 text-red-600 p-1 justify-self-center"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-100 dark:bg-gray-800 hover:bg-slate-200 cursor-pointer font-semibold">
                          <Upload className="w-3 h-3" />
                          {lamp.photoDataUrl ? 'Cambiar foto' : 'Subir foto'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (!file) return;
                              const url = await onCompressFile(file);
                              patch({
                                emergencyLamps: (data.emergencyLamps || []).map((l) =>
                                  l.id === lamp.id ? { ...l, photoDataUrl: url } : l
                                )
                              });
                            }}
                          />
                        </label>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              if (!navigator.clipboard?.read) {
                                alert('Tu navegador no permite leer el portapapeles con botón. Da clic en el recuadro "Ctrl+V" y pega la imagen directamente.');
                                return;
                              }
                              const clipItems = await navigator.clipboard.read();
                              for (const item of clipItems) {
                                const imgType = item.types.find((t) => t.startsWith('image/'));
                                if (imgType) {
                                  const blob = await item.getType(imgType);
                                  const file = new File([blob], `lampara-${lamp.code || idx + 1}.png`, { type: imgType });
                                  const url = await onCompressFile(file);
                                  patch({
                                    emergencyLamps: (data.emergencyLamps || []).map((l) =>
                                      l.id === lamp.id ? { ...l, photoDataUrl: url } : l
                                    )
                                  });
                                  return;
                                }
                              }
                              alert('No se encontró ninguna imagen en el portapapeles.');
                            } catch {
                              alert('No se pudo acceder al portapapeles. Puedes dar clic en la tarjeta y presionar Ctrl+V.');
                            }
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-teal-50 dark:bg-teal-900/30 hover:bg-teal-100 text-[#004650] dark:text-teal-200 border border-teal-200 dark:border-teal-700 font-semibold"
                          title="Pegar imagen desde el portapapeles"
                        >
                          Pegar imagen
                        </button>
                        <div
                          tabIndex={0}
                          className="px-2 py-1 rounded border border-dashed border-slate-300 dark:border-gray-600 text-[10px] text-slate-500 dark:text-gray-400 focus:outline-none focus:border-[#004650] focus:text-[#004650] cursor-text"
                          title="Haz clic aquí y presiona Ctrl+V (o Cmd+V) para pegar una captura o foto"
                        >
                          o clic y Ctrl+V
                        </div>
                        {lamp.photoDataUrl && (
                          <div className="relative inline-flex items-center gap-1">
                            <img
                              src={lamp.photoDataUrl}
                              alt={lamp.code}
                              className="h-9 w-9 object-cover rounded border border-slate-200"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                patch({
                                  emergencyLamps: (data.emergencyLamps || []).map((l) =>
                                    l.id === lamp.id ? { ...l, photoDataUrl: undefined } : l
                                  )
                                })
                              }
                              className="px-1.5 py-0.5 rounded bg-red-50 text-red-600 hover:bg-red-100 text-[10px] font-bold"
                              title="Quitar foto"
                            >
                              ×
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-gray-800/50 border border-slate-200 dark:border-gray-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-bold text-[#0f294a] dark:text-blue-200">
                  Equipo de identificación de la UIPC (Pág. 83)
                </div>
                <button
                  type="button"
                  onClick={() =>
                    patch({
                      idEquipmentItems: [
                        ...(data.idEquipmentItems || []),
                        {
                          id: `ideq-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                          item: '',
                          quantity: '1',
                          status: 'Buen estado'
                        }
                      ]
                    })
                  }
                  className="px-2.5 py-1 rounded bg-[#0f294a] hover:bg-[#1a3d6b] text-white text-[11px] font-bold"
                >
                  + Agregar equipo
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1">Ubicación donde se resguarda</label>
                <input
                  value={data.idEquipmentLocation}
                  onChange={(e) => patch({ idEquipmentLocation: e.target.value })}
                  placeholder="Ej. Oficina de gerencia / Casillero de brigadas"
                  className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                />
              </div>

              {(data.idEquipmentItems || []).length > 0 && (
                <div className="space-y-1.5">
                  <div className="hidden sm:grid sm:grid-cols-[1fr_90px_130px_60px] gap-2 text-[10px] font-bold text-slate-500 px-1">
                    <span>Equipo / Artículo</span>
                    <span>Cantidad</span>
                    <span>Estado</span>
                    <span />
                  </div>
                  {(data.idEquipmentItems || []).map((eq) => (
                    <div
                      key={eq.id}
                      className="grid grid-cols-1 sm:grid-cols-[1fr_90px_130px_60px] gap-2 items-center p-2 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700"
                    >
                      <input
                        type="text"
                        value={eq.item}
                        onChange={(e) =>
                          patch({
                            idEquipmentItems: (data.idEquipmentItems || []).map((x) =>
                              x.id === eq.id ? { ...x, item: e.target.value } : x
                            )
                          })
                        }
                        placeholder="Ej. Chalecos reflejantes, silbatos, brazaletes..."
                        className="px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
                      />
                      <input
                        type="text"
                        value={eq.quantity}
                        onChange={(e) =>
                          patch({
                            idEquipmentItems: (data.idEquipmentItems || []).map((x) =>
                              x.id === eq.id ? { ...x, quantity: e.target.value } : x
                            )
                          })
                        }
                        placeholder="Ej. 4"
                        className="px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
                      />
                      <select
                        value={eq.status || 'Buen estado'}
                        onChange={(e) =>
                          patch({
                            idEquipmentItems: (data.idEquipmentItems || []).map((x) =>
                              x.id === eq.id ? { ...x, status: e.target.value } : x
                            )
                          })
                        }
                        className="px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
                      >
                        <option value="Buen estado">Buen estado</option>
                        <option value="Regular">Regular</option>
                        <option value="Requiere reposición">Requiere reposición</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          patch({
                            idEquipmentItems: (data.idEquipmentItems || []).filter((x) => x.id !== eq.id)
                          })
                        }
                        className="text-red-600 hover:text-red-700 text-[11px] font-bold"
                      >
                        Quitar
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-1 space-y-2">
                <label className="inline-flex items-center gap-2 text-[11px] font-bold text-slate-700 dark:text-gray-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={data.includeIdEquipmentPhotos !== false}
                    onChange={(e) => patch({ includeIdEquipmentPhotos: e.target.checked })}
                    className="rounded border-slate-300 text-[#004650] focus:ring-[#004650]"
                  />
                  <span>Incluir fotografías del equipo de identificación en el PDF</span>
                </label>
                {data.includeIdEquipmentPhotos !== false ? (
                  <BankImagePasteGrid
                    title="Fotografías del equipo de identificación (Pág. 83)"
                    subtitle="Pega (Ctrl+V) o sube fotografías de chalecos, silbatos, gafetes, brazaletes u otros distintivos de la UIPC."
                    images={data.idEquipmentPhotos || []}
                    onChange={(idEquipmentPhotos) => patch({ idEquipmentPhotos })}
                    onCompressFile={onCompressFile}
                  />
                ) : (
                  <p className="text-[11px] text-slate-500 dark:text-gray-400 italic px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-gray-800/60 border border-dashed border-slate-300 dark:border-gray-700">
                    Se omitirá la evidencia fotográfica en el PDF; únicamente aparecerá la ubicación de resguardo y el inventario registrado.
                  </p>
                )}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 dark:bg-gray-800/50 border border-slate-200 dark:border-gray-700">
              <div>
                <label className="block text-[11px] font-bold mb-1">Detectores de humo (cantidad)</label>
                <button
                  type="button"
                  onClick={() =>
                    patch(
                      syncPlanFromInventoryEdits(
                        {
                          smokeDetectors: [
                            ...data.smokeDetectors,
                            { id: `det-${Date.now()}`, area: 'SALA DE ESPERA', detectorType: 'Óptico', installOrCheckDate: data.fechaElaboracion, status: 'Operativo' }
                          ]
                        },
                        data
                      )
                    )
                  }
                  className="px-2.5 py-1 rounded bg-[#0f294a] text-white text-xs font-bold"
                >
                  + Detector ({data.smokeDetectors.length})
                </button>
              </div>
            </div>

            {data.smokeDetectors.length > 0 && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-gray-800/50 border border-slate-200 space-y-2">
                <div className="text-xs font-bold">Detectores de humo registrados (Pág. 79 — sincronizados con el croquis)</div>
                {data.smokeDetectors.map((det, idx) => (
                  <div key={det.id} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                    <div className="px-2 py-1 font-bold text-slate-600">DET-{String(idx + 1).padStart(2, '0')}</div>
                    <input
                      list="bank-areas-datalist"
                      value={det.area}
                      onChange={(e) =>
                        patch(
                          syncPlanFromInventoryEdits(
                            {
                              smokeDetectors: data.smokeDetectors.map((d) =>
                                d.id === det.id ? { ...d, area: e.target.value } : d
                              )
                            },
                            data
                          )
                        )
                      }
                      placeholder="Área / Zona"
                      className="px-2 py-1 rounded border border-slate-200"
                    />
                    <input
                      value={det.detectorType}
                      onChange={(e) =>
                        patch({
                          smokeDetectors: data.smokeDetectors.map((d) =>
                            d.id === det.id ? { ...d, detectorType: e.target.value } : d
                          )
                        })
                      }
                      placeholder="Tipo"
                      className="px-2 py-1 rounded border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        patch(
                          syncPlanFromInventoryEdits(
                            { smokeDetectors: data.smokeDetectors.filter((d) => d.id !== det.id) },
                            data
                          )
                        )
                      }
                      className="text-red-600 text-xs font-bold text-left sm:text-center"
                    >
                      Eliminar
                    </button>
                  </div>
                ))}
              </div>
            )}

            <BankImagePasteGrid
              title="Fotografías de detectores de humo (Pág. 79)"
              subtitle="Pega (Ctrl+V) o sube fotografías de los detectores de humo instalados en la sucursal."
              images={data.smokeDetectorPhotos || []}
              onChange={(smokeDetectorPhotos) => patch({ smokeDetectorPhotos })}
              onCompressFile={onCompressFile}
            />
          </div>
        )}
      </div>
      )}

      {/* 8. Matrices de riesgos */}
      {(!isControlled || activeSec === 8) && (
      <div className="border border-slate-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
        <SecHeader num={8} title="Matrices de riesgos y riesgo de incendio" icon={ShieldAlert} />
        {activeSec === 8 && (
          <div className="p-4 space-y-4 border-t border-slate-200 dark:border-gray-700">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <h5 className="text-xs font-bold text-[#0f294a]">Fenómenos naturales (Pág. 45 — precargado Mérida)</h5>
                {data.naturalMatrices.map((row) => (
                  <div key={row.id} className="flex items-center justify-between gap-2 text-xs p-1.5 rounded bg-slate-50 dark:bg-gray-800">
                    <span className="truncate">{row.phenomenon}</span>
                    <select
                      value={row.selectedValue}
                      onChange={(e) =>
                        patch({
                          naturalMatrices: data.naturalMatrices.map((r) =>
                            r.id === row.id ? { ...r, selectedValue: e.target.value, verifiedByInspector: true } : r
                          )
                        })
                      }
                      className="px-2 py-0.5 rounded border border-slate-200 bg-white dark:bg-gray-900 font-bold"
                    >
                      {['Muy bajo', 'Bajo', 'Moderado', 'Alto', 'Muy alto'].map((opt) => (
                        <option key={opt} value={opt}>{opt}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <h5 className="text-xs font-bold text-[#0f294a]">Fenómenos antropogénicos (Pág. 46 — precargado)</h5>
                {data.anthropogenicMatrices.map((row) => (
                  <div key={row.id} className="flex items-center justify-between gap-2 text-xs p-1.5 rounded bg-slate-50 dark:bg-gray-800">
                    <span className="truncate">{row.phenomenon}</span>
                    <select
                      value={row.selectedValue}
                      onChange={(e) =>
                        patch({
                          anthropogenicMatrices: data.anthropogenicMatrices.map((r) =>
                            r.id === row.id ? { ...r, selectedValue: e.target.value, verifiedByInspector: true } : r
                          )
                        })
                      }
                      className="px-2 py-0.5 rounded border border-slate-200 bg-white dark:bg-gray-900 font-bold"
                    >
                      <option value="Sí">Sí</option>
                      <option value="No">No</option>
                    </select>
                  </div>
                ))}
              </div>
            </div>

            <BankExternalMatricesPanel data={data} patch={patch} />

            {(() => {
              const fireEval = computeBankFireRiskEvaluation(data);
              const regWorkers =
                getRegisteredFixedPopulation(data) ||
                Math.max(0, parseInt(data.poblacionFija || '0', 10) || 0);
              const currentBreakdown: FireSolidsBreakdown =
                data.fireSolidsBreakdown ||
                computeBankSolidsEstimate(data.superficieConstruida || '0', regWorkers).breakdown;

              const statusBadgeCls =
                fireEval.status === 'Alto'
                  ? 'bg-rose-50 dark:bg-rose-900/20 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200'
                  : fireEval.status === 'Pendiente'
                  ? 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
                  : 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200';

              const updateFireField = (fieldPatch: Partial<BankPIPCData>) => {
                const nextData = { ...data, ...fieldPatch };
                const nextEval = computeBankFireRiskEvaluation(nextData);
                patch({
                  ...fieldPatch,
                  fireRiskGrade: nextEval.status === 'Alto' ? 'Alto' : 'Ordinario'
                });
              };

              const updateBreakdownItem = (key: keyof FireSolidsBreakdown, val: string) => {
                const num = Math.max(0, parseFloat(val) || 0);
                const nextBr: FireSolidsBreakdown = { ...currentBreakdown, [key]: num };
                const sumKg = Math.round(
                  nextBr.personalMobiliarioKg +
                    nextBr.atencionYSalaEsperaKg +
                    nextBr.archivosYPapeleriaKg +
                    nextBr.cartonEquiposCableadoKg +
                    nextBr.divisionesAcabadosTextilesKg
                );
                updateFireField({
                  fireSolidsBreakdown: nextBr,
                  fireSolidsKg: String(sumKg),
                  fireSolidsIsEstimate: true,
                  fireSolidsMethod: 'desglose_personal'
                });
              };

              const methodLabel =
                fireEval.solidsMethod === 'confirmado'
                  ? 'Inventario verificado manualmente'
                  : fireEval.solidsMethod === 'desglose_personal'
                  ? 'Estimación desglosada (60 kg/trabajador + materiales)'
                  : `Escenario preliminar global (${BANK_SOLIDS_PRELIMINARY_KG_PER_M2} kg/m²)`;

              return (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#0f294a] dark:text-gray-100">
                        Análisis de Riesgo de Incendio (NOM-002-STPS-2010, Apéndice A — Págs. 54–55)
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-gray-400">
                        {data.superficieConstruida || '0'} m² construidos · {regWorkers} trabajador(es) · Densidad:{' '}
                        <strong>{fireEval.densidadCombustibles.toFixed(2)} kg/m²</strong>
                      </div>
                    </div>
                    <div className={`px-3 py-1.5 rounded-lg border font-extrabold text-xs ${statusBadgeCls}`}>
                      {fireEval.status === 'Alto'
                        ? 'RIESGO ALTO'
                        : fireEval.status === 'Pendiente'
                        ? 'PENDIENTE DE EVALUACIÓN'
                        : 'RIESGO ORDINARIO'}{' '}
                      · R = {fireEval.formulaResult.toFixed(4)}
                    </div>
                  </div>

                  {fireEval.preventiveWarning80 && fireEval.status === 'Ordinario' && (
                    <div className="p-2.5 rounded-lg bg-amber-50 dark:bg-amber-900/20 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 text-[11px]">
                      <strong>Advertencia preventiva complementaria:</strong> El resultado alcanzó el 80% del umbral normativo (R = {fireEval.formulaResult.toFixed(4)}). Se mantiene la clasificación normativa de Riesgo Ordinario, recomendándose reforzar el control de almacenamiento y carga combustible.
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold mb-1">Gases inflamables (L)</label>
                      <input
                        type="number"
                        min={0}
                        value={data.fireGasLiters}
                        onChange={(e) => updateFireField({ fireGasLiters: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold mb-1">Líq. inflamables (L)</label>
                      <input
                        type="number"
                        min={0}
                        value={
                          data.fireFlammableLiqLiters && data.fireFlammableLiqLiters !== '0'
                            ? data.fireFlammableLiqLiters
                            : String(fireEval.flamm)
                        }
                        onChange={(e) => updateFireField({ fireFlammableLiqLiters: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold mb-1">Líq. combustibles (L)</label>
                      <input
                        type="number"
                        min={0}
                        value={
                          data.fireCombustibleLiqLiters && data.fireCombustibleLiqLiters !== '0'
                            ? data.fireCombustibleLiqLiters
                            : String(fireEval.comb)
                        }
                        onChange={(e) => updateFireField({ fireCombustibleLiqLiters: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold mb-1">Sólidos comb. (kg)</label>
                      <input
                        type="number"
                        min={0}
                        value={data.fireSolidsKg}
                        onChange={(e) =>
                          updateFireField({
                            fireSolidsKg: e.target.value,
                            fireSolidsIsEstimate: false,
                            fireSolidsMethod: 'confirmado'
                          })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold mb-1">Pirofóricos / expl. (kg)</label>
                      <input
                        type="number"
                        min={0}
                        value={data.firePyrophoricKg}
                        onChange={(e) => updateFireField({ firePyrophoricKg: e.target.value })}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 font-semibold"
                      />
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-[11px] text-slate-700 dark:text-gray-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(data.fireLiquidsConfirmed)}
                      onChange={(e) => patch({ fireLiquidsConfirmed: e.target.checked })}
                      className="rounded border-slate-300 text-[#004650]"
                    />
                    Líquidos inflamables/combustibles confirmados con Hojas de Datos de Seguridad (HDS) y existencias máximas de limpieza y mantenimiento
                  </label>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowSolidsBreakdown((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#004650] dark:text-teal-300 hover:underline"
                    >
                      {showSolidsBreakdown ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      Ver desglose ({methodLabel})
                    </button>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          const recalc = computeBankFireRiskFromM2(
                            data.superficieConstruida || '0',
                            regWorkers,
                            'global_20kg_m2'
                          );
                          updateFireField({
                            fireFlammableLiqLiters: recalc.fireFlammableLiqLiters,
                            fireCombustibleLiqLiters: recalc.fireCombustibleLiqLiters,
                            fireSolidsKg: recalc.fireSolidsKg,
                            fireSolidsIsEstimate: true,
                            fireSolidsMethod: 'global_20kg_m2'
                          });
                        }}
                        className="text-[11px] font-semibold text-slate-600 dark:text-gray-300 hover:text-[#004650] underline"
                      >
                        Usar preliminar {BANK_SOLIDS_PRELIMINARY_KG_PER_M2} kg/m²
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const recalc = computeBankFireRiskFromM2(
                            data.superficieConstruida || '0',
                            regWorkers,
                            'desglose_personal'
                          );
                          updateFireField({
                            fireFlammableLiqLiters: recalc.fireFlammableLiqLiters,
                            fireCombustibleLiqLiters: recalc.fireCombustibleLiqLiters,
                            fireSolidsKg: recalc.fireSolidsKg,
                            fireSolidsBreakdown: recalc.fireSolidsBreakdown,
                            fireSolidsIsEstimate: true,
                            fireSolidsMethod: 'desglose_personal'
                          });
                          setShowSolidsBreakdown(true);
                        }}
                        className="text-[11px] font-semibold text-slate-600 dark:text-gray-300 hover:text-[#004650] underline"
                      >
                        Usar desglose (60 kg/trabajador + materiales)
                      </button>
                    </div>
                  </div>

                  {showSolidsBreakdown && (
                    <div className="p-3 rounded-lg bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 space-y-2">
                      <div className="text-[11px] text-slate-500 dark:text-gray-400">
                        Estimación global de referencia: {BANK_SOLIDS_PRELIMINARY_KG_PER_M2} kg/m² (mobiliario, archivo, papelería y equipos). Si sustituyes por el desglose, se consideran 60 kg/trabajador más los demás materiales sin sumar ambas metodologías.
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-semibold">Mobiliario oficinas (60 kg × trabajador)</label>
                          <input
                            type="number"
                            min={0}
                            value={currentBreakdown.personalMobiliarioKg}
                            onChange={(e) => updateBreakdownItem('personalMobiliarioKg', e.target.value)}
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold">Atención a clientes y sala de espera (kg)</label>
                          <input
                            type="number"
                            min={0}
                            value={currentBreakdown.atencionYSalaEsperaKg}
                            onChange={(e) => updateBreakdownItem('atencionYSalaEsperaKg', e.target.value)}
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold">Archivos, expedientes y papelería (kg)</label>
                          <input
                            type="number"
                            min={0}
                            value={currentBreakdown.archivosYPapeleriaKg}
                            onChange={(e) => updateBreakdownItem('archivosYPapeleriaKg', e.target.value)}
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold">Cartón, equipos electrónicos y cableado (kg)</label>
                          <input
                            type="number"
                            min={0}
                            value={currentBreakdown.cartonEquiposCableadoKg}
                            onChange={(e) => updateBreakdownItem('cartonEquiposCableadoKg', e.target.value)}
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-semibold">Divisiones, acabados y textiles (kg)</label>
                          <input
                            type="number"
                            min={0}
                            value={currentBreakdown.divisionesAcabadosTextilesKg}
                            onChange={(e) => updateBreakdownItem('divisionesAcabadosTextilesKg', e.target.value)}
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-slate-50 dark:bg-gray-800"
                          />
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[10px] font-bold mb-1">
                        Características constructivas verificadas (opcional)
                      </label>
                      <input
                        type="text"
                        value={data.fireConstructiveNote || ''}
                        onChange={(e) => patch({ fireConstructiveNote: e.target.value })}
                        placeholder="Ej. Muros de mampostería y losa de concreto armado."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold mb-1">
                        Observaciones preventivas (tableros, archivo, almacenamiento)
                      </label>
                      <input
                        type="text"
                        value={data.firePreventiveNotes || ''}
                        onChange={(e) => patch({ firePreventiveNotes: e.target.value })}
                        placeholder="Ej. Tablero eléctrico señalizado; archivo separado de fuentes de calor."
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900"
                      />
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>
      )}

      {/* 9. Evidencias fotográficas */}
      {(!isControlled || activeSec === 9) && (
      <div className="border border-slate-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
        <SecHeader num={9} title="Evidencias fotográficas directas" icon={Camera} badge={`${data.pastedEvidenceP38.length} imágenes`} />
        {activeSec === 9 && (
          <div className="p-4 space-y-4 border-t border-slate-200 dark:border-gray-700">
            <BankImagePasteGrid
              title="Pegado directo de evidencias de señaléticas y equipos (Pág. 38)"
              subtitle="Pega tus láminas completas con Ctrl+V / Cmd+V. Se insertarán tal cual en la página 38 sin alterar su diseño."
              images={data.pastedEvidenceP38}
              onChange={(imgs) => patch({ pastedEvidenceP38: imgs })}
              onCompressFile={onCompressFile}
            />
            <div className="space-y-2">
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700 cursor-pointer text-xs font-bold text-slate-700 dark:text-gray-200 select-none">
                <input
                  type="checkbox"
                  checked={data.includeInternalDrillPhotos !== false}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    const curDisabled = new Set(data.disabledDocumentSlots || []);
                    if (checked) {
                      curDisabled.delete('evidencias_simulacro_interno');
                    } else {
                      curDisabled.add('evidencias_simulacro_interno');
                    }
                    patch({
                      includeInternalDrillPhotos: checked,
                      disabledDocumentSlots: Array.from(curDisabled)
                    });
                  }}
                  className="w-4 h-4 accent-[#004650] rounded"
                />
                <span>Incluir evidencias de simulacro interno en el PDF (Pág. 96)</span>
              </label>
              {data.includeInternalDrillPhotos !== false && (
                <BankImagePasteGrid
                  title="Evidencias de simulacro interno (Pág. 96)"
                  subtitle="Fotografías del simulacro interno realizado en la sucursal."
                  images={data.internalDrillPhotos}
                  onChange={(imgs) => patch({ internalDrillPhotos: imgs })}
                  onCompressFile={onCompressFile}
                  showAreaFields
                />
              )}
            </div>
          </div>
        )}
      </div>
      )}

      {/* 10. Documentos y anexos */}
      {(!isControlled || activeSec === 10) && (
      <div className="border border-slate-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
        <SecHeader num={10} title="Documentos y anexos (PDF / ZIP)" icon={FolderArchive} badge={`${data.documents.length} archivos`} />
        {activeSec === 10 && (
          <div className="p-4 border-t border-slate-200 dark:border-gray-700 space-y-3">
            {(() => {
              const allDocs = data.documents || [];
              const loadedDocs = allDocs.filter((d) => Boolean(d.dataUrl));
              const totalMb =
                loadedDocs.reduce((acc, d) => acc + (d.sizeBytes || 0), 0) / (1024 * 1024);
              return (
                <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700 text-xs">
                  <span className="text-slate-600 dark:text-gray-300">
                    {loadedDocs.length > 0
                      ? `Archivos cargados en memoria RAM: ${loadedDocs.length} (${totalMb.toFixed(1)} MB) — no se guardan en Supabase.`
                      : allDocs.length > 0
                        ? `${allDocs.length} registro(s) de archivos anteriores (sin binario en memoria RAM).`
                        : 'No hay archivos pesados ocupando memoria RAM actualmente.'}
                  </span>
                  <button
                    type="button"
                    disabled={allDocs.length === 0}
                    onClick={async () => {
                      const res = await Swal.fire({
                        icon: 'warning',
                        title: '¿Liberar anexos de memoria?',
                        text: `Se quitarán ${allDocs.length} archivo(s) de la lista y de la memoria RAM${loadedDocs.length > 0 ? ` (${totalMb.toFixed(1)} MB)` : ''}. Tus datos, croquis y carpetas activas se conservan.`,
                        showCancelButton: true,
                        confirmButtonText: 'Sí, liberar y limpiar',
                        cancelButtonText: 'Cancelar',
                        confirmButtonColor: '#dc2626'
                      });
                      if (!res.isConfirmed) return;
                      clearSessionDocumentBinaries(allDocs.map((d) => d.id));
                      patch({ documents: [] });
                      Swal.fire({
                        icon: 'success',
                        title: 'Memoria liberada',
                        text: 'Los archivos anexos se eliminaron de la lista y de la memoria RAM.',
                        timer: 2000,
                        showConfirmButton: false
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-300 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed touch-manipulation"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Liberar anexos de memoria</span>
                  </button>
                </div>
              );
            })()}
            <div className="p-3 rounded-xl bg-teal-50/60 dark:bg-teal-950/20 border border-teal-200 dark:border-teal-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <label className="block text-xs font-bold text-[#004650] dark:text-teal-200">
                  Fecha de vencimiento de póliza de seguro
                </label>
                <p className="text-[11px] text-slate-600 dark:text-gray-300">
                  Se marca automáticamente en el mes correspondiente de <strong>Renovación póliza de seguro</strong> en el Cronograma de actividades.
                </p>
              </div>
              <input
                type="date"
                value={data.polizaSeguroVencimiento || ''}
                onChange={(e) => patch({ polizaSeguroVencimiento: e.target.value })}
                className="px-2.5 py-1.5 rounded-lg border border-teal-300 dark:border-teal-700 bg-white dark:bg-gray-900 text-xs font-semibold"
              />
            </div>

            <BankDocumentsUploader
              documents={data.documents}
              disabledSlots={data.disabledDocumentSlots || []}
              onToggleSlot={(slotId, enabled) => {
                const current = new Set(data.disabledDocumentSlots || []);
                if (enabled) current.delete(slotId);
                else current.add(slotId);
                patch({ disabledDocumentSlots: Array.from(current) });
              }}
              onChange={(docs) => patch({ documents: docs })}
            />
          </div>
        )}
      </div>
      )}

      {/* 11. Revisión y generación */}
      {(!isControlled || activeSec === 11) && (
      <div className="border border-slate-200 dark:border-gray-800 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
        <SecHeader
          num={11}
          title="Revisión y generación del PIPC Bancario"
          icon={CheckCircle2}
          badge={errorCount > 0 ? `${errorCount} obligatorios` : `${issues.length} avisos`}
        />
        {activeSec === 11 && (
          <div className="p-4 space-y-3 border-t border-slate-200 dark:border-gray-700">
            {issues.length === 0 ? (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4" /> Todas las validaciones principales están completas.
              </div>
            ) : (
              <div className="space-y-2 max-h-[340px] overflow-y-auto">
                {BANK_WORKSPACE_BLOCKS.map((blk) => {
                  const blkIssues = issues.filter((iss) => mapIssueToBlockAndSub(iss).blockId === blk.id);
                  if (blkIssues.length === 0) return null;
                  return (
                    <div key={blk.id} className="space-y-1">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
                        {blk.title}
                      </div>
                      {blkIssues.map((iss, idx) => {
                        const target = mapIssueToBlockAndSub(iss);
                        return (
                          <div
                            key={`${blk.id}-${idx}`}
                            className={`p-2.5 rounded-xl text-xs flex items-center justify-between gap-2 border ${
                              iss.severity === 'error'
                                ? 'bg-red-50/80 border-red-200 text-red-900'
                                : 'bg-amber-50/80 border-amber-200 text-amber-900'
                            }`}
                          >
                            <div className="flex items-start gap-2 min-w-0">
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                              <span>{iss.message}</span>
                            </div>
                            {onNavigateSubSection && (
                              <button
                                type="button"
                                onClick={() => onNavigateSubSection(target.subId)}
                                className="shrink-0 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[#0f294a] text-[11px] font-bold hover:bg-slate-50 touch-manipulation"
                              >
                                Corregir →
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={generating}
                onClick={onPreviewPDF}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0f294a] text-xs font-bold disabled:opacity-40"
              >
                <Eye className="w-4 h-4" /> Vista Previa PIPC Bancario
              </button>
              <button
                type="button"
                disabled={generating}
                onClick={onDownloadPDF}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0f294a] hover:bg-[#1a3d6b] text-white text-xs font-bold shadow disabled:opacity-40"
              >
                <Download className="w-4 h-4" /> Descargar PIPC {profile.name} PDF
              </button>
            </div>
          </div>
        )}
      </div>
      )}
    </div>
  );
}
