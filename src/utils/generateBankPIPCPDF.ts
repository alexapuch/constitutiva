import { PDFDocument, PDFPage, StandardFonts, degrees, rgb } from 'pdf-lib';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import {
  BANK_DOCUMENT_SLOTS,
  BANK_PROFILES,
  BankDocSlotId,
  BankPIPCData,
  getBankTemplateAssetUrl,
  detectGasStationInSurroundingRisks,
  translatePlaceToSpanishCategory
} from './pipcBankTypes';
import { savePdf } from './savePdf';
import { fetchCachedPdfTemplateBytes } from './pdfTemplateCache';
import {
  BANAMEX_DARK_TEXT,
  BANAMEX_MUTED,
  cleanPdfText,
  createBanamexPage,
  drawSectionHeading,
  getThemeAccent,
  getThemeBorder,
  getThemePrimary,
  getThemeRowAlt,
  resetActiveBankTheme,
  setActiveBankTheme,
  stampBanamexFooterAndPageNum,
  wrapTextLines,
  getThemeCardBg
} from './bankPdfPrimitives';
import { renderPlanLayerToDataUrl } from './bankPlanRenderer';
import { buildInteractiveBankIndex } from './bankIndexBuilder';
import { sanitizeV15ResidualText } from './bankPdfSanitizer';
import {
  applyP48SurroundingMatrix,
  applyP49StructuralMatrix,
  applyP50ResourcesMatrix,
  applyP51NonStructuralDefaults,
  applyP52NonStructuralDefaults,
  applyP53NonStructuralDefaults
} from './bankExternalMatrices';
import { renderBombThreatCardPages } from './bankBombThreatPages';
import {
  getMeetingPointCharacteristicsText,
  resolveMeetingPointHasSignage
} from './bankCatalogs';
import { getEffectiveLayerElements } from './pipcBankTypes';
import {
  renderEmergencyLampsSection,
  renderInclusiveEvacuationPages,
  renderJobRiskEvaluationPages
} from './bankNewSections';
import {
  DynamicRenderCtx,
  renderAccesibilidadP15,
  renderAgentesPerturbadoresMoslerPages,
  renderAnalisisIncendioP54,
  renderAplicacionIncendioP55,
  renderBotiquinesP76,
  renderCartaResponsabilidadP18,
  renderClasificacionGlobalReinicioPage,
  renderCartografiaP41,
  renderCartografiaRegionalP47,
  renderContinuidadP126,
  renderCronogramaCapacitacionP86,
  renderCronogramaDifusionPages,
  renderCronogramaMantenimientoPages,
  renderCronogramaP34,
  renderCroquisLayerPage,
  renderDatosGeneralesYAreas,
  renderDesignacionResponsablesPages,
  renderDiagnosticoInmueble,
  renderDirectorioP36,
  renderEjerciciosSimulacrosPages,
  renderEntornoSalidasP16,
  renderEquipoIdentificacionP83,
  renderEvidenciaGeneral,
  renderExtintoresP72,
  renderFachadaExterior,
  renderListadoRiesgosInternosPages,
  renderMatricesRiesgos,
  renderMediosDifusionPages,
  renderNormativaSenalizacionPage,
  renderOrganigramaP24,
  renderPresentacionP21,
  renderRecursosMaterialesP37,
  renderRiesgosCircundantes,
  renderRiesgosInternosP60,
  renderSalidasDetalleP75,
  renderSalidasEvacuacionP74,
  renderSenalizacionP65,
  renderSubprogramaAuxilioAlertamientoPage,
  renderVerificacionEquiposDanosPage,
  renderVistaSatelital,
  renderZonasPrincipalesP17
} from './bankDynamicPages';
import { normalizeFullAddress, resolveMunicipalityId } from './bankMunicipalityProfiles';
import {
  renderCalendarioSimulacrosTerritorialPage,
  renderDirectorioEmergenciasTerritorialPage,
  renderHuracanPreparacionTerritorialPage,
  renderMarcoJuridicoTerritorialPage,
  renderOrganizacionPCTerritorialPage,
  renderRiesgosGeologicosQuimicosTerritorialPage,
  renderRiesgosHidrometeorologicosTerritorialPage,
  renderSiatCtAcercamientoTerritorialPage,
  renderSiatCtAlejamientoTerritorialPage
} from './bankTerritorialPages';

export interface BankPDFResult {
  blobUrl?: string;
  totalPages: number;
  rawBytes?: Uint8Array;
  v15PageGroups?: Record<number, number[]>;
}

interface DocImageCacheEntry {
  promise: Promise<import('pdf-lib').PDFImage | null>;
  byteLength: number;
}

const embedImageCache = new WeakMap<PDFDocument, Map<string, DocImageCacheEntry>>();

interface BankPdfDiagnostics {
  v15SizeBytes: number;
  v15PagesAvailable: number;
  v15PagesCopied: number;
  v15PagesDiscarded: number;
  imagesProcessed: number;
  imagesEmbedded: number;
  imagesReused: number;
  imageBytesAvoided: number;
  annexOriginalBytes: number;
  annexCount: number;
  signatureWarnings: string[];
  annotWarnings: string[];
}

let activeDiagnostics: BankPdfDiagnostics | null = null;

async function computeContentHash(bytes: Uint8Array): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    try {
      const digestInput = new Uint8Array(bytes.byteLength);
      digestInput.set(bytes);
      const hashBuf = await globalThis.crypto.subtle.digest('SHA-256', digestInput);
      const hashArr = new Uint8Array(hashBuf);
      let hex = '';
      for (let i = 0; i < hashArr.length; i++) {
        hex += hashArr[i].toString(16).padStart(2, '0');
      }
      return `sha256:${bytes.byteLength}:${hex}`;
    } catch {
      // Fallback below
    }
  }
  // Fallback determinista de contenido completo (dos FNV-1a 32-bit independientes)
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    h1 ^= b;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= b ^ (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `fnv:${bytes.byteLength}:${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function bytesToLatin1Quick(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let out = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return out;
}

async function embedImageAuto(doc: PDFDocument, dataUrl?: string) {
  if (!dataUrl) return null;
  let docCache = embedImageCache.get(doc);
  if (!docCache) {
    docCache = new Map();
    embedImageCache.set(doc, docCache);
  }
  if (activeDiagnostics) activeDiagnostics.imagesProcessed++;

  try {
    let bytes: Uint8Array;
    let isPng = false;
    if (dataUrl.startsWith('/')) {
      const r = await fetch(dataUrl);
      if (!r.ok) return null;
      bytes = new Uint8Array(await r.arrayBuffer());
      isPng = /\.png(\?|$)/i.test(dataUrl);
    } else if (dataUrl.startsWith('data:image/')) {
      const base64 = dataUrl.split(',')[1];
      if (!base64) return null;
      bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      isPng = dataUrl.startsWith('data:image/png');
    } else {
      return null;
    }

    const contentKey = `${isPng ? 'png' : 'jpg'}:${await computeContentHash(bytes)}`;
    const existing = docCache.get(contentKey);
    if (existing && existing.byteLength === bytes.byteLength) {
      const reused = await existing.promise;
      if (reused) {
        if (activeDiagnostics) {
          activeDiagnostics.imagesReused++;
          activeDiagnostics.imageBytesAvoided += bytes.byteLength;
        }
        return reused;
      }
    }

    const promise = (isPng
      ? doc.embedPng(bytes)
      : doc.embedJpg(bytes).catch(() => doc.embedPng(bytes))
    ).catch(() => null);

    docCache.set(contentKey, { promise, byteLength: bytes.byteLength });
    const result = await promise;
    if (!result) {
      docCache.delete(contentKey);
      return null;
    }
    if (activeDiagnostics) activeDiagnostics.imagesEmbedded++;
    return result;
  } catch {
    return null;
  }
}

function drawMaskedText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  maskW: number,
  maskH: number,
  font: import('pdf-lib').PDFFont,
  size: number,
  color = BANAMEX_DARK_TEXT,
  maskYOffset = -3,
  maxWidth?: number,
  maskBgColor = rgb(1, 1, 1)
) {
  page.drawRectangle({
    x: x - 2,
    y: y + maskYOffset,
    width: maskW,
    height: maskH,
    color: maskBgColor
  });
  const safe = cleanPdfText(text);
  if (!safe) return;
  if (maxWidth && maxWidth > 20) {
    const lines = wrapTextLines(safe, font, size, maxWidth);
    let cy = y;
    for (const ln of lines.slice(0, 4)) {
      page.drawText(ln, { x, y: cy, size, font, color });
      cy -= size * 1.2;
    }
    return;
  }
  page.drawText(safe, { x, y, size, font, color });
}

function drawImageFitted(
  page: PDFPage,
  img: import('pdf-lib').PDFImage,
  x: number,
  y: number,
  maxW: number,
  maxH: number
) {
  const scale = Math.min(maxW / img.width, maxH / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  page.drawImage(img, {
    x: x + (maxW - w) / 2,
    y: y + (maxH - h) / 2,
    width: w,
    height: h
  });
}

export async function generateBankPIPCPDF(
  data: BankPIPCData,
  options: {
    preview?: boolean;
    returnRawBytes?: boolean;
    docDate?: string;
    mapsApiKey?: string;
    onProgress?: (text: string, pct: number) => void;
  } = {}
): Promise<BankPDFResult> {
  const report = (text: string, pct: number) => options.onProgress?.(text, pct);
  const tStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const isDev = Boolean(import.meta.env?.DEV);
  activeDiagnostics = isDev
    ? {
        v15SizeBytes: 0,
        v15PagesAvailable: 0,
        v15PagesCopied: 0,
        v15PagesDiscarded: 0,
        imagesProcessed: 0,
        imagesEmbedded: 0,
        imagesReused: 0,
        imageBytesAvoided: 0,
        annexOriginalBytes: 0,
        annexCount: 0,
        signatureWarnings: [],
        annotWarnings: []
      }
    : null;
  report('Descargando machote institucional Banamex V15...', 5);

  const templateUrl = getBankTemplateAssetUrl(data.bankId);
  const srcBytesCopy = await fetchCachedPdfTemplateBytes(templateUrl);
  if (activeDiagnostics) activeDiagnostics.v15SizeBytes = srcBytesCopy.byteLength;
  const srcDoc = await PDFDocument.load(srcBytesCopy);
  // Limpiar marcadores de plantilla y "Word original" UNA SOLA VEZ en srcDoc ANTES de embedPage() y copyPages(),
  // porque pdf-lib materializa v15HeaderEmbed de forma perezosa (lazy) durante outDoc.save().
  await sanitizeV15ResidualText(
    srcDoc,
    srcDoc.getPages().map((pg, idx) => ({ node: pg.node, removeWordResidual: idx + 1 === 122 }))
  );
  const outDoc = await PDFDocument.create();

  const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);
  const fonts = { regular: fontRegular, bold: fontBold };

  const profile = BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex;
  const isCustomBrand = data.bankId !== 'banamex';
  const brandPrimary = rgb(profile.primaryRgb[0], profile.primaryRgb[1], profile.primaryRgb[2]);
  const brandAccent = rgb(profile.accentRgb[0], profile.accentRgb[1], profile.accentRgb[2]);
  if (isCustomBrand) {
    const mixWhite = (c: [number, number, number], ratio: number) =>
      rgb(
        c[0] * (1 - ratio) + ratio,
        c[1] * (1 - ratio) + ratio,
        c[2] * (1 - ratio) + ratio
      );
    setActiveBankTheme({
      name: profile.name,
      primary: brandPrimary,
      accent: brandAccent,
      rowAlt: mixWhite(profile.primaryRgb, 0.92),
      cardBg: mixWhite(profile.primaryRgb, 0.94),
      border: mixWhite(profile.primaryRgb, 0.78),
      subprogramaBg: mixWhite(profile.primaryRgb, 0.87)
    });
  } else {
    resetActiveBankTheme();
  }
  const brandLogoImg = isCustomBrand && profile.logoUrl ? await embedImageAuto(outDoc, profile.logoUrl) : null;
  const codeLabel = profile.branchCodeLabel || 'SIRH';
  const sucursalClean = cleanPdfText(data.sucursal) || 'SUCURSAL';
  const sirhClean = cleanPdfText(data.sirh) || '0000';
  const ejercicioClean = cleanPdfText(data.ejercicio) || '2026';
  const commercialName = profile.commercialNameFormat(sucursalClean, sirhClean);
  const domicilioFull = normalizeFullAddress(data.domicilio, data.municipio, data.estado);

  report('Preparando páginas permanentes y renderizadores dinámicos...', 15);
  const srcPageCount = srcDoc.getPageCount();
  if (activeDiagnostics) activeDiagnostics.v15PagesAvailable = srcPageCount;
  // Para BBVA/HSBC (isCustomBrand) el encabezado ya se dibuja 100% vectorial en la etapa final con su propio logo;
  // NO incrustar la página 2 del machote (evita texto residual oculto de "Paginación del machote" / Índice V15).
  const v15HeaderEmbed = isCustomBrand
    ? undefined
    : await outDoc.embedPage(srcDoc.getPage(1), {
        left: 0,
        bottom: 722,
        right: 612,
        top: 792
      });

  // Detectar dinámicamente:
  //  1) la página exacta de "Amenaza de bomba u objeto sospechoso" dentro de Auxilio (págs. 98–115)
  //  2) la nota "Valoración inicial de referencia..." en páginas estáticas de riesgos (se oculta siempre)
  let bombThreatAfterPage = 109;
  let evacuationAfterPage = 101;
  const disclaimerMaskTargets = new Map<number, { minY: number; maxY: number }>();
  try {
    const pdfjsLib = await import('pdfjs-dist');
    const scanDoc = await pdfjsLib.getDocument({ data: new Uint8Array(srcBytesCopy.slice(0)) }).promise;
    const scanEnd = Math.min(scanDoc.numPages, 115);
    let foundPage = -1;
    let foundEvacPage = -1;
    for (let pn = 98; pn <= scanEnd; pn++) {
      const sp = await scanDoc.getPage(pn);
      const tc = await sp.getTextContent();
      const txt = tc.items.map((it: any) => (it?.str ? String(it.str) : '')).join(' ').toUpperCase();
      if (txt.includes('AMENAZA DE BOMBA') || txt.includes('OBJETO SOSPECHOSO')) {
        foundPage = pn;
      }
      if (
        (txt.includes('PROCEDIMIENTO DE EVACUACIÓN') ||
          txt.includes('PROCEDIMIENTO DE EVACUACION') ||
          txt.includes('PLAN DE EMERGENCIA Y EVACUACIÓN') ||
          txt.includes('PLAN DE EMERGENCIA Y EVACUACION')) &&
        !txt.includes('ATENCIÓN MÉDICA') &&
        !txt.includes('ATENCION MEDICA') &&
        !txt.includes('EMERGENCIA MÉDICA') &&
        !txt.includes('EMERGENCIA MEDICA')
      ) {
        foundEvacPage = pn;
      }
    }
    if (foundPage > 0) bombThreatAfterPage = foundPage;
    if (foundEvacPage > 0) evacuationAfterPage = foundEvacPage;

    // Detectar y limpiar la referencia residual "Word original" en páginas estáticas de Contingencias (pNum 120–124)
    const cEnd = Math.min(scanDoc.numPages, 124);
    for (let pn = 120; pn <= cEnd; pn++) {
      const sp = await scanDoc.getPage(pn);
      const tc = await sp.getTextContent();
      const items: any[] = tc.items || [];
      for (const it of items) {
        const s = String(it?.str || '').toUpperCase();
        if (s.includes('WORD ORIGINAL') || s.includes('MATRICES DEL WORD')) {
          const iy = it?.transform?.[5];
          if (typeof iy === 'number' && iy > 48) {
            disclaimerMaskTargets.set(pn, { minY: iy - 5, maxY: iy + 13 });
          }
          break;
        }
      }
    }

    {
      const rEnd = Math.min(scanDoc.numPages, 62);
      for (let pn = 40; pn <= rEnd; pn++) {
        const sp = await scanDoc.getPage(pn);
        const tc = await sp.getTextContent();
        const items: any[] = tc.items || [];
        const fullTxt = items.map((it) => (it?.str ? String(it.str) : '')).join(' ').toUpperCase();
        if (fullTxt.includes('VALORACIÓN INICIAL DE REFERENCIA') || fullTxt.includes('VALORACION INICIAL DE REFERENCIA')) {
          let startIdx = -1;
          for (let k = 0; k < items.length; k++) {
            const s = String(items[k]?.str || '').toUpperCase();
            if (s.includes('VALORACIÓN INICIAL') || s.includes('VALORACION INICIAL')) {
              startIdx = k;
              break;
            }
          }
          if (startIdx >= 0) {
            const anchorY = items[startIdx]?.transform?.[5] ?? 120;
            // Recolectar las líneas del párrafo inmediatamente debajo (misma nota, por encima del pie azul y > 48)
            let minY = anchorY - 4;
            let maxY = anchorY + 13;
            for (let k = startIdx; k < items.length; k++) {
              const iy = items[k]?.transform?.[5];
              if (typeof iy === 'number' && iy <= anchorY + 4 && iy >= Math.max(48, anchorY - 58)) {
                minY = Math.min(minY, iy - 4);
                maxY = Math.max(maxY, iy + 12);
              }
            }
            disclaimerMaskTargets.set(pn, { minY, maxY });
          }
        }
      }
    }
    await scanDoc.destroy();
  } catch {
    // fallback seguro: 109
  }

  // Agrupar documentos cargados por slot
  const disabledSlots = new Set(data.disabledDocumentSlots || []);
  const docsBySlot = new Map<BankDocSlotId, typeof data.documents>();
  for (const d of data.documents) {
    if (disabledSlots.has(d.slotId)) continue;
    if (!docsBySlot.has(d.slotId)) docsBySlot.set(d.slotId, []);
    docsBySlot.get(d.slotId)!.push(d);
  }

  // Puntos de inserción documental (Categoría C)
  const slotByV15Page: Record<number, { slotId: BankDocSlotId }> = {
    23: { slotId: 'acta_constitutiva' },
    80: { slotId: 'dictamen_electrico' },
    81: { slotId: 'dictamen_estructural' },
    88: { slotId: 'constancias_capacitacion' },
    89: { slotId: 'registro_estatal' },
    94: { slotId: 'cedula_simulacro_autoridad' },
    95: { slotId: 'cedula_simulacro_interno' },
    96: { slotId: 'evidencias_simulacro_interno' },
    97: { slotId: 'constancia_simulacro_nacional' },
    131: { slotId: 'recarga_extintores' },
    133: { slotId: 'planos_arquitectonicos' },
    134: { slotId: 'poliza_seguro' },
    135: { slotId: 'reporte_fotografico' }
  };

  // Páginas absorbidas por renderizadores multi-página dinámicos
  const absorbedPages = new Set([9, 12, 46, 57, 58, 59, 73, 77]);

  const v15ToFinalPage = new Map<number, number>();
  const finalPagesMeta: { page: PDFPage; isStaticV15?: boolean; skipFrame?: boolean; v15Num?: number }[] = [];

  const ctx: DynamicRenderCtx = {
    outDoc,
    fonts,
    data,
    commercialName,
    sucursalClean,
    sirhClean,
    ejercicioClean,
    domicilioFull,
    v15HeaderEmbed,
    mapsApiKey: options.mapsApiKey,
    embedImage: (url) => embedImageAuto(outDoc, url)
  };

  const pushDynamicPages = (v15PageNum: number, pages: PDFPage[], isCover = false) => {
    if (pages.length === 0) return;
    v15ToFinalPage.set(v15PageNum, finalPagesMeta.length + 1);
    for (const pg of pages) {
      finalPagesMeta.push({ page: pg, isStaticV15: false, skipFrame: isCover, v15Num: v15PageNum });
    }
  };

  // Clasificación visual: solo los últimos 4 son ANEXOS; los demás son separadores internos (subtítulos)
  const ANNEX_SLOT_IDS = new Set<BankDocSlotId>([
    'recarga_extintores',
    'planos_arquitectonicos',
    'poliza_seguro',
    'reporte_fotografico',
    'nom_154',
    'mantenimiento',
    'evidencia_capacitacion'
  ]);
  const SLOT_EYEBROW: Partial<Record<BankDocSlotId, string>> = {
    acta_constitutiva: 'DOCUMENTACIÓN LEGAL',
    dictamen_electrico: 'DOCUMENTACIÓN TÉCNICA',
    dictamen_estructural: 'DOCUMENTACIÓN TÉCNICA',
    constancias_capacitacion: 'CAPACITACIÓN Y ADIESTRAMIENTO',
    registro_estatal: 'REGISTRO ANTE AUTORIDAD',
    cedula_simulacro_autoridad: 'EVALUACIÓN Y SIMULACROS',
    cedula_simulacro_interno: 'EVALUACIÓN Y SIMULACROS',
    evidencias_simulacro_interno: 'EVALUACIÓN Y SIMULACROS',
    constancia_simulacro_nacional: 'EVALUACIÓN Y SIMULACROS',
    recarga_extintores: 'ANEXO',
    planos_arquitectonicos: 'ANEXO',
    poliza_seguro: 'ANEXO',
    reporte_fotografico: 'ANEXO',
    nom_154: 'ANEXO',
    mantenimiento: 'ANEXO',
    evidencia_capacitacion: 'ANEXO'
  };
  const SLOT_SUBTITLE: Partial<Record<BankDocSlotId, string>> = {
    acta_constitutiva: 'Instrumento constitutivo y acreditación legal del inmueble y la institución.',
    dictamen_electrico: 'Dictamen y verificación técnica de las instalaciones eléctricas.',
    dictamen_estructural: 'Dictamen técnico de seguridad estructural del inmueble.',
    constancias_capacitacion: 'Constancias y acreditaciones de capacitación de brigadas y personal.',
    registro_estatal: 'Registro oficial vigente ante la autoridad de Protección Civil.',
    cedula_simulacro_autoridad: 'Cédula e informe de simulacro presentado ante la autoridad competente.',
    cedula_simulacro_interno: 'Registro y evaluación de simulacro interno de evacuación.',
    evidencias_simulacro_interno: 'Memoria fotográfica y comprobantes del simulacro interno.',
    constancia_simulacro_nacional: 'Comprobante oficial de participación en el Simulacro Nacional.',
    recarga_extintores: 'Comprobantes y certificados de mantenimiento y recarga de extintores.',
    planos_arquitectonicos: 'Planos arquitectónicos y de referencia de la sucursal.',
    poliza_seguro: 'Póliza de seguro vigente aplicable al inmueble y operaciones.',
    reporte_fotografico: 'Reporte fotográfico complementario de la sucursal.',
    nom_154: 'Documentación y acreditación correspondiente a la NOM-154-SCFI-2005.',
    mantenimiento: 'Comprobantes, bitácoras y evidencia de mantenimiento preventivo y correctivo.',
    evidencia_capacitacion: 'Evidencia fotográfica y documental de las sesiones de capacitación.'
  };

  /** Inserta una portada separadora con el mismo diseño corporativo de tarjeta de los Apartados.
   *  Cuando `isMajorChapter` es true (Anexo I, Anexo II), se renderiza más grande y con mayor jerarquía visual. */
  const pushApartadoDividerPage = (
    topLabel: string,
    eyebrow: string,
    title: string,
    subtitle: string,
    isMajorChapter = false
  ) => {
    const divPage = createBanamexPage(outDoc, fonts, topLabel, sucursalClean, ejercicioClean, v15HeaderEmbed);

    // Subtítulo superior en color acento del banco
    divPage.drawText(cleanPdfText(topLabel).toUpperCase(), {
      x: 47,
      y: 668,
      size: 9.2,
      font: fonts.bold,
      color: getThemeAccent()
    });

    // Tarjeta corporativa con barra vertical principal izquierda
    const cardX = 47;
    const cardW = 524;
    const cardH = isMajorChapter ? 395 : 275;
    const cardY = isMajorChapter ? 175 : 235;
    const leftBarW = isMajorChapter ? 10 : 6;
    const accentW = isMajorChapter ? 74 : 46;
    const eyebrowSize = isMajorChapter ? 11.5 : 9.8;
    const titleSize = isMajorChapter ? 34 : 20;
    const subSize = isMajorChapter ? 13 : 9.5;

    divPage.drawRectangle({
      x: cardX,
      y: cardY,
      width: cardW,
      height: cardH,
      color: isCustomBrand
        ? getThemeRowAlt()
        : isMajorChapter
          ? rgb(0.90, 0.935, 0.95)
          : rgb(0.93, 0.955, 0.965)
    });
    divPage.drawRectangle({
      x: cardX,
      y: cardY,
      width: leftBarW,
      height: cardH,
      color: getThemePrimary()
    });

    // Barra corta superior izquierda en color acento
    divPage.drawRectangle({
      x: cardX + 26,
      y: cardY + cardH - 36,
      width: accentW,
      height: isMajorChapter ? 6.5 : 4.5,
      color: getThemeAccent()
    });

    // Eyebrow en color acento mayúsculas (ej. "DOCUMENTACIÓN COMPLEMENTARIA" o "ANEXO")
    divPage.drawText(cleanPdfText(eyebrow).toUpperCase(), {
      x: cardX + 26,
      y: cardY + cardH - (isMajorChapter ? 68 : 58),
      size: eyebrowSize,
      font: fonts.bold,
      color: getThemeAccent()
    });

    // Título principal en color corporativo
    const titleLines = wrapTextLines(cleanPdfText(title), fonts.bold, titleSize, cardW - 56).slice(0, 2);
    let ty = cardY + cardH - (isMajorChapter ? 120 : 94);
    for (const ln of titleLines) {
      divPage.drawText(ln, {
        x: cardX + 26,
        y: ty,
        size: titleSize,
        font: fonts.bold,
        color: getThemePrimary()
      });
      ty -= titleSize + 6;
    }

    // Línea divisoria fina
    const ruleY = ty + 8;
    divPage.drawLine({
      start: { x: cardX + 26, y: ruleY },
      end: { x: cardX + cardW - 26, y: ruleY },
      thickness: isMajorChapter ? 0.9 : 0.65,
      color: getThemeBorder()
    });

    // Descripción breve
    const subLines = wrapTextLines(cleanPdfText(subtitle), fonts.regular, subSize, cardW - 56).slice(0, 3);
    let sy = ruleY - (isMajorChapter ? 28 : 22);
    for (const sl of subLines) {
      divPage.drawText(sl, {
        x: cardX + 26,
        y: sy,
        size: subSize,
        font: isMajorChapter ? fonts.bold : fonts.regular,
        color: BANAMEX_DARK_TEXT
      });
      sy -= subSize + 6;
    }

    // Pie interno de la tarjeta
    const footText = isMajorChapter
      ? cleanPdfText(`${data.razonSocial}  ·  ${commercialName}`)
      : cleanPdfText(`${sucursalClean} · ${codeLabel} ${sirhClean} · ${ejercicioClean}`);
    divPage.drawText(footText.slice(0, 92), {
      x: cardX + 26,
      y: cardY + 26,
      size: isMajorChapter ? 8.2 : 8.5,
      font: fonts.bold,
      color: BANAMEX_MUTED
    });

    finalPagesMeta.push({ page: divPage, isStaticV15: false, skipFrame: false });
  };

  // Copia selectiva de páginas V15: únicamente se copian las páginas estáticas que realmente se incluirán en outDoc
  const resolvedMunicipalityId = resolveMunicipalityId(data);
  const isMeridaMunicipality = resolvedMunicipalityId === 'merida';
  const dynamicOrReplacedV15 = new Set<number>([
    2, 3, 4, 5, 6, 7,
    8, 10, 11, 13, 14, 15, 16, 17, 18,
    21, 24, 34, 36, 37, 38,
    41, 45, 47, 54, 55, 56, 60,
    65, 66, 71, 72, 74, 75, 76, 78, 79,
    83, 123, 125, 126, 127, 128, 130, 132
  ]);
  if (isCustomBrand) {
    // Portada 100% vectorial propia para HSBC/BBVA (elimina razón social residual de Banamex en el stream de la portada)
    dynamicOrReplacedV15.add(1);
  }
  if (!isMeridaMunicipality) {
    // Páginas territoriales regeneradas dinámicamente para municipios fuera de Mérida (cero texto residual de Mérida/Yucatán)
    for (const tp of [22, 25, 39, 42, 43, 93, 110, 111, 112]) {
      dynamicOrReplacedV15.add(tp);
    }
  }
  const staticV15Indices: number[] = [];
  for (let i = 0; i < srcPageCount; i++) {
    const pNum = i + 1;
    if (absorbedPages.has(pNum) || dynamicOrReplacedV15.has(pNum)) continue;
    if (pNum === 96 && data.includeInternalDrillPhotos === false) continue;
    const sc = slotByV15Page[pNum];
    if (sc) {
      if (disabledSlots.has(sc.slotId)) continue;
      if ((docsBySlot.get(sc.slotId) || []).length > 0) continue;
      if (pNum === 96 && data.internalDrillPhotos.length > 0) continue;
    }
    staticV15Indices.push(i);
  }
  const copiedStaticPages =
    staticV15Indices.length > 0 ? await outDoc.copyPages(srcDoc, staticV15Indices) : [];
  const copiedPageByV15Num = new Map<number, PDFPage>();
  staticV15Indices.forEach((srcIdx, k) => {
    copiedPageByV15Num.set(srcIdx + 1, copiedStaticPages[k]);
  });
  if (activeDiagnostics) {
    activeDiagnostics.v15PagesCopied = staticV15Indices.length;
    activeDiagnostics.v15PagesDiscarded = srcPageCount - staticV15Indices.length;
  }

  // Caché de PDF externos cargados una sola vez por generación (evita recargar y re-parsear duplicados)
  const externalPdfCache = new Map<string, Promise<PDFDocument>>();
  const loadExternalPdfOnce = (bytes: Uint8Array, hashKey: string) => {
    const cached = externalPdfCache.get(hashKey);
    if (cached) return cached;
    const p = PDFDocument.load(bytes, { ignoreEncryption: true });
    externalPdfCache.set(hashKey, p);
    return p;
  };

  const appendUploadedSlotDocs = async (slotId: BankDocSlotId, ownerV15Num?: number) => {
    const slotDocs = (docsBySlot.get(slotId) || []).filter((it) => Boolean(it.dataUrl));
    if (slotDocs.length === 0) return;

    const slotLabel = BANK_DOCUMENT_SLOTS.find((s) => s.id === slotId)?.label || 'Documentación';
    const isAnnex = ANNEX_SLOT_IDS.has(slotId);
    const eyebrow = SLOT_EYEBROW[slotId] || (isAnnex ? 'ANEXO' : 'DOCUMENTACIÓN DE REFERENCIA');
    const topBarLabel = isAnnex ? 'ANEXOS | Documentación complementaria' : `DOCUMENTACIÓN | ${slotLabel}`;
    const sectionLabel = isAnnex ? `ANEXO | ${slotLabel}` : `PREVENCIÓN | ${slotLabel}`;
    const subtitle =
      SLOT_SUBTITLE[slotId] ||
      'Documentación oficial incorporada íntegramente al expediente del Programa Interno.';

    // Insertar carátula separadora estilo tarjeta de Apartado antes de los documentos de este slot
    pushApartadoDividerPage(topBarLabel, eyebrow, slotLabel, subtitle);

    const addPageWithOptionalHeading = () => {
      const pg = createBanamexPage(outDoc, fonts, sectionLabel, sucursalClean, ejercicioClean, v15HeaderEmbed);
      return { pg, boxX: 36, boxY: 54, boxW: 540, boxH: 660 };
    };
    for (const item of slotDocs) {
      if (!item.dataUrl) continue;
      if (item.mimeType === 'application/pdf' || item.fileName.toLowerCase().endsWith('.pdf')) {
        const b64 = item.dataUrl.split(',')[1];
        if (!b64) {
          throw new Error(`No se pudo leer el contenido del archivo PDF "${item.fileName}".`);
        }
        let bytes: Uint8Array;
        try {
          bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        } catch {
          throw new Error(`El archivo PDF "${item.fileName}" tiene una codificación inválida o dañada.`);
        }

        if (activeDiagnostics) {
          activeDiagnostics.annexOriginalBytes += bytes.byteLength;
          activeDiagnostics.annexCount++;
        }

        // Detectar firmas digitales criptográficas o anotaciones interactivas antes de incrustar
        const rawPreview = bytesToLatin1Quick(bytes);
        if (/\/ByteRange\s*\[/.test(rawPreview) && /\/Type\s*\/Sig\b/.test(rawPreview)) {
          const msg = `El anexo "${item.fileName}" contiene firma digital criptográfica. La firma visible se conserva intacta, pero al integrarse en otro PDF la validación criptográfica original puede invalidarse.`;
          console.warn(`[BankPIPC] ${msg}`);
          if (activeDiagnostics) activeDiagnostics.signatureWarnings.push(msg);
        }
        if (/\/Subtype\s*\/Link\b|\/AcroForm\b/.test(rawPreview)) {
          const msg = `El anexo "${item.fileName}" contiene enlaces o campos de formulario; embedPages() preserva el aspecto visual pero puede no transferir la interactividad original.`;
          console.warn(`[BankPIPC] ${msg}`);
          if (activeDiagnostics) activeDiagnostics.annotWarnings.push(msg);
        }

        try {
          // Conserva 100% de la calidad original (vectorial, texto seleccionable, QR, firmas, sellos)
          // independientemente del tamaño del archivo — SIN rasterización ni recompresión JPEG.
          const pdfHash = await computeContentHash(bytes);
          const extPdf = await loadExternalPdfOnce(bytes, pdfHash);
          const srcPages = extPdf.getPages();
          if (srcPages.length === 0) {
            throw new Error(`El archivo PDF "${item.fileName}" no contiene páginas.`);
          }
          // Incrustación por lote para compartir recursos internos (fuentes, logotipos, imágenes) entre páginas del mismo documento.
          // Respetar el metadato /Rotate de cada página origen (muy común en escaneos dúplex con reverso a 180° o 90°/270°).
          const embeddedPages = await outDoc.embedPages(srcPages);
          for (let pIdx = 0; pIdx < embeddedPages.length; pIdx++) {
            const emb = embeddedPages[pIdx];
            const rawRot = srcPages[pIdx].getRotation()?.angle ?? 0;
            const cwRot = ((rawRot % 360) + 360) % 360;
            const isQuarterTurn = cwRot === 90 || cwRot === 270;
            const visualW = isQuarterTurn ? emb.height : emb.width;
            const visualH = isQuarterTurn ? emb.width : emb.height;

            const { pg, boxX, boxY, boxW, boxH } = addPageWithOptionalHeading();
            const scale = Math.min(boxW / visualW, boxH / visualH);
            const dw = emb.width * scale;
            const dh = emb.height * scale;
            const vw = visualW * scale;
            const vh = visualH * scale;
            const ox = boxX + (boxW - vw) / 2;
            const oy = boxY + (boxH - vh) / 2;

            if (cwRot === 180) {
              pg.drawPage(emb, { x: ox + dw, y: oy + dh, width: dw, height: dh, rotate: degrees(180) });
            } else if (cwRot === 90) {
              pg.drawPage(emb, { x: ox, y: oy + dw, width: dw, height: dh, rotate: degrees(-90) });
            } else if (cwRot === 270) {
              pg.drawPage(emb, { x: ox + dh, y: oy, width: dw, height: dh, rotate: degrees(90) });
            } else {
              pg.drawPage(emb, { x: ox, y: oy, width: dw, height: dh });
            }
            finalPagesMeta.push({ page: pg, isStaticV15: false, skipFrame: false, v15Num: ownerV15Num });
          }
        } catch (err) {
          const detail = err instanceof Error ? err.message : String(err);
          throw new Error(
            `No se pudo incorporar el anexo PDF "${item.fileName}" sin pérdida de calidad: ${detail}`
          );
        }
      } else {
        const im = await embedImageAuto(outDoc, item.dataUrl);
        if (!im) {
          throw new Error(`No se pudo incorporar la imagen anexa "${item.fileName}".`);
        }
        const { pg, boxX, boxY, boxW, boxH } = addPageWithOptionalHeading();
        const scale = Math.min(boxW / im.width, boxH / im.height);
        const w = im.width * scale;
        const h = im.height * scale;
        pg.drawImage(im, { x: boxX + (boxW - w) / 2, y: boxY + (boxH - h) / 2, width: w, height: h });
        finalPagesMeta.push({ page: pg, isStaticV15: false, skipFrame: false, v15Num: ownerV15Num });
      }
    }
  };

  report('Ensamblando secciones híbridas (Permanentes + Dinámicas)...', 30);

  for (let srcIdx = 0; srcIdx < srcPageCount; srcIdx++) {
    const pNum = srcIdx + 1;

    if (pNum % 15 === 0) {
      report(`Procesando sección ${pNum}/${srcPageCount}...`, 30 + Math.round((pNum / srcPageCount) * 52));
    }

    if (absorbedPages.has(pNum)) continue;
    // Omitir índice estático V15 (págs. 2–7): se reconstruye dinámicamente con enlaces y paginación real
    if (pNum >= 2 && pNum <= 7) continue;

    // Páginas reconstruidas dinámicamente (sin parches con fondo blanco sobre el machote)
    if (pNum === 1 && isCustomBrand) {
      const cov = outDoc.addPage([612, 792]);
      cov.drawRectangle({ x: 0, y: 310, width: 612, height: 482, color: brandPrimary });
      cov.drawRectangle({ x: 0, y: 302, width: 612, height: 8, color: brandAccent });
      cov.drawRectangle({ x: 0, y: 0, width: 612, height: 302, color: rgb(1, 1, 1) });
      // Recuadro blanco sutil para que el logo corporativo resalte con nitidez
      if (brandLogoImg) {
        cov.drawRectangle({ x: 40, y: 696, width: 170, height: 56, color: rgb(1, 1, 1) });
        drawImageFitted(cov, brandLogoImg, 48, 704, 154, 40);
      } else {
        cov.drawText(profile.name, { x: 44, y: 716, size: 28, font: fontBold, color: rgb(1, 1, 1) });
      }
      cov.drawText(`DOCUMENTO TÉCNICO / EJERCICIO ${ejercicioClean}`, {
        x: 44,
        y: 636,
        size: 11,
        font: fontBold,
        color: rgb(0.95, 0.96, 0.98)
      });
      cov.drawText('PROGRAMA INTERNO DE', { x: 44, y: 560, size: 24, font: fontBold, color: rgb(1, 1, 1) });
      cov.drawText('PROTECCIÓN CIVIL', { x: 44, y: 529, size: 24, font: fontBold, color: rgb(1, 1, 1) });
      cov.drawRectangle({ x: 44, y: 513, width: 88, height: 3.5, color: brandAccent });
      const sucLines = wrapTextLines(sucursalClean, fontBold, 20, 520);
      let sy = 468;
      for (const ln of sucLines.slice(0, 2)) {
        cov.drawText(ln, { x: 44, y: sy, size: 20, font: fontBold, color: rgb(1, 1, 1) });
        sy -= 25;
      }
      cov.drawText(`${codeLabel} ${sirhClean}`, {
        x: 44,
        y: sy - 4,
        size: 16,
        font: fontBold,
        color: rgb(0.95, 0.96, 0.98)
      });
      cov.drawText(cleanPdfText(data.razonSocial || profile.name).toUpperCase(), {
        x: 44,
        y: 332,
        size: 9.2,
        font: fontBold,
        color: rgb(0.95, 0.96, 0.98)
      });
      cov.drawRectangle({
        x: 44,
        y: 168,
        width: 524,
        height: 102,
        color: getThemeCardBg(),
        borderColor: brandPrimary,
        borderWidth: 1
      });
      cov.drawRectangle({ x: 44, y: 168, width: 5, height: 102, color: brandAccent });
      cov.drawText('UBICACIÓN DEL ESTABLECIMIENTO', {
        x: 58,
        y: 248,
        size: 9,
        font: fontBold,
        color: brandPrimary
      });
      const domLines = wrapTextLines(domicilioFull || 'Domicilio por confirmar', fontBold, 10.2, 494);
      let dy = 224;
      for (const ln of domLines.slice(0, 3)) {
        cov.drawText(ln, { x: 58, y: dy, size: 10.2, font: fontBold, color: BANAMEX_DARK_TEXT });
        dy -= 15;
      }
      cov.drawText(`Tel. institucional: ${data.telefonoInstitucional || '—'}`, {
        x: 44,
        y: 72,
        size: 9,
        font: fontRegular,
        color: BANAMEX_MUTED
      });
      cov.drawText(`Elaboración: ${cleanPdfText(data.fechaElaboracion)}`, {
        x: 44,
        y: 56,
        size: 9,
        font: fontRegular,
        color: BANAMEX_MUTED
      });
      v15ToFinalPage.set(1, finalPagesMeta.length + 1);
      finalPagesMeta.push({ page: cov, isStaticV15: false, skipFrame: true, v15Num: 1 });
      continue;
    }
    if (pNum === 8) {
      pushDynamicPages(8, renderDatosGeneralesYAreas(ctx));
      continue;
    }
    if (pNum === 10) {
      pushDynamicPages(10, await renderEvidenciaGeneral(ctx));
      continue;
    }
    if (pNum === 11) {
      pushDynamicPages(11, renderDiagnosticoInmueble(ctx));
      continue;
    }
    if (pNum === 13) {
      pushDynamicPages(13, await renderVistaSatelital(ctx));
      continue;
    }
    if (pNum === 14) {
      pushDynamicPages(14, await renderFachadaExterior(ctx));
      continue;
    }
    if (pNum === 15) {
      pushDynamicPages(15, await renderAccesibilidadP15(ctx));
      continue;
    }
    if (pNum === 16) {
      pushDynamicPages(16, await renderEntornoSalidasP16(ctx));
      continue;
    }
    if (pNum === 17) {
      pushDynamicPages(17, await renderZonasPrincipalesP17(ctx));
      continue;
    }
    if (pNum === 18) {
      pushDynamicPages(18, await renderCartaResponsabilidadP18(ctx));
      continue;
    }
    if (pNum === 21) {
      pushDynamicPages(21, renderPresentacionP21(ctx));
      continue;
    }
    if (pNum === 22 && !isMeridaMunicipality) {
      pushDynamicPages(22, renderMarcoJuridicoTerritorialPage(ctx));
      continue;
    }
    if (pNum === 24) {
      pushDynamicPages(24, renderOrganigramaP24(ctx));
      continue;
    }
    if (pNum === 25 && !isMeridaMunicipality) {
      pushDynamicPages(25, renderOrganizacionPCTerritorialPage(ctx));
      continue;
    }
    if (pNum === 34) {
      pushDynamicPages(34, renderCronogramaP34(ctx));
      continue;
    }
    if (pNum === 36) {
      pushDynamicPages(36, renderDirectorioP36(ctx));
      continue;
    }
    if (pNum === 37) {
      pushDynamicPages(37, renderRecursosMaterialesP37(ctx));
      continue;
    }
    if (pNum === 39 && !isMeridaMunicipality) {
      pushDynamicPages(39, renderDirectorioEmergenciasTerritorialPage(ctx));
      continue;
    }
    if (pNum === 41) {
      pushDynamicPages(41, await renderCartografiaP41(ctx));
      // Solo BBVA y HSBC: insertar Agentes Perturbadores y Método Mosler inmediatamente después de P41 (Banamex intacto)
      if (data.bankId === 'bbva' || data.bankId === 'hsbc') {
        pushDynamicPages(4801, renderAgentesPerturbadoresMoslerPages(ctx));
      }
      continue;
    }
    if (pNum === 42 && !isMeridaMunicipality) {
      pushDynamicPages(42, renderRiesgosHidrometeorologicosTerritorialPage(ctx));
      continue;
    }
    if (pNum === 43 && !isMeridaMunicipality) {
      pushDynamicPages(43, renderRiesgosGeologicosQuimicosTerritorialPage(ctx));
      continue;
    }
    if (pNum === 93 && !isMeridaMunicipality) {
      if (data.bankId === 'bbva' || data.bankId === 'hsbc') {
        pushDynamicPages(9201, renderEjerciciosSimulacrosPages(ctx));
      }
      pushDynamicPages(93, renderCalendarioSimulacrosTerritorialPage(ctx));
      continue;
    }
    if (pNum === 110 && !isMeridaMunicipality) {
      pushDynamicPages(110, renderHuracanPreparacionTerritorialPage(ctx));
      continue;
    }
    if (pNum === 111 && !isMeridaMunicipality) {
      pushDynamicPages(111, renderSiatCtAcercamientoTerritorialPage(ctx));
      continue;
    }
    if (pNum === 112 && !isMeridaMunicipality) {
      pushDynamicPages(112, renderSiatCtAlejamientoTerritorialPage(ctx));
      continue;
    }
    if (pNum === 45) {
      pushDynamicPages(45, renderMatricesRiesgos(ctx));
      continue;
    }
    if (pNum === 47) {
      pushDynamicPages(47, await renderCartografiaRegionalP47(ctx));
      continue;
    }
    if (pNum === 54) {
      pushDynamicPages(54, renderAnalisisIncendioP54(ctx));
      continue;
    }
    if (pNum === 55) {
      pushDynamicPages(55, renderAplicacionIncendioP55(ctx));
      continue;
    }
    if (pNum === 56) {
      pushDynamicPages(56, await renderRiesgosCircundantes(ctx));
      continue;
    }
    if (pNum === 60) {
      pushDynamicPages(60, await renderRiesgosInternosP60(ctx));
      continue;
    }
    if (pNum === 65) {
      // Criterios normativos de señalización (NOM-026-STPS-2008) con ancla propia;
      // el ancla 65 ("Inventario de señalización") apunta directamente al inicio REAL del inventario.
      pushDynamicPages(6401, renderNormativaSenalizacionPage(ctx));
      pushDynamicPages(65, await renderSenalizacionP65(ctx));
      continue;
    }
    if (pNum === 66) {
      const senalUrl =
        (await renderPlanLayerToDataUrl(data, 'senalizacion', 0)) ||
        data.exportedLayerImages.senalizacion ||
        data.planLevels[0]?.imageDataUrl;
      pushDynamicPages(
        66,
        await renderCroquisLayerPage(
          ctx,
          'PREVENCIÓN | Señalización',
          'CROQUIS DE SEÑALÉTICA',
          'Ubicación en plano de la señalización informativa, preventiva, prohibitiva y de evacuación.',
          senalUrl || undefined,
          undefined,
          undefined,
          { layerId: 'senalizacion' }
        )
      );
      continue;
    }
    if (pNum === 71) {
      const eqUrl =
        (await renderPlanLayerToDataUrl(data, 'equipos_emergencia', 0)) ||
        data.exportedLayerImages.equipos_emergencia ||
        data.planLevels[0]?.imageDataUrl;
      const eqLayerEls = getEffectiveLayerElements(data.planElements, 'equipos_emergencia', 0);
      const hasLampInEqCroquis = eqLayerEls.some(
        (el) => el.kind === 'signal' && el.signalType === 'lampara_emergencia'
      );
      const eqSubtitle = hasLampInEqCroquis
        ? 'Localización en plano de extintores, detectores de humo, botiquines, lámparas de emergencia y demás equipos de respuesta.'
        : 'Localización en plano de extintores, detectores de humo, botiquines y equipos de respuesta.';
      const eqSymTypes = hasLampInEqCroquis
        ? ['extintor', 'detector_humo', 'botiquin', 'lampara_emergencia']
        : ['extintor', 'detector_humo', 'botiquin'];
      pushDynamicPages(
        71,
        await renderCroquisLayerPage(
          ctx,
          'PREVENCIÓN | Equipos de emergencia',
          'CROQUIS DE EQUIPOS DE EMERGENCIA',
          eqSubtitle,
          eqUrl || undefined,
          undefined,
          undefined,
          { layerId: 'equipos_emergencia', symbologyTypes: eqSymTypes, singleColumnSymbology: true }
        )
      );
      continue;
    }
    if (pNum === 72) {
      pushDynamicPages(72, await renderExtintoresP72(ctx));
      continue;
    }
    if (pNum === 74) {
      pushDynamicPages(74, await renderSalidasEvacuacionP74(ctx));
      continue;
    }
    if (pNum === 75) {
      pushDynamicPages(75, await renderSalidasDetalleP75(ctx));
      continue;
    }
    if (pNum === 76) {
      pushDynamicPages(76, await renderBotiquinesP76(ctx));
      continue;
    }
    if (pNum === 78) {
      const prUrl =
        (await renderPlanLayerToDataUrl(data, 'punto_reunion', 0)) ||
        data.exportedLayerImages.punto_reunion ||
        data.planLevels[0]?.imageDataUrl;
      const mpHasSignage = resolveMeetingPointHasSignage(data);
      const mpDimsClean =
        data.meetingPointDimensions && !/sin\s*se[ñn]alizaci[oó]n/i.test(data.meetingPointDimensions)
          ? data.meetingPointDimensions
          : 'Por definir en sitio';
      pushDynamicPages(
        78,
        await renderCroquisLayerPage(
          ctx,
          'PREVENCIÓN | Punto de reunión',
          'CROQUIS Y CARACTERÍSTICAS DEL PUNTO DE REUNIÓN',
          'Ubicación del punto de reunión externo para concentración segura del personal y visitantes.',
          prUrl || undefined,
          {
            headers: ['Ubicación', 'Dimensiones', 'Señalización', 'Características'],
            rows: [
              [
                data.meetingPointLocation || 'Exterior de la sucursal (zona segura)',
                mpDimsClean,
                mpHasSignage ? 'Sí cuenta' : 'Sin señalización física',
                getMeetingPointCharacteristicsText(data)
              ]
            ],
            colWidths: [118, 86, 86, 234]
          },
          data.meetingPointPhotos && data.meetingPointPhotos.length > 0
            ? {
                images: data.meetingPointPhotos,
                heading: 'EVIDENCIA FOTOGRÁFICA DEL PUNTO DE REUNIÓN',
                subtitle: 'Registro visual del área externa designada como punto de reunión.'
              }
            : undefined,
          { layerId: 'punto_reunion', symbologyTypes: ['punto_reunion'], compactSinglePage: true }
        )
      );
      continue;
    }
    if (pNum === 79) {
      const detUrl =
        (await renderPlanLayerToDataUrl(data, 'detectores_humo', 0)) ||
        data.exportedLayerImages.detectores_humo ||
        data.planLevels[0]?.imageDataUrl;
      const detRows =
        data.smokeDetectors.length > 0
          ? data.smokeDetectors.map((d, i) => [
              `DET-${String(i + 1).padStart(2, '0')}`,
              d.area || 'Área operativa',
              d.detectorType || 'Óptico',
              d.status || 'Operativo'
            ])
          : [['—', 'Sin detectores registrados en inventario', '—', '—']];
      pushDynamicPages(
        79,
        await renderCroquisLayerPage(
          ctx,
          'PREVENCIÓN | Detectores de humo',
          'CROQUIS E INVENTARIO DE DETECTORES DE HUMO',
          'Distribución en plano y registro de detectores de humo instalados en la sucursal.',
          detUrl || undefined,
          {
            headers: ['ID', 'Área / Ubicación', 'Tipo', 'Estado'],
            rows: detRows,
            colWidths: [70, 234, 110, 110]
          },
          data.smokeDetectorPhotos && data.smokeDetectorPhotos.length > 0
            ? {
                images: data.smokeDetectorPhotos,
                heading: 'EVIDENCIA FOTOGRÁFICA DE DETECTORES DE HUMO',
                subtitle: 'Registro visual de los detectores de humo instalados en la sucursal.'
              }
            : undefined,
          {
            layerId: 'detectores_humo',
            symbologyTypes: ['detector_humo'],
            compactSymbology: true,
            croquisHeight: 270,
            tightTablePadding: true
          }
        )
      );
      if (data.hasEmergencyLamps) {
        const lampPages = await renderEmergencyLampsSection(ctx);
        if (lampPages.length > 0) {
          pushDynamicPages(7901, lampPages);
        }
      }
      continue;
    }
    if (pNum === 83) {
      pushDynamicPages(83, await renderEquipoIdentificacionP83(ctx));
      continue;
    }
    if (pNum === 123) {
      pushDynamicPages(123, renderJobRiskEvaluationPages(ctx));
      continue;
    }
    if (pNum === 125) {
      const contStartBase = finalPagesMeta.length + 1;
      const contPages = await renderContinuidadP126(ctx);
      pushDynamicPages(125, contPages);
      const anchors: Record<string, number> = (contPages as any).__anchors || {};
      const pageFor = (key: string, fallback = 0) =>
        contStartBase + (typeof anchors[key] === 'number' ? anchors[key] : fallback);
      v15ToFinalPage.set(125, pageFor('continuidadOperaciones', 0));
      v15ToFinalPage.set(12501, pageFor('sedeAlterna', 0));
      if (typeof anchors.mapaSedeAlterna === 'number') {
        v15ToFinalPage.set(12502, contStartBase + anchors.mapaSedeAlterna);
      }
      v15ToFinalPage.set(126, pageFor('cadenaMando', 0));
      v15ToFinalPage.set(12601, pageFor('dependenciasInterdependencias', anchors.cadenaMando ?? 0));
      v15ToFinalPage.set(127, pageFor('requerimientosMinimos', anchors.cadenaMando ?? 0));
      v15ToFinalPage.set(12701, pageFor('respaldoInformacion', contPages.length - 1));
      v15ToFinalPage.set(128, pageFor('activacionPlan', contPages.length - 1));
      continue;
    }
    if (pNum === 126 || pNum === 127 || pNum === 128) {
      continue;
    }

    // Reemplazar P86 estática por Cronograma de Capacitación dinámico sincronizado con data.capacitacionMonth
    if (pNum === 86) {
      pushDynamicPages(86, renderCronogramaCapacitacionP86(ctx));
      continue;
    }

    // Reemplazar P68 estático por el nuevo Cronograma de Mantenimiento Preventivo y Correctivo (2 páginas) para Banamex, BBVA y HSBC
    if (pNum === 68) {
      pushDynamicPages(68, renderCronogramaMantenimientoPages(ctx));
      continue;
    }

    // Categoría C — P38: Pegado directo de evidencias fotográficas
    if (pNum === 38) {
      v15ToFinalPage.set(38, finalPagesMeta.length + 1);
      if (data.pastedEvidenceP38.length > 0) {
        // 1 evidencia por página a tamaño amplio para que se aprecie con claridad
        for (let i = 0; i < data.pastedEvidenceP38.length; i += 1) {
          const pg = createBanamexPage(outDoc, fonts, 'PREVENCIÓN | Evidencia fotográfica', sucursalClean, ejercicioClean, v15HeaderEmbed);
          finalPagesMeta.push({ page: pg, isStaticV15: false, skipFrame: false, v15Num: 38 });
          const im = await embedImageAuto(outDoc, data.pastedEvidenceP38[i].dataUrl);
          if (im) {
            const boxX = 34;
            const boxY = 58;
            const boxW = 544;
            const boxH = 650;
            const sc = Math.min(boxW / im.width, boxH / im.height);
            const dw = im.width * sc;
            const dh = im.height * sc;
            pg.drawImage(im, {
              x: boxX + (boxW - dw) / 2,
              // Alinear arriba cerca del encabezado (evita que fotos cortas/cuadradas queden flotando en medio)
              y: boxY + boxH - dh - 8,
              width: dw,
              height: dh
            });
          }
        }
      }
      continue;
    }

    if (pNum === 96 && data.includeInternalDrillPhotos === false) {
      continue;
    }

    // Categoría C — Puntos de inserción documental (con palomita por carpeta)
    const slotCfg = slotByV15Page[pNum];
    if (slotCfg) {
      if (disabledSlots.has(slotCfg.slotId)) continue;
      const hasFiles = (docsBySlot.get(slotCfg.slotId) || []).length > 0;
      if (hasFiles) {
        v15ToFinalPage.set(pNum, finalPagesMeta.length + 1);
        await appendUploadedSlotDocs(slotCfg.slotId, pNum);
        continue;
      }
      if (pNum === 96 && data.internalDrillPhotos.length > 0) {
        const pg = outDoc.addPage([612, 792]);
        v15ToFinalPage.set(pNum, finalPagesMeta.length + 1);
        finalPagesMeta.push({ page: pg, isStaticV15: false, v15Num: 96 });
        let py = 690;
        for (const ph of data.internalDrillPhotos.slice(0, 4)) {
          const im = await embedImageAuto(outDoc, ph.dataUrl);
          if (im) {
            const sc = Math.min(520 / im.width, 150 / im.height);
            pg.drawImage(im, { x: 46, y: py - 150, width: im.width * sc, height: im.height * sc });
            py -= 165;
          }
        }
        continue;
      }
    }

    if (pNum === 130) {
      v15ToFinalPage.set(130, finalPagesMeta.length + 1);
      pushApartadoDividerPage(
        'ANEXOS | Documentación complementaria',
        'DOCUMENTACIÓN COMPLEMENTARIA',
        'ANEXO I',
        'Recarga de extintores y mantenimiento del equipo contra incendio.',
        true
      );
      continue;
    }
    if (pNum === 132) {
      v15ToFinalPage.set(132, finalPagesMeta.length + 1);
      pushApartadoDividerPage(
        'ANEXOS | Documentación complementaria',
        'DOCUMENTACIÓN COMPLEMENTARIA',
        'ANEXO II',
        'Documentación fiscal, planos arquitectónicos, póliza de seguro y otros documentos.',
        true
      );
      continue;
    }

    // Categoría A — Página original del V15 (copiada selectivamente) + inserción de datos en coordenadas exactas
    const page = copiedPageByV15Num.get(pNum);
    if (!page) continue;
    // Solo BBVA y HSBC: insertar Listado de Riesgos Internos (estructural, escaleras, instalaciones, acabados y equipos) antes de P51 (Banamex intacto)
    if (pNum === 51 && (data.bankId === 'bbva' || data.bankId === 'hsbc')) {
      pushDynamicPages(5101, renderListadoRiesgosInternosPages(ctx));
    }

    // Solo BBVA y HSBC: insertar páginas descriptivas de Ejercicios y Simulacros (10.1 y 10.2) antes de P93 (Banamex intacto)
    if (pNum === 93 && (data.bankId === 'bbva' || data.bankId === 'hsbc')) {
      pushDynamicPages(9201, renderEjerciciosSimulacrosPages(ctx));
    }

    // Solo BBVA y HSBC: insertar página de Subprograma de Auxilio + Fase de Alerta antes de P99 (Banamex intacto)
    if (pNum === 99 && (data.bankId === 'bbva' || data.bankId === 'hsbc')) {
      pushDynamicPages(9901, renderSubprogramaAuxilioAlertamientoPage(ctx));
    }
    outDoc.addPage(page);
    v15ToFinalPage.set(pNum, finalPagesMeta.length + 1);
    finalPagesMeta.push({ page, isStaticV15: true, skipFrame: pNum === 1, v15Num: pNum });

    if (pNum === 1) {
      drawMaskedText(page, ejercicioClean, 44, 622.9, 260, 22, fontBold, 18, rgb(1, 1, 1), -4, undefined, getThemePrimary());
      drawMaskedText(page, sucursalClean, 44, 430.3, 520, 24, fontBold, 19, rgb(1, 1, 1), -4, undefined, getThemePrimary());
      drawMaskedText(page, `${codeLabel} ${sirhClean}`, 44, 398.3, 300, 22, fontBold, 16, rgb(1, 1, 1), -4, undefined, getThemePrimary());
      drawMaskedText(page, domicilioFull, 57, 269, 490, 14, fontRegular, 9.6, BANAMEX_DARK_TEXT, -3, 490, getThemeCardBg());
      drawMaskedText(page, '', 57, 256.3, 420, 13, fontRegular, 10, BANAMEX_DARK_TEXT, -3, undefined, getThemeCardBg());
    } else if (new Set([19, 20, 33, 35, 40, 61, 67, 69, 82, 85, 90, 92, 98, 116, 120, 124, 129]).has(pNum)) {
      drawMaskedText(page, `${sucursalClean} · ${codeLabel} ${sirhClean} · ${ejercicioClean}`, 66, 212, 430, 16, fontRegular, 10, BANAMEX_DARK_TEXT, -3, undefined, getThemeCardBg());
    } else if (pNum === 34) {
      drawMaskedText(page, `CRONOGRAMA DE ACTIVIDADES ${ejercicioClean}`, 44, 629, 430, 18, fontBold, 14, getThemePrimary(), -4, undefined, rgb(1, 1, 1));
    } else if (pNum === 48) {
      applyP48SurroundingMatrix(page, fontBold, data.extP48SurroundingLevels);
    } else if (pNum === 49) {
      const autoGas = detectGasStationInSurroundingRisks(data);
      const gasYes =
        typeof data.extP49StructuralFlags?.gasolineras === 'boolean'
          ? data.extP49StructuralFlags.gasolineras
          : typeof data.hasGasStationRisk === 'boolean'
            ? data.hasGasStationRisk
            : autoGas;
      applyP49StructuralMatrix(page, fontBold, data.extP49StructuralFlags, gasYes);
    } else if (pNum === 50) {
      applyP50ResourcesMatrix(page, fontBold, data.extP50ResourcesFlags);
    } else if (pNum === 51) {
      applyP51NonStructuralDefaults(page, fontBold);
    } else if (pNum === 52) {
      applyP52NonStructuralDefaults(page, fontBold);
    } else if (pNum === 53) {
      applyP53NonStructuralDefaults(page, fontBold);
    } else if (pNum === 93) {
      drawMaskedText(page, `Calendario de simulacros ${ejercicioClean}`, 44, 681, 430, 18, fontBold, 14, getThemePrimary(), -4, undefined, rgb(1, 1, 1));
    }

    // Fase 7 — Reconstruir por completo el recuadro residual "Word original" de V15 P122
    if (pNum === 122) {
      const boxX = 44;
      const boxY = 136;
      const boxW = 524;
      const boxH = 52;
      page.drawRectangle({
        x: boxX,
        y: boxY,
        width: boxW,
        height: boxH,
        color: getThemeCardBg(),
        borderColor: getThemeRowAlt(),
        borderWidth: 0.6
      });
      page.drawRectangle({ x: boxX, y: boxY, width: 4, height: boxH, color: getThemeAccent() });
      const cleanNote =
        'Las medidas preventivas y de control deberán adecuarse a las actividades desarrolladas, las condiciones particulares del establecimiento y los riesgos identificados en cada área de trabajo. Las actividades de mantenimiento especializado deberán ser realizadas por personal capacitado y autorizado.';
      const noteLines = wrapTextLines(cleanNote, fontRegular, 8.2, boxW - 22);
      let ny = boxY + boxH - 15;
      for (const ln of noteLines) {
        page.drawText(ln, { x: boxX + 12, y: ny, size: 8.2, font: fontRegular, color: BANAMEX_DARK_TEXT });
        ny -= 11.4;
      }
    } else {
      // Ocultar siempre la nota "Valoración inicial de referencia..." en las páginas de listado de riesgos
      const discMask = disclaimerMaskTargets.get(pNum);
      if (discMask) {
        page.drawRectangle({
          x: 34,
          y: discMask.minY,
          width: 544,
          height: Math.max(16, discMask.maxY - discMask.minY),
          color: rgb(1, 1, 1)
        });
      }
    }

    // Insertar Designación de Responsables personalizada (solo BBVA y HSBC; Banamex permanece intacto)
    if (pNum === 32 && (data.bankId === 'bbva' || data.bankId === 'hsbc')) {
      const desigPages = renderDesignacionResponsablesPages(ctx);
      pushDynamicPages(3201, desigPages);
    }

    // Insertar Cronograma de Difusión (matriz mensual P/R + info interna/externa) y Medios de Difusión
    if (pNum === 91) {
      const difusionPages = renderCronogramaDifusionPages(ctx);
      pushDynamicPages(9101, difusionPages);
      const mediosPages = await renderMediosDifusionPages(ctx);
      pushDynamicPages(9102, mediosPages);
    }

    // Solo BBVA y HSBC: insertar Clasificación Global, Recomendaciones, Reinicio e Investigación después de P117 (Banamex intacto)
    if (pNum === 117 && (data.bankId === 'bbva' || data.bankId === 'hsbc')) {
      pushDynamicPages(11701, renderClasificacionGlobalReinicioPage(ctx));
    }

    // Hoja única de Verificación de Equipos y Daños en el Inmueble (solo BBVA y HSBC; Banamex intacto)
    if (pNum === 118 && (data.bankId === 'bbva' || data.bankId === 'hsbc')) {
      pushDynamicPages(11801, renderVerificacionEquiposDanosPage(ctx));
    }

    // Insertar las 5 páginas de Evacuación Inclusiva inmediatamente después del cierre del procedimiento general de evacuación
    if (pNum === evacuationAfterPage) {
      const inclPages = await renderInclusiveEvacuationPages(ctx);
      pushDynamicPages(1005, inclPages);
    }

    // Insertar las 2 tarjetas amarillas imprimibles (anverso y reverso) inmediatamente después
    // de la página exacta de "AUXILIO · Amenaza de bomba u objeto sospechoso".
    if (pNum === bombThreatAfterPage) {
      const bombPages = renderBombThreatCardPages(outDoc, fonts, sucursalClean, sirhClean);
      v15ToFinalPage.set(11501, finalPagesMeta.length + 1);
      for (const bp of bombPages) {
        finalPagesMeta.push({ page: bp, isStaticV15: false, skipFrame: true });
      }
    }
  }

  // Anexos adicionales configurables al final del expediente
  const extraAnnexSlots: { slotId: BankDocSlotId; tocKey: number }[] = [
    { slotId: 'nom_154', tocKey: 13501 },
    { slotId: 'mantenimiento', tocKey: 13502 },
    { slotId: 'evidencia_capacitacion', tocKey: 13503 }
  ];
  for (const extra of extraAnnexSlots) {
    if (disabledSlots.has(extra.slotId)) continue;
    if ((docsBySlot.get(extra.slotId) || []).length > 0) {
      v15ToFinalPage.set(extra.tocKey, finalPagesMeta.length + 1);
      await appendUploadedSlotDocs(extra.slotId);
    }
  }

  // Reconstruir Índice interactivo con números de página REALES y enlaces clicables
  report('Construyendo índice interactivo con paginación real...', 86);
  buildInteractiveBankIndex({
    outDoc,
    fonts,
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed,
    v15ToFinalPage,
    finalPagesMeta
  });

  // Estampar encabezados, pies dinámicos y numeración real corrida
  report('Actualizando encabezados, pies y numeración...', 88);
  const totalFinal = finalPagesMeta.length;
  // Si se seleccionó BBVA o HSBC, redibujar la portada (página 0) desde cero con 100% identidad visual del banco (sin residuos de Banamex ni marco en el logo)
  if (isCustomBrand && finalPagesMeta[0]?.page) {
    const coverPg = finalPagesMeta[0].page;
    const { width: cw, height: ch } = coverPg.getSize();

    // Limpiar completamente la portada base (elimina logo Banamex, franjas, textos y colores residuales)
    coverPg.drawRectangle({ x: 0, y: 0, width: cw, height: ch, color: rgb(1, 1, 1) });

    // Franja superior corporativa del banco
    coverPg.drawRectangle({ x: 0, y: ch - 14, width: cw, height: 14, color: brandPrimary });
    coverPg.drawRectangle({ x: 0, y: ch - 18, width: cw * 0.34, height: 4, color: brandAccent });

    // Logo oficial del banco sin recuadro ni borde
    if (brandLogoImg) {
      drawImageFitted(coverPg, brandLogoImg, 44, ch - 120, 210, 62);
    } else {
      coverPg.drawText(profile.name, { x: 44, y: ch - 96, size: 30, font: fontBold, color: brandPrimary });
    }

    // Etiqueta del ejercicio
    const yearW = Math.max(96, fontBold.widthOfTextAtSize(ejercicioClean, 16) + 26);
    coverPg.drawRectangle({ x: 44, y: 612, width: yearW, height: 28, color: brandPrimary });
    coverPg.drawText(cleanPdfText(ejercicioClean), {
      x: 56,
      y: 620,
      size: 16,
      font: fontBold,
      color: rgb(1, 1, 1)
    });

    // Título principal
    const titleLines = ['PROGRAMA', 'INTERNO DE', 'PROTECCIÓN CIVIL'];
    let ty = 556;
    for (const line of titleLines) {
      coverPg.drawText(line, {
        x: 44,
        y: ty,
        size: 36,
        font: fontBold,
        color: brandPrimary
      });
      ty -= 42;
    }

    // Línea divisoria bicolor del banco
    coverPg.drawRectangle({ x: 44, y: 454, width: 118, height: 4, color: brandAccent });
    coverPg.drawRectangle({ x: 162, y: 454, width: 406, height: 4, color: brandPrimary });

    // Banda de nombre de la sucursal
    const sucText = cleanPdfText(sucursalClean).toUpperCase();
    coverPg.drawRectangle({ x: 44, y: 410, width: 524, height: 30, color: brandPrimary });
    const sucSize = fontBold.widthOfTextAtSize(sucText, 17) > 498 ? 13.5 : 17;
    coverPg.drawText(sucText, {
      x: 56,
      y: 419,
      size: sucSize,
      font: fontBold,
      color: rgb(1, 1, 1)
    });

    // Banda de identificador (CR para BBVA / CC para HSBC)
    const codeText = cleanPdfText(`${codeLabel} ${sirhClean}`);
    const codeBarW = Math.max(150, fontBold.widthOfTextAtSize(codeText, 15) + 28);
    coverPg.drawRectangle({ x: 44, y: 374, width: codeBarW, height: 26, color: brandAccent });
    coverPg.drawText(codeText, {
      x: 56,
      y: 382,
      size: 15,
      font: fontBold,
      color: rgb(1, 1, 1)
    });

    // Razón social del banco seleccionado (nunca Banamex)
    const rzText = cleanPdfText(data.razonSocial || profile.razonSocial);
    const rzSize = fontRegular.widthOfTextAtSize(rzText, 9.5) > 524 ? 8.2 : 9.5;
    coverPg.drawText(rzText, {
      x: 44,
      y: 350,
      size: rzSize,
      font: fontBold,
      color: rgb(0.2, 0.25, 0.3)
    });

    // Tarjeta de ubicación del establecimiento
    const cardBg = rgb(0.955, 0.965, 0.978);
    const cardX = 44;
    const cardY = 216;
    const cardW = 524;
    const cardH = 82;
    coverPg.drawRectangle({ x: cardX, y: cardY, width: cardW, height: cardH, color: cardBg });
    coverPg.drawRectangle({ x: cardX, y: cardY, width: 4, height: cardH, color: brandAccent });
    coverPg.drawText('UBICACIÓN DEL ESTABLECIMIENTO', {
      x: cardX + 16,
      y: cardY + 58,
      size: 9.5,
      font: fontBold,
      color: brandPrimary
    });
    const domText = cleanPdfText(data.domicilio || '');
    if (domText) {
      const domSize = fontRegular.widthOfTextAtSize(domText, 10) > 490 ? 8.5 : 10;
      coverPg.drawText(domText.slice(0, 96), {
        x: cardX + 16,
        y: cardY + 37,
        size: domSize,
        font: fontRegular,
        color: BANAMEX_DARK_TEXT
      });
    }
    const locText = cleanPdfText(`${data.municipio || ''}${data.estado ? `, ${data.estado}` : ''}`);
    if (locText) {
      coverPg.drawText(locText, {
        x: cardX + 16,
        y: cardY + 20,
        size: 10,
        font: fontRegular,
        color: BANAMEX_DARK_TEXT
      });
    }

    // Pie de portada con color institucional del banco
    coverPg.drawRectangle({ x: 0, y: 0, width: cw, height: 36, color: brandPrimary });
    coverPg.drawRectangle({ x: 0, y: 36, width: cw, height: 3, color: brandAccent });
    const cFoot = cleanPdfText(data.razonSocial || profile.razonSocial).slice(0, 96);
    coverPg.drawText(cFoot, {
      x: 44,
      y: 14,
      size: 7.2,
      font: fontBold,
      color: rgb(1, 1, 1)
    });
    const cRight = cleanPdfText(`${profile.name} · ${codeLabel} ${sirhClean}`);
    const crw = fontBold.widthOfTextAtSize(cRight, 7.2);
    coverPg.drawText(cRight, {
      x: cw - 44 - crw,
      y: 14,
      size: 7.2,
      font: fontBold,
      color: rgb(1, 1, 1)
    });
  }

  for (let i = 1; i < finalPagesMeta.length; i++) {
    const meta = finalPagesMeta[i];
    if (meta.skipFrame) continue;
    const pg = meta.page;
    const { width: pw } = pg.getSize();

    if (isCustomBrand) {
      // Encabezado unificado con colores corporativos y logo oficial de BBVA / HSBC
      pg.drawRectangle({ x: 0, y: 722, width: pw, height: 70, color: rgb(1, 1, 1) });
      pg.drawRectangle({ x: 0, y: 785, width: pw, height: 7, color: brandPrimary });
      pg.drawRectangle({ x: 0, y: 785, width: pw * 0.24, height: 7, color: brandAccent });
      if (brandLogoImg) {
        drawImageFitted(pg, brandLogoImg, 44, 738, 128, 36);
      } else {
        pg.drawText(profile.name, { x: 44, y: 748, size: 18, font: fontBold, color: brandPrimary });
      }
      pg.drawText('PROGRAMA INTERNO DE PROTECCIÓN CIVIL', {
        x: pw - 44 - fontRegular.widthOfTextAtSize('PROGRAMA INTERNO DE PROTECCIÓN CIVIL', 7.2),
        y: 760,
        size: 7.2,
        font: fontRegular,
        color: BANAMEX_MUTED
      });
      const headerRight = `${sucursalClean} / ${ejercicioClean}`;
      const hw = fontBold.widthOfTextAtSize(headerRight, 8.2);
      pg.drawText(headerRight, {
        x: pw - 44 - hw,
        y: 747,
        size: 8.2,
        font: fontBold,
        color: brandPrimary
      });
      pg.drawLine({
        start: { x: 44, y: 725 },
        end: { x: pw - 44, y: 725 },
        thickness: 0.8,
        color: brandAccent
      });
    } else if (meta.isStaticV15 && v15HeaderEmbed) {
      // Unificar encabezado con logo oficial Banamex (/Im1) y franjas roja/azul en todas las páginas
      pg.drawRectangle({ x: 0, y: 722, width: pw, height: 70, color: rgb(1, 1, 1) });
      pg.drawPage(v15HeaderEmbed, { x: 0, y: 722 });
      pg.drawRectangle({ x: pw - 210, y: 741, width: 170, height: 14, color: rgb(1, 1, 1) });
      const headerRight = `${sucursalClean} / ${ejercicioClean}`;
      const hw = fontBold.widthOfTextAtSize(headerRight, 8);
      pg.drawText(headerRight, {
        x: pw - 44 - hw,
        y: 745,
        size: 8,
        font: fontBold,
        color: BANAMEX_DARK_TEXT
      });
    }

    stampBanamexFooterAndPageNum(
      pg,
      fonts,
      sucursalClean,
      sirhClean,
      i + 1,
      totalFinal,
      isCustomBrand ? { primary: brandPrimary, accent: brandAccent } : undefined,
      codeLabel
    );
  }

  report('Generando archivo PDF final...', 96);
  resetActiveBankTheme();
  const rawOutBytes = await outDoc.save({ useObjectStreams: true });

  // Si se solicita modo extracción por secciones ("Por partes"), devolver bytes sin cifrar y mapa exacto de índices
  if (options.returnRawBytes) {
    const v15PageGroups: Record<number, number[]> = {};
    finalPagesMeta.forEach((meta, idx) => {
      if (typeof meta.v15Num === 'number') {
        if (!v15PageGroups[meta.v15Num]) v15PageGroups[meta.v15Num] = [];
        v15PageGroups[meta.v15Num].push(idx);
      }
    });
    activeDiagnostics = null;
    return { totalPages: totalFinal, rawBytes: rawOutBytes, v15PageGroups };
  }

  let finalOutBytes: Uint8Array = rawOutBytes;
  if (!options.preview) {
    report('Aplicando protección contra edición...', 98);
    try {
      finalOutBytes = await encryptPDF(rawOutBytes, '', {
        ownerPassword: 'Meyersound1##',
        allowPrinting: true,
        allowHighQualityPrint: true,
        allowModifying: false,
        allowCopying: false,
        allowAnnotating: false,
        allowFillingForms: false,
        allowAssembly: false
      });
    } catch (encErr) {
      console.warn('[BankPIPC] No se pudo cifrar el PDF, se guarda sin protección:', encErr);
      finalOutBytes = rawOutBytes;
    }
  }
  const blob = new Blob([finalOutBytes as unknown as BlobPart], { type: 'application/pdf' });
  if (isDev && activeDiagnostics) {
    const elapsedMs = Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - tStart);
    const memInfo = (typeof performance !== 'undefined' ? (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory : undefined);
    console.info('[BankPIPC Diagnostics]', {
      ...activeDiagnostics,
      totalFinalPages: totalFinal,
      bytesBeforeEncrypt: rawOutBytes.byteLength,
      bytesAfterEncrypt: finalOutBytes.byteLength,
      encryptOverheadBytes: finalOutBytes.byteLength - rawOutBytes.byteLength,
      elapsedMs,
      usedJSHeapMB: memInfo ? Number((memInfo.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : 'no medible'
    });
  }
  activeDiagnostics = null;
  const fileName = `P.I.P.C. ${ejercicioClean} ${sucursalClean}${sirhClean ? ` ${codeLabel} ${sirhClean}` : ''}`
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (options.preview) {
    return { blobUrl: URL.createObjectURL(blob), totalPages: totalFinal };
  }

  await savePdf(blob, `${fileName}.pdf`);
  return { totalPages: totalFinal };
}
