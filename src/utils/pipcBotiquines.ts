import { EvidenciaFotograficaItem } from './generatePIPCPDF';

export type BotiquinCategory = 'fijo' | 'portatil';

export type BotiquinMaterialStatus =
  | 'disponible'
  | 'faltante'
  | 'insuficiente'
  | 'caducado'
  | 'deteriorado'
  | 'no_aplica'
  | 'pendiente';

export const BOTIQUIN_STATUS_LABELS: Record<BotiquinMaterialStatus, string> = {
  disponible: 'Disponible',
  faltante: 'Faltante',
  insuficiente: 'Insuficiente',
  caducado: 'Caducado',
  deteriorado: 'Deteriorado',
  no_aplica: 'No aplica',
  pendiente: 'Pendiente de verificar'
};

export interface BotiquinMaterialItem {
  id: string;
  name: string;
  quantity: string;
  unit: string;
  status: BotiquinMaterialStatus;
  mainUse: string;
  observations: string;
  isCustom?: boolean;
}

export interface BotiquinRecord {
  id: string;
  category: BotiquinCategory;
  ubicacion: string;
  sourceItemId?: string;
  sourceType?: 'equipo' | 'senaletica';
  confirmed: boolean;
  reviewDate: string;
  photoDataUrl?: string;
  recoveredPhotoDataUrl?: string;
  materials: BotiquinMaterialItem[];
}

export interface BotiquinesSectionData {
  items: BotiquinRecord[];
  noBotiquinesConfirmed?: boolean;
}

export const BOTIQUIN_INITIAL_CATALOG: {
  name: string;
  unit: string;
  mainUse: string;
}[] = [
  { name: 'Guantes de nitrilo desechables', unit: 'Pares', mainUse: 'Protección frente a fluidos' },
  { name: 'Gasas estériles de 10 × 10 cm', unit: 'Piezas', mainUse: 'Cubrir heridas y ejercer presión' },
  { name: 'Apósitos estériles absorbentes', unit: 'Piezas', mainUse: 'Control de sangrado' },
  { name: 'Apósitos no adherentes', unit: 'Piezas', mainUse: 'Protección de lesiones superficiales' },
  { name: 'Vendas de gasa de varios anchos', unit: 'Rollos', mainUse: 'Sujeción de apósitos' },
  { name: 'Vendas elásticas', unit: 'Rollos', mainUse: 'Soporte según capacitación' },
  { name: 'Vendas triangulares', unit: 'Piezas', mainUse: 'Cabestrillo y soporte' },
  { name: 'Curitas de tamaños variados', unit: 'Piezas', mainUse: 'Heridas menores' },
  { name: 'Cinta adhesiva médica', unit: 'Rollos', mainUse: 'Fijación de material' },
  { name: 'Solución salina estéril', unit: 'Frasco', mainUse: 'Irrigación de heridas menores' },
  { name: 'Tijeras de punta roma', unit: 'Pieza', mainUse: 'Corte de material de curación' },
  { name: 'Pinzas', unit: 'Pieza', mainUse: 'Manejo de material de curación' },
  { name: 'Barrera facial para RCP', unit: 'Pieza', mainUse: 'Ventilación por personal capacitado' },
  { name: 'Compresas frías instantáneas', unit: 'Piezas', mainUse: 'Lesiones leves' },
  { name: 'Manta térmica', unit: 'Pieza', mainUse: 'Protección térmica' },
  { name: 'Bolsas para desechos', unit: 'Piezas', mainUse: 'Manejo de residuos' },
  { name: 'Gel para higiene de manos', unit: 'Frasco', mainUse: 'Higiene de manos' },
  { name: 'Guía de primeros auxilios', unit: 'Pieza', mainUse: 'Consulta rápida' }
];

export function createInitialBotiquinMaterials(): BotiquinMaterialItem[] {
  return BOTIQUIN_INITIAL_CATALOG.map((item, idx) => ({
    id: `mat-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    name: item.name,
    quantity: '',
    unit: item.unit,
    status: 'pendiente',
    mainUse: item.mainUse,
    observations: '',
    isCustom: false
  }));
}

export function createEmptyBotiquinRecord(
  category: BotiquinCategory = 'fijo',
  ubicacion: string = '',
  confirmed: boolean = true
): BotiquinRecord {
  return {
    id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    category,
    ubicacion,
    confirmed,
    reviewDate: '',
    materials: createInitialBotiquinMaterials()
  };
}

export function isBotiquinEvidenciaItem(item: EvidenciaFotograficaItem): boolean {
  const lbl = (item.label || '').toLowerCase();
  if (item.signalType === 'botiquin') return true;
  return /botiqu[ií]n|primeros\s+auxilios/.test(lbl);
}

/**
 * Recupera automáticamente botiquines desde el inventario de señaléticas y equipos de emergencia,
 * preservando el contenido capturado previamente y evitando duplicar unidades.
 */
export function syncBotiquinesFromEvidencia(
  existing: BotiquinRecord[],
  evidenciaItems: EvidenciaFotograficaItem[]
): BotiquinRecord[] {
  const bySourceId = new Map<string, BotiquinRecord>();
  const manualItems: BotiquinRecord[] = [];

  for (const rec of existing) {
    if (rec.sourceItemId) {
      bySourceId.set(rec.sourceItemId, rec);
    } else {
      manualItems.push(rec);
    }
  }

  const syncedFromInventory: BotiquinRecord[] = [];
  const seenLocations = new Set<string>();

  for (const raw of evidenciaItems || []) {
    if (!isBotiquinEvidenciaItem(raw)) continue;
    const parsedQty = parseInt(String(raw.cantidad ?? '').trim(), 10);
    if (!isNaN(parsedQty) && parsedQty <= 0) continue;
    const qty = !isNaN(parsedQty) && parsedQty > 0 ? parsedQty : 1;

    const lbl = (raw.label || '').toLowerCase();
    const isPortatil = /port[aá]til|m[oó]vil/.test(lbl);
    const isSignalOnly =
      /se[ñn]al|letrero|rotulo|r[oó]tulo/.test(lbl) && !/equipo|f[ií]sico/.test(lbl);

    const slotPhotos = (raw.photoDataUrls || []).map((p) => p || '');
    const slotUbics = (raw.ubicacion || '').split('\n').map((s) => s.trim());

    for (let k = 0; k < qty; k++) {
      const sourceKey = `${raw.id}:u${k}`;
      const ubic = slotUbics[k] || (qty === 1 ? (raw.ubicacion || '').trim() : '') || '';
      const recoveredPhoto = slotPhotos[k] || (k === 0 ? raw.photoDataUrl : '') || '';
      const normKey = `${isPortatil ? 'P' : 'F'}::${ubic.toLowerCase().trim()}`;

      const prev = bySourceId.get(sourceKey);
      if (prev) {
        syncedFromInventory.push({
          ...prev,
          ubicacion: prev.ubicacion || ubic,
          recoveredPhotoDataUrl: recoveredPhoto || prev.recoveredPhotoDataUrl
        });
        if (ubic) seenLocations.add(normKey);
        continue;
      }

      // Evitar duplicar si ya existe una unidad recuperada en la misma ubicación exacta (ej. foto de señal + foto de equipo)
      if (ubic && seenLocations.has(normKey) && isSignalOnly) {
        continue;
      }
      if (ubic) seenLocations.add(normKey);

      syncedFromInventory.push({
        id: `bot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${k}`,
        category: isPortatil ? 'portatil' : 'fijo',
        ubicacion: ubic,
        sourceItemId: sourceKey,
        sourceType: isSignalOnly ? 'senaletica' : 'equipo',
        confirmed: !isSignalOnly,
        reviewDate: '',
        recoveredPhotoDataUrl: recoveredPhoto || undefined,
        materials: createInitialBotiquinMaterials()
      });
    }
  }

  return [...syncedFromInventory, ...manualItems];
}

export function getBotiquinReviewSummary(materials: BotiquinMaterialItem[]) {
  const counts = {
    disponible: 0,
    faltante: 0,
    insuficiente: 0,
    caducado: 0,
    deteriorado: 0,
    no_aplica: 0,
    pendiente: 0
  };
  for (const m of materials) {
    counts[m.status] = (counts[m.status] || 0) + 1;
  }
  return counts;
}

const STORAGE_PREFIX = 'pipc_botiquines_v1_';

export function loadBotiquinesForDoc(docId?: number | string | null): BotiquinesSectionData | null {
  if (!docId) return null;
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${docId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.items)) {
      return parsed as BotiquinesSectionData;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function saveBotiquinesForDoc(
  docId: number | string | null | undefined,
  data: BotiquinesSectionData
): void {
  if (!docId) return;
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${docId}`, JSON.stringify(data));
  } catch {
    // ignore quota errors
  }
}
