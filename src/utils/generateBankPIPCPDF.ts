import { PDFDocument, PDFPage, StandardFonts, rgb, PDFFont } from 'pdf-lib';
import {
  BANK_PROFILES,
  BankDocSlotId,
  BankPIPCData,
  PIPC_BANAMEX_MERIDA_V15_URL
} from './pipcBankTypes';
import { generatePdfName } from './pdfNameGenerator';
import { savePdf } from './savePdf';

export interface BankPDFResult {
  blobUrl?: string;
  totalPages: number;
}

const BANAMEX_TEAL = rgb(0, 70 / 255, 80 / 255); // #004650
const BANAMEX_RED = rgb(215 / 255, 25 / 255, 70 / 255); // #d71946
const BANAMEX_CARD_BG = rgb(238 / 255, 244 / 255, 244 / 255); // #eef4f4
const BANAMEX_ROW_ALT = rgb(234 / 255, 240 / 255, 241 / 255); // #eaf0f1
const BANAMEX_DARK_TEXT = rgb(20 / 255, 38 / 255, 51 / 255); // #142633

function drawMaskedText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  maskW: number,
  maskH: number,
  font: PDFFont,
  size: number,
  color = rgb(0.06, 0.16, 0.29),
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
  const safe = (text || '').replace(/\r?\n/g, ' ').trim();
  if (!safe) return;

  if (maxWidth && maxWidth > 20) {
    // Ajuste simple de líneas para textos largos sin desbordar
    const words = safe.split(/\s+/);
    const lines: string[] = [];
    let cur = '';
    for (const w of words) {
      const test = cur ? `${cur} ${w}` : w;
      if (font.widthOfTextAtSize(test, size) <= maxWidth) {
        cur = test;
      } else {
        if (cur) lines.push(cur);
        cur = w;
      }
    }
    if (cur) lines.push(cur);
    let cy = y;
    for (const ln of lines.slice(0, 4)) {
      page.drawText(ln, { x, y: cy, size, font, color });
      cy -= size * 1.2;
    }
    return;
  }

  page.drawText(safe, { x, y, size, font, color });
}

async function embedImageAuto(doc: PDFDocument, dataUrl?: string) {
  if (!dataUrl || !dataUrl.startsWith('data:')) return null;
  try {
    const base64 = dataUrl.split(',')[1];
    if (!base64) return null;
    const bin = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    if (dataUrl.startsWith('data:image/png')) {
      return await doc.embedPng(bin);
    }
    return await doc.embedJpg(bin);
  } catch {
    return null;
  }
}

function drawImageFitted(
  page: PDFPage,
  img: any,
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number
) {
  if (!img) return;
  const s = Math.min(boxW / img.width, boxH / img.height);
  const dw = img.width * s;
  const dh = img.height * s;
  page.drawImage(img, {
    x: boxX + (boxW - dw) / 2,
    y: boxY + (boxH - dh) / 2,
    width: dw,
    height: dh
  });
}

export async function generateBankPIPCPDF(
  data: BankPIPCData,
  options: {
    preview?: boolean;
    onProgress?: (text: string, pct: number) => void;
    docDate?: string;
  } = {}
): Promise<BankPDFResult> {
  const report = (text: string, pct: number) => {
    if (options.onProgress) options.onProgress(text, Math.min(99, Math.max(1, Math.round(pct))));
  };

  report('Cargando machote bancario V15...', 5);
  const res = await fetch(PIPC_BANAMEX_MERIDA_V15_URL);
  if (!res.ok) {
    throw new Error(`No se pudo cargar el machote bancario (${res.status})`);
  }
  const srcBytes = new Uint8Array(await res.arrayBuffer());
  const srcDoc = await PDFDocument.load(srcBytes);
  const outDoc = await PDFDocument.create();

  const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);

  const profile = BANK_PROFILES[data.bankId];
  const sucursalClean = (data.sucursal || 'SUCURSAL').trim().toUpperCase();
  const sirhClean = (data.sirh || '0000').trim().toUpperCase();
  const ejercicioClean = (data.ejercicio || '2026').trim();
  const commercialName = profile.commercialNameFormat(sucursalClean, sirhClean);
  const domicilioFull = `${data.domicilio || ''}${data.municipio ? `, ${data.municipio}` : ''}${data.estado ? `, ${data.estado}` : ''}`.replace(/^,\s*/, '');

  const totalSrcPages = srcDoc.getPageCount(); // 135
  const copiedPages = await outDoc.copyPages(
    srcDoc,
    Array.from({ length: totalSrcPages }, (_, i) => i)
  );

  // Agrupar documentos cargados por slotId
  const docsBySlot = new Map<BankDocSlotId, typeof data.documents>();
  for (const d of data.documents || []) {
    if (!d.dataUrl) continue;
    const arr = docsBySlot.get(d.slotId) || [];
    arr.push(d);
    docsBySlot.set(d.slotId, arr);
  }

  // Mapa de marcadores de inserción documental (1-based V15 page -> slotId)
  const disabledSlots = new Set(data.disabledDocumentSlots || []);
  const slotByV15Page: Record<number, { slotId: BankDocSlotId; keepCover: boolean }> = {
    23: { slotId: 'acta_constitutiva', keepCover: false },
    80: { slotId: 'dictamen_electrico', keepCover: false },
    81: { slotId: 'dictamen_estructural', keepCover: false },
    88: { slotId: 'constancias_capacitacion', keepCover: false },
    89: { slotId: 'registro_estatal', keepCover: false },
    94: { slotId: 'cedula_simulacro_autoridad', keepCover: false },
    95: { slotId: 'cedula_simulacro_interno', keepCover: false },
    96: { slotId: 'evidencias_simulacro_interno', keepCover: false },
    97: { slotId: 'constancia_simulacro_nacional', keepCover: false },
    131: { slotId: 'recarga_extintores', keepCover: false },
    133: { slotId: 'planos_arquitectonicos', keepCover: false },
    134: { slotId: 'poliza_seguro', keepCover: false },
    135: { slotId: 'reporte_fotografico', keepCover: false }
  };

  report('Procesando campos dinámicos y evidencias...', 30);

  // Rastrear qué página final corresponde a cada página V15 original (para actualizar índice)
  const v15ToFinalPage = new Map<number, number>();
  const finalPagesMeta: { page: PDFPage; skipFrame?: boolean }[] = [];

  const appendUploadedSlotDocs = async (slotId: BankDocSlotId) => {
    const slotDocs = docsBySlot.get(slotId) || [];
    for (const item of slotDocs) {
      if (!item.dataUrl) continue;
      if (item.mimeType === 'application/pdf' || item.fileName.toLowerCase().endsWith('.pdf')) {
        try {
          const b64 = item.dataUrl.split(',')[1];
          const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          const extPdf = await PDFDocument.load(bytes, { ignoreEncryption: true });
          const extPages = await outDoc.copyPages(extPdf, extPdf.getPageIndices());
          for (const ep of extPages) {
            outDoc.addPage(ep);
            finalPagesMeta.push({ page: ep, skipFrame: true });
          }
        } catch {
          // ignore unreadable PDF
        }
      } else {
        const img = await embedImageAuto(outDoc, item.dataUrl);
        if (img) {
          const np = outDoc.addPage([612, 792]);
          drawImageFitted(np, img, 36, 48, 540, 680);
          finalPagesMeta.push({ page: np, skipFrame: false });
        }
      }
    }
  };

  for (let pNum = 1; pNum <= totalSrcPages; pNum++) {
    const srcIdx = pNum - 1;

    // P38: Pegado directo de evidencias fotográficas (reemplaza marcador [INSERCIÓN DINÁMICA DE EVIDENCIA FOTOGRÁFICA])
    if (pNum === 38) {
      v15ToFinalPage.set(38, finalPagesMeta.length + 1);
      if (data.pastedEvidenceP38.length > 0) {
        for (let i = 0; i < data.pastedEvidenceP38.length; i += 2) {
          const pg = outDoc.addPage([612, 792]);
          finalPagesMeta.push({ page: pg, skipFrame: false });
          const im1 = await embedImageAuto(outDoc, data.pastedEvidenceP38[i].dataUrl);
          if (im1) drawImageFitted(pg, im1, 36, 405, 540, 325);
          if (data.pastedEvidenceP38[i + 1]) {
            const im2 = await embedImageAuto(outDoc, data.pastedEvidenceP38[i + 1].dataUrl);
            if (im2) drawImageFitted(pg, im2, 36, 56, 540, 325);
          }
        }
        continue;
      }
      // Si no hay evidencias pegadas, omitir marcador vacío
      continue;
    }

    // Slots documentales: si está deshabilitado, omitir; si hay archivos cargados, reemplazar marcador
    const slotCfg = slotByV15Page[pNum];
    if (slotCfg) {
      if (disabledSlots.has(slotCfg.slotId)) {
        continue;
      }
      const hasFiles = (docsBySlot.get(slotCfg.slotId) || []).length > 0;
      const isP96Drill = pNum === 96 && data.internalDrillPhotos.length > 0;
      if (hasFiles && !slotCfg.keepCover) {
        v15ToFinalPage.set(pNum, finalPagesMeta.length + 1);
        await appendUploadedSlotDocs(slotCfg.slotId);
        continue;
      }
      if (isP96Drill) {
        const page = copiedPages[srcIdx];
        outDoc.addPage(page);
        v15ToFinalPage.set(pNum, finalPagesMeta.length + 1);
        finalPagesMeta.push({ page });
        const img1 = await embedImageAuto(outDoc, data.internalDrillPhotos[0]?.dataUrl);
        if (img1) drawImageFitted(page, img1, 48, 220, 240, 200);
        if (data.internalDrillPhotos[1]) {
          const img2 = await embedImageAuto(outDoc, data.internalDrillPhotos[1].dataUrl);
          if (img2) drawImageFitted(page, img2, 320, 220, 240, 200);
        }
        continue;
      }
    }

    const page = copiedPages[srcIdx];
    outDoc.addPage(page);
    v15ToFinalPage.set(pNum, finalPagesMeta.length + 1);
    finalPagesMeta.push({ page });

    // Aplicar sustituciones específicas por número de página V15
    if (pNum === 1) {
      drawMaskedText(
        page,
        `DOCUMENTO TÉCNICO / ${ejercicioClean}`,
        44,
        622.9,
        240,
        16,
        fontBold,
        11,
        rgb(1, 1, 1),
        -3,
        undefined,
        BANAMEX_TEAL
      );
      drawMaskedText(
        page,
        sucursalClean,
        44,
        430.3,
        520,
        24,
        fontBold,
        19,
        rgb(1, 1, 1),
        -4,
        undefined,
        BANAMEX_TEAL
      );
      drawMaskedText(
        page,
        `SIRH ${sirhClean}`,
        44,
        398.3,
        300,
        22,
        fontBold,
        16,
        rgb(1, 1, 1),
        -4,
        undefined,
        BANAMEX_TEAL
      );
      drawMaskedText(
        page,
        data.domicilio || '',
        57,
        269,
        490,
        14,
        fontRegular,
        10,
        BANAMEX_DARK_TEXT,
        -3,
        490,
        BANAMEX_CARD_BG
      );
      drawMaskedText(
        page,
        `${data.municipio}, ${data.estado}`,
        57,
        256.3,
        420,
        13,
        fontRegular,
        10,
        BANAMEX_DARK_TEXT,
        -3,
        undefined,
        BANAMEX_CARD_BG
      );
    } else if (pNum === 8) {
      drawMaskedText(page, commercialName, 212, 616.4, 348, 15, fontBold, 10, BANAMEX_DARK_TEXT, -3, undefined, BANAMEX_ROW_ALT);
      drawMaskedText(page, domicilioFull, 212, 449.9, 348, 28, fontRegular, 9, BANAMEX_DARK_TEXT, -15, 345, rgb(1, 1, 1));
      drawMaskedText(page, data.propietario || 'Banco Nacional de México, S.A.', 212, 369.2, 348, 15, fontRegular, 9.5, BANAMEX_DARK_TEXT, -3, undefined, BANAMEX_ROW_ALT);
      drawMaskedText(page, `${data.capacidadMaxima || '0'} personas`, 212, 270.3, 220, 14, fontRegular, 9.5, BANAMEX_DARK_TEXT, -3, undefined, BANAMEX_ROW_ALT);
      drawMaskedText(page, `${data.capacidadHabitual || '0'} personas`, 212, 249.7, 220, 14, fontRegular, 9.5, BANAMEX_DARK_TEXT, -3, undefined, rgb(1, 1, 1));
      drawMaskedText(page, `${data.poblacionFija || '0'} personas`, 212, 229, 220, 14, fontRegular, 9.5, BANAMEX_DARK_TEXT, -3, undefined, BANAMEX_ROW_ALT);
      drawMaskedText(page, `${data.poblacionFlotante || '0'} personas`, 212, 208.4, 220, 14, fontRegular, 9.5, BANAMEX_DARK_TEXT, -3, undefined, rgb(1, 1, 1));
      drawMaskedText(page, `${data.superficieTotal || '0'} m²`, 212, 187.7, 220, 14, fontRegular, 9.5, BANAMEX_DARK_TEXT, -3, undefined, BANAMEX_ROW_ALT);
      drawMaskedText(page, `${data.superficieConstruida || '0'} m²`, 212, 167.1, 220, 14, fontRegular, 9.5, BANAMEX_DARK_TEXT, -3, undefined, rgb(1, 1, 1));
    } else if (pNum === 9) {
      drawMaskedText(
        page,
        `Áreas adicionales o particularidades: ${data.areasAdicionales || 'Ninguna adicional.'}`,
        44,
        191,
        520,
        24,
        fontRegular,
        9.5,
        rgb(0.1, 0.15, 0.22),
        -10,
        515
      );
    } else if (pNum === 10 && data.generalEvidenceImages.length > 0) {
      const im1 = await embedImageAuto(outDoc, data.generalEvidenceImages[0]?.dataUrl);
      if (im1) {
        page.drawRectangle({ x: 50, y: 405, width: 510, height: 195, color: rgb(1, 1, 1) });
        drawImageFitted(page, im1, 55, 415, 240, 175);
      }
      if (data.generalEvidenceImages[1]) {
        const im2 = await embedImageAuto(outDoc, data.generalEvidenceImages[1].dataUrl);
        if (im2) drawImageFitted(page, im2, 315, 415, 240, 175);
      }
      drawMaskedText(page, data.generalEvidenceImages[0]?.area || 'Área general', 52, 333, 240, 16, fontRegular, 9);
      drawMaskedText(page, data.generalEvidenceImages[0]?.description || 'Evidencia fotográfica del inmueble', 314, 333, 245, 16, fontRegular, 9);
    } else if (pNum === 11) {
      drawMaskedText(page, `${data.capacidadMaxima || '0'} personas`, 212, 561, 200, 14, fontBold, 9.5);
    } else if (pNum === 12) {
      drawMaskedText(page, data.salidasDescripcion, 222, 589, 340, 26, fontRegular, 9, rgb(0.1, 0.15, 0.22), -14, 335);
      drawMaskedText(page, data.escalerasDescripcion, 222, 544, 340, 26, fontRegular, 9, rgb(0.1, 0.15, 0.22), -14, 335);
      drawMaskedText(page, data.alarmasP12, 222, 461, 340, 44, fontRegular, 8.8, rgb(0.1, 0.15, 0.22), -28, 335);
      drawMaskedText(page, `${data.numNiveles || '1'} nivel(es)`, 222, 384, 240, 16, fontRegular, 9.5);
    } else if (pNum === 13) {
      const satIm = await embedImageAuto(outDoc, data.sateliteMapDataUrl);
      if (satIm) {
        page.drawRectangle({ x: 46, y: 295, width: 520, height: 295, color: rgb(1, 1, 1) });
        drawImageFitted(page, satIm, 50, 300, 512, 285);
      }
      drawMaskedText(page, commercialName, 53, 247, 275, 14, fontBold, 9);
      drawMaskedText(page, domicilioFull, 53, 234, 275, 22, fontRegular, 8.5, rgb(0.1, 0.15, 0.22), -10, 270);
      drawMaskedText(page, 'Vista satelital georreferenciada', 341, 247, 220, 14, fontRegular, 8.5);
      drawMaskedText(page, `Coordenadas: ${data.lat.toFixed(6)}, ${data.lng.toFixed(6)}`, 44, 207, 450, 16, fontBold, 9);
    } else if (pNum === 14) {
      const facIm = await embedImageAuto(outDoc, data.facadePhotoDataUrl);
      if (facIm) {
        page.drawRectangle({ x: 46, y: 315, width: 520, height: 280, color: rgb(1, 1, 1) });
        drawImageFitted(page, facIm, 50, 320, 512, 270);
      }
      drawMaskedText(page, commercialName, 53, 267, 275, 14, fontBold, 9);
      drawMaskedText(page, domicilioFull, 53, 254, 275, 20, fontRegular, 8.5, rgb(0.1, 0.15, 0.22), -10, 270);
      drawMaskedText(page, 'Fachada principal', 341, 267, 220, 14, fontRegular, 8.5);
      drawMaskedText(page, commercialName, 44, 227, 480, 13, fontBold, 8.5);
      drawMaskedText(page, data.razonSocial, 44, 215, 480, 13, fontRegular, 8.5);
      drawMaskedText(page, `Dirección: ${domicilioFull}`, 44, 202, 510, 13, fontRegular, 8.5);
    } else if (pNum === 15) {
      const satAcc = await embedImageAuto(outDoc, data.accessibilitySateliteExportUrl || data.sateliteMapDataUrl);
      if (satAcc) {
        page.drawRectangle({ x: 52, y: 428, width: 235, height: 150, color: rgb(1, 1, 1) });
        drawImageFitted(page, satAcc, 54, 430, 230, 146);
      }
      const accessText = `El acceso a ${commercialName} se puede realizar ${
        data.calleAcceso1Confirmed && data.calleAcceso1
          ? `por la calle ${data.calleAcceso1}${
              data.calleAcceso2Confirmed && data.calleAcceso2 ? ` y la calle ${data.calleAcceso2}` : ''
            }.`
          : 'por las vialidades principales adyacentes.'
      }`;
      drawMaskedText(page, accessText, 308, 536, 255, 55, fontRegular, 9, rgb(0.1, 0.15, 0.22), -40, 250);

      const facIm = await embedImageAuto(outDoc, data.facadePhotoDataUrl);
      if (facIm) {
        page.drawRectangle({ x: 52, y: 252, width: 235, height: 148, color: rgb(1, 1, 1) });
        drawImageFitted(page, facIm, 54, 254, 230, 144);
      }
      drawMaskedText(page, data.emergencyAccessNote, 308, 352, 255, 45, fontRegular, 9, rgb(0.1, 0.15, 0.22), -30, 250);

      const surIm = await embedImageAuto(outDoc, data.surroundingsPhotoDataUrl);
      if (surIm) {
        page.drawRectangle({ x: 52, y: 76, width: 235, height: 148, color: rgb(1, 1, 1) });
        drawImageFitted(page, surIm, 54, 78, 230, 144);
      }
      drawMaskedText(page, data.surroundingsCaption, 308, 163, 255, 25, fontRegular, 9);
    } else if (pNum === 16) {
      const ys = [606, 587, 568, 550, 531, 512];
      for (let i = 0; i < 6; i++) {
        const pl = data.nearbySixPlaces[i];
        drawMaskedText(page, pl?.name || '—', 179, ys[i], 230, 14, fontRegular, 8.5);
        drawMaskedText(page, pl?.category || '—', 422, ys[i], 140, 14, fontRegular, 8.5);
      }
      const exitImg = await embedImageAuto(outDoc, data.exportedLayerImages.salidas_exterior);
      if (exitImg) {
        page.drawRectangle({ x: 52, y: 376, width: 235, height: 115, color: rgb(1, 1, 1) });
        drawImageFitted(page, exitImg, 54, 378, 230, 110);
      }
      drawMaskedText(
        page,
        `El inmueble cuenta con ${data.numSalidas || '1'} salida(s) hacia el exterior del banco, identificada(s) en el croquis.`,
        312,
        427,
        245,
        45,
        fontRegular,
        9,
        rgb(0.1, 0.15, 0.22),
        -30,
        240
      );
      drawMaskedText(page, data.alarmasP16, 312, 296, 245, 58, fontRegular, 8.5, rgb(0.1, 0.15, 0.22), -42, 240);
      drawMaskedText(
        page,
        `Número de niveles: ${data.numNiveles || '1'}. Escaleras interiores o exteriores: ${data.escalerasResumen}.`,
        44,
        183,
        515,
        18,
        fontRegular,
        9
      );
    } else if (pNum === 17) {
      const zImg = await embedImageAuto(outDoc, data.exportedLayerImages.zonas_principales);
      if (zImg) {
        page.drawRectangle({ x: 48, y: 330, width: 516, height: 295, color: rgb(1, 1, 1) });
        drawImageFitted(page, zImg, 52, 334, 508, 288);
      }
      drawMaskedText(page, commercialName, 52, 130, 305, 16, fontBold, 9.5);
      drawMaskedText(page, domicilioFull, 52, 105, 305, 22, fontRegular, 8.5, rgb(0.1, 0.15, 0.22), -10, 300);
    } else if (pNum === 18) {
      drawMaskedText(page, `Mérida, Yucatán, a ${data.fechaElaboracion}.`, 357.7, 639, 215, 14, fontRegular, 10, BANAMEX_DARK_TEXT, -3);
      drawMaskedText(page, `${commercialName}`, 312.4, 529.1, 256, 14, fontBold, 9.5, BANAMEX_DARK_TEXT, -3);
      drawMaskedText(
        page,
        `cuyo giro comercial es servicios públicos de banca y crédito, con domicilio en ${domicilioFull}, son verídicos.`,
        44,
        516.4,
        525,
        28,
        fontRegular,
        9.5,
        BANAMEX_DARK_TEXT,
        -15,
        522
      );
    } else if (pNum === 21) {
      drawMaskedText(
        page,
        `El presente Programa corresponde a ${commercialName}, ubicado en ${domicilioFull}.`,
        54,
        550,
        505,
        24,
        fontRegular,
        9.5,
        rgb(0.1, 0.15, 0.22),
        -12,
        500
      );
    } else if (pNum === 24) {
      const byRole = (r: string) =>
        data.personnel
          .filter((p) => p.brigadeRole === r)
          .map((p) => p.name)
          .filter(Boolean)
          .join(', ') || 'Por asignar';
      const titularName = (data.titularNombre || '').trim() || byRole('titular');
      const suplenteName = (data.suplenteNombre || '').trim() || byRole('suplente');
      const evacMembers = data.brigadeMode === 'multifuncional' ? byRole('multifuncional') : byRole('evacuacion');
      const auxMembers = data.brigadeMode === 'multifuncional' ? byRole('multifuncional') : byRole('primeros_auxilios');
      const fireMembers = data.brigadeMode === 'multifuncional' ? byRole('multifuncional') : byRole('incendios');

      drawMaskedText(page, titularName, 314, 578.8, 250, 15, fontBold, 9);
      drawMaskedText(page, suplenteName, 314, 552.2, 250, 15, fontRegular, 9, BANAMEX_DARK_TEXT, -3, undefined, BANAMEX_ROW_ALT);
      drawMaskedText(page, evacMembers, 314, 525.5, 250, 15, fontRegular, 9);
      drawMaskedText(page, auxMembers, 314, 498.9, 250, 15, fontRegular, 9, BANAMEX_DARK_TEXT, -3, undefined, BANAMEX_ROW_ALT);
      drawMaskedText(page, fireMembers, 314, 472.2, 250, 15, fontRegular, 9);
      drawMaskedText(
        page,
        data.brigadeMode === 'multifuncional' ? byRole('multifuncional') : byRole('complementaria'),
        314,
        445.6,
        250,
        15,
        fontRegular,
        9,
        BANAMEX_DARK_TEXT,
        -3,
        undefined,
        BANAMEX_ROW_ALT
      );

      // Dibujar Organigrama dinámico automático en la zona inferior (y=68..390)
      page.drawRectangle({ x: 44, y: 66, width: 524, height: 326, color: rgb(1, 1, 1) });
      const drawNode = (cx: number, topY: number, w: number, h: number, title: string, body: string, fillCol: ReturnType<typeof rgb>) => {
        const left = cx - w / 2;
        const bottom = topY - h;
        page.drawRectangle({ x: left, y: bottom, width: w, height: h, color: rgb(1, 1, 1), borderColor: fillCol, borderWidth: 1.4 });
        page.drawRectangle({ x: left, y: topY - 16, width: w, height: 16, color: fillCol });
        const tw = fontBold.widthOfTextAtSize(title, 7.5);
        page.drawText(title, { x: cx - Math.min(tw, w - 8) / 2, y: topY - 11.5, size: 7.5, font: fontBold, color: rgb(1, 1, 1) });
        const lines = (body || 'Por asignar').split(/,\s*/).filter(Boolean).slice(0, 4);
        let ly = topY - 27;
        for (const ln of lines) {
          const clipped = ln.length > 28 ? `${ln.slice(0, 26)}…` : ln;
          const lw = fontRegular.widthOfTextAtSize(clipped, 7.2);
          page.drawText(clipped, { x: cx - Math.min(lw, w - 8) / 2, y: ly, size: 7.2, font: fontRegular, color: BANAMEX_DARK_TEXT });
          ly -= 10;
        }
      };

      // Nivel 1: Titular UIPC / Jefe de Inmueble
      drawNode(306, 382, 220, 42, 'JEFE DE INMUEBLE / TITULAR UIPC', titularName, BANAMEX_TEAL);
      page.drawLine({ start: { x: 306, y: 340 }, end: { x: 306, y: 326 }, thickness: 1.2, color: BANAMEX_TEAL });
      // Nivel 2: Suplente
      drawNode(306, 326, 220, 40, 'SUPLENTE DEL JEFE DE INMUEBLE', suplenteName, rgb(0.15, 0.25, 0.3));
      page.drawLine({ start: { x: 306, y: 286 }, end: { x: 306, y: 268 }, thickness: 1.2, color: BANAMEX_TEAL });

      if (data.brigadeMode === 'multifuncional') {
        const multiList = data.personnel.filter((p) => p.brigadeRole === 'multifuncional').map((p) => p.name).filter(Boolean).join(', ') || 'Por asignar';
        drawNode(306, 268, 340, 76, 'BRIGADA MULTIFUNCIONAL (EVACUACIÓN · AUXILIOS · INCENDIOS)', multiList, BANAMEX_RED);
      } else {
        page.drawLine({ start: { x: 112, y: 268 }, end: { x: 500, y: 268 }, thickness: 1.2, color: BANAMEX_TEAL });
        const branches = [
          { cx: 112, title: 'EVACUACIÓN', body: evacMembers, col: rgb(0.09, 0.52, 0.28) },
          { cx: 241, title: 'PRIMEROS AUXILIOS', body: auxMembers, col: rgb(0.08, 0.35, 0.65) },
          { cx: 370, title: 'INCENDIOS', body: fireMembers, col: BANAMEX_RED },
          { cx: 499, title: 'COMPLEMENTARIA', body: byRole('complementaria'), col: BANAMEX_TEAL }
        ];
        for (const b of branches) {
          page.drawLine({ start: { x: b.cx, y: 268 }, end: { x: b.cx, y: 254 }, thickness: 1.2, color: BANAMEX_TEAL });
          drawNode(b.cx, 254, 120, 86, b.title, b.body, b.col);
        }
      }
      drawMaskedText(
        page,
        data.brigadeMode === 'multifuncional' ? 'Brigada multifuncional integrada' : 'Brigadas independientes',
        145,
        364,
        380,
        18,
        fontBold,
        10
      );
    } else if (pNum === 34) {
      drawMaskedText(page, `CRONOGRAMA DE ACTIVIDADES ${ejercicioClean}`, 44, 629, 320, 18, fontBold, 11);
    } else if (pNum === 36) {
      const directoryList = [
        ...(data.titularNombre?.trim()
          ? [{ puesto: data.titularPuesto || 'GERENTE / TITULAR UIPC', name: data.titularNombre.trim(), officePhone: data.telefonoInstitucional, authorizedPhone: data.telefonoInstitucional }]
          : []),
        ...(data.suplenteNombre?.trim()
          ? [{ puesto: data.suplentePuesto || 'SUPLENTE UIPC', name: data.suplenteNombre.trim(), officePhone: data.telefonoInstitucional, authorizedPhone: data.telefonoInstitucional }]
          : []),
        ...data.personnel
      ];
      const rowYs = [534.9, 506.2, 477.6, 449, 420.3, 391.7, 363, 334.4];
      directoryList.slice(0, rowYs.length).forEach((per, idx) => {
        const ry = rowYs[idx];
        drawMaskedText(page, per.puesto || 'Brigadista', 53, ry, 120, 15, fontRegular, 8.5);
        drawMaskedText(page, per.name || '—', 178.8, ry, 162, 15, fontBold, 8.5);
        drawMaskedText(page, per.officePhone || data.telefonoInstitucional, 346.4, ry, 110, 15, fontRegular, 8.5);
        drawMaskedText(page, per.authorizedPhone || data.telefonoInstitucional, 461.7, ry, 100, 15, fontRegular, 8.5);
      });
    } else if (pNum === 41) {
      drawMaskedText(page, `${commercialName} · ${domicilioFull}`, 44, 520, 510, 22, fontRegular, 9.5);
    } else if (pNum === 47) {
      drawMaskedText(page, `${commercialName} · ${domicilioFull}`, 52, 230, 490, 22, fontRegular, 9);
    } else if (pNum === 54) {
      drawMaskedText(
        page,
        `A.1 Evaluación del Nivel de Riesgo de Incendio en las Instalaciones de ${data.razonSocial} · ${commercialName}`,
        44,
        636,
        520,
        18,
        fontBold,
        9.5,
        rgb(0.06, 0.16, 0.29),
        -4,
        515
      );
    } else if (pNum === 55) {
      drawMaskedText(page, `${data.superficieConstruida || '0'} m²`, 240, 560, 150, 14, fontBold, 9.5);
      drawMaskedText(page, `Grado de riesgo de incendio: ${data.fireRiskGrade}`, 44, 210, 450, 18, fontBold, 10, rgb(0.75, 0.12, 0.16));
    } else if (pNum === 56) {
      const c200 = await embedImageAuto(outDoc, data.croquis200mDataUrl);
      if (c200) {
        page.drawRectangle({ x: 48, y: 270, width: 516, height: 310, color: rgb(1, 1, 1) });
        drawImageFitted(page, c200, 50, 274, 512, 302);
      }
    } else if (pNum === 58) {
      drawMaskedText(page, `${commercialName} · ${domicilioFull}`, 52, 240, 500, 20, fontBold, 9);
    } else if (pNum === 60) {
      const rImg = await embedImageAuto(outDoc, data.exportedLayerImages.riesgos_internos);
      if (rImg) {
        page.drawRectangle({ x: 48, y: 310, width: 516, height: 280, color: rgb(1, 1, 1) });
        drawImageFitted(page, rImg, 50, 314, 512, 272);
      }
    } else if (pNum === 66) {
      const sImg = await embedImageAuto(outDoc, data.exportedLayerImages.senalizacion);
      if (sImg) {
        page.drawRectangle({ x: 48, y: 260, width: 516, height: 320, color: rgb(1, 1, 1) });
        drawImageFitted(page, sImg, 50, 264, 512, 312);
      }
    } else if (pNum === 71) {
      const eImg = await embedImageAuto(outDoc, data.exportedLayerImages.equipos_emergencia);
      if (eImg) {
        page.drawRectangle({ x: 48, y: 260, width: 516, height: 320, color: rgb(1, 1, 1) });
        drawImageFitted(page, eImg, 50, 264, 512, 312);
      }
    } else if (pNum === 74) {
      const evImg = await embedImageAuto(outDoc, data.exportedLayerImages.evacuacion);
      if (evImg) {
        page.drawRectangle({ x: 48, y: 260, width: 516, height: 320, color: rgb(1, 1, 1) });
        drawImageFitted(page, evImg, 50, 264, 512, 312);
      }
    } else if (pNum === 76 || pNum === 77) {
      const cat = pNum === 76 ? 'fijo' : 'portatil';
      const units = (data.botiquines?.items || []).filter((b) => b.category === cat && b.confirmed);
      drawMaskedText(page, `${units.length}`, 210, 560, 120, 15, fontBold, 10);
      if (units[0]) {
        drawMaskedText(page, units.map((u, i) => `0${i + 1}: ${u.ubicacion}`).join(' | '), 210, 535, 340, 16, fontRegular, 9, rgb(0.1, 0.15, 0.22), -3, 335);
      }
    } else if (pNum === 78) {
      const prImg = await embedImageAuto(outDoc, data.exportedLayerImages.punto_reunion);
      if (prImg) {
        page.drawRectangle({ x: 48, y: 260, width: 516, height: 290, color: rgb(1, 1, 1) });
        drawImageFitted(page, prImg, 50, 264, 512, 282);
      }
      if (data.meetingPointLocation) {
        drawMaskedText(page, data.meetingPointLocation, 180, 180, 360, 15, fontBold, 9.5);
      }
    } else if (pNum === 79) {
      const dhImg = await embedImageAuto(outDoc, data.exportedLayerImages.detectores_humo);
      if (dhImg) {
        page.drawRectangle({ x: 48, y: 260, width: 516, height: 260, color: rgb(1, 1, 1) });
        drawImageFitted(page, dhImg, 50, 264, 512, 252);
      }
      drawMaskedText(page, `${data.smokeDetectors.length}`, 180, 560, 100, 15, fontBold, 10);
    } else if (pNum === 83 && data.idEquipmentLocation) {
      drawMaskedText(page, data.idEquipmentLocation, 180, 520, 360, 16, fontBold, 9.5);
    } else if (pNum === 93) {
      drawMaskedText(page, `Calendario de simulacros ${ejercicioClean}`, 44, 680, 360, 20, fontBold, 14);
    } else if (pNum === 126) {
      if (data.alternateBranchName) {
        drawMaskedText(
          page,
          `Sede alterna sugerida (sujeta a autorización institucional): ${data.alternateBranchName} (${data.alternateBranchDistance || 'cercana'}).`,
          44,
          584,
          520,
          16,
          fontBold,
          8.8
        );
      }
      const contRows = [
        { puesto: data.titularPuesto || 'Titular UIPC / Gerente', name: data.titularNombre?.trim() || 'Por asignar' },
        { puesto: data.suplentePuesto || 'Suplente UIPC', name: data.suplenteNombre?.trim() || 'Por asignar' },
        { puesto: data.personnel[0]?.puesto || 'Brigadista', name: data.personnel[0]?.name || 'Por asignar' }
      ];
      const contYs = [419.9, 397.2, 374.6];
      contRows.forEach((cr, idx) => {
        drawMaskedText(page, cr.puesto, 50, contYs[idx], 150, 14, fontRegular, 8.5);
        drawMaskedText(page, cr.name, 210, contYs[idx], 340, 14, fontBold, 8.5);
      });
    } else if (pNum === 130) {
      drawMaskedText(page, commercialName, 44, 520, 420, 18, fontBold, 10);
    }
  }

  // Estampar encabezados, pies dinámicos y numeración real corrida en páginas del machote (Pág. 2 en adelante)
  report('Actualizando encabezados, pies y numeración...', 88);
  const totalFinal = finalPagesMeta.length;
  for (let i = 1; i < finalPagesMeta.length; i++) {
    const meta = finalPagesMeta[i];
    if (meta.skipFrame) continue;
    const pg = meta.page;
    const { width: pw } = pg.getSize();
    const pageNoStr = String(i + 1).padStart(2, '0');

    // Encabezado derecho dinámico: [Sucursal] / [Ejercicio]
    drawMaskedText(
      pg,
      `${sucursalClean} / ${ejercicioClean}`,
      420,
      743,
      155,
      13,
      fontBold,
      7.5,
      rgb(0.3, 0.35, 0.45),
      -3
    );

    // Pie izquierdo dinámico: [Sucursal] · SIRH [Identificador]
    drawMaskedText(
      pg,
      `${sucursalClean} · SIRH ${sirhClean}`,
      42,
      12,
      360,
      12,
      fontRegular,
      7.5,
      rgb(0.35, 0.4, 0.5),
      -3
    );

    // Numeración real en esquina inferior derecha
    pg.drawRectangle({ x: pw - 72, y: 10, width: 54, height: 20, color: rgb(1, 1, 1) });
    pg.drawText(`${pageNoStr} / ${String(totalFinal).padStart(2, '0')}`, {
      x: pw - 66,
      y: 17,
      size: 8.5,
      font: fontBold,
      color: rgb(0.06, 0.16, 0.29)
    });
  }

  // Actualizar aviso de paginación en el índice (Pág. 2) con el total real
  if (finalPagesMeta[1]) {
    drawMaskedText(
      finalPagesMeta[1].page,
      `Índice actualizado automáticamente · Total de páginas del programa: ${totalFinal}`,
      44,
      633,
      480,
      16,
      fontRegular,
      9,
      rgb(0.25, 0.32, 0.42)
    );
  }

  report('Generando archivo PDF final...', 96);
  const outBytes = await outDoc.save();
  const blob = new Blob([outBytes as unknown as BlobPart], { type: 'application/pdf' });
  const fileName = generatePdfName(
    `PIPC BANAMEX ${sucursalClean} SIRH ${sirhClean}`,
    commercialName,
    options.docDate || ejercicioClean
  );

  if (options.preview) {
    return { blobUrl: URL.createObjectURL(blob), totalPages: totalFinal };
  }

  await savePdf(blob, `${fileName}.pdf`);
  return { totalPages: totalFinal };
}
