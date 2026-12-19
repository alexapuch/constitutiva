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

export const DEFAULT_BOTIQUIN_FIJO_DIMENSIONS = '37 cm de alto × 30 cm de largo × 8 cm de ancho';

export interface BotiquinRecord {
  id: string;
  category: BotiquinCategory;
  ubicacion: string;
  dimensions?: string;
  generalObservations?: string;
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
  defaultFijo: string;
  defaultPortatil: string;
}[] = [
  { name: 'Apósito de gasa simple estéril de 10 × 10 cm', unit: 'Piezas', mainUse: 'Cubrir heridas y control de sangrado', defaultFijo: '2', defaultPortatil: '2' },
  { name: 'Tela adhesiva de 2.5 cm × 5 m', unit: 'Rollo', mainUse: 'Fijación de material de curación', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Venda triangular de tela no tejida', unit: 'Pieza', mainUse: 'Cabestrillo y soporte', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Sobres de gasa estéril de 10 × 10 cm', unit: 'Sobres', mainUse: 'Limpieza y cobertura de heridas', defaultFijo: '10', defaultPortatil: '5' },
  { name: 'Sobre c/4 torundas de algodón', unit: 'Sobre', mainUse: 'Limpieza y antisepsia', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Paquete c/25 abatelenguas de madera', unit: 'Paquete', mainUse: 'Inmovilización y apoyo', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Vendas elásticas de 10 cm × 5 m', unit: 'Rollos', mainUse: 'Sujeción y soporte', defaultFijo: '2', defaultPortatil: '1' },
  { name: 'Vendas elásticas de 5 cm × 5 m', unit: 'Rollos', mainUse: 'Sujeción de heridas menores', defaultFijo: '2', defaultPortatil: '1' },
  { name: 'Férula de cartón de 7 × 35 cm', unit: 'Pieza', mainUse: 'Inmovilización temporal', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Curitas', unit: 'Piezas', mainUse: 'Heridas menores', defaultFijo: '20', defaultPortatil: '10' },
  { name: 'Paquetes de toallitas húmedas', unit: 'Paquetes', mainUse: 'Higiene y limpieza', defaultFijo: '4', defaultPortatil: '2' },
  { name: 'Frasco de alcohol en gel de 250 ml', unit: 'Frasco', mainUse: 'Higiene de manos', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Germisin espuma de 120 ml', unit: 'Frasco', mainUse: 'Antiséptico para heridas', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Antibenzil de 115 ml', unit: 'Frasco', mainUse: 'Antiséptico cutáneo', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Jabón quirúrgico de 120 ml', unit: 'Frasco', mainUse: 'Lavado y antisepsia de heridas', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Tijeras de botón', unit: 'Pieza', mainUse: 'Corte seguro de material de curación', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Termómetro de mercurio', unit: 'Pieza', mainUse: 'Toma de temperatura', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Paquete c/5 cubrebocas', unit: 'Paquete', mainUse: 'Protección respiratoria', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Guantes para exploración estéril grande', unit: 'Pares', mainUse: 'Protección frente a fluidos', defaultFijo: '5', defaultPortatil: '2' },
  { name: 'Micropore de 2.5 cm', unit: 'Rollo', mainUse: 'Fijación hipoalergénica', defaultFijo: '1', defaultPortatil: '1' },
  { name: 'Torniquete de hule de 2.5 cm × 50 cm', unit: 'Pieza', mainUse: 'Control de emergencia por personal capacitado', defaultFijo: '1', defaultPortatil: '1' }
];

export function createInitialBotiquinMaterials(
  category: BotiquinCategory = 'fijo'
): BotiquinMaterialItem[] {
  return BOTIQUIN_INITIAL_CATALOG.map((item, idx) => ({
    id: `mat-${idx}-${Math.random().toString(36).slice(2, 7)}`,
    name: item.name,
    quantity: category === 'portatil' ? item.defaultPortatil : item.defaultFijo,
    unit: item.unit,
    status: 'disponible',
    mainUse: item.mainUse,
    observations: '',
    isCustom: false
  }));
}

const LEGACY_BOTIQUIN_NAMES = [
  'guía de primeros auxilios',
  'guia de primeros auxilios',
  'bolsas para desechos',
  'barrera facial para rcp',
  'manta térmica',
  'manta termica',
  'compresas frías instantáneas',
  'compresas frias instantaneas',
  'guantes de nitrilo desechables',
  'apósitos estériles absorbentes',
  'apositos esteriles absorbentes',
  'apósitos no adherentes',
  'apositos no adherentes',
  'vendas de gasa de varios anchos',
  'solución salina estéril',
  'solucion salina esteril'
];

export function isLegacyBotiquinCatalog(materials?: BotiquinMaterialItem[]): boolean {
  if (!materials || materials.length === 0) return false;
  let hits = 0;
  for (const m of materials) {
    const n = (m.name || '').toLowerCase().trim();
    if (!m.isCustom && LEGACY_BOTIQUIN_NAMES.includes(n)) hits++;
  }
  return hits >= 2;
}

export function migrateLegacyBotiquinRecord(rec: BotiquinRecord): BotiquinRecord {
  if (!isLegacyBotiquinCatalog(rec.materials)) return rec;
  const customExtras = (rec.materials || []).filter((m) => m.isCustom);
  return {
    ...rec,
    dimensions:
      rec.category === 'fijo' && (!rec.dimensions || rec.dimensions === '40 cm de alto × 30 cm de ancho')
        ? DEFAULT_BOTIQUIN_FIJO_DIMENSIONS
        : rec.dimensions,
    materials: [...createInitialBotiquinMaterials(rec.category || 'fijo'), ...customExtras]
  };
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
    dimensions: category === 'fijo' ? DEFAULT_BOTIQUIN_FIJO_DIMENSIONS : '',
    confirmed,
    reviewDate: '',
    materials: createInitialBotiquinMaterials(category)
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
        materials: createInitialBotiquinMaterials(isPortatil ? 'portatil' : 'fijo')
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
  scheduleSaveBotiquinesToServer(docId, data);
}

const serverSaveTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function scheduleSaveBotiquinesToServer(
  docId: number | string,
  data: BotiquinesSectionData
): void {
  if (typeof window === 'undefined') return;
  const key = String(docId);
  const prevTimer = serverSaveTimers.get(key);
  if (prevTimer) clearTimeout(prevTimer);
  const timer = setTimeout(async () => {
    serverSaveTimers.delete(key);
    try {
      await fetch(`/api/documents/${encodeURIComponent(key)}/botiquines`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data })
      });
    } catch {
      // ignore offline/network errors; localStorage retains the data
    }
  }, 800);
  serverSaveTimers.set(key, timer);
}

export async function fetchBotiquinesFromServer(
  docId: number | string | null | undefined
): Promise<BotiquinesSectionData | null> {
  if (!docId || typeof window === 'undefined') return null;
  try {
    const res = await fetch(`/api/documents/${encodeURIComponent(String(docId))}/botiquines`);
    if (!res.ok) return null;
    const json = await res.json();
    if (json?.data && Array.isArray(json.data.items)) {
      try {
        localStorage.setItem(`${STORAGE_PREFIX}${docId}`, JSON.stringify(json.data));
      } catch {
        // ignore quota errors
      }
      return json.data as BotiquinesSectionData;
    }
  } catch {
    // ignore network errors
  }
  return null;
}
