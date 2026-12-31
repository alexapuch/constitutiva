import {
  BANK_PROFILES,
  BankInstitutionId,
  BankMunicipalityId,
  BankPIPCData,
  MUNICIPALITY_PROFILES,
  createDefaultBankPIPCData,
  duplicateBankPIPCForNewYear
} from './pipcBankTypes';
import { computeWorkspaceProgress } from './bankPIPCProgress';
import {
  idbDeleteBranchMedia,
  idbLoadBranchMediaMap,
  idbSaveBranchMediaBatch
} from './bankMediaIDB';

export interface BankBranchRecord {
  id: string;
  commercialName: string;
  progressPercent: number;
  archived?: boolean;
  deletedAt?: string;
  summaryOnly?: boolean;
  updatedAt: string;
  data: BankPIPCData;
}

export const TRASH_RETENTION_DAYS = 15;
const TRASH_RETENTION_MS = TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export function getBranchDeletedAt(branch: BankBranchRecord): string | null {
  const raw = branch.deletedAt || (branch.data as (BankPIPCData & { __deletedAt?: string }) | undefined)?.__deletedAt;
  return typeof raw === 'string' && raw.trim() ? raw : null;
}

export function isBranchInTrash(branch: BankBranchRecord): boolean {
  return Boolean(getBranchDeletedAt(branch));
}

export function getTrashDaysRemaining(branch: BankBranchRecord): number {
  const deletedAt = getBranchDeletedAt(branch);
  if (!deletedAt) return TRASH_RETENTION_DAYS;
  const elapsed = Date.now() - new Date(deletedAt).getTime();
  if (Number.isNaN(elapsed)) return TRASH_RETENTION_DAYS;
  return Math.max(0, Math.ceil((TRASH_RETENTION_MS - elapsed) / (24 * 60 * 60 * 1000)));
}

export function isBranchExpiredInTrash(branch: BankBranchRecord): boolean {
  const deletedAt = getBranchDeletedAt(branch);
  if (!deletedAt) return false;
  const ts = new Date(deletedAt).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts >= TRASH_RETENTION_MS;
}

export function moveBranchToTrash(branch: BankBranchRecord): BankBranchRecord {
  const now = new Date().toISOString();
  return {
    ...branch,
    deletedAt: now,
    updatedAt: now,
    data: {
      ...branch.data,
      ...({ __deletedAt: now } as Record<string, unknown>)
    } as BankPIPCData
  };
}

export function restoreBranchFromTrash(branch: BankBranchRecord): BankBranchRecord {
  const nextData = { ...branch.data } as BankPIPCData & { __deletedAt?: string };
  delete nextData.__deletedAt;
  return {
    ...branch,
    deletedAt: undefined,
    updatedAt: new Date().toISOString(),
    data: nextData
  };
}

const BRANCHES_STORAGE_KEY = 'pipc_bank_branches_v1';
const BRANCHES_SUMMARY_CACHE_KEY = 'pipc_bank_branches_summary_v1';
export const LOCAL_ONLY_MODE_KEY = 'pipc_local_only_mode';

export function isLocalOnlyMode(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(LOCAL_ONLY_MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setLocalOnlyMode(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LOCAL_ONLY_MODE_KEY, enabled ? '1' : '0');
    }
  } catch {
    // ignore storage quota/privacy errors
  }
}

// Caché en memoria de archivos binarios pesados (PDFs/ZIPs) por sucursal durante la sesión actual
const sessionDocFiles = new Map<string, Map<string, string>>();
// Registro de huellas de imágenes ya sincronizadas con la nube para evitar resubidas repetidas
const uploadedCloudMediaSig = new Map<string, string>();
// Registro de la última huella JSON enviada por PUT /api/bank-branches/:id (evita envíos idénticos)
const lastSyncedJsonSig = new Map<string, string>();

function mediaSignature(dataUrl: string): string {
  return `${dataUrl.length}:${dataUrl.slice(0, 32)}:${dataUrl.slice(-24)}`;
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; contentType: string } | null {
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
  if (!match) return null;
  const contentType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  const binary = atob(match[2]);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return { blob: new Blob([bytes], { type: contentType }), contentType };
}

let cloudUploadChain: Promise<void> = Promise.resolve();
function queueCloudMediaUpload(
  branchId: string,
  entries: [string, string][],
  options?: { force?: boolean }
) {
  if (isLocalOnlyMode() && !options?.force) return;
  const toUpload = entries.filter(([key, val]) => {
    if (!val || !val.startsWith('data:image/')) return false;
    const fullKey = `${branchId}::${key}`;
    const sig = mediaSignature(val);
    return uploadedCloudMediaSig.get(fullKey) !== sig;
  });
  if (toUpload.length === 0) return;

  cloudUploadChain = cloudUploadChain
    .then(async () => {
      for (const [key, dataUrl] of toUpload) {
        if (isLocalOnlyMode() && !options?.force) break;
        const fullKey = `${branchId}::${key}`;
        const sig = mediaSignature(dataUrl);
        if (uploadedCloudMediaSig.get(fullKey) === sig) continue;
        try {
          const parsed = dataUrlToBlob(dataUrl);
          if (parsed) {
            // 1) Pedir URL firmada de subida (payload JSON diminuto a Vercel)
            const signRes = await fetch(
              `/api/bank-branches/${encodeURIComponent(branchId)}/media/upload-url`,
              {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ key, contentType: parsed.contentType })
              }
            );
            if (signRes.ok) {
              const signJson = await signRes.json().catch(() => null);
              if (signJson?.success && signJson.signedUrl) {
                // 2) Subir binario directo a Supabase Storage (0 bytes de imagen por Vercel)
                const putRes = await fetch(signJson.signedUrl, {
                  method: 'PUT',
                  headers: { 'Content-Type': parsed.contentType },
                  body: parsed.blob
                });
                if (putRes.ok) {
                  uploadedCloudMediaSig.set(fullKey, sig);
                  continue;
                }
                console.warn(
                  `[BankMedia] Falló PUT directo a Supabase signedUrl (${putRes.status}) para "${key}". Usando fallback POST /media.`
                );
              } else {
                console.warn(
                  `[BankMedia] Endpoint /media/upload-url no devolvió signedUrl válida para "${key}". Usando fallback POST /media.`
                );
              }
            } else {
              console.warn(
                `[BankMedia] Falló POST /media/upload-url (${signRes.status}) para "${key}". Usando fallback POST /media.`
              );
            }
          }
          // 3) Fallback al endpoint anterior solo si la URL firmada directa falla
          const res = await fetch(`/api/bank-branches/${encodeURIComponent(branchId)}/media`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ key, dataUrl })
          });
          if (res.ok) {
            const j = await res.json().catch(() => null);
            if (j?.success) uploadedCloudMediaSig.set(fullKey, sig);
          }
        } catch {
          // ignore network errors; local IDB still preserves the photo
        }
      }
    })
    .catch(() => {});
}

export function clearSessionDocumentBinaries(docIds?: string[]) {
  if (!docIds || docIds.length === 0) {
    for (const branchFiles of sessionDocFiles.values()) {
      for (const k of Array.from(branchFiles.keys())) {
        if (
          !k.startsWith('img_') &&
          !k.startsWith('layer_') &&
          !k.startsWith('plan_') &&
          !k.startsWith('bot_') &&
          !k.startsWith('botrec_') &&
          !k.startsWith('risk_') &&
          k !== 'satelite_map' &&
          k !== 'acc_satelite' &&
          k !== 'facade_photo' &&
          k !== 'surroundings_photo' &&
          k !== 'croquis_200m'
        ) {
          branchFiles.delete(k);
        }
      }
    }
    return;
  }
  const idSet = new Set(docIds);
  for (const branchFiles of sessionDocFiles.values()) {
    for (const id of idSet) {
      branchFiles.delete(id);
    }
  }
}

export function stripHeavyDocBinaries(
  branchId: string,
  data: BankPIPCData,
  _maxBytes = 2_400_000,
  options?: { alwaysStripImages?: boolean; forceCloudUpload?: boolean; skipCloudUpload?: boolean }
): BankPIPCData {
  if (!sessionDocFiles.has(branchId)) {
    sessionDocFiles.set(branchId, new Map());
  }
  const branchFiles = sessionDocFiles.get(branchId)!;
  for (const doc of data.documents || []) {
    if (doc.dataUrl) {
      branchFiles.set(doc.id, doc.dataUrl);
    }
  }
  const idbEntries: [string, string][] = [];
  const cacheMedia = (key: string, val?: string) => {
    if (val) {
      branchFiles.set(key, val);
      idbEntries.push([key, val]);
    }
  };
  const cacheArr = (arr?: { id: string; dataUrl?: string }[]) => {
    for (const it of arr || []) {
      if (it.dataUrl) cacheMedia(`img_${it.id}`, it.dataUrl);
    }
  };
  cacheArr(data.pastedEvidenceP38);
  cacheArr(data.generalEvidenceImages);
  cacheArr(data.instructivosImages);
  cacheArr(data.internalDrillPhotos);
  cacheArr(data.idEquipmentPhotos);
  cacheArr(data.exitPhotos);
  cacheArr(data.smokeDetectorPhotos);
  cacheArr(data.extinguisherPhotos);
  cacheArr(data.meetingPointPhotos);
  for (const [k, v] of Object.entries(data.exportedLayerImages || {})) {
    if (v) branchFiles.set(`layer_${k}`, v);
  }
  for (const lvl of data.planLevels || []) {
    if (lvl.imageDataUrl) cacheMedia(`plan_${lvl.id}`, lvl.imageDataUrl);
  }
  cacheMedia('satelite_map', data.sateliteMapDataUrl);
  cacheMedia('acc_satelite', data.accessibilitySateliteExportUrl);
  cacheMedia('facade_photo', data.facadePhotoDataUrl);
  cacheMedia('surroundings_photo', data.surroundingsPhotoDataUrl);
  cacheMedia('croquis_200m', data.croquis200mDataUrl);
  for (const b of data.botiquines?.items || []) {
    cacheMedia(`bot_${b.id}`, b.photoDataUrl);
    cacheMedia(`botrec_${b.id}`, b.recoveredPhotoDataUrl);
  }
  for (let i = 0; i < (data.surroundingRisks || []).length; i++) {
    const rk = data.surroundingRisks[i];
    if (rk?.photoUri && rk.photoUri.startsWith('data:')) {
      cacheMedia(`risk_${i}_${rk.name || ''}`, rk.photoUri);
    }
  }
  if (idbEntries.length > 0) {
    // Persistir imágenes y planos en IndexedDB (sobrevive recargas y nuevos deploys)
    void idbSaveBranchMediaBatch(branchId, idbEntries);
    // Respaldar imágenes directo a Supabase Storage (salvo que esté activo Modo Local)
    if (!options?.skipCloudUpload) {
      queueCloudMediaUpload(branchId, idbEntries, { force: options?.forceCloudUpload });
    }
  }

  let candidate: BankPIPCData = {
    ...data,
    documents: (data.documents || []).map((d) => ({
      ...d,
      dataUrl: undefined
    }))
  };

  // Siempre limpiar dataUrl / base64 de imágenes, planos y capas para el payload JSON hacia Vercel
  // (las imágenes viven en IndexedDB + sessionDocFiles + Supabase Storage).
  const shouldStripImages = options?.alwaysStripImages !== false;
  if (!shouldStripImages && JSON.stringify(candidate).length <= _maxBytes) return candidate;

  const stripImgs = <T extends { dataUrl?: string }>(arr: T[]): T[] =>
    arr.map((it) => ({ ...it, dataUrl: undefined }));

  candidate = {
    ...candidate,
    exportedLayerImages: {},
    pastedEvidenceP38: stripImgs(candidate.pastedEvidenceP38 || []),
    generalEvidenceImages: stripImgs(candidate.generalEvidenceImages || []),
    instructivosImages: stripImgs(candidate.instructivosImages || []),
    internalDrillPhotos: stripImgs(candidate.internalDrillPhotos || []),
    idEquipmentPhotos: stripImgs(candidate.idEquipmentPhotos || []),
    exitPhotos: stripImgs(candidate.exitPhotos || []),
    smokeDetectorPhotos: stripImgs(candidate.smokeDetectorPhotos || []),
    extinguisherPhotos: stripImgs(candidate.extinguisherPhotos || []),
    meetingPointPhotos: stripImgs(candidate.meetingPointPhotos || []),
    surroundingRisks: (candidate.surroundingRisks || []).map((rk) =>
      rk?.photoUri && rk.photoUri.startsWith('data:')
        ? { ...rk, photoUri: '' }
        : rk
    ),
    botiquines: candidate.botiquines
      ? {
          ...candidate.botiquines,
          items: (candidate.botiquines.items || []).map((b) => ({
            ...b,
            photoDataUrl: undefined,
            recoveredPhotoDataUrl: undefined
          }))
        }
      : candidate.botiquines,
    sateliteMapDataUrl: candidate.sateliteMapDataUrl?.startsWith('data:') ? undefined : candidate.sateliteMapDataUrl,
    accessibilitySateliteExportUrl: candidate.accessibilitySateliteExportUrl?.startsWith('data:') ? undefined : candidate.accessibilitySateliteExportUrl,
    facadePhotoDataUrl: candidate.facadePhotoDataUrl?.startsWith('data:') ? undefined : candidate.facadePhotoDataUrl,
    surroundingsPhotoDataUrl: candidate.surroundingsPhotoDataUrl?.startsWith('data:') ? undefined : candidate.surroundingsPhotoDataUrl,
    croquis200mDataUrl: candidate.croquis200mDataUrl?.startsWith('data:') ? undefined : candidate.croquis200mDataUrl,
    planLevels: (candidate.planLevels || []).map((lvl) => ({
      ...lvl,
      imageDataUrl: lvl.imageDataUrl?.startsWith('data:') ? '' : lvl.imageDataUrl
    }))
  };

  return candidate;
}

export function hydrateSessionDocBinaries(branchId: string, data: BankPIPCData): BankPIPCData {
  const branchFiles = sessionDocFiles.get(branchId);
  if (!branchFiles) return data;
  const rehydrateArr = <T extends { id: string; dataUrl?: string }>(arr: T[]): T[] =>
    (arr || []).map((it) => ({
      ...it,
      dataUrl: it.dataUrl || branchFiles.get(`img_${it.id}`)
    }));
  const nextLayers = { ...(data.exportedLayerImages || {}) };
  for (const [k, v] of branchFiles.entries()) {
    if (k.startsWith('layer_')) {
      const layerKey = k.slice(6) as keyof typeof nextLayers;
      if (!nextLayers[layerKey]) nextLayers[layerKey] = v;
    }
  }
  return {
    ...data,
    exportedLayerImages: nextLayers,
    sateliteMapDataUrl: data.sateliteMapDataUrl || branchFiles.get('satelite_map'),
    accessibilitySateliteExportUrl: data.accessibilitySateliteExportUrl || branchFiles.get('acc_satelite'),
    facadePhotoDataUrl: data.facadePhotoDataUrl || branchFiles.get('facade_photo'),
    surroundingsPhotoDataUrl: data.surroundingsPhotoDataUrl || branchFiles.get('surroundings_photo'),
    croquis200mDataUrl: data.croquis200mDataUrl || branchFiles.get('croquis_200m'),
    planLevels: (data.planLevels || []).map((lvl) => ({
      ...lvl,
      imageDataUrl: lvl.imageDataUrl || branchFiles.get(`plan_${lvl.id}`) || ''
    })),
    botiquines: data.botiquines
      ? {
          ...data.botiquines,
          items: (data.botiquines.items || []).map((b) => ({
            ...b,
            photoDataUrl: b.photoDataUrl || branchFiles.get(`bot_${b.id}`),
            recoveredPhotoDataUrl: b.recoveredPhotoDataUrl || branchFiles.get(`botrec_${b.id}`)
          }))
        }
      : data.botiquines,
    pastedEvidenceP38: rehydrateArr(data.pastedEvidenceP38 || []),
    generalEvidenceImages: rehydrateArr(data.generalEvidenceImages || []),
    instructivosImages: rehydrateArr(data.instructivosImages || []),
    internalDrillPhotos: rehydrateArr(data.internalDrillPhotos || []),
    idEquipmentPhotos: rehydrateArr(data.idEquipmentPhotos || []),
    exitPhotos: rehydrateArr(data.exitPhotos || []),
    smokeDetectorPhotos: rehydrateArr(data.smokeDetectorPhotos || []),
    extinguisherPhotos: rehydrateArr(data.extinguisherPhotos || []),
    meetingPointPhotos: rehydrateArr(data.meetingPointPhotos || []),
    surroundingRisks: (data.surroundingRisks || []).map((rk, i) => ({
      ...rk,
      photoUri: rk?.photoUri || branchFiles.get(`risk_${i}_${rk?.name || ''}`) || ''
    })),
    documents: (data.documents || []).map((d) => ({
      ...d,
      dataUrl: d.dataUrl || branchFiles.get(d.id)
    }))
  };
}

export async function hydrateBranchMediaFromIDB(
  branchId: string,
  data: BankPIPCData
): Promise<BankPIPCData> {
  const idbMap = await idbLoadBranchMediaMap(branchId);
  if (!sessionDocFiles.has(branchId)) {
    sessionDocFiles.set(branchId, new Map());
  }
  const branchFiles = sessionDocFiles.get(branchId)!;
  for (const [k, v] of idbMap.entries()) {
    if (!branchFiles.has(k)) {
      branchFiles.set(k, v);
    }
  }

  // Reconciliar en la nube (Supabase Storage):
  // - Descargar fotos faltantes en este dispositivo (ej. iPhone recibe fotos de PC)
  // - Subir fotos existentes localmente que aún no estén en la nube (sin borrar nada)
  try {
    const listRes = await fetch(`/api/bank-branches/${encodeURIComponent(branchId)}/media`);
    if (listRes.ok) {
      const listJson = await listRes.json().catch(() => null);
      const remoteItems: { key: string; file: string; signedUrl?: string }[] = Array.isArray(listJson?.keys)
        ? listJson.keys
        : [];
      const remoteKeySet = new Set(remoteItems.map((it) => it.key));

      const blobToDataUrl = (blob: Blob): Promise<string> =>
        new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(reader.error || new Error('FileReader failed'));
          reader.readAsDataURL(blob);
        });

      // 1) Descargar fotos que están en la nube y faltan en este dispositivo
      // Preferir signedUrl directo desde Supabase Storage (0 bytes en Vercel Fast Origin Transfer).
      const missingLocally = remoteItems.filter((it) => !branchFiles.has(it.key));
      const downloadedForIdb: [string, string][] = [];
      for (const item of missingLocally) {
        try {
          let dataUrl = '';
          if (item.signedUrl) {
            const directRes = await fetch(item.signedUrl);
            if (directRes.ok) {
              const blob = await directRes.blob();
              if (blob.type.startsWith('image/') || blob.size > 0) {
                dataUrl = await blobToDataUrl(blob);
              }
            }
          }
          if (!dataUrl || !dataUrl.startsWith('data:image/')) {
            const dlRes = await fetch(
              `/api/bank-branches/${encodeURIComponent(branchId)}/media/${encodeURIComponent(item.file)}`
            );
            if (!dlRes.ok) continue;
            const dlJson = await dlRes.json().catch(() => null);
            if (dlJson?.dataUrl && typeof dlJson.dataUrl === 'string') {
              dataUrl = dlJson.dataUrl;
            }
          }
          if (dataUrl && dataUrl.startsWith('data:image/')) {
            branchFiles.set(item.key, dataUrl);
            uploadedCloudMediaSig.set(`${branchId}::${item.key}`, mediaSignature(dataUrl));
            downloadedForIdb.push([item.key, dataUrl]);
          }
        } catch {
          // continue downloading remaining photos
        }
      }
      if (downloadedForIdb.length > 0) {
        void idbSaveBranchMediaBatch(branchId, downloadedForIdb);
      }

      // 2) Subir fotos locales existentes que aún no están en la nube
      const missingInCloud: [string, string][] = [];
      for (const [k, v] of branchFiles.entries()) {
        if (v && v.startsWith('data:image/') && !remoteKeySet.has(k)) {
          missingInCloud.push([k, v]);
        }
      }
      if (missingInCloud.length > 0) {
        queueCloudMediaUpload(branchId, missingInCloud);
      }
    }
  } catch {
    // Offline or storage unavailable: local IDB photos remain intact
  }

  return hydrateSessionDocBinaries(branchId, data);
}

export function loadBranchesLocal(): BankBranchRecord[] {
  try {
    const raw = localStorage.getItem(BRANCHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.map((b: BankBranchRecord) => ({
        ...b,
        data: hydrateSessionDocBinaries(b.id, b.data)
      }));
    }
  } catch {
    // ignore
  }
  return [];
}

function writeBranchesLocal(records: BankBranchRecord[]): void {
  try {
    const slim = records.map((r) => ({
      ...r,
      data: stripHeavyDocBinaries(r.id, r.data, 1_000_000)
    }));
    localStorage.setItem(BRANCHES_STORAGE_KEY, JSON.stringify(slim));
  } catch {
    // Fallback si localStorage está cerca de su cuota (~5 MB)
    try {
      const compact = records.map((r) => ({
        ...r,
        data: stripHeavyDocBinaries(r.id, r.data, 150_000)
      }));
      localStorage.setItem(BRANCHES_STORAGE_KEY, JSON.stringify(compact));
    } catch {
      // ignore quota errors; cloud sync still runs
    }
  }
}

export function saveBranchLocal(record: BankBranchRecord): BankBranchRecord[] {
  const list = loadBranchesLocal();
  const idx = list.findIndex((r) => r.id === record.id);
  const progress = computeWorkspaceProgress(record.data);
  const profile = BANK_PROFILES[record.data.bankId] || BANK_PROFILES.banamex;
  const nextRec: BankBranchRecord = {
    ...record,
    commercialName: profile.commercialNameFormat(record.data.sucursal, record.data.sirh),
    progressPercent: progress.overallPercent,
    updatedAt: new Date().toISOString()
  };
  const updated =
    idx >= 0
      ? list.map((r, i) => (i === idx ? nextRec : r))
      : [nextRec, ...list];
  writeBranchesLocal(updated);
  return updated;
}

export function deleteBranchLocal(branchId: string): BankBranchRecord[] {
  const list = loadBranchesLocal().filter((r) => r.id !== branchId);
  sessionDocFiles.delete(branchId);
  lastSyncedJsonSig.delete(branchId);
  for (const k of Array.from(uploadedCloudMediaSig.keys())) {
    if (k.startsWith(`${branchId}::`)) uploadedCloudMediaSig.delete(k);
  }
  void idbDeleteBranchMedia(branchId);
  writeBranchesLocal(list);
  return list;
}

/**
 * Reemplaza la caché local (sucursales + summaryCache) con la lista autoritativa
 * sincronizada desde Supabase, limpiando sucursales fantasma eliminadas en otro dispositivo.
 */
export function replaceBranchesLocal(branches: BankBranchRecord[]): void {
  const localIds = new Set(branches.map((b) => b.id));
  for (const existing of loadBranchesLocal()) {
    if (!localIds.has(existing.id)) {
      sessionDocFiles.delete(existing.id);
      lastSyncedJsonSig.delete(existing.id);
      for (const k of Array.from(uploadedCloudMediaSig.keys())) {
        if (k.startsWith(`${existing.id}::`)) uploadedCloudMediaSig.delete(k);
      }
      void idbDeleteBranchMedia(existing.id);
    }
  }
  saveSummaryCacheLocal(branches);
  writeBranchesLocal(branches.filter((b) => !b.summaryOnly));
}

export function createNewBankBranch(params: {
  bankId: BankInstitutionId;
  municipalityId: BankMunicipalityId;
  sucursal: string;
  sirh: string;
  ejercicio: string;
}): BankBranchRecord {
  const id = `bank_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const fresh = createDefaultBankPIPCData(null, []);
  const profile = BANK_PROFILES[params.bankId] || BANK_PROFILES.banamex;
  const mun = MUNICIPALITY_PROFILES[params.municipalityId] || MUNICIPALITY_PROFILES.merida;

  const data: BankPIPCData = {
    ...fresh,
    bankId: params.bankId,
    municipalityId: params.municipalityId,
    sucursal: params.sucursal.trim().toUpperCase(),
    sirh: params.sirh.trim().toUpperCase(),
    ejercicio: params.ejercicio.trim() || String(new Date().getFullYear()),
    municipio: mun.name.replace(/\s*\(.*\)$/, ''),
    estado: mun.state,
    razonSocial: profile.razonSocial,
    giro: profile.giro,
    descripcionActividades: profile.descripcionActividades,
    telefonoInstitucional: profile.telefonoInstitucional,
    horario: profile.horario,
    representanteLegal: profile.representanteLegalDefault,
    responsableElaboracion: profile.responsableElaboracionDefault,
    areas: profile.areasBase.map((a) => ({ ...a })),
    alarmasP12: profile.alarmasP12Default,
    alarmasP16: profile.alarmasP16Default,
    emergencyAccessNote: profile.emergencyAccessNoteDefault,
    surroundingsCaption: profile.surroundingsCaptionDefault,
    // Coordenadas inicialmente limpias para que el usuario ingrese o pegue las suyas
    coordsInput: ''
  };

  const progress = computeWorkspaceProgress(data);
  return {
    id,
    commercialName: profile.commercialNameFormat(data.sucursal, data.sirh),
    progressPercent: progress.overallPercent,
    archived: false,
    updatedAt: new Date().toISOString(),
    data
  };
}

export function duplicateBranchRecord(
  source: BankBranchRecord,
  nextEjercicio: string
): BankBranchRecord {
  const id = `bank_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const dupData = duplicateBankPIPCForNewYear(source.data, nextEjercicio);
  const progress = computeWorkspaceProgress(dupData);
  const profile = BANK_PROFILES[dupData.bankId] || BANK_PROFILES.banamex;
  return {
    id,
    commercialName: profile.commercialNameFormat(dupData.sucursal, dupData.sirh),
    progressPercent: progress.overallPercent,
    archived: false,
    updatedAt: new Date().toISOString(),
    data: dupData
  };
}

let prefetchedCloudBranches: BankBranchRecord[] | null = null;
let prefetchInFlight: Promise<BankBranchRecord[]> | null = null;

function saveSummaryCacheLocal(branches: BankBranchRecord[]) {
  try {
    const slim = branches.map((b) => ({
      id: b.id,
      commercialName: b.commercialName,
      progressPercent: b.progressPercent,
      archived: Boolean(b.archived),
      deletedAt: b.deletedAt,
      updatedAt: b.updatedAt,
      bankId: b.data?.bankId || 'banamex',
      municipalityId: b.data?.municipalityId || 'merida',
      sucursal: b.data?.sucursal || b.commercialName,
      sirh: b.data?.sirh || '',
      ejercicio: b.data?.ejercicio || '2026',
      municipio: b.data?.municipio || 'Mérida'
    }));
    localStorage.setItem(BRANCHES_SUMMARY_CACHE_KEY, JSON.stringify(slim));
  } catch {
    // ignore storage quota
  }
}

export function loadSummaryCacheLocal(): BankBranchRecord[] {
  try {
    const raw = localStorage.getItem(BRANCHES_SUMMARY_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r: any) => r?.id)
      .map((r: any) => {
        const bankId = (r.bankId || 'banamex') as BankInstitutionId;
        const munId = (r.municipalityId || 'merida') as BankMunicipalityId;
        return {
          id: String(r.id),
          commercialName: String(r.commercialName || r.sucursal || 'Sucursal'),
          progressPercent: Number(r.progressPercent || 0),
          archived: Boolean(r.archived),
          deletedAt: typeof r.deletedAt === 'string' ? r.deletedAt : undefined,
          summaryOnly: true,
          updatedAt: String(r.updatedAt || new Date().toISOString()),
          data: {
            ...createDefaultBankPIPCData(null, []),
            bankId,
            municipalityId: munId,
            sucursal: String(r.sucursal || r.commercialName || 'Sucursal'),
            sirh: String(r.sirh || ''),
            ejercicio: String(r.ejercicio || '2026'),
            municipio: String(r.municipio || MUNICIPALITY_PROFILES[munId]?.name || 'Mérida'),
            ...(r.deletedAt ? { __deletedAt: r.deletedAt } : {})
          } as BankPIPCData
        };
      });
  } catch {
    return [];
  }
}

export function getPrefetchedCloudBranches(): BankBranchRecord[] | null {
  return prefetchedCloudBranches;
}

export function prefetchBankBranchesList(): Promise<BankBranchRecord[]> {
  if (prefetchInFlight) return prefetchInFlight;
  prefetchInFlight = fetchBranchesFromServer()
    .then(({ branches }) => {
      if (branches.length > 0) {
        prefetchedCloudBranches = branches;
        saveSummaryCacheLocal(branches);
      }
      return branches;
    })
    .catch(() => [])
    .finally(() => {
      prefetchInFlight = null;
    });
  return prefetchInFlight;
}

export async function fetchBranchesFromServer(): Promise<{
  branches: BankBranchRecord[];
  missingTable?: boolean;
}> {
  const attempt = async () => {
    const res = await fetch('/api/bank-branches', { cache: 'no-store' });
    if (!res.ok) return null;
    return res.json();
  };
  try {
    let json = await attempt().catch(() => null);
    if (!json) {
      // Reintento corto para iPhone/móvil al despertar del fondo o cambiar de red
      await new Promise((r) => setTimeout(r, 350));
      json = await attempt().catch(() => null);
    }
    if (!json) return { branches: [] };
    if (json?.missingTable) return { branches: [], missingTable: true };
    const rows = Array.isArray(json?.branches) ? json.branches : [];
    const mapped: BankBranchRecord[] = rows
      .filter((r: any) => r?.id)
      .map((r: any) => {
        const hasFullData = Boolean(r.data && typeof r.data === 'object');
        const rawDeletedAt =
          typeof r.deleted_at === 'string' && r.deleted_at.trim()
            ? r.deleted_at
            : typeof r.data?.__deletedAt === 'string'
              ? r.data.__deletedAt
              : undefined;
        const bankId = (r.bank_id || r.data?.bankId || 'banamex') as BankInstitutionId;
        const munId = (r.municipality_id || r.data?.municipalityId || 'merida') as BankMunicipalityId;
        const stubData = hasFullData
          ? hydrateSessionDocBinaries(String(r.id), r.data as BankPIPCData)
          : ({
              ...createDefaultBankPIPCData(null, []),
              bankId,
              municipalityId: munId,
              sucursal: String(r.commercial_name || 'Sucursal'),
              sirh: String(r.sirh || ''),
              ejercicio: String(r.ejercicio || '2026'),
              municipio: MUNICIPALITY_PROFILES[munId]?.name || 'Mérida',
              ...(rawDeletedAt ? { __deletedAt: rawDeletedAt } : {})
            } as BankPIPCData);
        return {
          id: String(r.id),
          commercialName: String(r.commercial_name || stubData.sucursal || 'Sucursal'),
          progressPercent: Number(r.progress_percent || 0),
          archived: Boolean(r.archived),
          deletedAt: rawDeletedAt,
          summaryOnly: !hasFullData,
          updatedAt: String(r.updated_at || new Date().toISOString()),
          data: stubData
        };
      });
    if (mapped.length > 0) {
      prefetchedCloudBranches = mapped;
      saveSummaryCacheLocal(mapped);
    }
    return { branches: mapped };
  } catch {
    return { branches: [] };
  }
}

export async function fetchBranchByIdFromServer(id: string): Promise<BankBranchRecord | null> {
  try {
    const res = await fetch(`/api/bank-branches/${encodeURIComponent(id)}`);
    if (!res.ok) return null;
    const json = await res.json();
    const r = json?.branch;
    if (!r?.id || !r?.data) return null;
    const rawDeletedAt = typeof r.data?.__deletedAt === 'string' ? r.data.__deletedAt : undefined;
    return {
      id: String(r.id),
      commercialName: String(r.commercial_name || r.data?.sucursal || 'Sucursal'),
      progressPercent: Number(r.progress_percent || 0),
      archived: Boolean(r.archived),
      deletedAt: rawDeletedAt,
      summaryOnly: false,
      updatedAt: String(r.updated_at || new Date().toISOString()),
      data: hydrateSessionDocBinaries(String(r.id), r.data as BankPIPCData)
    };
  } catch {
    return null;
  }
}

export async function syncBranchToServer(
  record: BankBranchRecord,
  options?: { force?: boolean }
): Promise<'saved' | 'local_only' | 'error'> {
  if (isLocalOnlyMode() && !options?.force) {
    return 'local_only';
  }
  const slimRecord: BankBranchRecord = {
    ...record,
    data: stripHeavyDocBinaries(record.id, record.data, 2_400_000, {
      alwaysStripImages: true,
      forceCloudUpload: options?.force
    })
  };
  const body = JSON.stringify({ record: slimRecord });

  // Si el JSON limpio (sin base64) no cambió desde el último envío exitoso, evitar el PUT
  if (!options?.force && lastSyncedJsonSig.get(record.id) === body) {
    return 'saved';
  }

  try {
    const res = await fetch(`/api/bank-branches/${encodeURIComponent(record.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      // keepalive en navegadores falla si el body supera 64 KB
      keepalive: body.length <= 60_000,
      body
    });
    if (!res.ok) return 'error';
    const json = await res.json();
    if (json?.missingTable) return 'local_only';
    if (json?.success) {
      lastSyncedJsonSig.set(record.id, body);
      return 'saved';
    }
    return 'error';
  } catch {
    return 'error';
  }
}

export async function syncBranchNow(
  record: BankBranchRecord
): Promise<'saved' | 'local_only' | 'error'> {
  // Asegurar que también se suban fotos guardadas en sessionDocFiles durante Modo Local
  const branchFiles = sessionDocFiles.get(record.id);
  if (branchFiles) {
    const imgEntries: [string, string][] = [];
    for (const [k, v] of branchFiles.entries()) {
      if (v && v.startsWith('data:image/')) imgEntries.push([k, v]);
    }
    if (imgEntries.length > 0) {
      queueCloudMediaUpload(record.id, imgEntries, { force: true });
    }
  }
  return syncBranchToServer(record, { force: true });
}

export async function deleteBranchFromServer(id: string): Promise<void> {
  lastSyncedJsonSig.delete(id);
  for (const k of Array.from(uploadedCloudMediaSig.keys())) {
    if (k.startsWith(`${id}::`)) uploadedCloudMediaSig.delete(k);
  }
  try {
    await fetch(`/api/bank-branches/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    // ignore
  }
}
