import {
  BANK_DOCUMENT_SLOTS,
  BankPIPCData,
  BankValidationIssue,
  validateBankPIPCData
} from './pipcBankTypes';

export type BankBlockId = 'sucursal' | 'riesgos' | 'planos' | 'documentos' | 'revision';
export type BankBlockStatus = 'completo' | 'en_proceso' | 'pendiente' | 'revision';

export interface BankSubSectionDef {
  id: number; // 1..11 (maps to BankPIPCModalSection sub-views)
  label: string;
  shortLabel: string;
  description: string;
}

export interface BankBlockDef {
  id: BankBlockId;
  title: string;
  subtitle: string;
  subSections: BankSubSectionDef[];
}

export const BANK_WORKSPACE_BLOCKS: BankBlockDef[] = [
  {
    id: 'sucursal',
    title: 'Datos de sucursal',
    subtitle: 'Identificación, inmueble y personal',
    subSections: [
      { id: 1, label: 'Datos generales', shortLabel: 'Generales', description: 'Sucursal, SIRH, domicilio y perfil corporativo' },
      { id: 2, label: 'Características del inmueble', shortLabel: 'Inmueble', description: 'Superficies, aforo, salidas y alarmas' },
      { id: 5, label: 'Personal y brigadas', shortLabel: 'Personal', description: 'Titular UIPC, suplente y brigadistas' }
    ]
  },
  {
    id: 'riesgos',
    title: 'Riesgos y entorno',
    subtitle: 'Maps, accesibilidad y matrices',
    subSections: [
      { id: 3, label: 'Google Maps y riesgos circundantes', shortLabel: 'Maps', description: 'Coordenadas, 6 lugares cercanos y radio 200 m' },
      { id: 4, label: 'Accesibilidad y fotografías exteriores', shortLabel: 'Accesibilidad', description: 'Vista satelital con flechas, fachada y entorno' },
      { id: 8, label: 'Matrices y riesgo de incendio', shortLabel: 'Matrices', description: 'Matrices de peligro y cálculo NOM-002' }
    ]
  },
  {
    id: 'planos',
    title: 'Planos y equipos',
    subtitle: 'Croquis, inventarios y evidencias',
    subSections: [
      { id: 6, label: 'Editor de planos por capas', shortLabel: 'Planos', description: 'Plano arquitectónico, zonas, rutas y señales' },
      { id: 7, label: 'Inventarios y botiquines', shortLabel: 'Inventarios', description: 'Extintores, detectores, botiquines y salidas' },
      { id: 9, label: 'Evidencias fotográficas', shortLabel: 'Evidencias', description: 'Pegado directo de láminas y simulacro' }
    ]
  },
  {
    id: 'documentos',
    title: 'Documentación',
    subtitle: 'Anexos oficiales PDF / ZIP',
    subSections: [
      { id: 10, label: 'Documentos y anexos', shortLabel: 'Archivos', description: 'Carpetas por requisito, carga múltiple o ZIP' }
    ]
  },
  {
    id: 'revision',
    title: 'Revisión final',
    subtitle: 'Validación y descarga PIPC',
    subSections: [
      { id: 11, label: 'Validación y generación', shortLabel: 'Generar', description: 'Observaciones pendientes, vista previa y PDF' }
    ]
  }
];

export interface BlockProgressInfo {
  blockId: BankBlockId;
  status: BankBlockStatus;
  summaryText: string;
  errorsCount: number;
  warningsCount: number;
}

export interface WorkspaceProgressSummary {
  overallPercent: number;
  blocks: Record<BankBlockId, BlockProgressInfo>;
  issues: BankValidationIssue[];
  issuesByBlock: Record<BankBlockId, BankValidationIssue[]>;
  stats: {
    peopleCount: number;
    photosCount: number;
    docsCount: number;
    activeFolders: number;
    totalFolders: number;
    pendingIssuesCount: number;
  };
}

export function mapIssueToBlockAndSub(issue: BankValidationIssue): {
  blockId: BankBlockId;
  subId: number;
} {
  const s = issue.section.toLowerCase();
  if (s.includes('1.')) return { blockId: 'sucursal', subId: 1 };
  if (s.includes('2.')) return { blockId: 'sucursal', subId: 2 };
  if (s.includes('5.')) return { blockId: 'sucursal', subId: 5 };
  if (s.includes('3.')) return { blockId: 'riesgos', subId: 3 };
  if (s.includes('4.')) return { blockId: 'riesgos', subId: 4 };
  if (s.includes('8.')) return { blockId: 'riesgos', subId: 8 };
  if (s.includes('6.')) return { blockId: 'planos', subId: 6 };
  if (s.includes('7.')) return { blockId: 'planos', subId: 7 };
  if (s.includes('9.')) return { blockId: 'planos', subId: 9 };
  if (s.includes('10.')) return { blockId: 'documentos', subId: 10 };
  return { blockId: 'revision', subId: 11 };
}

export function computeWorkspaceProgress(data: BankPIPCData): WorkspaceProgressSummary {
  const issues = validateBankPIPCData(data);
  const issuesByBlock: Record<BankBlockId, BankValidationIssue[]> = {
    sucursal: [],
    riesgos: [],
    planos: [],
    documentos: [],
    revision: []
  };
  for (const iss of issues) {
    const { blockId } = mapIssueToBlockAndSub(iss);
    issuesByBlock[blockId].push(iss);
  }

  const peopleCount =
    (data.titularNombre?.trim() ? 1 : 0) +
    (data.suplenteNombre?.trim() ? 1 : 0) +
    data.personnel.filter((p) => p.name.trim()).length;

  const photosCount =
    (data.facadePhotoDataUrl ? 1 : 0) +
    (data.surroundingsPhotoDataUrl ? 1 : 0) +
    (data.accessibilitySateliteExportUrl ? 1 : 0) +
    data.generalEvidenceImages.length +
    data.pastedEvidenceP38.length +
    data.internalDrillPhotos.length +
    data.idEquipmentPhotos.length;

  const disabledSet = new Set(data.disabledDocumentSlots || []);
  const activeSlots = BANK_DOCUMENT_SLOTS.filter((s) => !disabledSet.has(s.id));
  const filledActiveFolders = activeSlots.filter((s) =>
    data.documents.some((d) => d.slotId === s.id && d.dataUrl)
  ).length;

  const needsReviewDocs = data.documents.filter((d) => !disabledSet.has(d.slotId) && d.needsReview).length;
  const missingUrlDocs = data.documents.filter((d) => !disabledSet.has(d.slotId) && !d.dataUrl).length;

  const errCount = (id: BankBlockId) => issuesByBlock[id].filter((i) => i.severity === 'error').length;
  const warnCount = (id: BankBlockId) => issuesByBlock[id].filter((i) => i.severity === 'warning').length;

  // Estado real de cada bloque
  const sucursalStarted = !!(data.sucursal.trim() || data.sirh.trim() || data.domicilio.trim() || peopleCount > 0);
  const sucursalStatus: BankBlockStatus =
    !sucursalStarted
      ? 'pendiente'
      : errCount('sucursal') === 0 && warnCount('sucursal') === 0
        ? 'completo'
        : 'en_proceso';

  const riesgosStarted = !!(
    data.nearbySixPlaces.length > 0 ||
    data.surroundingRisks.length > 0 ||
    data.facadePhotoDataUrl ||
    data.calleAcceso1Confirmed
  );
  const riesgosStatus: BankBlockStatus =
    !riesgosStarted
      ? 'pendiente'
      : errCount('riesgos') === 0 && warnCount('riesgos') === 0
        ? 'completo'
        : 'en_proceso';

  const exportedLayersCount = Object.values(data.exportedLayerImages || {}).filter(Boolean).length;
  const planosStarted = !!(
    data.planLevels.length > 0 ||
    data.extinguishers.length > 0 ||
    (data.botiquines?.items?.length || 0) > 0 ||
    data.pastedEvidenceP38.length > 0
  );
  const planosStatus: BankBlockStatus =
    !planosStarted
      ? 'pendiente'
      : data.planLevels.length > 0 && warnCount('planos') === 0 && errCount('planos') === 0
        ? 'completo'
        : 'en_proceso';

  const docStatus: BankBlockStatus =
    needsReviewDocs > 0 || missingUrlDocs > 0
      ? 'revision'
      : activeSlots.length === 0 || filledActiveFolders === activeSlots.length
        ? 'completo'
        : filledActiveFolders > 0
          ? 'en_proceso'
          : 'pendiente';

  const totalErrors = issues.filter((i) => i.severity === 'error').length;
  const revStatus: BankBlockStatus =
    totalErrors === 0 && sucursalStatus === 'completo'
      ? 'completo'
      : totalErrors > 0
        ? 'revision'
        : 'en_proceso';

  const blocks: Record<BankBlockId, BlockProgressInfo> = {
    sucursal: {
      blockId: 'sucursal',
      status: sucursalStatus,
      summaryText: `${peopleCount} persona${peopleCount === 1 ? '' : 's'} · ${data.superficieConstruida || '0'} m²`,
      errorsCount: errCount('sucursal'),
      warningsCount: warnCount('sucursal')
    },
    riesgos: {
      blockId: 'riesgos',
      status: riesgosStatus,
      summaryText: `${data.nearbySixPlaces.length}/6 lugares · Riesgo ${data.fireRiskGrade}`,
      errorsCount: errCount('riesgos'),
      warningsCount: warnCount('riesgos')
    },
    planos: {
      blockId: 'planos',
      status: planosStatus,
      summaryText: `${data.planLevels.length} plano(s) · ${exportedLayersCount} capa(s) · ${data.extinguishers.length} ext.`,
      errorsCount: errCount('planos'),
      warningsCount: warnCount('planos')
    },
    documentos: {
      blockId: 'documentos',
      status: docStatus,
      summaryText: `${filledActiveFolders}/${activeSlots.length} carpetas activas`,
      errorsCount: errCount('documentos'),
      warningsCount: warnCount('documentos')
    },
    revision: {
      blockId: 'revision',
      status: revStatus,
      summaryText: totalErrors === 0 ? 'Listo para generar' : `${totalErrors} pendiente(s) obligatorios`,
      errorsCount: totalErrors,
      warningsCount: issues.filter((i) => i.severity === 'warning').length
    }
  };

  // Avance ponderado real
  const scoreMap: Record<BankBlockStatus, number> = {
    completo: 1,
    en_proceso: 0.5,
    revision: 0.4,
    pendiente: 0
  };
  const coreBlocks: BankBlockId[] = ['sucursal', 'riesgos', 'planos', 'documentos'];
  const overallPercent = Math.round(
    (coreBlocks.reduce((acc, b) => acc + scoreMap[blocks[b].status], 0) / coreBlocks.length) * 100
  );

  return {
    overallPercent,
    blocks,
    issues,
    issuesByBlock,
    stats: {
      peopleCount,
      photosCount,
      docsCount: data.documents.length,
      activeFolders: activeSlots.length,
      totalFolders: BANK_DOCUMENT_SLOTS.length,
      pendingIssuesCount: issues.length
    }
  };
}

const LAST_STEP_PREFIX = 'pipc_bank_last_step_';

export function saveLastBankStep(key: string | number, blockId: BankBlockId, subId: number): void {
  try {
    localStorage.setItem(`${LAST_STEP_PREFIX}${key}`, JSON.stringify({ blockId, subId }));
  } catch {
    // ignore
  }
}

export function loadLastBankStep(key: string | number): { blockId: BankBlockId; subId: number } | null {
  try {
    const raw = localStorage.getItem(`${LAST_STEP_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.blockId && typeof parsed?.subId === 'number') return parsed;
  } catch {
    // ignore
  }
  return null;
}
