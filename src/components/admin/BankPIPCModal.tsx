import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Landmark,
  X,
  Eye,
  Download,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Clock,
  AlertTriangle,
  CircleDashed,
  ArrowLeft,
  Maximize2,
  Minimize2,
  Play,
  Building2,
  ShieldAlert,
  Layers,
  FolderArchive,
  ClipboardCheck
} from 'lucide-react';
import {
  BANK_PROFILES,
  BankInstitutionId,
  BankMunicipalityId,
  BankPIPCData,
  MUNICIPALITY_PROFILES,
  syncInventoriesFromPlanElements
} from '../../utils/pipcBankTypes';
import {
  BankBranchRecord,
  createNewBankBranch,
  deleteBranchFromServer,
  deleteBranchLocal,
  duplicateBranchRecord,
  fetchBranchByIdFromServer,
  fetchBranchesFromServer,
  getPrefetchedCloudBranches,
  hydrateBranchMediaFromIDB,
  hydrateSessionDocBinaries,
  isBranchExpiredInTrash,
  isLocalOnlyMode,
  loadBranchesLocal,
  loadSummaryCacheLocal,
  moveBranchToTrash,
  replaceBranchesLocal,
  restoreBranchFromTrash,
  saveBranchLocal,
  setLocalOnlyMode,
  syncBranchNow,
  syncBranchToServer
} from '../../utils/bankBranchStore';
import BankBranchesDashboard from './BankBranchesDashboard';
import {
  BANK_WORKSPACE_BLOCKS,
  BankBlockId,
  BankBlockStatus,
  computeWorkspaceProgress,
  loadLastBankStep,
  saveLastBankStep
} from '../../utils/bankPIPCProgress';
import { generatePdfName } from '../../utils/pdfNameGenerator';

async function compressImageFile(file: File): Promise<string> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const maxDim = 1280;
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
        const compressed = canvas.toDataURL('image/jpeg', 0.74);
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
const BankSplitDownloadsModal = React.lazy(() => import('./BankSplitDownloadsModal'));

interface BankPIPCModalProps {
  isOpen: boolean;
  onClose: () => void;
  docInfo: any;
  employees: any[];
  onPreview: (url: string, name: string) => void;
}

const BLOCK_ICONS: Record<BankBlockId, React.ComponentType<{ className?: string }>> = {
  sucursal: Building2,
  riesgos: ShieldAlert,
  planos: Layers,
  documentos: FolderArchive,
  revision: ClipboardCheck
};

const STATUS_BADGE: Record<
  BankBlockStatus,
  { label: string; cls: string; icon: React.ComponentType<{ className?: string }> }
> = {
  completo: {
    label: 'Completo',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
    icon: CheckCircle2
  },
  en_proceso: {
    label: 'En proceso',
    cls: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
    icon: Clock
  },
  revision: {
    label: 'Revisar',
    cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
    icon: AlertTriangle
  },
  pendiente: {
    label: 'Pendiente',
    cls: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700',
    icon: CircleDashed
  }
};

export default function BankPIPCModal({
  isOpen,
  onClose,
  docInfo,
  employees,
  onPreview
}: BankPIPCModalProps) {
  const buildMergedInitialBranches = () => {
    const local = loadBranchesLocal().filter((b) => !isBranchExpiredInTrash(b));
    const cachedSummary = loadSummaryCacheLocal();
    const prefetched = getPrefetchedCloudBranches() || [];
    const map = new Map<string, BankBranchRecord>();
    for (const s of cachedSummary) map.set(s.id, s);
    for (const l of local) {
      const existing = map.get(l.id);
      if (!existing || new Date(l.updatedAt).getTime() >= new Date(existing.updatedAt).getTime()) {
        map.set(l.id, l);
      }
    }
    for (const c of prefetched) {
      const existing = map.get(c.id);
      if (!existing || new Date(c.updatedAt).getTime() > new Date(existing.updatedAt).getTime()) {
        map.set(c.id, c);
      }
    }
    return Array.from(map.values())
      .filter((b) => !isBranchExpiredInTrash(b))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  };
  const [branches, setBranches] = useState<BankBranchRecord[]>(buildMergedInitialBranches);
  const [activeBranchId, setActiveBranchId] = useState<string | null>(null);
  const [loadingCloud, setLoadingCloud] = useState<boolean>(() => !getPrefetchedCloudBranches() && loadSummaryCacheLocal().length === 0);
  const [bankData, setBankData] = useState<BankPIPCData | null>(null);
  const [mapsApiKey, setMapsApiKey] = useState<string>('');
  const [generating, setGenerating] = useState<boolean>(false);
  const [progressText, setProgressText] = useState<string>('');
  const [progressPercent, setProgressPercent] = useState<number>(0);

  // Navegación Workspace
  const [activeBlockId, setActiveBlockId] = useState<BankBlockId>('sucursal');
  const [activeSubId, setActiveSubId] = useState<number>(1);
  const [mobileScreen, setMobileScreen] = useState<'home' | 'block'>('home');
  const [showSidebar, setShowSidebar] = useState<boolean>(true);
  const [showSummaryPanel, setShowSummaryPanel] = useState<boolean>(false);
  const [showSplitModal, setShowSplitModal] = useState<boolean>(false);
  const [mobileFullscreen, setMobileFullscreen] = useState<boolean>(false);

  // Estado real de guardado y Modo Local
  const [localOnlyMode, setLocalOnlyModeState] = useState<boolean>(() => isLocalOnlyMode());
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'local_only' | 'error'>(() =>
    isLocalOnlyMode() ? 'local_only' : 'idle'
  );
  const saveTimerRef = useRef<number | null>(null);
  const pendingSyncRef = useRef<BankBranchRecord | null>(null);
  const activeBranchIdRef = useRef<string | null>(null);
  activeBranchIdRef.current = activeBranchId;

  const toggleLocalOnlyMode = () => {
    const next = !localOnlyMode;
    setLocalOnlyMode(next);
    setLocalOnlyModeState(next);
    if (next) {
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      setSaveState('local_only');
    } else {
      setSaveState('idle');
    }
  };

  const handleSyncNow = async () => {
    const branchId = activeBranchIdRef.current;
    if (!branchId || !bankData) return;
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const existing = branches.find((b) => b.id === branchId);
    const rec: BankBranchRecord = {
      id: branchId,
      commercialName: bankData.sucursal,
      progressPercent: 0,
      archived: existing?.archived || false,
      updatedAt: new Date().toISOString(),
      data: bankData
    };
    pendingSyncRef.current = null;
    setSaveState('saving');
    saveBranchLocal(rec);
    const res = await syncBranchNow(rec);
    setSaveState(res);
  };

  const flushPendingSync = () => {
    if (saveTimerRef.current) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const pending = pendingSyncRef.current;
    if (pending) {
      pendingSyncRef.current = null;
      saveBranchLocal(pending);
      if (isLocalOnlyMode()) {
        setSaveState('local_only');
        return;
      }
      syncBranchToServer(pending).then((res) => setSaveState(res)).catch(() => {});
    }
  };

  const purgeExpired = (list: BankBranchRecord[]): BankBranchRecord[] => {
    const kept: BankBranchRecord[] = [];
    for (const b of list) {
      if (isBranchExpiredInTrash(b)) {
        deleteBranchLocal(b.id);
        deleteBranchFromServer(b.id);
      } else {
        kept.push(b);
      }
    }
    return kept;
  };

  const refreshCloudBranches = (baseLocal?: BankBranchRecord[]) => {
    setLoadingCloud(true);
    fetchBranchesFromServer()
      .then(({ branches: cloudList, missingTable }) => {
        if (missingTable) return;
        // En Modo Local no sobrescribimos ni purgamos copias locales pendientes
        if (isLocalOnlyMode()) return;
        setBranches((prev) => {
          const seed = baseLocal ?? prev;
          const seedMap = new Map<string, BankBranchRecord>();
          for (const l of seed) seedMap.set(l.id, l);

          const pendingId = pendingSyncRef.current?.id;
          const mergedMap = new Map<string, BankBranchRecord>();

          // La nube (Supabase) es la fuente de verdad: si una sucursal se eliminó en otro dispositivo
          // (ej. iPhone), ya NO aparece en cloudList y se limpia de localStorage/summaryCache.
          for (const c of cloudList) {
            const localCopy = seedMap.get(c.id);
            if (!localCopy) {
              mergedMap.set(c.id, c);
            } else if (c.id === pendingId) {
              mergedMap.set(c.id, localCopy);
            } else if (localCopy.deletedAt && !c.deletedAt && new Date(localCopy.updatedAt).getTime() >= new Date(c.updatedAt).getTime()) {
              // No resucitar una copia recién mandada a papelera localmente
              mergedMap.set(c.id, localCopy);
            } else if (new Date(c.updatedAt).getTime() >= new Date(localCopy.updatedAt).getTime() || (localCopy.summaryOnly && !c.summaryOnly)) {
              mergedMap.set(c.id, c);
            } else {
              mergedMap.set(c.id, localCopy);
            }
          }

          // Conservar únicamente una sucursal que esté pendiente de sincronizar ahora mismo
          if (pendingId && !mergedMap.has(pendingId)) {
            const pendingLocal = seedMap.get(pendingId);
            if (pendingLocal) mergedMap.set(pendingId, pendingLocal);
          }

          const next = purgeExpired(
            Array.from(mergedMap.values()).sort(
              (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
            )
          );
          replaceBranchesLocal(next);
          return next;
        });
      })
      .finally(() => setLoadingCloud(false));
  };

  useEffect(() => {
    if (!isOpen) return;
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushPendingSync();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible' && !activeBranchIdRef.current) {
        refreshCloudBranches();
      }
    };
    window.addEventListener('pagehide', flushPendingSync);
    document.addEventListener('visibilitychange', onHide);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('pagehide', flushPendingSync);
      document.removeEventListener('visibilitychange', onHide);
      document.removeEventListener('visibilitychange', onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) {
      setMobileFullscreen(false);
      setActiveBranchId(null);
      setBankData(null);
      return;
    }
    // Siempre iniciar en la pantalla principal "Mis sucursales"
    setActiveBranchId(null);
    setBankData(null);
    const localList = purgeExpired(buildMergedInitialBranches());
    setBranches(localList);
    refreshCloudBranches(localList);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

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

  const progress = useMemo(
    () => (bankData ? computeWorkspaceProgress(bankData) : null),
    [bankData]
  );

  if (!isOpen) return null;

  const ensureFullBranch = async (branch: BankBranchRecord): Promise<BankBranchRecord> => {
    if (!branch.summaryOnly) return branch;
    setLoadingCloud(true);
    try {
      const full = await fetchBranchByIdFromServer(branch.id);
      if (full) {
        const nextList = saveBranchLocal(full);
        setBranches(nextList);
        return full;
      }
    } finally {
      setLoadingCloud(false);
    }
    return branch;
  };

  const openBranchEditor = async (rawBranch: BankBranchRecord) => {
    const branch = await ensureFullBranch(rawBranch);
    // Reconciliar automáticamente extintores y detectores colocados en distintas capas del croquis
    // (también repara IDs/códigos duplicados si alguna sucursal quedó desincronizada por v5.74/v5.75)
    let initialData = branch.data;
    if ((branch.data.planElements || []).length > 0) {
      const synced = syncInventoriesFromPlanElements(branch.data.planElements || [], branch.data);
      const extList = branch.data.extinguishers || [];
      const hasDupExtIds = new Set(extList.map((e) => e.id)).size !== extList.length;
      const extMismatch =
        hasDupExtIds ||
        (synced.extinguishers?.length || 0) > extList.length;
      const detList = branch.data.smokeDetectors || [];
      const hasDupDetIds = new Set(detList.map((d) => d.id)).size !== detList.length;
      const detMismatch =
        hasDupDetIds ||
        (synced.smokeDetectors?.length || 0) > detList.length;
      if (extMismatch || detMismatch) {
        initialData = {
          ...branch.data,
          ...(extMismatch && synced.extinguishers ? { extinguishers: synced.extinguishers } : {}),
          ...(detMismatch && synced.smokeDetectors ? { smokeDetectors: synced.smokeDetectors } : {}),
          ...(synced.signalInventoryRows ? { signalInventoryRows: synced.signalInventoryRows } : {}),
          ...(synced.resourceInventoryRows ? { resourceInventoryRows: synced.resourceInventoryRows } : {})
        };
      }
    }
    setActiveBranchId(branch.id);
    setBankData(initialData);
    setSaveState('idle');
    setMobileScreen('home');
    // Recuperar automáticamente imágenes pegadas/subidas y planos guardados en IndexedDB
    hydrateBranchMediaFromIDB(branch.id, initialData)
      .then(() => {
        if (activeBranchIdRef.current === branch.id) {
          setBankData((prev) => (prev ? hydrateSessionDocBinaries(branch.id, prev) : prev));
        }
      })
      .catch(() => {});
    const lastStep = loadLastBankStep(branch.id);
    if (lastStep) {
      setActiveBlockId(lastStep.blockId);
      setActiveSubId(lastStep.subId);
    } else {
      setActiveBlockId('sucursal');
      setActiveSubId(1);
    }
  };

  const handleCreateBranch = (params: {
    bankId: BankInstitutionId;
    municipalityId: BankMunicipalityId;
    sucursal: string;
    sirh: string;
    ejercicio: string;
  }) => {
    const rec = createNewBankBranch(params);
    const nextList = saveBranchLocal(rec);
    setBranches(nextList);
    syncBranchToServer(rec);
    openBranchEditor(rec);
  };

  const handleDuplicateBranch = async (rawBranch: BankBranchRecord, nextEjercicio: string) => {
    const branch = await ensureFullBranch(rawBranch);
    const dup = duplicateBranchRecord(branch, nextEjercicio);
    const nextList = saveBranchLocal(dup);
    setBranches(nextList);
    syncBranchToServer(dup);
  };

  const handleToggleArchiveBranch = async (rawBranch: BankBranchRecord) => {
    const branch = await ensureFullBranch(rawBranch);
    const updated: BankBranchRecord = { ...branch, archived: !branch.archived, summaryOnly: false };
    const nextList = saveBranchLocal(updated);
    setBranches(nextList);
    syncBranchToServer(updated);
  };

  const handleDeleteBranch = async (rawBranch: BankBranchRecord) => {
    const branch = await ensureFullBranch(rawBranch);
    const trashed = moveBranchToTrash({ ...branch, summaryOnly: false });
    const nextList = saveBranchLocal(trashed);
    setBranches(nextList);
    syncBranchToServer(trashed);
  };

  const handleRestoreBranch = async (rawBranch: BankBranchRecord) => {
    const branch = await ensureFullBranch(rawBranch);
    const restored = restoreBranchFromTrash({ ...branch, summaryOnly: false });
    const nextList = saveBranchLocal(restored);
    setBranches(nextList);
    syncBranchToServer(restored);
  };

  const handlePermanentDeleteBranch = (branch: BankBranchRecord) => {
    const nextList = deleteBranchLocal(branch.id);
    setBranches(nextList);
    deleteBranchFromServer(branch.id);
  };

  const navigateTo = (blockId: BankBlockId, subId: number, openMobileDetail = true) => {
    setActiveBlockId(blockId);
    setActiveSubId(subId);
    if (activeBranchId) {
      saveLastBankStep(activeBranchId, blockId, subId);
    }
    if (openMobileDetail) setMobileScreen('block');
  };

  const navigateToSubId = (subId: number) => {
    const foundBlock = BANK_WORKSPACE_BLOCKS.find((b) => b.subSections.some((s) => s.id === subId));
    if (foundBlock) {
      navigateTo(foundBlock.id, subId, true);
    }
  };

  const allFlatSubIds = BANK_WORKSPACE_BLOCKS.flatMap((b) =>
    b.subSections.map((s) => ({ blockId: b.id, subId: s.id, label: s.label }))
  );
  const currentFlatIdx = allFlatSubIds.findIndex((x) => x.subId === activeSubId);
  const prevStep = currentFlatIdx > 0 ? allFlatSubIds[currentFlatIdx - 1] : null;
  const nextStep =
    currentFlatIdx >= 0 && currentFlatIdx < allFlatSubIds.length - 1
      ? allFlatSubIds[currentFlatIdx + 1]
      : null;

  const handleDataChange = (nextBank: BankPIPCData) => {
    const branchId = activeBranchIdRef.current;
    if (!branchId) return;
    setBankData(nextBank);
    setSaveState('saving');
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    try {
      const existing = branches.find((b) => b.id === branchId);
      const recordToSave: BankBranchRecord = {
        id: branchId,
        commercialName: nextBank.sucursal,
        progressPercent: 0,
        archived: existing?.archived || false,
        updatedAt: new Date().toISOString(),
        data: nextBank
      };
      const updatedList = saveBranchLocal(recordToSave);
      setBranches(updatedList);
      const savedRec = updatedList.find((r) => r.id === branchId) || recordToSave;
      pendingSyncRef.current = savedRec;

      if (isLocalOnlyMode()) {
        setSaveState('local_only');
        return;
      }

      saveTimerRef.current = window.setTimeout(async () => {
        pendingSyncRef.current = null;
        const res = await syncBranchToServer(savedRec);
        setSaveState(res);
      }, 2500);
    } catch {
      setSaveState('error');
    }
  };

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
        mapsApiKey,
        onProgress: (txt, pct) => {
          setProgressText(txt);
          setProgressPercent(pct);
        }
      });
      if (res.blobUrl) {
        const activeBankProfile = BANK_PROFILES[bankData.bankId] || BANK_PROFILES.banamex;
        const pdfName = generatePdfName(
          `PIPC ${activeBankProfile.name.toUpperCase()} ${bankData.sucursal || ''} ${activeBankProfile.branchCodeLabel} ${bankData.sirh || ''}`,
          bankData.sucursal || docInfo?.commercial_name || activeBankProfile.name.toUpperCase(),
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
        mapsApiKey,
        onProgress: (txt, pct) => {
          setProgressText(txt);
          setProgressPercent(pct);
        }
      });
    } finally {
      setGenerating(false);
    }
  };

  const activeBlock =
    BANK_WORKSPACE_BLOCKS.find((b) => b.id === activeBlockId) || BANK_WORKSPACE_BLOCKS[0];
  const activeSub =
    activeBlock.subSections.find((s) => s.id === activeSubId) || activeBlock.subSections[0];
  const bankLabel = bankData ? BANK_PROFILES[bankData.bankId]?.name || 'Banamex' : 'Banamex';
  const munLabel = bankData ? MUNICIPALITY_PROFILES[bankData.municipalityId]?.name || 'Mérida' : 'Mérida';

  const handleSafeClose = () => {
    if (generating) return;
    flushPendingSync();
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[10000] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-0 md:p-3"
    >
      <div
        className={`bg-white dark:bg-gray-950 flex flex-col overflow-hidden border border-slate-200 dark:border-gray-800 shadow-2xl transition-all ${
          mobileFullscreen
            ? 'w-screen h-[100dvh] rounded-none'
            : 'w-full h-[100dvh] md:w-[96vw] md:h-[94dvh] md:max-w-[1440px] md:rounded-2xl'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <style>{`
          @media (max-width: 767px) {
            .bank-pipc-scope input,
            .bank-pipc-scope select,
            .bank-pipc-scope textarea {
              font-size: 16px !important;
            }
          }
        `}</style>

        {/* Encabezado compacto estilo Linear / Notion */}
        <header
          className="px-3 sm:px-5 py-2.5 bg-white dark:bg-gray-950 border-b border-slate-200 dark:border-gray-800 flex items-center justify-between gap-2 shrink-0"
          style={{ paddingTop: 'max(0.625rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {/* Botón regresar a Mis Sucursales cuando hay sucursal abierta */}
            {activeBranchId && !mobileFullscreen && (
              <button
                type="button"
                onClick={() => {
                  flushPendingSync();
                  setActiveBranchId(null);
                  setBankData(null);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 text-slate-700 dark:text-gray-200 text-xs font-bold touch-manipulation shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Mis sucursales</span>
                <span className="sm:hidden">Sucursales</span>
              </button>
            )}

            {/* Botón regresar a bloques en móvil */}
            {activeBranchId && mobileScreen === 'block' && !mobileFullscreen && (
              <button
                type="button"
                onClick={() => setMobileScreen('home')}
                className="md:hidden inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-200 text-xs font-bold touch-manipulation"
              >
                <ArrowLeft className="w-4 h-4" /> Bloques
              </button>
            )}

            {/* Toggle sidebar en Desktop */}
            {activeBranchId && (
              <button
                type="button"
                onClick={() => setShowSidebar((s) => !s)}
                className="hidden md:inline-flex p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800"
                title={showSidebar ? 'Ocultar menú lateral' : 'Mostrar menú lateral'}
              >
                {showSidebar ? <PanelLeftClose className="w-4 h-4" /> : <PanelLeftOpen className="w-4 h-4" />}
              </button>
            )}

            <div className="w-8 h-8 rounded-lg bg-[#004650] text-white flex items-center justify-center shrink-0">
              <Landmark className="w-4 h-4" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                  {activeBranchId && bankData
                    ? bankData.sucursal?.trim()
                      ? `${bankLabel} · ${bankData.sucursal.toUpperCase()}`
                      : `PIPC Bancario · ${bankLabel}`
                    : 'PIPC Bancarios'}
                </h2>
                {activeBranchId && bankData?.sirh && (
                  <span className="hidden sm:inline-flex px-1.5 py-0.5 rounded bg-slate-100 dark:bg-gray-800 text-[10px] font-bold text-slate-600 dark:text-gray-300">
                    {(BANK_PROFILES[bankData.bankId]?.branchCodeLabel || 'SIRH')} {bankData.sirh}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                {activeBranchId && bankData
                  ? `${munLabel} · Ejercicio ${bankData.ejercicio || '2026'}${progress ? ` · Avance ${progress.overallPercent}%` : ''}`
                  : `${branches.filter((b) => !b.archived).length} sucursales registradas`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Interruptor Modo Local (sin envío automático a Vercel/Supabase) */}
            <button
              type="button"
              onClick={toggleLocalOnlyMode}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold border transition touch-manipulation ${
                localOnlyMode
                  ? 'bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-700'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700'
              }`}
              title={
                localOnlyMode
                  ? 'Modo Local activo — sin envío al servidor'
                  : 'Activar Modo Local (guarda solo en este dispositivo hasta sincronizar)'
              }
            >
              <span>{localOnlyMode ? 'Modo Local: ON' : 'Modo Local'}</span>
            </button>

            {/* Botón Sincronizar ahora (sube texto limpio por PUT y fotos directo a Supabase por signed URL) */}
            {activeBranchId && bankData && (
              <button
                type="button"
                onClick={handleSyncNow}
                disabled={saveState === 'saving'}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold bg-[#004650] hover:bg-[#00353d] text-white disabled:opacity-50 transition touch-manipulation"
                title="Subir cambios pendientes (texto/metadatos y fotos nuevas directo a Supabase Storage)"
              >
                <span>Sincronizar ahora</span>
              </button>
            )}

            {/* Indicador real de guardado */}
            {activeBranchId && (
              <span
                className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium ${
                  localOnlyMode
                    ? 'text-amber-800 bg-amber-50 border border-amber-200 dark:bg-amber-950/30 dark:text-amber-200 dark:border-amber-800'
                    : saveState === 'saving'
                      ? 'text-blue-700 bg-blue-50 dark:bg-blue-950/30 dark:text-blue-300'
                      : saveState === 'error'
                        ? 'text-red-700 bg-red-50 dark:bg-red-950/30 dark:text-red-300'
                        : saveState === 'local_only'
                          ? 'text-amber-700 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-300'
                          : 'text-slate-500 bg-slate-100 dark:bg-gray-800 dark:text-gray-400'
                }`}
              >
                {localOnlyMode
                  ? 'Modo Local activo — sin envío al servidor'
                  : saveState === 'saving'
                    ? 'Guardando...'
                    : saveState === 'error'
                      ? 'Error de guardado'
                      : saveState === 'local_only'
                        ? 'Guardado local'
                        : saveState === 'saved'
                          ? 'Cambios guardados'
                          : 'Listo'}
              </span>
            )}

            {/* Descargar por partes (Cancún / Individual) */}
            {activeBranchId && bankData && (
              <button
                type="button"
                onClick={() => setShowSplitModal(true)}
                disabled={generating}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#004650]/10 hover:bg-[#004650]/20 text-[#004650] dark:bg-teal-950/50 dark:text-teal-300 text-[11px] font-bold touch-manipulation shrink-0 disabled:opacity-40"
                title="Descargar secciones por separado (ideal para Cancún)"
              >
                <FolderArchive className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Por partes</span>
              </button>
            )}

            {/* Pantalla completa móvil para planos/mapas */}
            {activeBranchId && mobileScreen === 'block' && (
              <button
                type="button"
                onClick={() => setMobileFullscreen((f) => !f)}
                className="md:hidden p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-gray-300 dark:hover:bg-gray-800"
                title="Pantalla completa"
              >
                {mobileFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
              </button>
            )}

            {/* Toggle resumen derecho en Desktop */}
            {activeBranchId && (
              <button
                type="button"
                onClick={() => setShowSummaryPanel((s) => !s)}
                className="hidden lg:inline-flex p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800"
                title={showSummaryPanel ? 'Ocultar resumen' : 'Mostrar resumen'}
              >
                {showSummaryPanel ? <PanelRightClose className="w-4 h-4" /> : <PanelRightOpen className="w-4 h-4" />}
              </button>
            )}

            <button
              type="button"
              onClick={handleSafeClose}
              disabled={generating}
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-gray-800 disabled:opacity-40"
              title="Cerrar"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Cuerpo Principal: Dashboard de Sucursales O Workspace Editor */}
        {!activeBranchId || !bankData ? (
          <div className="flex-1 overflow-y-auto overscroll-contain bg-slate-50/70 dark:bg-gray-950">
            <BankBranchesDashboard
              branches={branches}
              loadingCloud={loadingCloud}
              onRefresh={() => refreshCloudBranches()}
              onOpenBranch={openBranchEditor}
              onCreateBranch={handleCreateBranch}
              onDuplicateBranch={handleDuplicateBranch}
              onToggleArchive={handleToggleArchiveBranch}
              onDeleteBranch={handleDeleteBranch}
              onRestoreBranch={handleRestoreBranch}
              onPermanentDeleteBranch={handlePermanentDeleteBranch}
            />
          </div>
        ) : (
        <div className="flex-1 flex min-h-0 overflow-hidden bg-slate-50/70 dark:bg-gray-950">
          {/* DESKTOP: Sidebar izquierdo de 5 bloques */}
          {showSidebar && (
            <aside className="hidden md:flex flex-col w-64 shrink-0 border-r border-slate-200 dark:border-gray-800 bg-white dark:bg-gray-900/60 overflow-y-auto p-3 space-y-3">
              {progress && (
                <div className="px-2 py-2 rounded-xl bg-slate-50 dark:bg-gray-800/70 border border-slate-200/80 dark:border-gray-800 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-gray-300">
                    <span>Avance general</span>
                    <span className="font-bold text-[#004650] dark:text-teal-300">{progress.overallPercent}%</span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-200 dark:bg-gray-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#004650] transition-all duration-300"
                      style={{ width: `${progress.overallPercent}%` }}
                    />
                  </div>
                </div>
              )}

              <nav className="space-y-2">
                {BANK_WORKSPACE_BLOCKS.map((blk) => {
                  const Icon = BLOCK_ICONS[blk.id];
                  const blkProg = progress?.blocks[blk.id];
                  const st = blkProg ? STATUS_BADGE[blkProg.status] : STATUS_BADGE.pendiente;
                  const isBlkActive = activeBlockId === blk.id;
                  return (
                    <div key={blk.id} className="space-y-1">
                      <button
                        type="button"
                        onClick={() => navigateTo(blk.id, blk.subSections[0].id, true)}
                        className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left transition-colors ${
                          isBlkActive
                            ? 'bg-slate-100 dark:bg-gray-800 text-slate-900 dark:text-white'
                            : 'text-slate-600 dark:text-gray-300 hover:bg-slate-50 dark:hover:bg-gray-800/50'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Icon className="w-4 h-4 shrink-0 text-[#004650] dark:text-teal-300" />
                          <span className="text-xs font-bold truncate">{blk.title}</span>
                        </div>
                        <span className={`shrink-0 px-1.5 py-0.5 rounded text-[9px] font-bold border ${st.cls}`}>
                          {st.label}
                        </span>
                      </button>

                      <div className="pl-6 space-y-0.5">
                        {blk.subSections.map((sub) => {
                          const isSubActive = activeSubId === sub.id;
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              onClick={() => navigateTo(blk.id, sub.id, true)}
                              className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs transition-colors ${
                                isSubActive
                                  ? 'bg-[#004650] text-white font-semibold'
                                  : 'text-slate-500 dark:text-gray-400 hover:text-slate-800 hover:bg-slate-100/80 dark:hover:bg-gray-800/50'
                              }`}
                            >
                              {sub.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </nav>
            </aside>
          )}

          {/* MÓVIL HOME: 5 tarjetas + Progreso + Continuar edición */}
          {mobileScreen === 'home' && (
            <div className="md:hidden flex-1 overflow-y-auto overscroll-contain p-3.5 space-y-3">
              {progress && (
                <div className="p-4 rounded-2xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 shadow-2xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-500">Progreso del proyecto</div>
                      <div className="text-xl font-extrabold text-slate-900 dark:text-white">
                        {progress.overallPercent}% completado
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigateTo(activeBlockId, activeSubId, true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#004650] text-white text-xs font-bold touch-manipulation"
                    >
                      <Play className="w-3.5 h-3.5" /> Continuar edición
                    </button>
                  </div>
                  <div className="w-full h-2 bg-slate-100 dark:bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#004650] transition-all duration-300"
                      style={{ width: `${progress.overallPercent}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-gray-800/60">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {progress.stats.peopleCount}
                      </div>
                      <div className="text-[10px] text-slate-500">Personas</div>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-gray-800/60">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {progress.stats.photosCount}
                      </div>
                      <div className="text-[10px] text-slate-500">Fotos</div>
                    </div>
                    <div className="p-2 rounded-xl bg-slate-50 dark:bg-gray-800/60">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white">
                        {progress.stats.docsCount}
                      </div>
                      <div className="text-[10px] text-slate-500">Anexos</div>
                    </div>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {BANK_WORKSPACE_BLOCKS.map((blk) => {
                  const Icon = BLOCK_ICONS[blk.id];
                  const blkProg = progress?.blocks[blk.id];
                  const st = blkProg ? STATUS_BADGE[blkProg.status] : STATUS_BADGE.pendiente;
                  const StIcon = st.icon;
                  return (
                    <button
                      key={blk.id}
                      type="button"
                      onClick={() => navigateTo(blk.id, blk.subSections[0].id, true)}
                      className="w-full text-left p-3.5 rounded-2xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 shadow-2xs flex items-center justify-between gap-3 active:scale-[0.99] transition-transform touch-manipulation"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-gray-800 flex items-center justify-center shrink-0 text-[#004650] dark:text-teal-300">
                          <Icon className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                            {blk.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-gray-400 truncate">
                            {blkProg?.summaryText || blk.subtitle}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-bold border ${st.cls}`}>
                          <StIcon className="w-3 h-3" />
                          {st.label}
                        </span>
                        <ChevronRight className="w-4 h-4 text-slate-400" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* ÁREA CENTRAL (Desktop siempre visible; Móvil visible cuando mobileScreen === 'block') */}
          <main
            className={`bank-pipc-scope flex-1 flex flex-col min-w-0 overflow-hidden ${
              mobileScreen === 'home' ? 'hidden md:flex' : 'flex'
            }`}
          >
            {/* Pestañas internas de subsecciones (Móvil siempre si hay >1; Desktop breadcrumb limpio) */}
            <div className="px-3 sm:px-6 py-2.5 bg-white/80 dark:bg-gray-900/50 border-b border-slate-200 dark:border-gray-800 shrink-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold text-slate-400 truncate">
                    {activeBlock.title}
                  </div>
                  <h3 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white truncate">
                    {activeSub.label}
                  </h3>
                </div>
                <span className="hidden sm:inline-block text-[11px] text-slate-500 truncate max-w-xs">
                  {activeSub.description}
                </span>
              </div>

              {activeBlock.subSections.length > 1 && (
                <div className="flex flex-nowrap overflow-x-auto gap-1.5 pb-0.5">
                  {activeBlock.subSections.map((sub) => {
                    const isSub = sub.id === activeSubId;
                    return (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => navigateTo(activeBlock.id, sub.id, true)}
                        className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors touch-manipulation ${
                          isSub
                            ? 'bg-[#004650] text-white'
                            : 'bg-slate-100 dark:bg-gray-800 text-slate-600 dark:text-gray-300 hover:bg-slate-200'
                        }`}
                      >
                        {sub.shortLabel}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Contenido de la subsección activa */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-3 sm:p-6">
              <div className="max-w-5xl mx-auto">
                {bankData ? (
                  <React.Suspense
                    fallback={
                      <div className="p-10 text-center text-xs text-slate-500">
                        Cargando herramienta...
                      </div>
                    }
                  >
                    <BankPIPCModalSection
                      data={bankData}
                      onChange={handleDataChange}
                      mapsApiKey={mapsApiKey}
                      onCompressFile={compressImageFile}
                      onPreviewPDF={handlePreviewPDF}
                      onDownloadPDF={handleDownloadPDF}
                      generating={generating}
                      controlledSubSection={activeSubId}
                      onNavigateSubSection={navigateToSubId}
                    />
                  </React.Suspense>
                ) : null}
              </div>
            </div>
          </main>

          {/* DESKTOP: Panel derecho de resumen plegable */}
          {showSummaryPanel && progress && (
            <aside className="hidden lg:flex flex-col w-72 shrink-0 border-l border-slate-200 dark:border-gray-800 bg-white dark:bg-gray-900/60 p-4 overflow-y-auto space-y-4">
              <div>
                <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                  Resumen de sucursal
                </h4>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700">
                    <div className="text-base font-extrabold text-slate-900 dark:text-white">
                      {progress.stats.peopleCount}
                    </div>
                    <div className="text-[11px] text-slate-500">Personal registrado</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700">
                    <div className="text-base font-extrabold text-slate-900 dark:text-white">
                      {progress.stats.photosCount}
                    </div>
                    <div className="text-[11px] text-slate-500">Fotografías</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700">
                    <div className="text-base font-extrabold text-slate-900 dark:text-white">
                      {progress.stats.docsCount}
                    </div>
                    <div className="text-[11px] text-slate-500">Anexos cargados</div>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-gray-800 border border-slate-200/70 dark:border-gray-700">
                    <div className="text-base font-extrabold text-slate-900 dark:text-white">
                      {progress.stats.pendingIssuesCount}
                    </div>
                    <div className="text-[11px] text-slate-500">Observaciones</div>
                  </div>
                </div>
              </div>

              {progress.issues.length > 0 && (
                <div className="space-y-1.5">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    Por atender
                  </h4>
                  {progress.issues.slice(0, 5).map((iss, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => navigateToSubId(11)}
                      className="w-full text-left p-2 rounded-lg bg-slate-50 dark:bg-gray-800 hover:bg-slate-100 text-[11px] text-slate-700 dark:text-gray-300 border border-slate-200/60 dark:border-gray-700"
                    >
                      <span className="font-bold">{iss.section}:</span> {iss.message}
                    </button>
                  ))}
                </div>
              )}
            </aside>
          )}
        </div>
        )}

        {/* Barra de progreso al ensamblar PDF */}
        {generating && (
          <div className="px-4 sm:px-6 py-2 bg-teal-50 dark:bg-gray-800 border-t border-teal-200 dark:border-gray-700 space-y-1 shrink-0">
            <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#004650] dark:text-teal-300">
              <span className="truncate">{progressText}</span>
              <span className="shrink-0">{progressPercent}%</span>
            </div>
            <div className="w-full h-1.5 bg-slate-200 dark:bg-gray-700 rounded-full overflow-hidden">
              <div
                className="h-full bg-[#004650] transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        )}

        {/* Barra inferior fija (solo visible dentro del editor de sucursal) */}
        {activeBranchId && bankData && (
        <footer
          className="px-3 sm:px-5 pt-2.5 bg-white dark:bg-gray-950 border-t border-slate-200 dark:border-gray-800 flex items-center justify-between gap-2 shrink-0"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          <div className="hidden sm:flex items-center gap-1.5">
            <button
              type="button"
              disabled={!prevStep || generating}
              onClick={() => prevStep && navigateTo(prevStep.blockId, prevStep.subId, true)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-gray-700 text-xs font-bold text-slate-700 dark:text-gray-300 hover:bg-slate-50 disabled:opacity-40"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Anterior
            </button>
            <button
              type="button"
              disabled={!nextStep || generating}
              onClick={() => nextStep && navigateTo(nextStep.blockId, nextStep.subId, true)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-slate-200 dark:border-gray-700 text-xs font-bold text-slate-700 dark:text-gray-300 hover:bg-slate-50 disabled:opacity-40"
            >
              Siguiente <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={handlePreviewPDF}
              disabled={generating || !bankData}
              className="px-3 sm:px-4 py-2.5 sm:py-2 bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 text-slate-900 dark:text-white rounded-xl sm:rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 min-h-[42px] touch-manipulation"
            >
              <Eye className="w-4 h-4 shrink-0" />
              <span className="truncate">{generating ? 'Ensamblando...' : 'Vista Previa'}</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadPDF}
              disabled={generating || !bankData}
              className="px-3 sm:px-5 py-2.5 sm:py-2 bg-[#004650] hover:bg-[#005966] text-white rounded-xl sm:rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-colors disabled:opacity-50 min-h-[42px] touch-manipulation"
            >
              <Download className="w-4 h-4 shrink-0" />
              <span className="truncate">{generating ? 'Generando...' : 'Descargar PIPC'}</span>
            </button>
          </div>
        </footer>
        )}
        {/* Modal de descarga por partes (Cancún / Individual) */}
        {showSplitModal && bankData && (
          <React.Suspense fallback={null}>
            <BankSplitDownloadsModal
              isOpen={showSplitModal}
              onClose={() => setShowSplitModal(false)}
              data={bankData}
              mapsApiKey={mapsApiKey}
            />
          </React.Suspense>
        )}
      </div>
    </div>
  );
}
