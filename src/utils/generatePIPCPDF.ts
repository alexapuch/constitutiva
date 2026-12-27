import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { PDFDocument } from 'pdf-lib';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import { pdfjs } from 'react-pdf';
import Swal from 'sweetalert2';
import { DocumentInfo, Employee, RiskData } from '../types';
import {
  PIPCDesignId,
  PIPCInstitutionalSectionId,
  PIPC_DESIGN_THEMES,
  PIPC_INSTITUCIONAL_SECTIONS_PDF_URL,
  PIPC_INSTITUCIONAL_ATLAS_PDF_URL,
  PIPC_INSTITUCIONAL_SENALIZACION_V2_PDF_URL,
  PIPC_INSTITUCIONAL_PRIMEROS_AUXILIOS_COMP_URL,
  PIPC_INSTITUCIONAL_PRIMEROS_AUXILIOS_V3_URL,
  PIPC_INSTITUCIONAL_INCENDIO_EVAC_V5_URL,
  PIPC_INSTITUCIONAL_INCENDIO_EVAC_V5_MAP,
  PIPC_INSTITUCIONAL_SECTION_PAGE_MAP,
  drawInstitutionalChrome,
  drawInstitutionalCover
} from './pipcDesignThemes';
import {
  BotiquinesSectionData,
  syncBotiquinesFromEvidencia
} from './pipcBotiquines';
import { renderBotiquinesSectionVector } from './pipcBotiquinesPDF';
import { FIRMA_JORGE_BASE64 } from './firmaJorge';
import { BRIGADISTAS_FUNCIONES_DATA } from './pipcBrigadistasData';
import {
  renderDirectorioEmergenciasVector,
  renderMantenimientoPreventivoVector,
  renderMedidasEquipoSeguridadVector,
  renderCapacitacionYGuiaSimulacroVector
} from './pipcInstitutionalVectorPages';
import { sortEmployees } from './employees';
import { generateConstitutivaPDF } from './generateConstitutivaPDF';
import { generateSimulacroPDF } from './generateSimulacroPDF';
import { generateRiesgosPDF, RiesgosPDFData } from './generateRiesgosPDF';
import { generateIncendioPDF, IncendioPDFData } from './generateIncendioPDF';
import { ACTIVITIES_LIST, MONTHS_LIST } from './generateCalendarioPDF';
import {
  InternalRisksSection,
  buildDefaultRiesgosData,
  buildDefaultIncendioData,
  buildDefaultCalendarioGrid
} from './pipcTemplates';
import { generatePdfName } from './pdfNameGenerator';
import { savePdf } from './savePdf';
import {
  resolveRiskPhotoAsJpegDataUrl,
  generateCroquis250mDataUrl,
  loadCrossOriginImage,
  discoverSurroundingRisksForCoords,
  computeDistanceMeters
} from './generateCroquis250mImage';

pdfjs.GlobalWorkerOptions.workerSrc = `//unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

export interface EvidenciaFotograficaItem {
  id: string;
  signalType: string;
  label: string;
  cantidad: string;
  ubicacion?: string;
  photoDataUrl: string;
  photoDataUrls?: string[];
}

export interface CroquisPlacedSign {
  id: string;
  signalType: string;
  label: string;
  xPct: number; // 0 a 100 (% del ancho de la imagen)
  yPct: number; // 0 a 100 (% del alto de la imagen)
  rotation?: number; // 0, 90, 180, 270
}

export interface PuntosCriticosData {
  brigadaPrimerosAuxilios: boolean;
  combateIncendios: boolean;
  equipoContraIncendios: boolean;
  equipoPrimerosAuxilios: boolean;
  alarma: boolean;
  rutasEvacuacion: boolean;
  salidasEmergencia: boolean;
  alarmaSonora: boolean;
  notaCorrectiva: string;
}

export interface PIPCPDFConfig {
  designId?: PIPCDesignId;
  docInfo: DocumentInfo;
  employees: Employee[];

  // Pág. 1 y 5: Datos de la Empresa
  razonSocial: string;
  nombreComercial: string;
  representanteLegal: string;
  direccion: string;
  municipio: string;
  estado: string;
  rfc: string;
  horario: string;
  numTrabajadores: string;
  afluenciaClientes: string;
  telefono: string;
  m2Construccion: string;
  giro: string;
  anio: string;

  // Pág. 6: Croquis de Ubicación
  coordenadas: string;
  croquisUbicacionImg?: string; // base64 o data URL

  // Pág. 7: Riesgos Circundantes
  riesgosCircundantesMode: 'table' | 'images';
  riesgosCircundantesList: RiskData[];
  riesgosCircundantesImgs: string[]; // si el usuario pega capturas

  // Pág. 8: Croquis Riesgos Circundantes
  croquisCircundantesImg?: string;
  simbologiaItems: { label: string; color: string }[];

  // Pág. 45: Actividad Económica y Puntos Críticos
  actividadEconomicaText: string;
  puntosCriticos: PuntosCriticosData;

  // Pág. 46: Riesgos Internos
  riesgosInternos: InternalRisksSection;

  // Pág. 54+: Inventario Señaléticas y Equipos de Emergencia
  inventarioImgs: string[]; // imágenes pegadas por el usuario (o usa las del machote si está vacío y useDefaultInventario=true)
  evidenciaItems?: EvidenciaFotograficaItem[]; // fotos subidas desde el Carrete del iPhone / Galería por señal
  useDefaultInventarioIfEmpty?: boolean;

  // Pág. 55+ (después del Inventario de Señaléticas): Croquis de Señaléticas y Equipos de Emergencia
  croquisSenaleticaBaseImg?: string;
  croquisSenaleticaSigns?: CroquisPlacedSign[];
  croquisSenaleticaIconScale?: number; // % respecto al ancho de la imagen (default 6.5)
  omitCroquisSenaletica?: boolean;

  // Estudios opcionales personalizados (si no se pasan, se autogeneran)
  riesgosData?: RiesgosPDFData;
  incendioData?: IncendioPDFData;
  botiquinesData?: BotiquinesSectionData;
  calendarioGrid?: boolean[][];
  turnosSimulacro?: 'M' | 'MV' | 'MVN';

  onProgress?: (stepText: string, percent: number) => void;
}

function releaseCanvas(c?: HTMLCanvasElement | null) {
  if (!c) return;
  try {
    c.width = 0;
    c.height = 0;
  } catch {
    // ignore
  }
}

/**
 * Renderiza una página de un documento PDF de pdfjs a un HTMLCanvasElement.
 * Escala 1.9: resolución de alta definición (~140 DPI) que garantiza que todas
 * las letras, tablas, firmas y marcos se lean 100% nítidos sin pixelación.
 */
async function renderPdfPageToCanvas(
  pdfDoc: any,
  pageNum: number,
  scale: number = 1.9,
  allowHighResOnMobile: boolean = false
): Promise<HTMLCanvasElement> {
  const isMobileDevice = typeof window !== 'undefined' && window.innerWidth < 768;
  const effectiveScale =
    isMobileDevice && !allowHighResOnMobile ? Math.min(scale, 1.85) : scale;
  const page = await pdfDoc.getPage(pageNum);
  const viewport = page.getViewport({ scale: effectiveScale });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas } as any).promise;
  try {
    page.cleanup();
  } catch {
    // ignore
  }
  return canvas;
}

const basePdfBytesCache = new Map<string, ArrayBuffer>();

async function loadPdfDocument(url: string): Promise<any> {
  let arrayBuffer = basePdfBytesCache.get(url);
  if (!arrayBuffer) {
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`No se pudo cargar el archivo PDF base (${res.status}): ${url}`);
    }
    arrayBuffer = await res.arrayBuffer();
    basePdfBytesCache.set(url, arrayBuffer);
  }
  return await pdfjs.getDocument({ data: new Uint8Array(arrayBuffer.slice(0)) }).promise;
}

/**
 * Convierte una URL de imagen (incluyendo URLs externas o dataURL) a DataURL base64.
 */
async function fetchImageAsDataUrl(url: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:')) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

/**
 * Obtiene las dimensiones naturales de una imagen en base64/dataURL.
 */
async function getImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 800, height: img.naturalHeight || 600 });
    img.onerror = () => resolve({ width: 800, height: 600 });
    img.src = dataUrl;
  });
}

/**
 * Compone la imagen base del croquis subida por el usuario con las señaléticas NOM-003
 * colocadas interactivamente (click en PC / touch en celular) en sus coordenadas porcentuales exactas.
 */
async function composeCroquisSenaleticaImage(
  baseImgDataUrl: string,
  placedSigns: CroquisPlacedSign[],
  iconScalePct: number = 6.5
): Promise<{ dataUrl: string; width: number; height: number } | null> {
  if (!baseImgDataUrl) return null;
  const baseImg = await loadCrossOriginImage(baseImgDataUrl);
  if (!baseImg) return null;

  const natW = baseImg.naturalWidth || baseImg.width || 1200;
  const natH = baseImg.naturalHeight || baseImg.height || 900;

  // Escalar el lienzo para que el lado mayor tenga entre 1600px y 2200px (máxima nitidez de iconos y plano)
  const maxSide = Math.max(natW, natH);
  const scaleFactor = maxSide < 1600 ? 1600 / maxSide : maxSide > 2200 ? 2200 / maxSide : 1;
  const cw = Math.round(natW * scaleFactor);
  const ch = Math.round(natH * scaleFactor);

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Fondo blanco sólido + imagen del croquis
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, cw, ch);
  ctx.drawImage(baseImg, 0, 0, cw, ch);

  if (placedSigns && placedSigns.length > 0) {
    // Precargar iconos de señalética necesarios
    const iconImgs: Record<string, HTMLImageElement> = {};
    const uniqueTypes = Array.from(new Set(placedSigns.map((s) => s.signalType)));
    for (const sType of uniqueTypes) {
      if (!sType || sType === 'otro') continue;
      try {
        const loaded = await loadCrossOriginImage(`/senales/${sType}.png`);
        if (loaded) iconImgs[sType] = loaded;
      } catch {
        // ignore
      }
    }

    const effectivePct = Math.max(3, Math.min(16, iconScalePct || 6.5));
    const iconSizePx = (effectivePct / 100) * cw;

    for (const sign of placedSigns) {
      const cx = (Math.max(0, Math.min(100, sign.xPct)) / 100) * cw;
      const cy = (Math.max(0, Math.min(100, sign.yPct)) / 100) * ch;
      const rotRad = ((sign.rotation || 0) * Math.PI) / 180;

      ctx.save();
      ctx.translate(cx, cy);
      if (rotRad !== 0) {
        ctx.rotate(rotRad);
      }

      const iconImg = iconImgs[sign.signalType];
      if (iconImg) {
        // Placa blanca de respaldo con borde sutil para que la señal destaque claramente sobre los muros
        const pad = Math.max(2, iconSizePx * 0.06);
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
        ctx.lineWidth = Math.max(1.5, iconSizePx * 0.035);
        ctx.beginPath();
        ctx.rect(-iconSizePx / 2 - pad, -iconSizePx / 2 - pad, iconSizePx + pad * 2, iconSizePx + pad * 2);
        ctx.fill();
        ctx.stroke();

        ctx.drawImage(iconImg, -iconSizePx / 2, -iconSizePx / 2, iconSizePx, iconSizePx);
      } else {
        // Icono vectorial NOM-003 para Punto de Reunión / Otro equipo
        const r = iconSizePx / 2;
        ctx.fillStyle = '#16a34a';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = Math.max(2, iconSizePx * 0.06);
        ctx.beginPath();
        ctx.rect(-r, -r, iconSizePx, iconSizePx);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = `bold ${Math.round(iconSizePx * 0.42)}px Helvetica, Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('PR', 0, 0);
      }

      ctx.restore();
    }
  }

  const outDataUrl = canvas.toDataURL('image/jpeg', 0.91);
  releaseCanvas(canvas);
  return { dataUrl: outDataUrl, width: cw, height: ch };
}

export async function generatePIPCPDF(
  config: PIPCPDFConfig,
  preview: boolean = false
): Promise<string | void> {
  const report = (text: string, pct: number) => {
    if (config.onProgress) config.onProgress(text, Math.min(99, Math.max(1, Math.round(pct))));
  };

  const designId: PIPCDesignId = config.designId || 'clasico';
  const isInstitutional = designId === 'institucional';

  let baseFrameCanvas: HTMLCanvasElement | null = null;
  let templatePdf: any = null;
  let institutionalSectionsBuffer: ArrayBuffer | null = null;
  let institutionalAtlasBuffer: ArrayBuffer | null = null;
  let institutionalSenalizacionV2Buffer: ArrayBuffer | null = null;
  let institutionalPrimerosAuxCompBuffer: ArrayBuffer | null = null;
  let institutionalPrimerosAuxV3Buffer: ArrayBuffer | null = null;
  let institutionalIncendioEvacV5Buffer: ArrayBuffer | null = null;

  try {
    report('Cargando plantilla base del PIPC...', 5);

    const [
      loadedTemplatePdf,
      loadedInstBuf,
      loadedAtlasBuf,
      loadedSenalV2Buf,
      loadedPrimerosAuxCompBuf,
      loadedPrimerosAuxV3Buf,
      loadedIncendioEvacV5Buf,
      preloadedLogoImg,
      preloadedWmImg,
      preloadedBotiquinSignImg
    ] = await Promise.all([
      loadPdfDocument('/api/protected-assets/pipc-2026-template.pdf'),
      isInstitutional
        ? fetch(PIPC_INSTITUCIONAL_SECTIONS_PDF_URL).then((r) => {
            if (!r.ok) throw new Error(`No se pudo cargar ${PIPC_INSTITUCIONAL_SECTIONS_PDF_URL}`);
            return r.arrayBuffer();
          })
        : Promise.resolve(null),
      isInstitutional
        ? fetch(PIPC_INSTITUCIONAL_ATLAS_PDF_URL).then((r) => {
            if (!r.ok) throw new Error(`No se pudo cargar ${PIPC_INSTITUCIONAL_ATLAS_PDF_URL}`);
            return r.arrayBuffer();
          })
        : Promise.resolve(null),
      isInstitutional
        ? fetch(PIPC_INSTITUCIONAL_SENALIZACION_V2_PDF_URL).then((r) => {
            if (!r.ok) throw new Error(`No se pudo cargar ${PIPC_INSTITUCIONAL_SENALIZACION_V2_PDF_URL}`);
            return r.arrayBuffer();
          })
        : Promise.resolve(null),
      isInstitutional
        ? fetch(PIPC_INSTITUCIONAL_PRIMEROS_AUXILIOS_COMP_URL).then((r) => {
            if (!r.ok)
              throw new Error(`No se pudo cargar ${PIPC_INSTITUCIONAL_PRIMEROS_AUXILIOS_COMP_URL}`);
            return r.arrayBuffer();
          })
        : Promise.resolve(null),
      isInstitutional
        ? fetch(PIPC_INSTITUCIONAL_PRIMEROS_AUXILIOS_V3_URL).then((r) => {
            if (!r.ok)
              throw new Error(`No se pudo cargar ${PIPC_INSTITUCIONAL_PRIMEROS_AUXILIOS_V3_URL}`);
            return r.arrayBuffer();
          })
        : Promise.resolve(null),
      isInstitutional
        ? fetch(PIPC_INSTITUCIONAL_INCENDIO_EVAC_V5_URL).then((r) => {
            if (!r.ok)
              throw new Error(`No se pudo cargar ${PIPC_INSTITUCIONAL_INCENDIO_EVAC_V5_URL}`);
            return r.arrayBuffer();
          })
        : Promise.resolve(null),
      isInstitutional ? loadCrossOriginImage('/seprisa-logo.png') : Promise.resolve(null),
      isInstitutional ? loadCrossOriginImage('/seprisa-watermark.png') : Promise.resolve(null),
      isInstitutional ? loadCrossOriginImage('/senales/botiquin.png') : Promise.resolve(null)
    ]);
    templatePdf = loadedTemplatePdf;
    institutionalSectionsBuffer = loadedInstBuf;
    institutionalAtlasBuffer = loadedAtlasBuf;
    institutionalSenalizacionV2Buffer = loadedSenalV2Buf;
    institutionalPrimerosAuxCompBuffer = loadedPrimerosAuxCompBuf;
    institutionalPrimerosAuxV3Buffer = loadedPrimerosAuxV3Buf;
    institutionalIncendioEvacV5Buffer = loadedIncendioEvacV5Buf;

    let blankFrameDataUrl = '';
    let seprisaLogoDataUrl: string | null = null;
    let seprisaWatermarkDataUrl: string | null = null;
    let defaultBotiquinSignDataUrl: string | null = null;

    if (isInstitutional && preloadedBotiquinSignImg) {
      try {
        const bc = document.createElement('canvas');
        bc.width = preloadedBotiquinSignImg.naturalWidth || 200;
        bc.height = preloadedBotiquinSignImg.naturalHeight || 200;
        const bctx = bc.getContext('2d')!;
        bctx.drawImage(preloadedBotiquinSignImg, 0, 0);
        defaultBotiquinSignDataUrl = bc.toDataURL('image/png');
        releaseCanvas(bc);
      } catch {}
    }

    if (!isInstitutional) {
      // 1. Extraer el marco base limpio (borde café + marca de agua SEPRISA + ícono inferior derecho) desde la pág. 10
      report('Preparando marco institucional y marca de agua...', 10);
      baseFrameCanvas = await renderPdfPageToCanvas(templatePdf, 10, 1.9);
      const frameCtx = baseFrameCanvas.getContext('2d')!;
      const fw = baseFrameCanvas.width;
      const fh = baseFrameCanvas.height;

      // Borrar el título "ACTA CONSTITUTIVA" de la pág. 10 para dejar solo el marco + marca de agua
      frameCtx.fillStyle = '#ffffff';
      frameCtx.fillRect(fw * 0.15, fh * 0.04, fw * 0.70, fh * 0.10);
      // Borrar el número "10" arriba del loguito inferior derecho
      frameCtx.fillRect(fw * 0.86, fh * 0.885, fw * 0.10, fh * 0.036);

      blankFrameDataUrl = baseFrameCanvas.toDataURL('image/jpeg', 0.86);
    } else {
      report('Preparando diseño institucional SEPRISA...', 10);
      try {
        const logoImg = preloadedLogoImg;
        if (logoImg) {
          const lc = document.createElement('canvas');
          lc.width = logoImg.naturalWidth || 200;
          lc.height = logoImg.naturalHeight || 200;
          const lctx = lc.getContext('2d')!;
          lctx.drawImage(logoImg, 0, 0);
          seprisaLogoDataUrl = lc.toDataURL('image/png');
          releaseCanvas(lc);
        }

        const wmImg = preloadedWmImg || logoImg;
        if (wmImg) {
          const wc = document.createElement('canvas');
          const wmPx = Math.min(1100, Math.max(850, wmImg.naturalWidth || 960));
          wc.width = wmPx;
          wc.height = wmPx;
          const wctx = wc.getContext('2d')!;
          wctx.clearRect(0, 0, wmPx, wmPx);
          wctx.imageSmoothingEnabled = true;
          wctx.imageSmoothingQuality = 'high';
          wctx.globalAlpha = 0.075;
          const wmPad = Math.round(wmPx * 0.04);
          wctx.drawImage(wmImg, wmPad, wmPad, wmPx - wmPad * 2, wmPx - wmPad * 2);
          seprisaWatermarkDataUrl = wc.toDataURL('image/png');
          releaseCanvas(wc);
        }
      } catch {
        // continuar sin logo/watermark si falla
      }
    }

    // Crear documento maestro jsPDF (Tamaño Carta vertical: 215.9 x 279.4 mm)
    // En diseño clásico cifra directo en jsPDF; en diseño institucional cifra al final tras incrustar los 22 vectores con pdf-lib
    const doc = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'letter',
      compress: true,
      ...(isInstitutional
        ? {}
        : {
            encryption: {
              ownerPassword: 'Meyersound1##',
              userPermissions: ['print']
            }
          })
    });

    const institutionalVectorOverlays: {
      targetPageNum: number;
      source:
        | 'sections'
        | 'atlas'
        | 'senalizacion_v2'
        | 'primeros_aux_comp'
        | 'primeros_aux_v3'
        | 'incendio_evac_v5';
      srcPageIndex: number;
    }[] = [];

    const pageW = doc.internal.pageSize.getWidth(); // 215.9
    const pageH = doc.internal.pageSize.getHeight(); // 279.4

    let currentPageNum = 1;
    let lastSectionKicker = 'INFORMACIÓN GENERAL';

    // Helper para agregar el fondo institucional a la página actual
    const applyBlankFrameToCurrentPage = (sectionKicker?: string) => {
      if (!isInstitutional) {
        doc.addImage(blankFrameDataUrl, 'JPEG', 0, 0, pageW, pageH, 'pipc_blank_frame', 'FAST');
      } else {
        const kicker = sectionKicker || lastSectionKicker;
        lastSectionKicker = kicker;
        drawInstitutionalChrome(doc, {
          commercialName: config.nombreComercial || config.razonSocial || 'ESTABLECIMIENTO',
          anio: config.anio || '2026',
          sectionKicker: kicker,
          pageNum: currentPageNum,
          watermarkDataUrl: seprisaWatermarkDataUrl,
          logoDataUrl: seprisaLogoDataUrl
        });
      }
    };

    // Helper para abrir una nueva página con el fondo institucional
    const addFramedPage = (sectionKicker?: string): number => {
      doc.addPage();
      currentPageNum++;
      applyBlankFrameToCurrentPage(sectionKicker);
      return currentPageNum;
    };

    // Helper para preparar el bitmap de una página estática (permite lotes en paralelo)
    const prepareStaticTemplatePage = async (templatePageIndex: number) => {
      const canvas = await renderPdfPageToCanvas(
        templatePdf,
        templatePageIndex,
        isInstitutional ? 2.5 : 2.2,
        isInstitutional
      );
      if (!isInstitutional) {
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(canvas.width * 0.87, canvas.height * 0.885, canvas.width * 0.09, canvas.height * 0.037);
        const imgData = canvas.toDataURL('image/jpeg', 0.88);
        releaseCanvas(canvas);
        return { imgData, sw: canvas.width, sh: canvas.height };
      }
      const origCtx = canvas.getContext('2d')!;
      origCtx.fillStyle = '#ffffff';
      origCtx.fillRect(canvas.width * 0.86, canvas.height * 0.885, canvas.width * 0.11, canvas.height * 0.045);

      const sx = Math.round(canvas.width * 0.055);
      const sy = Math.round(canvas.height * 0.046);
      const sw = Math.round(canvas.width * 0.89);
      const sh = Math.round(canvas.height * 0.852);
      const crop = document.createElement('canvas');
      crop.width = sw;
      crop.height = sh;
      const cctx = crop.getContext('2d')!;
      cctx.fillStyle = '#ffffff';
      cctx.fillRect(0, 0, sw, sh);
      cctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      const imgPixels = cctx.getImageData(0, 0, sw, sh);
      const pxData = imgPixels.data;
      for (let i = 0; i < pxData.length; i += 4) {
        if (Math.min(pxData[i], pxData[i + 1], pxData[i + 2]) > 170) {
          pxData[i + 3] = 0;
        }
      }
      cctx.putImageData(imgPixels, 0, 0);
      const imgData = crop.toDataURL('image/png');
      releaseCanvas(crop);
      releaseCanvas(canvas);
      return { imgData, sw, sh };
    };

    const stampPreparedStaticTemplatePage = (
      prepared: { imgData: string; sw: number; sh: number },
      sectionKicker?: string
    ): number => {
      doc.addPage();
      currentPageNum++;
      if (!isInstitutional) {
        doc.addImage(prepared.imgData, 'JPEG', 0, 0, pageW, pageH, undefined, 'FAST');
      } else {
        applyBlankFrameToCurrentPage(sectionKicker);
        const maxW = pageW - 24;
        const maxH = pageH - 38;
        let destW = maxW;
        let destH = destW * (prepared.sh / prepared.sw);
        if (destH > maxH) {
          destH = maxH;
          destW = destH * (prepared.sw / prepared.sh);
        }
        const destX = (pageW - destW) / 2;
        const destY = 22;
        doc.addImage(prepared.imgData, 'PNG', destX, destY, destW, destH, undefined, 'FAST');
      }
      return currentPageNum;
    };

    // Helper para copiar una página estática del PDF machote (limpiando su número de página viejo)
    const addStaticTemplatePage = async (
      templatePageIndex: number,
      sectionKicker?: string
    ): Promise<number> => {
      const prepared = await prepareStaticTemplatePage(templatePageIndex);
      return stampPreparedStaticTemplatePage(prepared, sectionKicker);
    };

    // Helper para insertar una de las secciones técnicas actualizadas como PDF 100% vectorial (pdf-lib)
    const addInstitutionalSectionPage = async (
      sectionId: PIPCInstitutionalSectionId,
      sectionKicker: string
    ): Promise<number> => {
      const v5Index = PIPC_INSTITUCIONAL_INCENDIO_EVAC_V5_MAP[sectionId];
      if (v5Index !== undefined && isInstitutional && institutionalIncendioEvacV5Buffer) {
        doc.addPage();
        currentPageNum++;
        applyBlankFrameToCurrentPage(sectionKicker);
        institutionalVectorOverlays.push({
          targetPageNum: currentPageNum,
          source: 'incendio_evac_v5',
          srcPageIndex: v5Index
        });
        return currentPageNum;
      }
      if (!isInstitutional || !institutionalSectionsBuffer) {
        return currentPageNum;
      }
      doc.addPage();
      currentPageNum++;
      applyBlankFrameToCurrentPage(sectionKicker);
      institutionalVectorOverlays.push({
        targetPageNum: currentPageNum,
        source: 'sections',
        srcPageIndex: PIPC_INSTITUCIONAL_SECTION_PAGE_MAP[sectionId] - 1
      });
      return currentPageNum;
    };

    // Helper para incrustar todas las páginas de un sub-PDF (Acta, Riesgos, Incendio, Simulacro) dentro del marco PIPC
    const appendSubPdfWithFrame = async (
      subPdfBlobUrl: string,
      firstPageTitle?: string,
      sectionKicker?: string
    ): Promise<number> => {
      const subPdf = await loadPdfDocument(subPdfBlobUrl);
      const numSubPages = subPdf.numPages;
      let firstInsertedPage = currentPageNum + 1;

      for (let p = 1; p <= numSubPages; p++) {
        doc.addPage();
        currentPageNum++;

        // 1. Aplicar marco institucional limpio
        applyBlankFrameToCurrentPage(sectionKicker);

        // 2. Renderizar la página del sub-PDF a alta definición (escala 2.6 = ~200 DPI, texto y números nítidos)
        const subPageCanvas = await renderPdfPageToCanvas(subPdf, p, 2.6);

        const hasTopTitle = p === 1 && !!firstPageTitle;
        // Mantener proporciones exactas del sub-pdf dentro del marco
        const marginX = 15;
        const destW = pageW - marginX * 2; // 185.9 mm
        const subAspect = subPageCanvas.height / subPageCanvas.width;
        let destH = destW * subAspect;
        const maxH = hasTopTitle ? pageH - (isInstitutional ? 48 : 42) : pageH - (isInstitutional ? 40 : 26);
        let destY = hasTopTitle ? (isInstitutional ? 32 : 28) : (isInstitutional ? 26 : 13);
        if (destH > maxH) {
          destH = maxH;
        }
        const destX = (pageW - destW) / 2;

        // 3. Fondo blanco sólido para evitar transparencia con la marca de agua en tablas de Acta, Riesgos, Incendio y Simulacro
        doc.setFillColor(255, 255, 255);
        doc.rect(destX - 0.5, destY - 0.5, destW + 1, destH + 1, 'F');

        // 4. Incrustar con alta calidad sin compresión destructiva
        const subImgData = subPageCanvas.toDataURL('image/jpeg', 0.92);
        releaseCanvas(subPageCanvas);

        doc.addImage(subImgData, 'JPEG', destX, destY, destW, destH, undefined, 'FAST');

        if (hasTopTitle && firstPageTitle) {
          if (isInstitutional) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(13.5);
            doc.setTextColor(19, 41, 73);
            doc.text(firstPageTitle.toUpperCase(), marginX, 26);
            doc.setFillColor(168, 31, 43);
            doc.rect(marginX, 27.8, 18, 0.8, 'F');
          } else {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(13.5);
            doc.setTextColor(0, 0, 0);
            doc.text(firstPageTitle.toUpperCase(), pageW / 2, 23, { align: 'center' });
          }
        }
      }

      try {
        await subPdf.destroy();
      } catch {}
      try {
        URL.revokeObjectURL(subPdfBlobUrl);
      } catch {}

      return firstInsertedPage;
    };

    // Diccionario para guardar en qué página real cayó cada sección para el ÍNDICE (Pág. 2)
    const sectionPages: Record<string, number> = {};

    // =========================================================================
    // PÁGINA 1: PORTADA
    // =========================================================================
    report('Generando Portada e Índice...', 14);
    if (isInstitutional) {
      drawInstitutionalCover(doc, {
        anio: config.anio || '2026',
        nombreComercial: config.nombreComercial || '',
        razonSocial: config.razonSocial || '',
        municipio: config.municipio || 'PLAYA DEL CARMEN',
        estado: config.estado || 'QUINTANA ROO',
        logoDataUrl: seprisaLogoDataUrl
      });
    } else {
      applyBlankFrameToCurrentPage();

      doc.setTextColor(0, 0, 0);
      doc.setFont('times', 'bold');
      doc.setFontSize(22);
      doc.text('PROGRAMA INTERNO DE PROTECCIÓN', pageW / 2, 32, { align: 'center' });
      doc.text(`CIVIL ${config.anio || '2026'}`, pageW / 2, 43, { align: 'center' });

      // Razón Social
      doc.setFont('times', 'normal');
      doc.setFontSize(16.5);
      const razonLines = doc.splitTextToSize((config.razonSocial || '').toUpperCase(), pageW - 44);
      let portadaY = 119;
      doc.text(razonLines, pageW / 2, portadaY, { align: 'center', lineHeightFactor: 1.3 });
      portadaY += razonLines.length * 10 + 8;

      // Nombre Comercial entre comillas
      doc.setFont('times', 'bold');
      doc.setFontSize(21);
      const comercialLines = doc.splitTextToSize(`“${(config.nombreComercial || '').toUpperCase()}”`, pageW - 40);
      doc.text(comercialLines, pageW / 2, portadaY, { align: 'center', lineHeightFactor: 1.3 });
    }

    // =========================================================================
    // PÁGINA 2: ÍNDICE (Reservamos la hoja 2; se llena al final con los folios exactos)
    // =========================================================================
    addFramedPage('INFORMACIÓN GENERAL'); // Página 2

    // =========================================================================
    // PÁGINA 3: PRESENTACIÓN (Parte 1 - Dinámica con Nombre Comercial y Dirección)
    // =========================================================================
    sectionPages.presentacion = addFramedPage('INFORMACIÓN GENERAL');
    if (isInstitutional) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(19, 41, 73);
      doc.text('PRESENTACIÓN', 19, 30);
      doc.setFillColor(168, 31, 43);
      doc.rect(19, 32, 18, 0.8, 'F');
      doc.setTextColor(30, 41, 59);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(0, 0, 0);
      doc.text('PRESENTACIÓN', pageW / 2, 30, { align: 'center' });
    }

    const presMargin = 19;
    const presWidth = pageW - presMargin * 2;
    let presY = 41;

    const writeJustifiedParagraph = (text: string, fontSize = 10.8, lineSpacing = 5.1) => {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(fontSize);
      const lines = doc.splitTextToSize(text, presWidth);
      doc.text(text, presMargin, presY, { align: 'justify', maxWidth: presWidth, lineHeightFactor: 1.35 });
      presY += lines.length * lineSpacing + 4.5;
    };

    writeJustifiedParagraph(
      'El Programa Interno de Protección civil, hoy en día más que un requisito refleja el desarrollo y el nivel cultural a que se deben las instituciones y empresas del sector público y privado. Es una herramienta útil en la planeación y operación que se circunscribe al ámbito de esta empresa, que previene, prepara y organiza para responder efectivamente ante la presencia de riesgos que pudieran generar una emergencia o desastre en su entorno.'
    );

    writeJustifiedParagraph(
      'Se realiza con la convicción de diseñar y activar medidas preventivas y de respuesta ante escenarios de emergencia, que permitan garantizar la continuidad de las funciones sustantivas de la empresa, salvaguardar la integridad física de las personas que laboran o concurren en calidad de clientes, proveedores y usuarios en general de sus espacios y con el afán de proteger los bienes propiedad de la misma.'
    );

    writeJustifiedParagraph(
      'Actualmente la secretaria de Protección Civil, Prevención de Riesgos y Bomberos, en este Municipio de Solidaridad ha diseñado una guía para la elaboración e implementación de programas internos de Protección Civil en atención a la Ley del Sistema Estatal de Protección Civil del Estado de Quintana Roo, a la Ley General de Protección Civil y el Programa Nacional de Protección Civil.'
    );

    writeJustifiedParagraph(
      'En este sentido el enfoque se traduce en la propuesta implícita del desarrollo de tres planes sustantivos:'
    );

    writeJustifiedParagraph(
      '          El plan operativo para implementación de unidades internas (llámense brigadas de la misma empresa) de protección civil de naturaleza operativa.'
    );

    writeJustifiedParagraph(
      '          El plan de contingencias (de naturaleza geográfica) y que en este plan se refiere a los riesgos del entorno y del medio ambiente. Y'
    );

    writeJustifiedParagraph(
      '          El plan de continuidad de operaciones, de carácter netamente funcional para la empresa.'
    );

    writeJustifiedParagraph(
      'Cabe destacar que la metodología para el presente programa obedece y se apega de conformidad a la normativa existente y actual. Como antecedentes del marco jurídico aplicable se toma como partida el decreto por el que se emite el manual de organización y operación del Sistema Nacional de Protección civil (D. O. F. 13 Junio del 2018), el Programa Nacional de Protección Civil 2014-2018-2006 (D.O.F. 30 de Abril 2014), la Guía Técnica para la implementación de Programas Internos de Protección Civil, publicada por la Secretaría de Gobernación (marzo de 1994), última reforma a la Ley General de Protección Civil (D.O.F. 19 de Enero del 2018).'
    );

    const fullAddrText = `${(config.direccion || '').toUpperCase()}, ${(config.municipio || 'PLAYA DEL CARMEN').toUpperCase()}, ESTADO DE ${(config.estado || 'QUINTANA ROO').toUpperCase()}`;

    const drawRichJustifiedParagraph = (
      segments: { text: string; bold: boolean }[],
      x: number,
      startY: number,
      maxWidth: number,
      fontSize = 10.8,
      lineSpacing = 5.1
    ) => {
      doc.setFontSize(fontSize);
      type WordPart = { text: string; bold: boolean; width: number };
      type WordGroup = { parts: WordPart[]; width: number };

      const groups: WordGroup[] = [];
      let currentGroup: WordGroup | null = null;

      segments.forEach((seg) => {
        doc.setFont('helvetica', seg.bold ? 'bold' : 'normal');
        const chunks = seg.text.split(/(\s+)/);
        chunks.forEach((chunk) => {
          if (!chunk) return;
          if (/^\s+$/.test(chunk)) {
            if (currentGroup) {
              groups.push(currentGroup);
              currentGroup = null;
            }
          } else {
            const w = doc.getTextWidth(chunk);
            if (!currentGroup) {
              currentGroup = { parts: [{ text: chunk, bold: seg.bold, width: w }], width: w };
            } else {
              currentGroup.parts.push({ text: chunk, bold: seg.bold, width: w });
              currentGroup.width += w;
            }
          }
        });
      });
      if (currentGroup) {
        groups.push(currentGroup);
      }

      doc.setFont('helvetica', 'normal');
      const normalSpaceW = doc.getTextWidth(' ');

      const lines: { words: WordGroup[]; totalWordsWidth: number }[] = [];
      let currentLine: WordGroup[] = [];
      let currentWordsW = 0;

      groups.forEach((grp) => {
        const spacesW = currentLine.length * normalSpaceW;
        if (currentLine.length > 0 && currentWordsW + spacesW + grp.width > maxWidth) {
          lines.push({ words: currentLine, totalWordsWidth: currentWordsW });
          currentLine = [grp];
          currentWordsW = grp.width;
        } else {
          currentLine.push(grp);
          currentWordsW += grp.width;
        }
      });
      if (currentLine.length > 0) {
        lines.push({ words: currentLine, totalWordsWidth: currentWordsW });
      }

      let curY = startY;
      lines.forEach((line, lineIdx) => {
        const isLastLine = lineIdx === lines.length - 1;
        const gaps = line.words.length - 1;
        const spaceW =
          !isLastLine && gaps > 0
            ? (maxWidth - line.totalWordsWidth) / gaps
            : normalSpaceW;

        let curX = x;
        line.words.forEach((grp) => {
          grp.parts.forEach((part) => {
            doc.setFont('helvetica', part.bold ? 'bold' : 'normal');
            doc.text(part.text, curX, curY);
            curX += part.width;
          });
          curX += spaceW;
        });
        curY += lineSpacing;
      });

      return curY;
    };

    drawRichJustifiedParagraph(
      [
        {
          text: 'Se establece la obligación de integrar las brigadas internas de Protección Civil, cuya finalidad es; Proteger a las personas y a la sociedad ante la eventualidad de un desastre provocado por agentes naturales o humanos, a través de acciones que reduzcan o eliminen la pérdida de vidas humanas, la destrucción de bienes materiales y daños a la naturaleza, con las tareas de desarrollar y operar las acciones de Protección Civil del personal que labora en los diversos espacios de ',
          bold: false
        },
        {
          text: `“${(config.nombreComercial || '').toUpperCase()}”`,
          bold: true
        },
        {
          text: ' El cual se encuentra Ubicado ',
          bold: false
        },
        {
          text: fullAddrText,
          bold: true
        },
        {
          text: ', de las personas que acuden en general a sus instalaciones, equipo, bienes y de su acervo.',
          bold: false
        }
      ],
      presMargin,
      presY,
      presWidth,
      10.5,
      5.0
    );

    // =========================================================================
    // PÁGINA 4: PRESENTACIÓN (Parte 2 - Estática de pág. 4)
    // =========================================================================
    await addStaticTemplatePage(4, 'INFORMACIÓN GENERAL');

    // =========================================================================
    // PÁGINA 5: DATOS DE LA EMPRESA
    // =========================================================================
    report('Generando Datos de la Empresa y Croquis...', 20);
    sectionPages.datosEmpresa = addFramedPage('INFORMACIÓN GENERAL');

    if (isInstitutional) {
      const marginX = 16;
      const contentW = pageW - marginX * 2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(168, 31, 43);
      doc.text('FICHA TÉCNICA DEL ESTABLECIMIENTO', marginX, 25);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(19);
      doc.setTextColor(19, 41, 73);
      doc.text('Datos de la empresa', marginX, 33);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.28);
      doc.line(marginX, 36.5, pageW - marginX, 36.5);

      // Hero Card #132949 (solo NOMBRE COMERCIAL, igual al machote)
      doc.setFillColor(19, 41, 73);
      doc.rect(marginX, 41, contentW, 21, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(203, 213, 225);
      doc.text('NOMBRE COMERCIAL', marginX + 5.5, 47);
      doc.setFontSize(16.5);
      doc.setTextColor(255, 255, 255);
      doc.text((config.nombreComercial || '').toUpperCase() || '—', marginX + 5.5, 56.5);

      // KPI Cards #EFF4F8 (número grande arriba + etiqueta abajo, sin franja lateral)
      const kpiW = (contentW - 4) / 2;
      doc.setFillColor(239, 244, 248);
      doc.rect(marginX, 66, kpiW, 21, 'F');
      doc.rect(marginX + kpiW + 4, 66, kpiW, 21, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(19);
      doc.setTextColor(19, 41, 73);
      doc.text(String(config.numTrabajadores || '1'), marginX + 5.5, 75.5);
      doc.text(String(config.afluenciaClientes || '10'), marginX + kpiW + 9.5, 75.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(71, 85, 105);
      doc.text('Número de trabajadores', marginX + 5.5, 82.5);
      doc.text('Afluencia de clientes al 100% de capacidad', marginX + kpiW + 9.5, 82.5);

      const datosRowsInst = [
        ['RAZÓN SOCIAL', (config.razonSocial || '').toUpperCase()],
        ['DIRECCIÓN', (config.direccion || '').toUpperCase()],
        ['MUNICIPIO', (config.municipio || 'PLAYA DEL CARMEN').toUpperCase()],
        ['ESTADO', (config.estado || 'QUINTANA ROO').toUpperCase()],
        ['RFC', (config.rfc || '').toUpperCase()],
        ['HORARIO DE FUNCIONAMIENTO', (config.horario || '').toUpperCase()],
        ['NOMBRE DEL REPRESENTANTE LEGAL', (config.representanteLegal || config.razonSocial || '').toUpperCase()]
      ];

      autoTable(doc, {
        startY: 92,
        body: datosRowsInst,
        theme: 'plain',
        margin: { left: marginX, right: marginX },
        styles: {
          font: 'helvetica',
          fontSize: 8.8,
          textColor: [19, 41, 73],
          fillColor: [255, 255, 255],
          halign: 'left',
          valign: 'middle',
          cellPadding: { top: 4, bottom: 4, left: 4.5, right: 4.5 }
        },
        columnStyles: {
          0: { cellWidth: 64, fontStyle: 'normal', textColor: [71, 85, 105], fontSize: 7.8 },
          1: { cellWidth: contentW - 64, fontStyle: 'bold', textColor: [19, 41, 73] }
        },
        didParseCell: (data) => {
          if (data.section === 'body') {
            data.cell.styles.fillColor = data.row.index % 2 === 0 ? [239, 244, 248] : [255, 255, 255];
          }
        }
      });

      // Tarjeta inferior DATOS DEL ASESOR con franja lateral #132949
      const asesorY = Math.min(222, ((doc as any).lastAutoTable?.finalY || 200) + 8);
      doc.setFillColor(239, 244, 248);
      doc.rect(marginX, asesorY, contentW, 28, 'F');
      doc.setFillColor(19, 41, 73);
      doc.rect(marginX, asesorY, 1.5, 28, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(71, 85, 105);
      doc.text('DATOS DEL ASESOR', marginX + 5.5, asesorY + 6);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(19, 41, 73);
      doc.text('JORGE HUMBERTO MEZA CONTRERAS', marginX + 5.5, asesorY + 13);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(51, 65, 85);
      doc.text('CENAPRED/ENAPROC-ENA-17011209', marginX + 5.5, asesorY + 19);
      doc.text('MPDC/SPCPRyB/AUT-DT/RPS/028/2026', marginX + 5.5, asesorY + 24);
    } else {
      // Fondo blanco sólido para el título y la tabla completa
      doc.setFillColor(255, 255, 255);
      doc.rect(pageW / 2 - 55, 19, 110, 10, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(0, 0, 0);
      doc.text('DATOS DE LA EMPRESA', pageW / 2, 26, { align: 'center' });

      const datosRows = [
        ['RAZÓN SOCIAL', (config.razonSocial || '').toUpperCase()],
        ['NOMBRE COMERCIAL', (config.nombreComercial || '').toUpperCase()],
        ['DIRECCIÓN', (config.direccion || '').toUpperCase()],
        ['MUNICIPIO', (config.municipio || 'PLAYA DEL CARMEN').toUpperCase()],
        ['ESTADO', (config.estado || 'QUINTANA ROO').toUpperCase()],
        ['RFC', (config.rfc || '').toUpperCase()],
        ['HORARIO DE FUNCIONAMIENTO', (config.horario || '').toUpperCase()],
        ['NUMERO DE TRABAJADORES', String(config.numTrabajadores || '1')],
        ['AFLUENCIA DE CLIENTES AL 100% DE\nCAPACIDAD', String(config.afluenciaClientes || '10')],
        ['NOMBRE DEL REPRESENTANTE LEGAL:', (config.representanteLegal || config.razonSocial || '').toUpperCase()],
        [
          'DATOS DEL ASESOR',
          'JORGE HUMBERTO MEZA CONTRERAS\nCENAPRED/ENAPROC-ENA-17011209\n\nMPDC/SPCPRyB/AUT-DT/RPS/028/2026'
        ]
      ];

      // Fondo blanco sólido para todo el contenedor de la tabla de Datos de la Empresa
      doc.setFillColor(255, 255, 255);
      doc.rect(28, 38, pageW - 56, 185, 'F');

      autoTable(doc, {
        startY: 40,
        body: datosRows,
        theme: 'plain',
        margin: { left: 30, right: 30 },
        styles: {
          font: 'helvetica',
          fontSize: 9.5,
          textColor: [0, 0, 0],
          fillColor: [255, 255, 255],
          halign: 'center',
          valign: 'middle',
          cellPadding: { top: 4, bottom: 4, left: 4, right: 4 },
          lineColor: [0, 0, 0],
          lineWidth: 0.25
        },
        columnStyles: {
          0: { cellWidth: 68, fillColor: [255, 255, 255] },
          1: { cellWidth: pageW - 60 - 68, fillColor: [255, 255, 255] }
        }
      });
    }

    // =========================================================================
    // PÁGINA 6: CROQUIS DE UBICACIÓN
    // =========================================================================
    sectionPages.croquisUbicacion = addFramedPage('INFORMACIÓN GENERAL');

    if (isInstitutional) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(168, 31, 43);
      doc.text('LOCALIZACIÓN DEL INMUEBLE', 16, 25);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(19);
      doc.setTextColor(19, 41, 73);
      doc.text('Croquis de ubicación', 16, 33);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.28);
      doc.line(16, 36.5, pageW - 16, 36.5);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(0, 0, 0);
      doc.text('CROQUIS DE UBICACIÓN', pageW / 2, 34, { align: 'center' });
    }

    // Obtener API Key de Google Maps y coordenadas numéricas para fotos y croquis
    let mapsApiKey = '';
    try {
      const kRes = await fetch('/api/maps-key');
      if (kRes.ok) {
        const kData = await kRes.json();
        mapsApiKey = kData?.key || '';
      }
    } catch {
      // ignore
    }

    const coordParts = (config.coordenadas || '').split(',').map((s) => parseFloat(s.trim()));
    const centerLat = !isNaN(coordParts[0]) ? coordParts[0] : 20.650283395825614;
    const centerLng = !isNaN(coordParts[1]) ? coordParts[1] : -87.06150292348663;

    let ubicacionImgData = config.croquisUbicacionImg || '';
    if (!ubicacionImgData && mapsApiKey) {
      const autoSatUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${centerLat},${centerLng}&zoom=18&size=640x480&scale=2&maptype=hybrid&markers=color:red%7C${centerLat},${centerLng}&key=${mapsApiKey}`;
      const loadedSat = await loadCrossOriginImage(autoSatUrl);
      if (loadedSat) {
        const c = document.createElement('canvas');
        c.width = loadedSat.naturalWidth || 800;
        c.height = loadedSat.naturalHeight || 600;
        c.getContext('2d')!.drawImage(loadedSat, 0, 0);
        ubicacionImgData = c.toDataURL('image/jpeg', 0.9);
      }
    }

    if (ubicacionImgData) {
      const dims = await getImageDimensions(ubicacionImgData);
      const maxW = pageW - 24; // 191.9 mm
      const maxH = 148;
      let drawW = maxW;
      let drawH = (dims.height / dims.width) * drawW;
      if (drawH > maxH) {
        drawH = maxH;
        drawW = (dims.width / dims.height) * drawH;
      }
      const imgX = (pageW - drawW) / 2;
      doc.setFillColor(255, 255, 255);
      doc.rect(imgX, 49, drawW, drawH, 'F');
      doc.addImage(ubicacionImgData, 'JPEG', imgX, 49, drawW, drawH, undefined, 'FAST');
    } else {
      doc.setDrawColor(180, 180, 180);
      doc.rect(18, 49, pageW - 36, 145);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(120, 120, 120);
      doc.text('IMAGEN SATELITAL DE UBICACIÓN', pageW / 2, 120, { align: 'center' });
      doc.setTextColor(0, 0, 0);
    }

    if (isInstitutional) {
      const mX = 16;
      const cW = pageW - mX * 2;
      doc.setFillColor(239, 244, 248);
      doc.rect(mX, 200, cW, 18, 'F');
      doc.setFillColor(19, 41, 73);
      doc.rect(mX, 200, 1.5, 18, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(168, 31, 43);
      doc.text('COORDENADAS', mX + 5, 206);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(19, 41, 73);
      doc.text(config.coordenadas || `${centerLat}, ${centerLng}`, mX + 5, 213.5);

      doc.setFillColor(239, 244, 248);
      doc.rect(mX, 222, cW, 24, 'F');
      doc.setFillColor(19, 41, 73);
      doc.rect(mX, 222, 1.5, 24, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(168, 31, 43);
      doc.text('DESCRIPCIÓN DE ACTIVIDADES', mX + 5, 228);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(19, 41, 73);
      const actLines = doc.splitTextToSize((config.giro || '').toUpperCase(), cW - 10);
      doc.text(actLines.slice(0, 2), mX + 5, 235);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('COORDENADAS', pageW / 2, 205, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.text(config.coordenadas || `${centerLat}, ${centerLng}`, pageW / 2, 210.5, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.text('DESCRIPCIÓN DE ACTIVIDADES', pageW / 2, 218.5, { align: 'center' });
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10.5);
      const actLines = doc.splitTextToSize((config.giro || '').toUpperCase(), pageW - 36);
      doc.text(actLines, pageW / 2, 224, { align: 'center' });
    }

    // =========================================================================
    // PÁGINA 7+: RIESGOS CIRCUNDANTES
    // =========================================================================
    report('Generando Riesgos Circundantes y cargando fotografías...', 27);
    sectionPages.riesgosCircundantes = currentPageNum + 1;

    // Verificar que los riesgos correspondan a las coordenadas actuales (<= 450m).
    // Si pertenecen a otro punto (ej. caché de Playa del Carmen cuando se pegaron coordenadas de Mérida),
    // se descubren automáticamente los establecimientos reales de las nuevas coordenadas.
    let activeRiesgosList = (config.riesgosCircundantesList || []).filter((p) => {
      if (typeof p.lat === 'number' && typeof p.lng === 'number') {
        return computeDistanceMeters(centerLat, centerLng, p.lat, p.lng) <= 450;
      }
      return false;
    });
    if (
      activeRiesgosList.length === 0 &&
      mapsApiKey &&
      config.riesgosCircundantesMode !== 'images'
    ) {
      report('Buscando establecimientos a 250 m de las coordenadas...', 26);
      const discovered = await discoverSurroundingRisksForCoords(
        centerLat,
        centerLng,
        mapsApiKey,
        config.nombreComercial
      );
      if (discovered.length > 0) {
        activeRiesgosList = discovered;
      }
    }

    if (config.riesgosCircundantesMode === 'images' && config.riesgosCircundantesImgs.length > 0) {
      for (let i = 0; i < config.riesgosCircundantesImgs.length; i++) {
        addFramedPage('INFORMACIÓN GENERAL');
        if (isInstitutional) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.setTextColor(168, 31, 43);
          doc.text('IDENTIFICACIÓN DEL ENTORNO', 16, 25);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(19);
          doc.setTextColor(19, 41, 73);
          doc.text('Riesgos circundantes', 16, 33);
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.28);
          doc.line(16, 36.5, pageW - 16, 36.5);
        } else {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(13.5);
          doc.setTextColor(0, 0, 0);
          doc.text('RIESGOS CIRCUNDANTES', pageW / 2, 26, { align: 'center' });
        }

        const imgData = config.riesgosCircundantesImgs[i];
        const dims = await getImageDimensions(imgData);
        const maxW = pageW - 28;
        const maxH = 205;
        let drawW = maxW;
        let drawH = (dims.height / dims.width) * drawW;
        if (drawH > maxH) {
          drawH = maxH;
          drawW = (dims.width / dims.height) * drawH;
        }
        const imgX = (pageW - drawW) / 2;
        // Fondo blanco sólido detrás de la imagen pegada
        doc.setFillColor(255, 255, 255);
        doc.rect(imgX, 38, drawW, drawH, 'F');
        doc.addImage(imgData, 'JPEG', imgX, 38, drawW, drawH, undefined, 'FAST');
      }
    } else if (activeRiesgosList && activeRiesgosList.length > 0) {
      // Pre-cargar fotos de los riesgos circundantes como JPEG limpio (vía proxy o Street View/Satélite)
      const loadedPhotos: (string | null)[] = await Promise.all(
        activeRiesgosList.map((r) =>
          resolveRiskPhotoAsJpegDataUrl(r, mapsApiKey, centerLat, centerLng)
        )
      );

      // Si son <= 5 riesgos, caben todos en 1 sola página ajustando ligeramente la altura de fila
      const chunkSize = activeRiesgosList.length <= 5 ? 5 : 4;
      for (let c = 0; c < activeRiesgosList.length; c += chunkSize) {
        const chunk = activeRiesgosList.slice(c, c + chunkSize);
        const chunkPhotos = loadedPhotos.slice(c, c + chunkSize);

        addFramedPage('INFORMACIÓN GENERAL');
        if (isInstitutional) {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(7.5);
          doc.setTextColor(168, 31, 43);
          doc.text('IDENTIFICACIÓN DEL ENTORNO', 16, 25);
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(19);
          doc.setTextColor(19, 41, 73);
          doc.text('Riesgos circundantes', 16, 33);
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.28);
          doc.line(16, 36.5, pageW - 16, 36.5);
        } else {
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(13.5);
          doc.setTextColor(0, 0, 0);
          doc.text('RIESGOS CIRCUNDANTES', pageW / 2, 26, { align: 'center' });
        }

        const isFiveRows = chunk.length === 5;
        const tableX = 16;
        const tableY = isFiveRows ? (isInstitutional ? 40 : 36) : 48;
        const tableW = pageW - 32; // 183.9 mm
        const col1W = 38;
        const col2W = 26;
        const col3W = tableW - col1W - col2W;
        const headerH = 9.5;
        const rowH = isFiveRows ? 38 : 40;

        // Fondo blanco sólido para todo el bloque de la tabla de Riesgos Circundantes
        const totalTableH = headerH + chunk.length * rowH;
        doc.setFillColor(255, 255, 255);
        doc.rect(tableX, tableY, tableW, totalTableH, 'F');

        // Encabezado Institucional (#132949) o Clásico Guinda (#7b1f1c)
        if (isInstitutional) {
          doc.setFillColor(19, 41, 73);
        } else {
          doc.setFillColor(123, 31, 28);
        }
        doc.rect(tableX, tableY, tableW, headerH, 'F');
        doc.setDrawColor(100, 100, 100);
        doc.setLineWidth(0.25);
        doc.rect(tableX, tableY, tableW, headerH, 'S');
        doc.line(tableX + col1W, tableY, tableX + col1W, tableY + headerH);
        doc.line(tableX + col1W + col2W, tableY, tableX + col1W + col2W, tableY + headerH);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(255, 255, 255);
        doc.text('FOTO', tableX + col1W / 2, tableY + 6.2, { align: 'center' });
        doc.text('DISTANCIA', tableX + col1W + col2W / 2, tableY + 6.2, { align: 'center' });
        doc.text('RIESGO', tableX + col1W + col2W + col3W / 2, tableY + 6.2, { align: 'center' });

        doc.setTextColor(0, 0, 0);
        chunk.forEach((risk, idx) => {
          const ry = tableY + headerH + idx * rowH;

          // Fondo blanco sólido en cada fila para evitar cualquier transparencia
          doc.setFillColor(255, 255, 255);
          doc.rect(tableX, ry, tableW, rowH, 'FD');

          doc.setDrawColor(110, 110, 110);
          doc.line(tableX + col1W, ry, tableX + col1W, ry + rowH);
          doc.line(tableX + col1W + col2W, ry, tableX + col1W + col2W, ry + rowH);

          // Foto + nombre del lugar abajo
          const photoData = chunkPhotos[idx];
          const photoSize = isFiveRows ? 25.5 : 27;
          const photoX = tableX + (col1W - photoSize) / 2;
          if (photoData) {
            doc.addImage(photoData, 'JPEG', photoX, ry + 2, photoSize, photoSize, undefined, 'FAST');
            doc.setDrawColor(180, 180, 180);
            doc.rect(photoX, ry + 2, photoSize, photoSize, 'S');
          }
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.8);
          doc.setTextColor(80, 30, 25);
          const nameLines = doc.splitTextToSize(risk.name || '', col1W - 3);
          doc.text(nameLines.slice(0, 2), tableX + col1W / 2, ry + photoSize + 5.2, {
            align: 'center',
            lineHeightFactor: 1.15
          });

          // Distancia
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(9.5);
          doc.setTextColor(30, 30, 30);
          doc.text((risk.distance || '').toUpperCase(), tableX + col1W + col2W / 2, ry + rowH / 2 + 1, { align: 'center' });

          // Nivel de riesgo
          const textStartX = tableX + col1W + col2W + 4;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(20, 20, 20);
          doc.text('Nivel de riesgo: ', textStartX, ry + 6.5);
          const lvlOffset = doc.getTextWidth('Nivel de riesgo: ');
          doc.setFont('helvetica', 'normal');
          doc.text(`${risk.riskLevel || 'Medio'}.`, textStartX + lvlOffset, ry + 6.5);

          // Limpiar la descripción para evitar prefijos duplicados ("Riesgo: Riesgo...")
          let cleanDesc = (risk.riskDescription || '').trim();
          cleanDesc = cleanDesc.replace(/^riesgo\s*:\s*/i, '').trim();
          if (/^riesgo\s+/i.test(cleanDesc)) {
            cleanDesc = cleanDesc.replace(/^riesgo\s+/i, '').trim();
          }
          if (cleanDesc.length > 0) {
            cleanDesc = cleanDesc.charAt(0).toUpperCase() + cleanDesc.slice(1);
          }

          // Imprimir etiqueta "Riesgo: " en negrita UNA SOLA VEZ
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8);
          doc.setTextColor(20, 20, 20);
          const riesgoLabel = 'Riesgo: ';
          doc.text(riesgoLabel, textStartX, ry + 12);
          const labelW = doc.getTextWidth(riesgoLabel);

          // Texto descriptivo en normal (comenzando inmediatamente después de la etiqueta sin sobreponerse)
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.6);
          doc.setTextColor(30, 30, 30);

          const firstLineMaxW = col3W - 8 - labelW;
          const fullLineMaxW = col3W - 8;
          const words = cleanDesc.split(/\s+/).filter(Boolean);
          let firstLine = '';
          let nextWordIdx = 0;
          for (let w = 0; w < words.length; w++) {
            const candidate = firstLine ? `${firstLine} ${words[w]}` : words[w];
            if (doc.getTextWidth(candidate) <= firstLineMaxW) {
              firstLine = candidate;
              nextWordIdx = w + 1;
            } else {
              break;
            }
          }

          if (firstLine) {
            doc.text(firstLine, textStartX + labelW, ry + 12);
          }

          const remainingText = words.slice(nextWordIdx).join(' ');
          if (remainingText) {
            const restLines = doc.splitTextToSize(remainingText, fullLineMaxW);
            doc.text(restLines.slice(0, 5), textStartX, ry + 15.6, { lineHeightFactor: 1.25 });
          }
        });
      }
    } else {
      // Fallback: página 7 del machote si no se cargaron riesgos
      await addStaticTemplatePage(7, 'INFORMACIÓN GENERAL');
    }

    // =========================================================================
    // PÁGINA 8 (ref): CROQUIS RIESGOS CIRCUNDANTES (250 M A LA REDONDA)
    // =========================================================================
    report('Generando Croquis de Riesgos Circundantes (250 m a la redonda)...', 31);
    sectionPages.croquisRiesgosCircundantes = addFramedPage('INFORMACIÓN GENERAL');

    if (isInstitutional) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(168, 31, 43);
      doc.text('ENTORNO A 250 METROS', 16, 25);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(19);
      doc.setTextColor(19, 41, 73);
      doc.text('Croquis riesgos circundantes', 16, 33);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.28);
      doc.line(16, 36.5, pageW - 16, 36.5);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(0, 0, 0);
      doc.text('CROQUIS RIESGOS CIRCUNDANTES', pageW / 2, 28, { align: 'center' });
    }

    let croquis250Img = config.croquisCircundantesImg || '';
    if (!croquis250Img && mapsApiKey) {
      const autoCroquis = await generateCroquis250mDataUrl({
        lat: centerLat,
        lng: centerLng,
        places: activeRiesgosList || [],
        mapsApiKey
      });
      if (autoCroquis) {
        croquis250Img = autoCroquis;
      }
    }

    const croqBoxX = 14;
    const croqBoxY = isInstitutional ? 41 : 36;
    const croqBoxW = pageW - 28; // 187.9 mm
    const croqImgH = (croqBoxW * 740) / 980; // ~141.9 mm manteniendo proporción exacta 980x740

    // Fondo blanco sólido detrás del croquis para evitar transparencias
    doc.setFillColor(255, 255, 255);
    doc.rect(croqBoxX, croqBoxY, croqBoxW, croqImgH + 28, 'F');

    if (croquis250Img) {
      doc.addImage(croquis250Img, 'JPEG', croqBoxX, croqBoxY, croqBoxW, croqImgH, undefined, 'FAST');
    }

    // Recuadro inferior con Nombre Comercial y Dirección del establecimiento evaluado
    const infoBoxY = croqBoxY + croqImgH + 4;
    const infoBoxH = 22;
    if (isInstitutional) {
      doc.setFillColor(239, 244, 248);
      doc.rect(croqBoxX, infoBoxY, croqBoxW, infoBoxH, 'F');
      doc.setFillColor(19, 41, 73);
      doc.rect(croqBoxX, infoBoxY, 1.5, infoBoxH, 'F');
    } else {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(30, 58, 138);
      doc.setLineWidth(0.35);
      doc.rect(croqBoxX, infoBoxY, croqBoxW, infoBoxH, 'FD');
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(11, 21, 42);
    doc.text(
      `ESTABLECIMIENTO EVALUADO: “${(config.nombreComercial || '').toUpperCase()}”`,
      croqBoxX + croqBoxW / 2,
      infoBoxY + 7,
      { align: 'center' }
    );

    const dirCroqText = `DIRECCIÓN: ${(config.direccion || '').toUpperCase()}, ${(config.municipio || 'PLAYA DEL CARMEN').toUpperCase()}, ${(config.estado || 'QUINTANA ROO').toUpperCase()}, MÉXICO.`;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(30, 30, 30);
    const dirCroqLines = doc.splitTextToSize(dirCroqText, croqBoxW - 8);
    doc.text(dirCroqLines.slice(0, 2), croqBoxX + croqBoxW / 2, infoBoxY + 13.5, {
      align: 'center',
      lineHeightFactor: 1.25
    });
    doc.setTextColor(0, 0, 0);

    // =========================================================================
    // PÁGINA 9 (ref): SUBPROGRAMA DE PREVENCIÓN
    // =========================================================================
    if (isInstitutional) {
      sectionPages.subprogramaPrevencion = addFramedPage('SUBPROGRAMA DE PREVENCIÓN / ORGANIZACIÓN');
      const spMargin = 16;
      const spW = pageW - spMargin * 2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(19, 41, 73);
      doc.text('SUBPROGRAMA DE PREVENCIÓN', spMargin, 30);
      doc.setFillColor(168, 31, 43);
      doc.rect(spMargin, 32, 22, 0.9, 'F');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(51, 65, 85);
      doc.text(
        'Conjunto de acciones, procedimientos y recursos destinados a reducir los riesgos identificados en el inmueble, organizar la Unidad Interna de Protección Civil y garantizar la seguridad de trabajadores, clientes y visitantes.',
        spMargin,
        40,
        { maxWidth: spW, lineHeightFactor: 1.4 }
      );

      const spCards = [
        { num: '01', title: 'Unidad Interna y Acta Constitutiva', desc: 'Formalización de la UIPC, brigadas multifuncionales y organigrama operativo del establecimiento.' },
        { num: '02', title: 'Análisis de Riesgos y Agentes Perturbadores', desc: 'Evaluación de fenómenos naturales y antropogénicos, método Mosler y grado de riesgo de incendio.' },
        { num: '03', title: 'Directorio de Emergencias y Señalización', desc: 'Números de respuesta inmediata y señalética normativa conforme a la NOM-003-SEGOB-2011.' },
        { num: '04', title: 'Inventarios y Croquis de Seguridad', desc: 'Registro fotográfico, ubicación y distribución de extintores, botiquines, rutas de evacuación y alarmas.' },
        { num: '05', title: 'Programa de Mantenimiento Preventivo', desc: 'Calendarización anual de recarga de extintores, instalaciones eléctricas, gas y equipo de seguridad.' },
        { num: '06', title: 'Capacitación y Simulacros', desc: 'Programa de formación de brigadistas, difusión preventiva y cédula oficial de evaluación de simulacros.' }
      ];

      let cardY = 60;
      spCards.forEach((c) => {
        doc.setFillColor(239, 244, 248);
        doc.rect(spMargin, cardY, spW, 24, 'F');
        doc.setFillColor(19, 41, 73);
        doc.rect(spMargin, cardY, 16, 24, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(255, 255, 255);
        doc.text(c.num, spMargin + 8, cardY + 13.5, { align: 'center' });

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(19, 41, 73);
        doc.text(c.title, spMargin + 21, cardY + 9);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(51, 65, 85);
        doc.text(c.desc, spMargin + 21, cardY + 15.5, { maxWidth: spW - 26, lineHeightFactor: 1.3 });

        cardY += 28;
      });
    } else {
      sectionPages.subprogramaPrevencion = await addStaticTemplatePage(9);
    }

    // =========================================================================
    // PÁGINAS 10+ (ref): ACTA CONSTITUTIVA (Justo debajo del título en la pág. 10)
    // =========================================================================
    report('Generando e integrando Acta Constitutiva...', 35);
    const actaDocInfo: DocumentInfo = {
      ...config.docInfo,
      commercial_name: config.nombreComercial,
      company_name: config.razonSocial,
      address: `${config.direccion} | ${config.municipio}`,
      activity: config.giro
    };
    const actaBlobUrl = (await generateConstitutivaPDF(actaDocInfo, config.employees, true)) as string;
    if (actaBlobUrl) {
      sectionPages.actaConstitutiva = await appendSubPdfWithFrame(
        actaBlobUrl,
        'ACTA CONSTITUTIVA',
        'SUBPROGRAMA DE PREVENCIÓN / ORGANIZACIÓN'
      );
    } else {
      sectionPages.actaConstitutiva = currentPageNum + 1;
    }

    if (isInstitutional) {
      report('Integrando Funciones de Brigadistas...', 40);
      sectionPages.funcionesBrigadistas = addFramedPage('SUBPROGRAMA DE PREVENCIÓN / ORGANIZACIÓN');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(168, 31, 43);
      doc.text('ORGANIZACIÓN DE LA UIPC', 13, 24.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(19, 41, 73);
      doc.text('Funciones de brigadistas', 13, 32);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.28);
      doc.line(13, 35.2, pageW - 13, 35.2);

      autoTable(doc, {
        startY: 39,
        head: [['NOMBRE', 'FUNCIÓN']],
        body: BRIGADISTAS_FUNCIONES_DATA.map((b) => [b.nombre, b.funcion]),
        theme: 'grid',
        rowPageBreak: 'avoid',
        margin: { left: 13, right: 13, top: 24, bottom: 20 },
        willDrawPage: (data) => {
          if (data.pageNumber > 1) {
            currentPageNum = doc.getNumberOfPages();
            applyBlankFrameToCurrentPage('SUBPROGRAMA DE PREVENCIÓN / ORGANIZACIÓN');
          }
        },
        headStyles: {
          fillColor: [19, 41, 73],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 8.5,
          cellPadding: 2.4,
          lineColor: [203, 213, 225],
          lineWidth: 0.25
        },
        bodyStyles: {
          font: 'helvetica',
          fontSize: 7.2,
          textColor: [22, 30, 46],
          fillColor: [255, 255, 255],
          valign: 'top',
          cellPadding: { top: 2.6, bottom: 2.6, left: 3.2, right: 3.2 },
          lineColor: [203, 213, 225],
          lineWidth: 0.25
        },
        columnStyles: {
          0: {
            cellWidth: 42,
            fontStyle: 'bold',
            textColor: [19, 41, 73],
            fillColor: [239, 244, 248],
            halign: 'left',
            fontSize: 7.5
          },
          1: {
            cellWidth: pageW - 26 - 42,
            fillColor: [255, 255, 255],
            halign: 'left'
          }
        }
      });
    }

    // =========================================================================
    // PÁGINA 14 (ref): IDENTIFICACIÓN DE AGENTES PERTURBADORES (con Nombre Comercial dinámico)
    // =========================================================================
    report('Integrando Identificación de Agentes Perturbadores y Método Mosler...', 44);
    sectionPages.identificacionAgentes = currentPageNum + 1;
    {
      doc.addPage();
      currentPageNum++;
      const p14Canvas = await renderPdfPageToCanvas(templatePdf, 14, 2.0);
      if (!isInstitutional) {
        const p14Ctx = p14Canvas.getContext('2d')!;
        // Reemplazar la franja inferior donde aparece "ZONA DE OFERTAS" con el fondo limpio del frame
        const sy = p14Canvas.height * 0.695;
        const sh = p14Canvas.height * 0.24;
        p14Ctx.drawImage(
          baseFrameCanvas!,
          0,
          baseFrameCanvas!.height * 0.695,
          baseFrameCanvas!.width,
          baseFrameCanvas!.height * 0.24,
          0,
          sy,
          p14Canvas.width,
          sh
        );
        // Limpiar número de página viejo
        p14Ctx.fillStyle = '#ffffff';
        p14Ctx.fillRect(p14Canvas.width * 0.87, p14Canvas.height * 0.885, p14Canvas.width * 0.09, p14Canvas.height * 0.037);

        doc.addImage(p14Canvas.toDataURL('image/jpeg', 0.88), 'JPEG', 0, 0, pageW, pageH, undefined, 'FAST');
        releaseCanvas(p14Canvas);

        const p14Margin = 13;
        const p14Width = pageW - p14Margin * 2;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(0, 0, 0);
        const comentarioText = `COMENTARIO: Los agentes perturbadores antes mencionados se refieren a las condiciones generales de la zona en que se encuentra ubicado el inmueble y es importante tomarlos en cuenta para los planes y programas de prevención y respuesta a emergencias del inmueble así como para entrar en comunicación con la Dirección Municipal de Protección Civil del Municipio de Solidaridad a efecto de contar con la información necesaria para disminuir los efectos dañinos de los agentes antes mencionados y para contar con los datos estadísticos de ocurrencia de los mismos en la zona. Importante considerar el caso de ${(config.nombreComercial || '').toUpperCase()} Los siguientes:`;
        doc.setFont('helvetica', 'normal');
        doc.text(comentarioText, p14Margin, 200, { align: 'justify', maxWidth: p14Width, lineHeightFactor: 1.28 });

        doc.setTextColor(180, 20, 20);
        const agText =
          'AGENTES PERTURBADORES: Colapso de suelo, Huracanes, Trombas, Inundaciones, Incendios, Explosiones, Concentraciones masivas, Interrupción de servicios, Accidentes aéreos, terrestres, fluviales, Terrorismo y sabotaje.';
        doc.text(agText, p14Margin, 236, { maxWidth: p14Width, lineHeightFactor: 1.28 });
        doc.setTextColor(0, 0, 0);
      } else {
        applyBlankFrameToCurrentPage('SUBPROGRAMA DE PREVENCIÓN / AGENTES PERTURBADORES');
        const sx = Math.round(p14Canvas.width * 0.055);
        const sy = Math.round(p14Canvas.height * 0.165);
        const sw = Math.round(p14Canvas.width * 0.89);
        const sh = Math.round(p14Canvas.height * 0.52);
        const crop14 = document.createElement('canvas');
        crop14.width = sw;
        crop14.height = sh;
        const c14ctx = crop14.getContext('2d')!;
        c14ctx.fillStyle = '#ffffff';
        c14ctx.fillRect(0, 0, sw, sh);
        c14ctx.drawImage(p14Canvas, sx, sy, sw, sh, 0, 0, sw, sh);
        const img14 = crop14.toDataURL('image/jpeg', 0.90);
        releaseCanvas(crop14);
        releaseCanvas(p14Canvas);

        const p14Margin = 15;
        const p14Width = pageW - p14Margin * 2;
        const destH = Math.min(142, p14Width * (sh / sw));
        doc.setFillColor(255, 255, 255);
        doc.rect(p14Margin - 0.5, 21.5, p14Width + 1, destH + 1, 'F');
        doc.addImage(img14, 'JPEG', p14Margin, 22, p14Width, destH, undefined, 'FAST');

        const boxY = 22 + destH + 7;
        doc.setFillColor(239, 244, 248);
        doc.rect(p14Margin, boxY, p14Width, 56, 'F');
        doc.setFillColor(19, 41, 73);
        doc.rect(p14Margin, boxY, 1.8, 56, 'F');

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.8);
        doc.setTextColor(30, 41, 59);
        const comentarioText = `COMENTARIO: Los agentes perturbadores antes mencionados se refieren a las condiciones generales de la zona en que se encuentra ubicado el inmueble y es importante tomarlos en cuenta para los planes y programas de prevención y respuesta a emergencias del inmueble así como para entrar en comunicación con la Dirección Municipal de Protección Civil del Municipio de Solidaridad a efecto de contar con la información necesaria para disminuir los efectos dañinos de los agentes antes mencionados y para contar con los datos estadísticos de ocurrencia de los mismos en la zona. Importante considerar el caso de ${(config.nombreComercial || '').toUpperCase()} los siguientes:`;
        doc.text(comentarioText, p14Margin + 5, boxY + 6, { align: 'justify', maxWidth: p14Width - 9, lineHeightFactor: 1.28 });

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.8);
        doc.setTextColor(168, 31, 43);
        const agText =
          'AGENTES PERTURBADORES: Colapso de suelo, Huracanes, Trombas, Inundaciones, Incendios, Explosiones, Concentraciones masivas, Interrupción de servicios, Accidentes aéreos, terrestres, fluviales, Terrorismo y sabotaje.';
        doc.text(agText, p14Margin + 5, boxY + 38, { maxWidth: p14Width - 9, lineHeightFactor: 1.28 });
        doc.setTextColor(0, 0, 0);
      }
    }

    // =========================================================================
    // PÁGINAS 15 a 37 (ref): RIESGOS-AGENTES PERTURBADORES EXTERNOS Y MOSLER
    // =========================================================================
    sectionPages.riesgosAgentesExternos = currentPageNum + 1;
    if (isInstitutional && institutionalAtlasBuffer) {
      report('Integrando bloque de Agentes Perturbadores y Atlas Municipal (23 págs.)...', 52);
      for (let p = 0; p < 23; p++) {
        addFramedPage('SUBPROGRAMA DE PREVENCIÓN / AGENTES PERTURBADORES');
        institutionalVectorOverlays.push({
          targetPageNum: currentPageNum,
          source: 'atlas',
          srcPageIndex: p
        });
      }
    } else {
      for (let startP = 15; startP <= 37; startP += 4) {
        const batchPages: number[] = [];
        for (let p = startP; p < startP + 4 && p <= 37; p++) batchPages.push(p);
        report(
          `Copiando Agentes Perturbadores Externos (pág. ${startP - 14} de 23)...`,
          45 + ((startP - 15) / 23) * 15
        );
        const preparedBatch = await Promise.all(batchPages.map((p) => prepareStaticTemplatePage(p)));
        preparedBatch.forEach((prep) =>
          stampPreparedStaticTemplatePage(prep, 'SUBPROGRAMA DE PREVENCIÓN / AGENTES PERTURBADORES')
        );
      }
    }

    // =========================================================================
    // PÁGINAS 38 a 42 (ref): ANÁLISIS DE RIESGO (5 páginas de generateRiesgosPDF)
    // =========================================================================
    report('Generando e integrando Análisis de Riesgo (5 hojas)...', 62);
    const m2Num = parseFloat(config.m2Construccion) || 50;
    const empTotal = parseInt(config.numTrabajadores) || config.employees.length || 1;
    const floatTotal = parseInt(config.afluenciaClientes) || undefined;
    const finalRiesgosData: RiesgosPDFData =
      config.riesgosData || buildDefaultRiesgosData(actaDocInfo, m2Num, empTotal, floatTotal);
    const riesgosBlobUrl = (await generateRiesgosPDF(finalRiesgosData, true)) as string;
    if (riesgosBlobUrl) {
      sectionPages.analisisRiesgo = await appendSubPdfWithFrame(
        riesgosBlobUrl,
        'ANÁLISIS DE RIESGO',
        'SUBPROGRAMA DE PREVENCIÓN / AGENTES PERTURBADORES'
      );
    } else {
      sectionPages.analisisRiesgo = currentPageNum + 1;
    }

    // =========================================================================
    // PÁGINA 43 (ref): ANÁLISIS DE INCENDIO (1 página de generateIncendioPDF)
    // =========================================================================
    report('Generando e integrando Análisis de Incendio NOM-002...', 68);
    const finalIncendioData: IncendioPDFData =
      config.incendioData || buildDefaultIncendioData(actaDocInfo, m2Num, empTotal, floatTotal);
    const incendioBlobUrl = (await generateIncendioPDF(finalIncendioData, true)) as string;
    if (incendioBlobUrl) {
      sectionPages.analisisIncendio = await appendSubPdfWithFrame(
        incendioBlobUrl,
        'ANÁLISIS DE INCENDIO',
        'SUBPROGRAMA DE PREVENCIÓN / AGENTES PERTURBADORES'
      );
    } else {
      sectionPages.analisisIncendio = currentPageNum + 1;
    }

    // =========================================================================
    // PÁGINA 44 (ref): GRADO DE RIESGO DE INCENDIO (Bloque A)
    // =========================================================================
    if (isInstitutional) {
      await addInstitutionalSectionPage(
        'criterios_riesgo_incendio',
        'SUBPROGRAMA DE PREVENCIÓN / AGENTES PERTURBADORES'
      );
    } else {
      await addStaticTemplatePage(44, 'SUBPROGRAMA DE PREVENCIÓN / AGENTES PERTURBADORES');
    }

    // =========================================================================
    // PÁGINA 45 (ref): ACTIVIDAD ECONÓMICA + PUNTOS CRÍTICOS POR CUMPLIR
    // =========================================================================
    report('Generando Actividad Económica y Riesgos Internos...', 72);
    addFramedPage('SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');

    const p45Margin = 15;
    const p45Width = pageW - p45Margin * 2;
    let p45Y = isInstitutional ? 28 : 24;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.8);
    doc.setTextColor(0, 0, 0);
    const actEconLines = doc.splitTextToSize((config.actividadEconomicaText || '').toUpperCase(), p45Width);
    doc.text(actEconLines, p45Margin, p45Y, { lineHeightFactor: 1.38 });
    p45Y += actEconLines.length * 4.8 + 6;

    const nomText =
      'POSTERIORMENTE EL ESTUDIO DE LA NORMA, CON ESTE ANÁLISIS DAMOS CUMPLIMIENTO A LA NORMA OFICIAL MEXICANA NOM-002-STPS-2010';
    const nomLines = doc.splitTextToSize(nomText, p45Width);
    doc.text(nomLines, p45Margin, p45Y, { lineHeightFactor: 1.35 });
    p45Y += nomLines.length * 4.8 + 5;

    doc.text('SE ANEXAN EVIDENCIAS DOCUMENTALES', p45Margin, p45Y);
    p45Y += 10;

    // Cuadro de PUNTOS CRÍTICOS POR CUMPLIR y Firma de Jorge
    const boxX = 26;
    const boxW = pageW - 48; // ~167.9 mm
    const colLeftW = 105;
    const colRightW = boxW - colLeftW;
    const boxH = 95;

    doc.setDrawColor(60, 60, 60);
    doc.setLineWidth(0.25);
    doc.rect(boxX, p45Y, boxW, boxH, 'S');
    doc.line(boxX + colLeftW, p45Y, boxX + colLeftW, p45Y + boxH);

    let pcY = p45Y + 5;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text('PUNTOS CRÍTICOS POR CUMPLIR', boxX + 2, pcY);
    pcY += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    const introPc =
      'De la inspección se desprende que los elementos para prevención y contención de emergencias se encuentran en el siguiente orden:';
    const introLines = doc.splitTextToSize(introPc, colLeftW - 4);
    doc.text(introLines, boxX + 2, pcY, { lineHeightFactor: 1.25 });
    pcY += introLines.length * 4.4 + 3;

    const pc = config.puntosCriticos;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    const itemsPc = [
      `BRIGADA DE PRIMEROS AUXILIOS: ${pc.brigadaPrimerosAuxilios ? 'SI' : 'NO'}`,
      `COMBATE DE INCENDIOS: ${pc.combateIncendios ? 'SI' : 'NO'}`,
      `EQUIPO CONTRA INCENDIOS: ${pc.equipoContraIncendios ? 'SI' : 'NO'}`,
      `EQUIPO DE PRIMEROS AUXILIOS: ${pc.equipoPrimerosAuxilios ? 'SI' : 'NO'}`,
      `ALARMA: ${pc.alarma ? 'SI' : 'NO'}`,
      `RUTAS DE EVACUACIÓN: ${pc.rutasEvacuacion ? 'SI' : 'NO'}`,
      `SALIDAS DE EMERGENCIA: ${pc.salidasEmergencia ? 'SI' : 'NO'}`,
      `ALARMA SONORA: ${pc.alarmaSonora ? 'SI' : 'NO'}`
    ];
    itemsPc.forEach((line) => {
      doc.text(line, boxX + 2, pcY);
      pcY += 4.4;
    });

    pcY += 3;
    doc.setTextColor(0, 0, 0);
    const prefixCorr = 'Se deberá corregir conforme a lo descrito en el apartado de: ';
    const corrFull = `${prefixCorr}${(pc.notaCorrectiva || '').toUpperCase()}`;
    const corrLines = doc.splitTextToSize(corrFull, colLeftW - 4);
    doc.setTextColor(210, 0, 0);
    doc.text(corrLines, boxX + 2, pcY, { lineHeightFactor: 1.25 });
    doc.setTextColor(0, 0, 0);

    // Columna derecha: Firma de Jorge
    const signCenterX = boxX + colLeftW + colRightW / 2;
    doc.addImage(FIRMA_JORGE_BASE64, 'PNG', signCenterX - 20, p45Y + 46, 40, 22);
    doc.setLineWidth(0.35);
    doc.line(boxX + colLeftW + 10, p45Y + 73, boxX + boxW - 10, p45Y + 73);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(['JORGE', 'HUMBERTO', 'MEZA', 'CONTRERAS'], boxX + colLeftW + 10, p45Y + 80, { lineHeightFactor: 1.2 });

    // =========================================================================
    // PÁGINA 46 (ref): RIESGOS INTERNOS
    // =========================================================================
    sectionPages.riesgosInternos = addFramedPage('SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');

    if (isInstitutional) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(19, 41, 73);
      doc.text('RIESGOS INTERNOS', 13, 28);
      doc.setFillColor(168, 31, 43);
      doc.rect(13, 30, 18, 0.8, 'F');
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(0, 0, 0);
      doc.text('RIESGOS INTERNOS', pageW / 2, 25, { align: 'center' });
    }

    const riMargin = 13;
    const riWidth = pageW - riMargin * 2;
    let riY = 35;

    config.riesgosInternos.items.forEach((item) => {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.2);
      doc.setTextColor(0, 0, 0);
      doc.text(item.title, riMargin, riY);
      riY += 4.6;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.8);
      const descLines = doc.splitTextToSize(item.description, riWidth);
      doc.text(descLines, riMargin, riY, { lineHeightFactor: 1.25 });
      riY += descLines.length * 4.3 + 1.5;

      // Cuadrito verde con check + "Medidas a tomar:"
      doc.setFillColor(34, 197, 94);
      doc.roundedRect(riMargin, riY - 3.3, 3.8, 3.8, 0.6, 0.6, 'F');
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.45);
      doc.line(riMargin + 0.8, riY - 1.3, riMargin + 1.6, riY - 0.4);
      doc.line(riMargin + 1.6, riY - 0.4, riMargin + 3.0, riY - 2.4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.8);
      doc.setTextColor(0, 0, 0);
      doc.text('Medidas a tomar:', riMargin + 5.2, riY);
      riY += 4.6;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.6);
      item.measures.forEach((m) => {
        doc.text('•', riMargin + 6, riY);
        const mLines = doc.splitTextToSize(m, riWidth - 14);
        doc.text(mLines, riMargin + 12, riY, { lineHeightFactor: 1.22 });
        riY += mLines.length * 4.2 + 0.5;
      });

      riY += 3.5;
    });

    if (config.riesgosInternos.conclusion) {
      riY += 2;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text('Conclusión', riMargin, riY);
      riY += 4.8;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.8);
      const concLines = doc.splitTextToSize(config.riesgosInternos.conclusion, riWidth);
      doc.text(concLines, riMargin, riY, { lineHeightFactor: 1.28 });
    }

    // =========================================================================
    // PÁGINA 47 (ref): ORGANIGRAMA + TABLA DE BRIGADA + FUNCIONES
    // =========================================================================
    report('Generando Organigrama y Tabla de Brigadas...', 76);
    sectionPages.organigrama = addFramedPage('SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');

    if (isInstitutional) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(19, 41, 73);
      doc.text('ORGANIGRAMA', 13, 27);
      doc.setFillColor(168, 31, 43);
      doc.rect(13, 29, 18, 0.8, 'F');
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(0, 0, 0);
      doc.text('ORGANIGRAMA', pageW / 2, 24, { align: 'center' });
    }

    const sortedEmps = sortEmployees(config.employees);
    const jefeName =
      sortedEmps.length > 0
        ? sortedEmps[0].name.toUpperCase()
        : (config.representanteLegal || config.razonSocial || '').toUpperCase();

    // Dibujar el árbol de Organigrama igual a generateOrganigrama.ts (Jefe arriba + ramas de Multibrigada abajo)
    const ORG_DARK: [number, number, number] = isInstitutional ? [19, 41, 73] : [31, 73, 125];
    const ORG_TITLE_H = 12;
    const ORG_NAME_H = 11;
    const ORG_NODE_H = ORG_TITLE_H + ORG_NAME_H;
    const ORG_MAX_PER_ROW = 4;
    const ORG_NODE_GAP = 4.5;
    const ORG_ROW_VERT_GAP = 12;

    const drawOrgNode = (nx: number, ny: number, nw: number, titleText: string, nameText: string) => {
      doc.setFillColor(...ORG_DARK);
      doc.roundedRect(nx, ny, nw, ORG_TITLE_H, 2, 2, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(6.3);
      doc.setFont('helvetica', 'bold');
      const tLines = doc.splitTextToSize(titleText, nw - 4);
      const tLH = 6.3 * 0.3527 * 1.25;
      const tStart = ny + (ORG_TITLE_H - tLines.length * tLH) / 2 + tLH * 0.75;
      doc.text(tLines, nx + nw / 2, tStart, { align: 'center', lineHeightFactor: 1.25 });

      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(...ORG_DARK);
      doc.setLineWidth(0.3);
      doc.roundedRect(nx, ny + ORG_TITLE_H, nw, ORG_NAME_H, 2, 2, 'FD');
      doc.setTextColor(20, 30, 55);
      doc.setFontSize(6.3);
      doc.setFont('helvetica', 'normal');
      const nLines = doc.splitTextToSize(nameText, nw - 4);
      const nLH = 6.3 * 0.3527 * 1.25;
      const nStart = ny + ORG_TITLE_H + (ORG_NAME_H - nLines.length * nLH) / 2 + nLH * 0.75;
      doc.text(nLines, nx + nw / 2, nStart, { align: 'center', lineHeightFactor: 1.25 });
    };

    const drawOrgLine = (x1: number, y1: number, x2: number, y2: number) => {
      doc.setDrawColor(...ORG_DARK);
      doc.setLineWidth(0.35);
      doc.line(x1, y1, x2, y2);
    };

    const jefeW = 62;
    const jefeX = (pageW - jefeW) / 2;
    const jefeY = 31;
    drawOrgNode(jefeX, jefeY, jefeW, 'JEFE DE BRIGADA DE EMERGENCIA MULTIFUNCIONAL', jefeName);

    let spineY = jefeY + ORG_NODE_H;
    const jefeCX = pageW / 2;
    const multis = sortedEmps.slice(1);
    const orgRows: Employee[][] = [];
    for (let i = 0; i < multis.length; i += ORG_MAX_PER_ROW) {
      orgRows.push(multis.slice(i, i + ORG_MAX_PER_ROW));
    }

    const availableOrgW = pageW - 26; // margen 13mm a cada lado
    const maxFirstRowCount = Math.min(orgRows[0]?.length ?? 0, ORG_MAX_PER_ROW);
    const multiW =
      maxFirstRowCount > 0
        ? Math.min(43, (availableOrgW - (maxFirstRowCount - 1) * ORG_NODE_GAP) / maxFirstRowCount)
        : 43;

    orgRows.forEach((row) => {
      if (spineY + ORG_ROW_VERT_GAP + ORG_NODE_H > 238) {
        addFramedPage();
        spineY = 24;
      }
      const count = row.length;
      const rowW = count * multiW + (count - 1) * ORG_NODE_GAP;
      const rowX = (pageW - rowW) / 2;
      const rowY = spineY + ORG_ROW_VERT_GAP;
      const junctionY = spineY + ORG_ROW_VERT_GAP / 2;

      const firstCX = rowX + multiW / 2;
      const lastCX = rowX + (count - 1) * (multiW + ORG_NODE_GAP) + multiW / 2;

      // Línea vertical desde el Jefe hasta la unión horizontal
      drawOrgLine(jefeCX, spineY, jefeCX, junctionY);
      // Línea horizontal abarcando los nodos de la fila
      drawOrgLine(Math.min(jefeCX, firstCX), junctionY, Math.max(jefeCX, lastCX), junctionY);
      // Bajada vertical y nodo para cada brigadista
      row.forEach((emp, idx) => {
        const cx = rowX + idx * (multiW + ORG_NODE_GAP) + multiW / 2;
        drawOrgLine(cx, junctionY, cx, rowY);
        drawOrgNode(
          rowX + idx * (multiW + ORG_NODE_GAP),
          rowY,
          multiW,
          (emp.brigade || 'MULTIBRIGADA').toUpperCase(),
          emp.name.toUpperCase()
        );
      });

      spineY = rowY + ORG_NODE_H;
    });

    // Tabla de BRIGADA | NOMBRE | DIRECCIÓN | TELEFONO
    let orgTableY = spineY + 6;
    if (orgTableY > 210) {
      addFramedPage('SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');
      orgTableY = 26;
    }

    const uniqueEmpsForOrg =
      sortedEmps.length > 0
        ? sortedEmps
        : [
            {
              id: 0,
              document_id: 0,
              name: jefeName,
              role: 'REPRESENTANTE LEGAL',
              brigade: 'JEFE DE BRIGADA DE EMERGENCIA MULTIFUNCIONAL',
              signature: ''
            }
          ];

    const brigadaRows = uniqueEmpsForOrg.map((emp, idx) => [
      idx === 0
        ? 'JEFE DE BRIGADA DE EMERGENCIA\nMULTIFUNCIONAL'
        : (emp.brigade || 'MULTIBRIGADA').toUpperCase(),
      emp.name.toUpperCase(),
      `${(config.direccion || '').toUpperCase()}`,
      (config.telefono || 'SE RESERVA EL DERECHO').toUpperCase()
    ]);

    autoTable(doc, {
      startY: orgTableY,
      head: [['BRIGADA', 'NOMBRE', 'DIRECCIÓN', 'TELEFONO']],
      body: brigadaRows,
      theme: 'grid',
      margin: { left: 13, right: 13, top: 24, bottom: 32 },
      willDrawPage: (data) => {
        if (data.pageNumber > 1) {
          currentPageNum = doc.getNumberOfPages();
          applyBlankFrameToCurrentPage('SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');
        }
      },
      headStyles: {
        fillColor: isInstitutional ? [19, 41, 73] : [155, 194, 230],
        textColor: isInstitutional ? [255, 255, 255] : [0, 0, 0],
        fontStyle: 'bold',
        halign: 'center',
        fontSize: 9,
        cellPadding: 1.2,
        lineColor: isInstitutional ? [203, 213, 225] : [0, 0, 0],
        lineWidth: 0.25
      },
      bodyStyles: {
        fontSize: 7.2,
        textColor: [0, 0, 0],
        halign: 'center',
        valign: 'middle',
        cellPadding: 1.3,
        lineColor: [0, 0, 0],
        lineWidth: 0.25
      },
      columnStyles: {
        0: { cellWidth: 48 },
        1: { cellWidth: 46 },
        2: { cellWidth: 48 },
        3: { cellWidth: pageW - 26 - 142 }
      }
    });

    let afterBrigadaY = (doc as any).lastAutoTable.finalY + 3.5;
    if (afterBrigadaY + 55 > 246) {
      addFramedPage('SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');
      afterBrigadaY = 26;
    }

    // Nota roja de protección de datos personales
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(210, 0, 0);
    const notaRoja1 =
      'Nota: Se omiten domicilios y teléfonos particulares en concordancia con la ley federal de protección civil de datos personales en México y con el';
    const notaRoja2 = 'documento “Lineamientos para la implementación de Programas Internos de Protección Civil, México 2011”';
    doc.text(notaRoja1, 13, afterBrigadaY);
    doc.setDrawColor(210, 0, 0);
    doc.setLineWidth(0.2);
    doc.line(13, afterBrigadaY + 0.6, 13 + doc.getTextWidth(notaRoja1), afterBrigadaY + 0.6);
    afterBrigadaY += 3.5;
    doc.text(notaRoja2, 13, afterBrigadaY);
    doc.line(13, afterBrigadaY + 0.6, 13 + doc.getTextWidth(notaRoja2), afterBrigadaY + 0.6);
    doc.setTextColor(0, 0, 0);

    afterBrigadaY += 5;

    // Tabla de Funciones de Brigadista
    autoTable(doc, {
      startY: afterBrigadaY,
      head: [['Descripcion de Brigadista', 'Funciones a efectuar', 'Acciones a efectuar']],
      body: [
        [
          { content: 'ENCARGADO DEL PROGRAMA INTERNO', styles: { fontStyle: 'bold', fontSize: 7.2 } },
          'Es el encargado de dirigir la Multibrigada en caso de una emergencia distribuyendo al personal de ésta, ordenando y coordinando las actividades para el mejor combate de la eventualidad y organizando la evacuación y rescate.',
          'Coordinar a las demás brigadas, determinar acciones a seguir durante el siniestro, llevar a cabo los planes de ataque para combatir el siniestro, Permanecerá atento durante el incidente y en caso de requerir alguna persona los primeros auxilios, realizar los pasos según el protocolo'
        ],
        [
          { content: 'Multibrigada', styles: { fontStyle: 'bold', fontSize: 9 } },
          'Debido a que es poco el personal, se conforma una multibrigada, la cual en caso de emergencia cuenta con los conocimientos de las diferentes brigadas que se conforman, siguiendo los protocolos ya establecidos y seguir las instrucciones del responsable de la Multibrigada',
          'Deberá seguir el protocolo para verificar qué tipo de Emergencia se está suscitando y proceder en consecuencia para iniciar con las acciones pertinentes para el tipo de emergencia de que se trate'
        ]
      ],
      theme: 'plain',
      margin: { left: 13, right: 13, top: 24, bottom: 30 },
      willDrawPage: (data) => {
        if (data.pageNumber > 1) {
          currentPageNum = doc.getNumberOfPages();
          applyBlankFrameToCurrentPage('SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');
        }
      },
      headStyles: {
        fillColor: isInstitutional ? [19, 41, 73] : [155, 194, 230],
        textColor: isInstitutional ? [255, 255, 255] : [0, 0, 0],
        fontStyle: 'bold',
        halign: 'center',
        valign: 'middle',
        minCellHeight: 11,
        fontSize: 8.5,
        lineColor: isInstitutional ? [203, 213, 225] : [0, 0, 0],
        lineWidth: 0.3
      },
      bodyStyles: {
        fontSize: 7.8,
        textColor: [0, 0, 0],
        halign: 'center',
        valign: 'middle',
        cellPadding: 2,
        lineColor: [0, 0, 0],
        lineWidth: 0.3
      },
      columnStyles: {
        0: { cellWidth: 56 },
        1: { cellWidth: 66 },
        2: { cellWidth: pageW - 26 - 122 }
      }
    });

    // =========================================================================
    // PÁGINAS 48 a 53 (ref): DIRECTORIO, SEÑALIZACIÓN Y PORTADA DE INVENTARIO (Bloque B)
    // =========================================================================
    report('Copiando Directorio de Emergencias y Señalización NOM-003...', 80);
    if (isInstitutional) {
      sectionPages.directorioEmergencias = renderDirectorioEmergenciasVector(
        doc,
        {
          addFramedPage,
          applyBlankFrameToCurrentPage,
          getCurrentPageNum: () => currentPageNum,
          syncCurrentPageNum: (n) => {
            currentPageNum = n;
          }
        },
        {
          nombreComercial: config.nombreComercial || '',
          direccion: config.direccion || '',
          municipio: config.municipio || 'PLAYA DEL CARMEN',
          estado: config.estado || 'QUINTANA ROO'
        }
      );
      sectionPages.senalizacion = await addInstitutionalSectionPage(
        'senalizacion_colores',
        'SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD'
      );
      sectionPages.tablaColoresContrastantes = await addInstitutionalSectionPage(
        'senalizacion_contrastes',
        'SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD'
      );
      sectionPages.formasGeometricas = await addInstitutionalSectionPage(
        'senalizacion_formas',
        'SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD'
      );
      if (institutionalSenalizacionV2Buffer) {
        sectionPages.rutasEvacuacion = addFramedPage('SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');
        institutionalVectorOverlays.push({
          targetPageNum: sectionPages.rutasEvacuacion,
          source: 'senalizacion_v2',
          srcPageIndex: 0
        });
        sectionPages.senalizacionComplementaria = addFramedPage(
          'SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD'
        );
        institutionalVectorOverlays.push({
          targetPageNum: sectionPages.senalizacionComplementaria,
          source: 'senalizacion_v2',
          srcPageIndex: 1
        });
      } else {
        sectionPages.rutasEvacuacion = await addInstitutionalSectionPage(
          'senalizacion_rutas',
          'SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD'
        );
      }
    } else {
      sectionPages.directorioEmergencias = await addStaticTemplatePage(48, 'SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');
      sectionPages.senalizacion = await addStaticTemplatePage(49, 'SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');
      sectionPages.tablaColoresContrastantes = await addStaticTemplatePage(50, 'SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');
      sectionPages.formasGeometricas = await addStaticTemplatePage(51, 'SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');
      sectionPages.rutasEvacuacion = await addStaticTemplatePage(52, 'SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');
    }

    // =========================================================================
    // PÁGINAS 53+ (ref): INVENTARIO SEÑALÉTICAS Y EQUIPOS DE EMERGENCIA
    // (La primera tabla o imagen se pega en la misma página justo debajo del título)
    // =========================================================================
    const expandedEvidenciaItems: EvidenciaFotograficaItem[] = [];
    for (const rawItem of config.evidenciaItems || []) {
      const parsedQty = parseInt(String(rawItem.cantidad ?? '').trim(), 10);
      if (!isNaN(parsedQty) && parsedQty <= 0) continue; // Si la cantidad es 0, omitir del PDF
      const qty = !isNaN(parsedQty) && parsedQty > 0 ? parsedQty : 1;
      const slotPhotos = (rawItem.photoDataUrls || []).map((p) => p || '');
      const slotUbics = (rawItem.ubicacion || '').split('\n').map((s) => s.trim());
      const hasPerUnitPhotos = qty > 1 && slotPhotos.some((p) => !!p);

      if (hasPerUnitPhotos) {
        for (let k = 0; k < qty; k++) {
          const unitPhoto = slotPhotos[k] || (k === 0 ? rawItem.photoDataUrl : '');
          const unitUbic = slotUbics[k] || '';
          if (unitPhoto || unitUbic || k === 0) {
            expandedEvidenciaItems.push({
              ...rawItem,
              id: `${rawItem.id}-u${k}`,
              cantidad: '1',
              ubicacion: unitUbic,
              photoDataUrl: unitPhoto
            });
          }
        }
      } else {
        expandedEvidenciaItems.push(rawItem);
      }
    }

    const validEvidenciaItems = expandedEvidenciaItems.filter(
      (it) => !!(it.photoDataUrl || it.signalType || it.label)
    );
    if (validEvidenciaItems.length > 0) {
      // Precargar iconos de señalética (/senales/*.png) como DataURL para dibujarlos en la columna SEÑAL
      const signIconCache: Record<string, string> = {};
      const uniqueTypes = Array.from(new Set(validEvidenciaItems.map((it) => it.signalType)));
      for (const sType of uniqueTypes) {
        if (!sType || sType === 'otro') continue;
        try {
          const iconImg = await loadCrossOriginImage(`/senales/${sType}.png`);
          if (iconImg) {
            const ic = document.createElement('canvas');
            ic.width = iconImg.naturalWidth || 200;
            ic.height = iconImg.naturalHeight || 200;
            const ictx = ic.getContext('2d')!;
            ictx.fillStyle = '#ffffff';
            ictx.fillRect(0, 0, ic.width, ic.height);
            ictx.drawImage(iconImg, 0, 0);
            signIconCache[sType] = ic.toDataURL('image/jpeg', 0.9);
          }
        } catch {
          // ignore
        }
      }

      const hasAnyPhoto = validEvidenciaItems.some((it) => !!it.photoDataUrl);
      const itemsPerPage = 4;
      for (let pIdx = 0; pIdx < validEvidenciaItems.length; pIdx += itemsPerPage) {
        const chunk = validEvidenciaItems.slice(pIdx, pIdx + itemsPerPage);
        const pageNo = addFramedPage('SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');
        if (pIdx === 0) {
          sectionPages.inventarioSenaleticas = pageNo;
          if (isInstitutional) {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(13.5);
            doc.setTextColor(19, 41, 73);
            doc.text('INVENTARIO SEÑALÉTICAS Y EQUIPOS DE EMERGENCIA', 16, 27);
            doc.setFillColor(168, 31, 43);
            doc.rect(16, 28.8, 18, 0.8, 'F');
          } else {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(13.5);
            doc.setTextColor(0, 0, 0);
            doc.text('INVENTARIO SEÑALÉTICAS Y EQUIPOS DE EMERGENCIA', pageW / 2, 25, { align: 'center' });
          }
        }

        const tableX = 16;
        const tableY = pIdx === 0 ? (isInstitutional ? 32 : 31) : 26;
        const tableW = pageW - 32; // 183.9 mm
        const col1W = 72; // EVIDENCIA FOTOGRÁFICA (si hay fotos) o SEÑAL (si no hay fotos)
        const col2W = hasAnyPhoto ? 72 : 74; // SEÑAL (con fotos) o UBICACIÓN (sin fotos)
        const col3W = tableW - col1W - col2W; // CANTIDAD (~39.9 mm / ~37.9 mm)
        const headerH = 9.5;
        const rowH = hasAnyPhoto ? 49 : 46;

        // Fondo blanco sólido para toda el área de la tabla de Inventario
        const totalTableH = headerH + chunk.length * rowH;
        doc.setFillColor(255, 255, 255);
        doc.rect(tableX, tableY, tableW, totalTableH, 'F');

        // Encabezado Institucional (#132949) o Clásico (#1f3a60)
        if (isInstitutional) {
          doc.setFillColor(19, 41, 73);
        } else {
          doc.setFillColor(31, 58, 96);
        }
        doc.rect(tableX, tableY, tableW, headerH, 'F');
        doc.setDrawColor(100, 100, 100);
        doc.setLineWidth(0.25);
        doc.rect(tableX, tableY, tableW, headerH, 'S');
        doc.line(tableX + col1W, tableY, tableX + col1W, tableY + headerH);
        doc.line(tableX + col1W + col2W, tableY, tableX + col1W + col2W, tableY + headerH);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9.5);
        doc.setTextColor(255, 255, 255);
        if (hasAnyPhoto) {
          doc.text('EVIDENCIA FOTOGRÁFICA', tableX + col1W / 2, tableY + 6.2, { align: 'center' });
          doc.text('SEÑALÉTICA', tableX + col1W + col2W / 2, tableY + 6.2, { align: 'center' });
          doc.text('CANTIDAD', tableX + col1W + col2W + col3W / 2, tableY + 6.2, { align: 'center' });
        } else {
          doc.text('SEÑALÉTICA', tableX + col1W / 2, tableY + 6.2, { align: 'center' });
          doc.text('UBICACIÓN', tableX + col1W + col2W / 2, tableY + 6.2, { align: 'center' });
          doc.text('CANTIDAD', tableX + col1W + col2W + col3W / 2, tableY + 6.2, { align: 'center' });
        }

        for (let rIdx = 0; rIdx < chunk.length; rIdx++) {
          const item = chunk[rIdx];
          const ry = tableY + headerH + rIdx * rowH;

          // Fondo blanco sólido en cada celda
          doc.setFillColor(255, 255, 255);
          doc.rect(tableX, ry, tableW, rowH, 'FD');

          doc.setDrawColor(120, 120, 120);
          doc.line(tableX + col1W, ry, tableX + col1W, ry + rowH);
          doc.line(tableX + col1W + col2W, ry, tableX + col1W + col2W, ry + rowH);

          if (hasAnyPhoto) {
            // Columna 1: Evidencia Fotográfica (o ícono oficial si esta fila específica no tiene foto)
            if (item.photoDataUrl) {
              try {
                const pDims = await getImageDimensions(item.photoDataUrl);
                const maxPW = col1W - 8;
                const maxPH = rowH - 5;
                let pw = maxPW;
                let ph = (pDims.height / pDims.width) * pw;
                if (ph > maxPH) {
                  ph = maxPH;
                  pw = (pDims.width / pDims.height) * ph;
                }
                const px = tableX + (col1W - pw) / 2;
                const py = ry + (rowH - ph) / 2;
                doc.addImage(item.photoDataUrl, 'JPEG', px, py, pw, ph, undefined, 'FAST');
              } catch {
                // ignore broken image
              }
            } else {
              const fallbackIcon = signIconCache[item.signalType];
              if (fallbackIcon) {
                const iconEvSize = 36;
                const ix = tableX + (col1W - iconEvSize) / 2;
                const iy = ry + (rowH - iconEvSize) / 2;
                doc.addImage(fallbackIcon, 'JPEG', ix, iy, iconEvSize, iconEvSize, undefined, 'FAST');
              } else {
                const boxSize = 32;
                const bx = tableX + (col1W - boxSize) / 2;
                const by = ry + (rowH - boxSize) / 2;
                doc.setFillColor(22, 163, 74);
                doc.setDrawColor(22, 163, 74);
                doc.roundedRect(bx, by, boxSize, boxSize, 2, 2, 'F');
                doc.setFont('helvetica', 'bold');
                doc.setFontSize(14);
                doc.setTextColor(255, 255, 255);
                doc.text('PR', tableX + col1W / 2, ry + rowH / 2 + 2, { align: 'center' });
              }
            }

            // Columna 2: Señal (Icono NOM-003 + Nombre + Ubicación opcional)
            const iconData = signIconCache[item.signalType];
            if (iconData) {
              const iconSize = 26;
              const ix = tableX + col1W + (col2W - iconSize) / 2;
              const iy = ry + 3.5;
              doc.addImage(iconData, 'JPEG', ix, iy, iconSize, iconSize, undefined, 'FAST');
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(8.5);
              doc.setTextColor(20, 20, 20);
              const lblLines = doc.splitTextToSize((item.label || '').toUpperCase(), col2W - 6);
              doc.text(lblLines.slice(0, 2), tableX + col1W + col2W / 2, ry + 35, { align: 'center' });
              if (item.ubicacion?.trim()) {
                doc.setFont('helvetica', 'normal');
                doc.setFontSize(7.2);
                doc.setTextColor(80, 80, 80);
                doc.text(
                  doc.splitTextToSize(`UBICACIÓN: ${item.ubicacion.trim().toUpperCase()}`, col2W - 6).slice(0, 1),
                  tableX + col1W + col2W / 2,
                  ry + 44,
                  { align: 'center' }
                );
              }
            } else {
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(9.5);
              doc.setTextColor(20, 20, 20);
              const lblLines = doc.splitTextToSize((item.label || '').toUpperCase(), col2W - 8);
              doc.text(lblLines.slice(0, 3), tableX + col1W + col2W / 2, ry + rowH / 2, { align: 'center' });
            }
          } else {
            // SIN FOTOS: Tabla de 3 columnas -> SEÑAL | UBICACIÓN | CANTIDAD
            // Columna 1: Señal (Icono NOM-003 + Nombre)
            const iconData = signIconCache[item.signalType];
            if (iconData) {
              const iconSize = 26;
              const ix = tableX + (col1W - iconSize) / 2;
              const iy = ry + 4;
              doc.addImage(iconData, 'JPEG', ix, iy, iconSize, iconSize, undefined, 'FAST');
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(8.5);
              doc.setTextColor(20, 20, 20);
              const lblLines = doc.splitTextToSize((item.label || '').toUpperCase(), col1W - 6);
              doc.text(lblLines.slice(0, 2), tableX + col1W / 2, ry + 36, { align: 'center' });
            } else {
              const boxSize = 24;
              const bx = tableX + (col1W - boxSize) / 2;
              const by = ry + 4;
              doc.setFillColor(22, 163, 74);
              doc.roundedRect(bx, by, boxSize, boxSize, 2, 2, 'F');
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(12);
              doc.setTextColor(255, 255, 255);
              doc.text('PR', tableX + col1W / 2, by + boxSize / 2 + 2, { align: 'center' });

              doc.setFont('helvetica', 'bold');
              doc.setFontSize(8.5);
              doc.setTextColor(20, 20, 20);
              const lblLines = doc.splitTextToSize((item.label || '').toUpperCase(), col1W - 6);
              doc.text(lblLines.slice(0, 2), tableX + col1W / 2, ry + 36, { align: 'center' });
            }

            // Columna 2: Ubicación (soporta múltiples líneas / casillas limpiando líneas vacías)
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(8.8);
            doc.setTextColor(30, 30, 30);
            const cleanUbicLines = (item.ubicacion || '')
              .split('\n')
              .map((s) => s.trim().toUpperCase())
              .filter(Boolean);
            const ubicText = cleanUbicLines.length > 0 ? cleanUbicLines.join('\n') : '-';
            const ubicLines = doc.splitTextToSize(ubicText, col2W - 8).slice(0, 6);
            const lineStep = 3.9;
            const uBlockH = ubicLines.length * lineStep;
            doc.text(
              ubicLines,
              tableX + col1W + col2W / 2,
              ry + (rowH - uBlockH) / 2 + 3.2,
              { align: 'center', lineHeightFactor: 1.25 }
            );
          }

          // Columna 3: Cantidad
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(13);
          doc.setTextColor(20, 20, 20);
          doc.text(String(item.cantidad || '1'), tableX + col1W + col2W + col3W / 2, ry + rowH / 2 + 2, {
            align: 'center'
          });
        }
      }

      // Si además adjuntó hojas completas en inventarioImgs, agregarlas a continuación
      if (config.inventarioImgs && config.inventarioImgs.length > 0) {
        for (let i = 0; i < config.inventarioImgs.length; i++) {
          addFramedPage();
          const imgData = config.inventarioImgs[i];
          const dims = await getImageDimensions(imgData);
          const maxW = pageW - 26;
          const maxH = 225;
          let drawW = maxW;
          let drawH = (dims.height / dims.width) * drawW;
          if (drawH > maxH) {
            drawH = maxH;
            drawW = (dims.width / dims.height) * drawH;
          }
          const imgX = (pageW - drawW) / 2;
          doc.setFillColor(255, 255, 255);
          doc.rect(imgX, 22, drawW, drawH, 'F');
          doc.addImage(imgData, 'JPEG', imgX, 22, drawW, drawH, undefined, 'FAST');
        }
      }
    } else if (config.inventarioImgs && config.inventarioImgs.length > 0) {
      for (let i = 0; i < config.inventarioImgs.length; i++) {
        const pageNo = addFramedPage();
        if (i === 0) {
          sectionPages.inventarioSenaleticas = pageNo;
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(13.5);
          doc.setTextColor(0, 0, 0);
          doc.text('INVENTARIO SEÑALÉTICAS Y EQUIPOS DE EMERGENCIA', pageW / 2, 25, { align: 'center' });
        }

        const imgData = config.inventarioImgs[i];
        const dims = await getImageDimensions(imgData);
        const topY = i === 0 ? 30 : 22;
        const maxW = pageW - 26;
        const maxH = i === 0 ? 217 : 225;
        let drawW = maxW;
        let drawH = (dims.height / dims.width) * drawW;
        if (drawH > maxH) {
          drawH = maxH;
          drawW = (dims.width / dims.height) * drawH;
        }
        const imgX = (pageW - drawW) / 2;
        doc.setFillColor(255, 255, 255);
        doc.rect(imgX, topY, drawW, drawH, 'F');
        doc.addImage(imgData, 'JPEG', imgX, topY, drawW, drawH, undefined, 'FAST');
      }
    } else if (config.useDefaultInventarioIfEmpty !== false) {
      // Si no pegó imágenes nuevas, coloca el título arriba y debajo la primera hoja del inventario (pág. 54) sin página en blanco
      sectionPages.inventarioSenaleticas = addFramedPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(0, 0, 0);
      doc.text('INVENTARIO SEÑALÉTICAS Y EQUIPOS DE EMERGENCIA', pageW / 2, 25, { align: 'center' });

      const p54Canvas = await renderPdfPageToCanvas(templatePdf, 54, isInstitutional ? 2.1 : 1.9);
      // Recortar el contenido interior de la página 54 (debajo del encabezado superior y arriba del pie de página)
      const cropCanvas = document.createElement('canvas');
      const sy = Math.round(p54Canvas.height * 0.08);
      const sh = Math.round(p54Canvas.height * 0.80);
      const sx = Math.round(p54Canvas.width * 0.055);
      const sw = Math.round(p54Canvas.width * 0.89);
      cropCanvas.width = sw;
      cropCanvas.height = sh;
      const cropCtx = cropCanvas.getContext('2d')!;
      cropCtx.fillStyle = '#ffffff';
      cropCtx.fillRect(0, 0, sw, sh);
      cropCtx.drawImage(p54Canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      if (isInstitutional) {
        const p54Pixels = cropCtx.getImageData(0, 0, sw, sh);
        const p54Data = p54Pixels.data;
        for (let i = 0; i < p54Data.length; i += 4) {
          if (Math.min(p54Data[i], p54Data[i + 1], p54Data[i + 2]) > 170) {
            p54Data[i + 3] = 0;
          }
        }
        cropCtx.putImageData(p54Pixels, 0, 0);
        doc.addImage(cropCanvas.toDataURL('image/png'), 'PNG', 13, 30, pageW - 26, 215, undefined, 'FAST');
      } else {
        doc.setFillColor(255, 255, 255);
        doc.rect(13, 30, pageW - 26, 215, 'F');
        doc.addImage(cropCanvas.toDataURL('image/jpeg', 0.84), 'JPEG', 13, 30, pageW - 26, 215, undefined, 'FAST');
      }
      releaseCanvas(p54Canvas);
      releaseCanvas(cropCanvas);

      if (!config.croquisSenaleticaBaseImg) {
        await addStaticTemplatePage(55, 'SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');
      }
    } else if (!config.croquisSenaleticaBaseImg) {
      sectionPages.inventarioSenaleticas = addFramedPage();
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(0, 0, 0);
      doc.text('INVENTARIO SEÑALÉTICAS Y EQUIPOS DE EMERGENCIA', pageW / 2, 25, { align: 'center' });
    }

    // =========================================================================
    // PÁGINA 55+ (después del Inventario de Señaléticas): CROQUIS DE SEÑALÉTICAS
    // =========================================================================
    if (config.croquisSenaleticaBaseImg && !config.omitCroquisSenaletica) {
      report('Integrando Croquis de Señaléticas y Equipos de Emergencia...', 83);
      const composedCroquis = await composeCroquisSenaleticaImage(
        config.croquisSenaleticaBaseImg,
        config.croquisSenaleticaSigns || [],
        config.croquisSenaleticaIconScale || 6.5
      );
      if (composedCroquis) {
        const croquisPageNo = addFramedPage();
        if (!sectionPages.inventarioSenaleticas) {
          sectionPages.inventarioSenaleticas = croquisPageNo;
        }

        // Fondo blanco sólido para el título
        doc.setFillColor(255, 255, 255);
        doc.rect(pageW / 2 - 78, 19, 156, 9, 'F');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(0, 0, 0);
        doc.text('CROQUIS DE SEÑALÉTICAS Y EQUIPOS DE EMERGENCIA', pageW / 2, 25, { align: 'center' });

        const maxW = pageW - 28; // 187.9 mm
        const maxH = 212;
        const topY = 31;
        let drawW = maxW;
        let drawH = (composedCroquis.height / composedCroquis.width) * drawW;
        if (drawH > maxH) {
          drawH = maxH;
          drawW = (composedCroquis.width / composedCroquis.height) * drawH;
        }
        const imgX = (pageW - drawW) / 2;

        // Fondo blanco sólido detrás de todo el croquis para evitar transparencia de marca de agua
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(140, 140, 140);
        doc.setLineWidth(0.3);
        doc.rect(imgX - 1.5, topY - 1.5, drawW + 3, drawH + 3, 'FD');

        doc.addImage(composedCroquis.dataUrl, 'JPEG', imgX, topY, drawW, drawH, undefined, 'FAST');
      }
    }

    // =========================================================================
    // NUEVO APARTADO (FASE 2): INVENTARIO Y CONTENIDO DE BOTIQUINES DE PRIMEROS AUXILIOS
    // (Inmediatamente después de Inventario/Croquis de Señaléticas y antes de Calendario)
    // =========================================================================
    if (isInstitutional) {
      report('Generando Inventario y Contenido de Botiquines...', 84);
      const hasCapturedBotiquines =
        (config.botiquinesData?.items && config.botiquinesData.items.length > 0) ||
        !!config.botiquinesData?.noBotiquinesConfirmed;
      const effectiveBotiquines: BotiquinesSectionData = hasCapturedBotiquines
        ? (config.botiquinesData as BotiquinesSectionData)
        : { items: syncBotiquinesFromEvidencia([], config.evidenciaItems || []) };

      const botiquinesStartPage = await renderBotiquinesSectionVector(
        doc,
        {
          addFramedPage,
          applyBlankFrameToCurrentPage,
          getCurrentPageNum: () => currentPageNum,
          syncCurrentPageNum: (n) => {
            currentPageNum = n;
          }
        },
        effectiveBotiquines,
        defaultBotiquinSignDataUrl
      );
      if (botiquinesStartPage) {
        sectionPages.inventarioBotiquines = botiquinesStartPage;
      }
    }

    // =========================================================================
    // PÁGINA 56 (ref): CALENDARIO DE ACTIVIDADES
    // =========================================================================
    report('Generando Calendario de Actividades...', 85);
    sectionPages.calendarioActividades = addFramedPage('SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS');

    if (isInstitutional) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(19, 41, 73);
      doc.text('CALENDARIO DE ACTIVIDADES', 13, 27);
      doc.setFillColor(168, 31, 43);
      doc.rect(13, 29, 18, 0.8, 'F');
      doc.setTextColor(51, 65, 85);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(0, 0, 0);
      doc.text('CALENDARIO DE ACTIVIDADES', pageW / 2, 25, { align: 'center' });
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.text(
      'Calendarización anual de acciones y tareas de protección civil, que incluye los once puntos de\noperaciones preventivas.',
      13,
      34,
      { lineHeightFactor: 1.25 }
    );

    const calGrid = config.calendarioGrid || buildDefaultCalendarioGrid(config.docInfo.date);
    const calActivities20 = ACTIVITIES_LIST.slice(0, 20); // Las 20 actividades del formato PIPC (pág. 56)

    const calHead = [['ACTIVIDAD', ...MONTHS_LIST, 'RESPONSABLE', 'EVIDENCIA\nDOCUMENTAL']];
    const calBody = calActivities20.map((act, rIdx) => {
      let evidencia = 'REPORTE';
      if (rIdx === 2) evidencia = 'EVIDENCIA\nFOTOGRÁFICA';
      if (rIdx >= 12 && rIdx <= 14) evidencia = 'CONSTANCIAS';
      return [
        act,
        ...MONTHS_LIST.map((_, cIdx) => (calGrid[rIdx]?.[cIdx] ? ' ' : '')),
        '',
        evidencia
      ];
    });

    autoTable(doc, {
      startY: 44,
      head: calHead,
      body: calBody,
      theme: 'grid',
      margin: { left: 12.5, right: 12.5 },
      headStyles: {
        fillColor: isInstitutional ? [19, 41, 73] : [11, 44, 94],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center',
        valign: 'middle',
        minCellHeight: 16,
        fontSize: 6.2,
        cellPadding: 0.6,
        lineColor: isInstitutional ? [203, 213, 225] : [0, 0, 0],
        lineWidth: 0.25
      },
      bodyStyles: {
        fontSize: 6.1,
        textColor: [0, 0, 0],
        fontStyle: 'bold',
        valign: 'middle',
        cellPadding: 1.0,
        minCellHeight: 5.5,
        lineColor: [0, 0, 0],
        lineWidth: 0.25
      },
      columnStyles: {
        0: { cellWidth: 68, halign: 'left' },
        1: { cellWidth: 6.2 },
        2: { cellWidth: 6.2 },
        3: { cellWidth: 6.2 },
        4: { cellWidth: 6.2 },
        5: { cellWidth: 6.2 },
        6: { cellWidth: 6.2 },
        7: { cellWidth: 6.2 },
        8: { cellWidth: 6.2 },
        9: { cellWidth: 6.2 },
        10: { cellWidth: 6.2 },
        11: { cellWidth: 6.2 },
        12: { cellWidth: 6.2 },
        13: { cellWidth: 22, halign: 'center' },
        14: { cellWidth: 26.5, halign: 'center' }
      },
      didParseCell: (data) => {
        if (data.section === 'head' && data.column.index >= 1 && data.column.index <= 12) {
          data.cell.text = [];
        }
        if (data.section === 'body' && data.column.index >= 1 && data.column.index <= 12) {
          const isChecked = calGrid[data.row.index]?.[data.column.index - 1];
          if (isChecked) {
            data.cell.styles.fillColor = isInstitutional ? [19, 41, 73] : [155, 194, 230];
          } else {
            data.cell.styles.fillColor = isInstitutional ? [239, 244, 248] : [255, 255, 255];
          }
        }
      },
      didDrawCell: (data) => {
        if (data.section === 'head' && data.column.index >= 1 && data.column.index <= 12) {
          const monthName = MONTHS_LIST[data.column.index - 1];
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6);
          doc.setTextColor(255, 255, 255);
          const cx = data.cell.x + data.cell.width / 2 + 1;
          const cy = data.cell.y + data.cell.height - 1.5;
          doc.text(monthName, cx, cy, { angle: 90 });
        }
      }
    });

    // =========================================================================
    // PÁGINAS 57 a 62 (ref): MANTENIMIENTO, EQUIPO DE SEGURIDAD, CAPACITACIÓN Y GUÍA DE SIMULACRO
    // =========================================================================
    if (isInstitutional) {
      const vecHelpers = {
        addFramedPage,
        applyBlankFrameToCurrentPage,
        getCurrentPageNum: () => currentPageNum,
        syncCurrentPageNum: (n: number) => {
          currentPageNum = n;
        }
      };
      sectionPages.mantenimientoPreventivo = renderMantenimientoPreventivoVector(doc, vecHelpers);
      sectionPages.medidasEquipoSeguridad = renderMedidasEquipoSeguridadVector(doc, vecHelpers);
      sectionPages.capacitacion = renderCapacitacionYGuiaSimulacroVector(doc, vecHelpers);
    } else {
      sectionPages.mantenimientoPreventivo = await addStaticTemplatePage(57, 'SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS');
      sectionPages.medidasEquipoSeguridad = await addStaticTemplatePage(58, 'SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS');
      await addStaticTemplatePage(59, 'SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS');
      sectionPages.capacitacion = await addStaticTemplatePage(60, 'SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS');
      await addStaticTemplatePage(61, 'SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS');
      await addStaticTemplatePage(62, 'SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS');
    }

    // =========================================================================
    // PÁGINAS 63+ (ref): CÉDULA DE SIMULACRO (Dinámica según firmantes)
    // =========================================================================
    report('Generando e integrando Cédula de Simulacro...', 89);
    const simulacroBlobUrl = (await generateSimulacroPDF(
      actaDocInfo,
      config.employees,
      true,
      config.turnosSimulacro || 'MV'
    )) as string;
    if (simulacroBlobUrl) {
      sectionPages.cedulaSimulacro = await appendSubPdfWithFrame(
        simulacroBlobUrl,
        'CÉDULA DE SIMULACRO',
        'SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS'
      );
    } else {
      sectionPages.cedulaSimulacro = currentPageNum + 1;
    }

    // =========================================================================
    // PÁGINAS 66 a 84 (ref): SUBPROGRAMA DE AUXILIO, CÓDIGOS DE EMERGENCIA, RECUPERACIÓN Y ANEXOS (Bloques C-F)
    // =========================================================================
    report('Integrando Subprograma de Auxilio, Códigos de Emergencia y Anexos...', 93);
    if (isInstitutional) {
      // Bloque C: Subprograma de Auxilio e Incendio (65-70)
      sectionPages.subprogramaAuxilio = await addInstitutionalSectionPage('subprograma_auxilio', 'PROCEDIMIENTOS DE EMERGENCIA');
      sectionPages.incendioCodigoRojo = await addInstitutionalSectionPage('incendio_extintores', 'PROCEDIMIENTOS DE EMERGENCIA');
      await addInstitutionalSectionPage('incendio_clases_fuego', 'PROCEDIMIENTOS DE EMERGENCIA');
      sectionPages.queHacerIncendio = await addInstitutionalSectionPage('incendio_prevencion', 'PROCEDIMIENTOS DE EMERGENCIA');
      sectionPages.duranteDespuesIncendio = await addInstitutionalSectionPage('incendio_respuesta', 'PROCEDIMIENTOS DE EMERGENCIA');
      await addInstitutionalSectionPage('incendio_infografia', 'PROCEDIMIENTOS DE EMERGENCIA');

      // Bloque D: Evacuación (71-73)
      sectionPages.evacuacionCodigoVerde = await addInstitutionalSectionPage('evacuacion_procedimiento', 'PROCEDIMIENTOS DE EMERGENCIA');
      await addInstitutionalSectionPage('evacuacion_recomendaciones', 'PROCEDIMIENTOS DE EMERGENCIA');
      await addInstitutionalSectionPage('evacuacion_infografia', 'PROCEDIMIENTOS DE EMERGENCIA');

      // Bloque E: Primeros Auxilios (con láminas visuales V3 de SVB, Atragantamiento y RCP)
      sectionPages.primerosAuxilios = await addInstitutionalSectionPage('auxilios_pas', 'PROCEDIMIENTOS DE EMERGENCIA');
      await addInstitutionalSectionPage('auxilios_evaluacion', 'PROCEDIMIENTOS DE EMERGENCIA');
      await addInstitutionalSectionPage('auxilios_soporte_vital', 'PROCEDIMIENTOS DE EMERGENCIA');
      if (institutionalPrimerosAuxV3Buffer) {
        for (let i = 0; i < 5; i++) {
          const pNo = addFramedPage('PROCEDIMIENTOS DE EMERGENCIA');
          institutionalVectorOverlays.push({
            targetPageNum: pNo,
            source: 'primeros_aux_v3',
            srcPageIndex: i
          });
        }
      } else {
        await addInstitutionalSectionPage('auxilios_atragantamiento', 'PROCEDIMIENTOS DE EMERGENCIA');
        await addInstitutionalSectionPage('auxilios_rcp', 'PROCEDIMIENTOS DE EMERGENCIA');
      }

      // Bloque E2 (Fase 1): 5 páginas complementarias de Primeros Auxilios (vectorial)
      if (institutionalPrimerosAuxCompBuffer) {
        const compKeys = [
          'auxiliosHemorragias',
          'auxiliosQuemaduras',
          'auxiliosMusculoesqueleticas',
          'auxiliosChoqueCalor',
          'auxiliosOtrasEmergencias'
        ] as const;
        for (let i = 0; i < 5; i++) {
          const pNo = addFramedPage('PROCEDIMIENTOS DE EMERGENCIA');
          sectionPages[compKeys[i]] = pNo;
          institutionalVectorOverlays.push({
            targetPageNum: pNo,
            source: 'primeros_aux_comp',
            srcPageIndex: i
          });
        }
      }

      // Bloque F: Amenaza de bomba, Recuperación y Conclusiones (79-81)
      sectionPages.amenazaBomba = await addInstitutionalSectionPage('amenaza_bomba', 'PROCEDIMIENTOS DE EMERGENCIA');
      sectionPages.subprogramaRecuperacion = await addInstitutionalSectionPage('subprograma_recuperacion', 'PROCEDIMIENTOS DE EMERGENCIA');
      sectionPages.conclusionesRecomendaciones = await addInstitutionalSectionPage('conclusiones_recomendaciones', 'PROCEDIMIENTOS DE EMERGENCIA');

      sectionPages.anexos = await addStaticTemplatePage(84, 'ANEXOS');
    } else {
      await addStaticTemplatePage(66, 'PROCEDIMIENTOS DE EMERGENCIA');
      sectionPages.incendioCodigoRojo = await addStaticTemplatePage(67, 'PROCEDIMIENTOS DE EMERGENCIA');
      await addStaticTemplatePage(68, 'PROCEDIMIENTOS DE EMERGENCIA');
      sectionPages.queHacerIncendio = await addStaticTemplatePage(69, 'PROCEDIMIENTOS DE EMERGENCIA');
      sectionPages.duranteDespuesIncendio = await addStaticTemplatePage(70, 'PROCEDIMIENTOS DE EMERGENCIA');
      await addStaticTemplatePage(71, 'PROCEDIMIENTOS DE EMERGENCIA');
      sectionPages.evacuacionCodigoVerde = await addStaticTemplatePage(72, 'PROCEDIMIENTOS DE EMERGENCIA');
      await addStaticTemplatePage(73, 'PROCEDIMIENTOS DE EMERGENCIA');
      await addStaticTemplatePage(74, 'PROCEDIMIENTOS DE EMERGENCIA');
      sectionPages.primerosAuxilios = await addStaticTemplatePage(75, 'PROCEDIMIENTOS DE EMERGENCIA');
      await addStaticTemplatePage(76, 'PROCEDIMIENTOS DE EMERGENCIA');
      await addStaticTemplatePage(77, 'PROCEDIMIENTOS DE EMERGENCIA');
      await addStaticTemplatePage(78, 'PROCEDIMIENTOS DE EMERGENCIA');
      sectionPages.amenazaBomba = await addStaticTemplatePage(79, 'PROCEDIMIENTOS DE EMERGENCIA');
      await addStaticTemplatePage(80, 'PROCEDIMIENTOS DE EMERGENCIA');
      await addStaticTemplatePage(81, 'PROCEDIMIENTOS DE EMERGENCIA');
      await addStaticTemplatePage(82, 'PROCEDIMIENTOS DE EMERGENCIA');
      await addStaticTemplatePage(83, 'PROCEDIMIENTOS DE EMERGENCIA');
      sectionPages.anexos = await addStaticTemplatePage(84, 'ANEXOS');
    }

    // =========================================================================
    // AHORA REGRESAMOS A LA PÁGINA 2 PARA DIBUJAR EL ÍNDICE CON LOS NÚMEROS REALES
    // =========================================================================
    report('Actualizando Índice y numeración de páginas...', 97);
    doc.setPage(2);

    if (isInstitutional) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(19, 41, 73);
      doc.text('ÍNDICE DE CONTENIDO', 13, 30);
      doc.setFillColor(168, 31, 43);
      doc.rect(13, 32, 22, 0.9, 'F');
      doc.setTextColor(30, 41, 59);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(0, 0, 0);
      doc.text('ÍNDICE', pageW / 2, 26, { align: 'center' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(47, 84, 150);
      doc.text('Contenido', 13, 35.5);
      doc.setTextColor(0, 0, 0);
    }

    const indexItems: { label: string; page: number; indent?: number }[] = [
      { label: 'PRESENTACIÓN', page: sectionPages.presentacion },
      { label: 'DATOS DE LA EMPRESA', page: sectionPages.datosEmpresa },
      { label: 'CROQUIS DE UBICACIÓN', page: sectionPages.croquisUbicacion },
      { label: 'COORDENADAS', page: sectionPages.croquisUbicacion, indent: 4 },
      { label: 'DESCRIPCIÓN DE ACTIVIDADES', page: sectionPages.croquisUbicacion, indent: 4 },
      { label: 'RIESGOS CIRCUNDANTES', page: sectionPages.riesgosCircundantes },
      { label: 'CROQUIS RIESGOS CIRCUNDANTES', page: sectionPages.croquisRiesgosCircundantes },
      { label: 'SUBPROGRAMA DE PREVENCIÓN:', page: sectionPages.subprogramaPrevencion },
      { label: 'ACTA CONSTITUTIVA', page: sectionPages.actaConstitutiva },
      ...(isInstitutional
        ? [{ label: 'FUNCIONES DE BRIGADISTAS', page: sectionPages.funcionesBrigadistas }]
        : []),
      { label: 'IDENTIFICACIÓN DE AGENTES PERTURBADORES', page: sectionPages.identificacionAgentes },
      { label: 'RIESGOS-AGENTES PERTURBADORES EXTERNOS', page: sectionPages.riesgosAgentesExternos },
      { label: 'ANÁLISIS DE RIESGO', page: sectionPages.analisisRiesgo },
      { label: 'ANÁLISIS DE INCENDIO', page: sectionPages.analisisIncendio },
      { label: 'RIESGOS INTERNOS', page: sectionPages.riesgosInternos },
      { label: 'ORGANIGRAMA', page: sectionPages.organigrama },
      { label: 'DIRECTORIO DE EMERGENCIAS', page: sectionPages.directorioEmergencias },
      { label: 'SEÑALIZACIÓN', page: sectionPages.senalizacion },
      { label: 'TABLA DE COLORES DE SEGURIDAD, SU SIGNIFICADO E INDICACIONES Y PRECISIONES', page: sectionPages.senalizacion, indent: 4 },
      { label: 'TABLA SELECCIÓN DE COLORES CONTRASTANTES', page: sectionPages.tablaColoresContrastantes, indent: 4 },
      { label: 'FORMAS GEOMÉTRICAS PARA SEÑALES DE SEGURIDAD E HIGIENE Y SU SIGNIFICADO', page: sectionPages.formasGeometricas, indent: 4 },
      { label: 'PUNTOS DE REUNIÓN O ZONAS SEGURAS', page: sectionPages.formasGeometricas, indent: 4 },
      { label: 'RUTAS DE EVACUACIÓN Y SALIDAS DE EMERGENCIA', page: sectionPages.rutasEvacuacion, indent: 4 },
      ...(isInstitutional && sectionPages.senalizacionComplementaria
        ? [
            {
              label: 'SEÑALIZACIÓN COMPLEMENTARIA DE SEGURIDAD',
              page: sectionPages.senalizacionComplementaria,
              indent: 4
            }
          ]
        : []),
      { label: 'INVENTARIO SEÑALÉTICAS Y EQUIPOS DE EMERGENCIA', page: sectionPages.inventarioSenaleticas },
      ...(isInstitutional && sectionPages.inventarioBotiquines
        ? [
            {
              label: 'INVENTARIO Y CONTENIDO DE BOTIQUINES DE PRIMEROS AUXILIOS',
              page: sectionPages.inventarioBotiquines
            }
          ]
        : []),
      { label: 'CALENDARIO DE ACTIVIDADES', page: sectionPages.calendarioActividades },
      { label: 'MANTENIMIENTO PREVENTIVO Y CORRECTIVO DEL INMUEBLE', page: sectionPages.mantenimientoPreventivo },
      { label: 'CALENDARIO:', page: sectionPages.mantenimientoPreventivo, indent: 4 },
      { label: 'MEDIDAS Y EQUIPO DE SEGURIDAD', page: sectionPages.medidasEquipoSeguridad },
      { label: 'CAPACITACIÓN', page: sectionPages.capacitacion },
      { label: 'CALENDARIO DE CAPACITACIONES', page: sectionPages.capacitacion, indent: 4 },
      { label: 'DIFUSIÓN Y CONCIENTIZACIÓN', page: sectionPages.capacitacion, indent: 4 },
      { label: 'GUÍA DE SIMULACRO', page: sectionPages.capacitacion },
      { label: 'CÉDULA DE SIMULACRO', page: sectionPages.cedulaSimulacro },
      ...(isInstitutional
        ? [{ label: 'SUBPROGRAMA DE AUXILIO', page: sectionPages.subprogramaAuxilio }]
        : []),
      { label: 'INCENDIO (CÓDIGO ROJO)', page: sectionPages.incendioCodigoRojo },
      { label: 'QUE HACER ANTES, DURANTE Y DESPUÉS DE UN INCENDIO.', page: sectionPages.queHacerIncendio, indent: 4 },
      { label: 'ANTES', page: sectionPages.queHacerIncendio, indent: 4 },
      { label: 'DURANTE', page: sectionPages.duranteDespuesIncendio, indent: 4 },
      { label: 'DESPUÉS', page: sectionPages.duranteDespuesIncendio, indent: 4 },
      { label: 'EVACUACIÓN (CÓDIGO VERDE)', page: sectionPages.evacuacionCodigoVerde },
      { label: 'PROCEDIMIENTO BRIGADA DE EVACUACIÓN', page: sectionPages.evacuacionCodigoVerde, indent: 4 },
      { label: 'PROCEDIMIENTO GENERAL DE EVACUACIÓN', page: sectionPages.evacuacionCodigoVerde, indent: 4 },
      { label: 'PRIMEROS AUXILIOS (CÓDIGO AMARILLO)', page: sectionPages.primerosAuxilios, indent: isInstitutional ? 0 : 4 },
      ...(isInstitutional && sectionPages.auxiliosHemorragias
        ? [
            { label: 'Control de hemorragias y heridas', page: sectionPages.auxiliosHemorragias, indent: 4 },
            { label: 'Atención inicial de quemaduras', page: sectionPages.auxiliosQuemaduras, indent: 4 },
            { label: 'Lesiones musculoesqueléticas', page: sectionPages.auxiliosMusculoesqueleticas, indent: 4 },
            { label: 'Estado de choque y emergencias por calor', page: sectionPages.auxiliosChoqueCalor, indent: 4 },
            { label: 'Otras emergencias médicas frecuentes', page: sectionPages.auxiliosOtrasEmergencias, indent: 4 }
          ]
        : []),
      { label: 'AMENAZA DE BOMBA (CÓDIGO PÚRPURA)', page: sectionPages.amenazaBomba, indent: isInstitutional ? 0 : 4 },
      ...(isInstitutional
        ? [
            { label: 'SUBPROGRAMA DE RECUPERACIÓN', page: sectionPages.subprogramaRecuperacion },
            { label: 'CONCLUSIONES Y RECOMENDACIONES', page: sectionPages.conclusionesRecomendaciones }
          ]
        : []),
      { label: 'ANEXOS', page: sectionPages.anexos },
      { label: 'DATOS DEL ASESOR', page: sectionPages.anexos, indent: 4 }
    ];

    let idxY = isInstitutional ? 38 : 39.5;
    const idxLeft = 13;
    const idxRight = pageW - 13;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(isInstitutional ? 7.6 : 8.1);
    indexItems.forEach((item) => {
      const xStart = idxLeft + (item.indent || 0);
      const pageStr = isInstitutional
        ? String(item.page || '').padStart(2, '0')
        : String(item.page || '');
      if (isInstitutional) {
        doc.setFont('helvetica', item.indent ? 'normal' : 'bold');
        doc.setTextColor(item.indent ? 71 : 19, item.indent ? 85 : 41, item.indent ? 105 : 73);
      }
      doc.text(item.label, xStart, idxY);
      if (isInstitutional) {
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(19, 41, 73);
      }
      doc.text(pageStr, idxRight, idxY, { align: 'right' });

      const labelW = doc.getTextWidth(item.label);
      const pageWText = doc.getTextWidth(pageStr);
      const dotsStartX = xStart + labelW + 1.5;
      const dotsEndX = idxRight - pageWText - 2;
      if (dotsEndX > dotsStartX) {
        const dotWidth = doc.getTextWidth('. ');
        const numDots = Math.floor((dotsEndX - dotsStartX) / dotWidth);
        const dotsStr = '. '.repeat(Math.max(2, numDots)).trim();
        doc.setTextColor(isInstitutional ? 148 : 80, isInstitutional ? 163 : 80, isInstitutional ? 184 : 80);
        doc.text(dotsStr, dotsEndX, idxY, { align: 'right' });
        doc.setTextColor(0, 0, 0);
      }

      if (item.page && item.page > 0) {
        doc.link(xStart, idxY - 3.2, idxRight - xStart, 4.1, { pageNumber: item.page });
      }

      idxY += isInstitutional ? 3.92 : 4.78;
    });

    // =========================================================================
    // ESTAMPAR NUMERACIÓN CORRIDA EN TODAS LAS PÁGINAS (Esquina inferior derecha)
    // =========================================================================
    const totalPages = doc.getNumberOfPages();
    if (isInstitutional) {
      const totalStr = String(totalPages).padStart(2, '0');
      for (let p = 2; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFillColor(255, 255, 255);
        doc.rect(pageW - 36, pageH - 13, 24, 6, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.setTextColor(19, 41, 73);
        doc.text(`${String(p).padStart(2, '0')} / ${totalStr}`, pageW - 13, pageH - 9, { align: 'right' });
      }
    } else {
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        doc.setFont('times', 'normal');
        doc.setFontSize(12);
        doc.setTextColor(0, 0, 0);
        doc.text(String(p), 202.5, 255.5, { align: 'right' });
      }
    }

    if (baseFrameCanvas) {
      releaseCanvas(baseFrameCanvas);
    }
    try {
      await templatePdf.destroy();
    } catch {}

    const fileName = generatePdfName('PIPC 2026', config.nombreComercial, config.docInfo.date);
    let pdfBlob: Blob;

    if (isInstitutional) {
      report('Incrustando secciones técnicas vectoriales y protegiendo PDF...', 99);
      const jsPdfBytes = new Uint8Array(doc.output('arraybuffer'));
      let finalPdfBytes: Uint8Array = jsPdfBytes;

      if (
        institutionalVectorOverlays.length > 0 &&
        (institutionalSectionsBuffer ||
          institutionalAtlasBuffer ||
          institutionalSenalizacionV2Buffer ||
          institutionalPrimerosAuxCompBuffer ||
          institutionalPrimerosAuxV3Buffer ||
          institutionalIncendioEvacV5Buffer)
      ) {
        const outDoc = await PDFDocument.load(jsPdfBytes);
        const sectionsSrcDoc = institutionalSectionsBuffer
          ? await PDFDocument.load(institutionalSectionsBuffer)
          : null;
        const atlasSrcDoc = institutionalAtlasBuffer
          ? await PDFDocument.load(institutionalAtlasBuffer)
          : null;
        const senalV2SrcDoc = institutionalSenalizacionV2Buffer
          ? await PDFDocument.load(institutionalSenalizacionV2Buffer)
          : null;
        const primerosAuxCompSrcDoc = institutionalPrimerosAuxCompBuffer
          ? await PDFDocument.load(institutionalPrimerosAuxCompBuffer)
          : null;
        const primerosAuxV3SrcDoc = institutionalPrimerosAuxV3Buffer
          ? await PDFDocument.load(institutionalPrimerosAuxV3Buffer)
          : null;
        const incendioEvacV5SrcDoc = institutionalIncendioEvacV5Buffer
          ? await PDFDocument.load(institutionalIncendioEvacV5Buffer)
          : null;

        for (const overlay of institutionalVectorOverlays) {
          const activeSrc =
            overlay.source === 'atlas'
              ? atlasSrcDoc
              : overlay.source === 'senalizacion_v2'
                ? senalV2SrcDoc
                : overlay.source === 'primeros_aux_comp'
                  ? primerosAuxCompSrcDoc
                  : overlay.source === 'primeros_aux_v3'
                    ? primerosAuxV3SrcDoc
                    : overlay.source === 'incendio_evac_v5'
                      ? incendioEvacV5SrcDoc
                      : sectionsSrcDoc;
          if (!activeSrc) continue;
          const srcPage = activeSrc.getPage(overlay.srcPageIndex);
          const { width: sw, height: sh } = srcPage.getSize();
          const isAtlas = overlay.source === 'atlas';
          const isSenalV2 = overlay.source === 'senalizacion_v2';
          const isPrimerosComp =
            overlay.source === 'primeros_aux_comp' ||
            overlay.source === 'primeros_aux_v3' ||
            overlay.source === 'incendio_evac_v5';
          const embedded = await outDoc.embedPage(
            srcPage,
            isAtlas
              ? {
                  left: sw * 0.04,
                  bottom: 42,
                  right: sw * 0.96,
                  top: sh - 60
                }
              : isSenalV2
                ? {
                    left: sw * 0.04,
                    bottom: 46,
                    right: sw * 0.96,
                    top: sh - 58
                  }
                : isPrimerosComp
                  ? {
                      left: sw * 0.04,
                      bottom: 44,
                      right: sw * 0.96,
                      top: sh - 58
                    }
                  : {
                      left: sw * 0.035,
                      bottom: sh * 0.10,
                      right: sw * 0.965,
                      top: sh * 0.885
                    }
          );

          const targetPage = outDoc.getPage(overlay.targetPageNum - 1);
          const { width: pw, height: ph } = targetPage.getSize();
          const availW = isAtlas || isSenalV2 || isPrimerosComp ? pw - 44 : pw - 52;
          const availH = isAtlas || isSenalV2 || isPrimerosComp ? ph - 102 : ph - 106;
          const s = Math.min(availW / embedded.width, availH / embedded.height);
          const drawW = embedded.width * s;
          const drawH = embedded.height * s;
          targetPage.drawPage(embedded, {
            x: (pw - drawW) / 2,
            y: ph - 58 - drawH,
            width: drawW,
            height: drawH
          });
        }
        finalPdfBytes = await outDoc.save();
      }

      const encryptedBytes = await encryptPDF(finalPdfBytes, '', {
        ownerPassword: 'Meyersound1##',
        allowPrinting: true,
        allowHighQualityPrint: true,
        allowModifying: false,
        allowCopying: false,
        allowAnnotating: false,
        allowFillingForms: false,
        allowAssembly: false
      });
      pdfBlob = new Blob([encryptedBytes as unknown as BlobPart], { type: 'application/pdf' });
    } else {
      pdfBlob = doc.output('blob');
    }

    report('¡PIPC 2026 generado con éxito!', 100);

    if (preview) {
      return URL.createObjectURL(pdfBlob);
    }

    await savePdf(pdfBlob, `${fileName}.pdf`);
  } catch (err: any) {
    console.error('Error generating PIPC PDF:', err);
    Swal.fire({
      icon: 'error',
      title: 'Error al generar PIPC',
      text: err?.message || 'Ocurrió un error al ensamblar el Programa Interno.',
      confirmButtonColor: '#722F37'
    });
  }
}

