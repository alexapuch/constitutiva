import { PDFDocument, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import {
  BANK_DOCUMENT_SLOTS,
  BANK_PROFILES,
  BankDocSlotId,
  BankPIPCData,
  PIPC_BANAMEX_MERIDA_V15_URL,
  translatePlaceToSpanishCategory
} from './pipcBankTypes';
import { generatePdfName } from './pdfNameGenerator';
import { savePdf } from './savePdf';
import {
  BANAMEX_CARD_BG,
  BANAMEX_DARK_TEXT,
  BANAMEX_MUTED,
  BANAMEX_RED,
  BANAMEX_ROW_ALT,
  BANAMEX_TEAL,
  cleanPdfText,
  createBanamexPage,
  stampBanamexFooterAndPageNum,
  wrapTextLines
} from './bankPdfPrimitives';
import {
  DynamicRenderCtx,
  renderAccesibilidadP15,
  renderAnalisisIncendioP54,
  renderAplicacionIncendioP55,
  renderBotiquinesP76,
  renderCartografiaP41,
  renderCartografiaRegionalP47,
  renderExtintoresP72,
  renderRecursosMaterialesP37,
  renderRiesgosCircundantes,
  renderSalidasEvacuacionP74,
  renderSenalizacionP65
} from './bankDynamicPages';

export interface BankPDFResult {
  blobUrl?: string;
  totalPages: number;
}

async function embedImageAuto(doc: PDFDocument, dataUrl?: string) {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return null;
  try {
    const base64 = dataUrl.split(',')[1];
    if (!base64) return null;
    const bin = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    if (dataUrl.startsWith('data:image/png')) return await doc.embedPng(bin);
    return await doc.embedJpg(bin);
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
    docDate?: string;
    mapsApiKey?: string;
    onProgress?: (text: string, pct: number) => void;
  } = {}
): Promise<BankPDFResult> {
  const report = (text: string, pct: number) => options.onProgress?.(text, pct);
  report('Descargando machote institucional Banamex V15...', 5);

  const res = await fetch(PIPC_BANAMEX_MERIDA_V15_URL);
  if (!res.ok) {
    throw new Error(`No se pudo cargar el machote Banamex V15 (HTTP ${res.status})`);
  }
  const srcBytes = await res.arrayBuffer();
  const srcDoc = await PDFDocument.load(srcBytes);
  const outDoc = await PDFDocument.create();

  const fontRegular = await outDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await outDoc.embedFont(StandardFonts.HelveticaBold);
  const fonts = { regular: fontRegular, bold: fontBold };

  const profile = BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex;
  const sucursalClean = cleanPdfText(data.sucursal) || 'SUCURSAL';
  const sirhClean = cleanPdfText(data.sirh) || '0000';
  const ejercicioClean = cleanPdfText(data.ejercicio) || '2026';
  const commercialName = profile.commercialNameFormat(sucursalClean, sirhClean);
  const domicilioFull = [data.domicilio, data.municipio, data.estado].filter(Boolean).join(', ');

  report('Preparando páginas permanentes y renderizadores dinámicos...', 15);
  const srcPageCount = srcDoc.getPageCount();
  // Pág. 2 (índice 1) contiene el logo oficial Banamex (/Im1) y las franjas roja/azul del encabezado
  const v15HeaderEmbed = await outDoc.embedPage(srcDoc.getPage(1), {
    left: 0,
    bottom: 722,
    right: 612,
    top: 792
  });
  const copiedPages = await outDoc.copyPages(
    srcDoc,
    Array.from({ length: srcPageCount }, (_, i) => i)
  );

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

  // Páginas absorbidas únicamente por las tablas multi-página dinámicas (riesgos circundantes, extintores, botiquines)
  const absorbedPages = new Set([57, 58, 59, 73, 77]);

  const v15ToFinalPage = new Map<number, number>();
  const finalPagesMeta: { page: PDFPage; isStaticV15?: boolean; skipFrame?: boolean }[] = [];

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
      finalPagesMeta.push({ page: pg, isStaticV15: false, skipFrame: isCover });
    }
  };

  const appendUploadedSlotDocs = async (slotId: BankDocSlotId) => {
    const slotDocs = docsBySlot.get(slotId) || [];
    const slotLabel = BANK_DOCUMENT_SLOTS.find((s) => s.id === slotId)?.label || 'Documentación anexa';
    const sectionLabel = `ANEXO | ${slotLabel}`;
    for (const item of slotDocs) {
      if (!item.dataUrl) continue;
      if (item.mimeType === 'application/pdf' || item.fileName.toLowerCase().endsWith('.pdf')) {
        try {
          const b64 = item.dataUrl.split(',')[1];
          const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
          const extPdf = await PDFDocument.load(bytes);
          const totalExt = extPdf.getPageCount();
          for (let epIdx = 0; epIdx < totalExt; epIdx++) {
            const srcEp = extPdf.getPage(epIdx);
            const emb = await outDoc.embedPage(srcEp);
            const pg = createBanamexPage(outDoc, fonts, sectionLabel, sucursalClean, ejercicioClean, v15HeaderEmbed);
            const boxX = 36;
            const boxY = 54;
            const boxW = 540;
            const boxH = 660;
            const scale = Math.min(boxW / emb.width, boxH / emb.height);
            const dw = emb.width * scale;
            const dh = emb.height * scale;
            pg.drawPage(emb, {
              x: boxX + (boxW - dw) / 2,
              y: boxY + (boxH - dh) / 2,
              width: dw,
              height: dh
            });
            finalPagesMeta.push({ page: pg, isStaticV15: false, skipFrame: false });
          }
        } catch {
          // ignore malformed pdf
        }
      } else {
        const im = await embedImageAuto(outDoc, item.dataUrl);
        if (im) {
          const pg = createBanamexPage(outDoc, fonts, sectionLabel, sucursalClean, ejercicioClean, v15HeaderEmbed);
          const boxX = 36;
          const boxY = 54;
          const boxW = 540;
          const boxH = 660;
          const scale = Math.min(boxW / im.width, boxH / im.height);
          const w = im.width * scale;
          const h = im.height * scale;
          pg.drawImage(im, { x: boxX + (boxW - w) / 2, y: boxY + (boxH - h) / 2, width: w, height: h });
          finalPagesMeta.push({ page: pg, isStaticV15: false, skipFrame: false });
        }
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

    // Páginas reconstruidas dinámicamente
    if (pNum === 15) {
      pushDynamicPages(15, await renderAccesibilidadP15(ctx));
      continue;
    }
    if (pNum === 37) {
      pushDynamicPages(37, renderRecursosMaterialesP37(ctx));
      continue;
    }
    if (pNum === 41) {
      pushDynamicPages(41, await renderCartografiaP41(ctx));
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
    if (pNum === 65) {
      pushDynamicPages(65, await renderSenalizacionP65(ctx));
      continue;
    }
    if (pNum === 72) {
      pushDynamicPages(72, renderExtintoresP72(ctx));
      continue;
    }
    if (pNum === 74) {
      pushDynamicPages(74, await renderSalidasEvacuacionP74(ctx));
      continue;
    }
    if (pNum === 76) {
      pushDynamicPages(76, renderBotiquinesP76(ctx));
      continue;
    }

    // Categoría C — P38: Pegado directo de evidencias fotográficas
    if (pNum === 38) {
      v15ToFinalPage.set(38, finalPagesMeta.length + 1);
      if (data.pastedEvidenceP38.length > 0) {
        for (let i = 0; i < data.pastedEvidenceP38.length; i += 2) {
          const pg = createBanamexPage(outDoc, fonts, 'PREVENCIÓN | Evidencia fotográfica', sucursalClean, ejercicioClean, v15HeaderEmbed);
          finalPagesMeta.push({ page: pg, isStaticV15: false, skipFrame: false });
          const im1 = await embedImageAuto(outDoc, data.pastedEvidenceP38[i].dataUrl);
          if (im1) {
            const sc1 = Math.min(540 / im1.width, 315 / im1.height);
            pg.drawImage(im1, { x: 36 + (540 - im1.width * sc1) / 2, y: 390, width: im1.width * sc1, height: im1.height * sc1 });
          }
          if (data.pastedEvidenceP38[i + 1]) {
            const im2 = await embedImageAuto(outDoc, data.pastedEvidenceP38[i + 1].dataUrl);
            if (im2) {
              const sc2 = Math.min(540 / im2.width, 315 / im2.height);
              pg.drawImage(im2, { x: 36 + (540 - im2.width * sc2) / 2, y: 58, width: im2.width * sc2, height: im2.height * sc2 });
            }
          }
        }
      }
      continue;
    }

    // Categoría C — Puntos de inserción documental (con palomita por carpeta)
    const slotCfg = slotByV15Page[pNum];
    if (slotCfg) {
      if (disabledSlots.has(slotCfg.slotId)) continue;
      const hasFiles = (docsBySlot.get(slotCfg.slotId) || []).length > 0;
      if (hasFiles) {
        v15ToFinalPage.set(pNum, finalPagesMeta.length + 1);
        await appendUploadedSlotDocs(slotCfg.slotId);
        continue;
      }
      if (pNum === 96 && data.internalDrillPhotos.length > 0) {
        const pg = outDoc.addPage([612, 792]);
        v15ToFinalPage.set(pNum, finalPagesMeta.length + 1);
        finalPagesMeta.push({ page: pg, isStaticV15: false });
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

    // Categoría A — Página original del V15 (con su logo Banamex y diseño exacto) + inserción de datos en coordenadas exactas
    const page = copiedPages[srcIdx];
    outDoc.addPage(page);
    v15ToFinalPage.set(pNum, finalPagesMeta.length + 1);
    finalPagesMeta.push({ page, isStaticV15: true, skipFrame: pNum === 1 });

    if (pNum === 1) {
      drawMaskedText(page, `DOCUMENTO TÉCNICO / ${ejercicioClean}`, 44, 622.9, 240, 16, fontBold, 11, rgb(1, 1, 1), -3, undefined, BANAMEX_TEAL);
      drawMaskedText(page, sucursalClean, 44, 430.3, 520, 24, fontBold, 19, rgb(1, 1, 1), -4, undefined, BANAMEX_TEAL);
      drawMaskedText(page, `SIRH ${sirhClean}`, 44, 398.3, 300, 22, fontBold, 16, rgb(1, 1, 1), -4, undefined, BANAMEX_TEAL);
      drawMaskedText(page, data.domicilio || '', 57, 269, 490, 14, fontRegular, 10, BANAMEX_DARK_TEXT, -3, 490, BANAMEX_CARD_BG);
      drawMaskedText(page, `${data.municipio}, ${data.estado}`, 57, 256.3, 420, 13, fontRegular, 10, BANAMEX_DARK_TEXT, -3, undefined, BANAMEX_CARD_BG);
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
      drawMaskedText(page, `Áreas adicionales o particularidades: ${data.areasAdicionales || 'Ninguna adicional.'}`, 44, 191.3, 520, 24, fontRegular, 9.5, BANAMEX_DARK_TEXT, -10, 515);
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
    } else if (pNum === 11) {
      drawMaskedText(page, `${data.capacidadMaxima || '0'} personas`, 212, 561.4, 200, 14, fontBold, 9.5);
    } else if (pNum === 12) {
      drawMaskedText(page, data.salidasDescripcion, 222, 589.4, 340, 26, fontRegular, 9, BANAMEX_DARK_TEXT, -14, 335);
      drawMaskedText(page, data.escalerasDescripcion, 222, 544.4, 340, 26, fontRegular, 9, BANAMEX_DARK_TEXT, -14, 335);
      drawMaskedText(page, `${data.numNiveles || '1'} nivel(es)`, 222, 384.2, 240, 15, fontRegular, 9.5);
    } else if (pNum === 13) {
      const satIm = await embedImageAuto(outDoc, data.sateliteMapDataUrl);
      if (satIm) {
        page.drawRectangle({ x: 46, y: 295, width: 520, height: 295, color: rgb(1, 1, 1) });
        drawImageFitted(page, satIm, 50, 300, 512, 285);
      }
      drawMaskedText(page, commercialName, 53, 247, 275, 14, fontBold, 9);
      drawMaskedText(page, domicilioFull, 53, 234, 275, 22, fontRegular, 8.5, BANAMEX_DARK_TEXT, -10, 270);
    } else if (pNum === 14) {
      const facIm = await embedImageAuto(outDoc, data.facadePhotoDataUrl);
      if (facIm) {
        page.drawRectangle({ x: 46, y: 315, width: 520, height: 280, color: rgb(1, 1, 1) });
        drawImageFitted(page, facIm, 50, 320, 512, 270);
      }
      drawMaskedText(page, commercialName, 53, 266.7, 275, 14, fontBold, 9);
      drawMaskedText(page, domicilioFull, 53, 254.1, 275, 20, fontRegular, 8.5, BANAMEX_DARK_TEXT, -10, 270);
      drawMaskedText(page, 'Fachada de la sucursal', 341.2, 266.7, 220, 14, fontRegular, 8.5);
      drawMaskedText(page, commercialName, 44, 227.4, 480, 13, fontBold, 8.5);
      drawMaskedText(page, data.razonSocial, 44, 214.8, 480, 13, fontRegular, 8.5);
      drawMaskedText(page, `Dirección: ${domicilioFull}`, 44, 202.1, 510, 13, fontRegular, 8.5);
    } else if (pNum === 16) {
      const ys = [605.7, 587.1, 568.4, 549.8, 531.1, 512.5];
      for (let i = 0; i < 6; i++) {
        const pl = data.nearbySixPlaces[i];
        const catEs = pl
          ? /—/.test(pl.category || '')
            ? pl.category
            : translatePlaceToSpanishCategory(pl.category ? [pl.category] : [], pl.category, pl.name)
          : '—';
        drawMaskedText(page, pl?.name || '—', 178.8, ys[i], 235, 14, fontRegular, 8.2);
        drawMaskedText(page, catEs, 422, ys[i], 145, 16, fontRegular, 7.2, BANAMEX_DARK_TEXT, -4, 142);
      }
      const exitImg = await embedImageAuto(outDoc, data.exportedLayerImages.salidas_exterior || data.planLevels[0]?.imageDataUrl);
      if (exitImg) {
        page.drawRectangle({ x: 52, y: 376, width: 235, height: 115, color: rgb(1, 1, 1) });
        drawImageFitted(page, exitImg, 54, 378, 230, 110);
      }
      drawMaskedText(
        page,
        `El inmueble cuenta con ${data.numSalidas || '1'} salida(s) hacia el exterior del banco, identificada(s) en el croquis.`,
        312,
        427.3,
        245,
        45,
        fontRegular,
        9,
        BANAMEX_DARK_TEXT,
        -30,
        240
      );
      drawMaskedText(page, `${data.numNiveles || '1'} nivel(es). ${data.escalerasResumen}`, 148.5, 183.5, 415, 15, fontRegular, 9);
    } else if (pNum === 17) {
      const zImg = await embedImageAuto(outDoc, data.exportedLayerImages.zonas_principales || data.planLevels[0]?.imageDataUrl);
      if (zImg) {
        page.drawRectangle({ x: 48, y: 325, width: 516, height: 300, color: rgb(1, 1, 1) });
        drawImageFitted(page, zImg, 52, 328, 508, 294);
      }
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
    } else if (pNum === 24) {
      const byRole = (r: string) =>
        data.personnel.filter((p) => p.brigadeRole === r).map((p) => p.name).filter(Boolean).join(', ') || 'Por asignar';
      const titularName = (data.titularNombre || '').trim() || byRole('titular');
      const suplenteName = (data.suplenteNombre || '').trim() || byRole('suplente');
      const evacMembers = data.brigadeMode === 'multifuncional' ? byRole('multifuncional') : byRole('evacuacion');
      const auxMembers = data.brigadeMode === 'multifuncional' ? byRole('multifuncional') : byRole('primeros_auxilios');
      const fireMembers = data.brigadeMode === 'multifuncional' ? byRole('multifuncional') : byRole('incendios');
      const compMembers = data.brigadeMode === 'multifuncional' ? byRole('multifuncional') : byRole('complementaria');

      drawMaskedText(page, titularName, 314, 578.8, 250, 15, fontBold, 9);
      drawMaskedText(page, suplenteName, 314, 552.2, 250, 15, fontRegular, 9, BANAMEX_DARK_TEXT, -3, undefined, BANAMEX_ROW_ALT);
      drawMaskedText(page, evacMembers, 314, 525.5, 250, 15, fontRegular, 9);
      drawMaskedText(page, auxMembers, 314, 498.9, 250, 15, fontRegular, 9, BANAMEX_DARK_TEXT, -3, undefined, BANAMEX_ROW_ALT);
      drawMaskedText(page, fireMembers, 314, 472.2, 250, 15, fontRegular, 9);
      drawMaskedText(page, compMembers, 314, 445.6, 250, 15, fontRegular, 9, BANAMEX_DARK_TEXT, -3, undefined, BANAMEX_ROW_ALT);

      page.drawRectangle({ x: 44, y: 66, width: 524, height: 326, color: rgb(1, 1, 1) });
      const drawNode = (cx: number, topY: number, w: number, h: number, title: string, body: string, fillCol: ReturnType<typeof rgb>) => {
        const left = cx - w / 2;
        page.drawRectangle({ x: left, y: topY - h, width: w, height: h, color: rgb(1, 1, 1), borderColor: fillCol, borderWidth: 1.4 });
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
      drawNode(306, 382, 220, 42, 'JEFE DE INMUEBLE / TITULAR UIPC', titularName, BANAMEX_TEAL);
      page.drawLine({ start: { x: 306, y: 340 }, end: { x: 306, y: 326 }, thickness: 1.2, color: BANAMEX_TEAL });
      drawNode(306, 326, 220, 40, 'SUPLENTE DEL JEFE DE INMUEBLE', suplenteName, rgb(0.15, 0.25, 0.3));
      page.drawLine({ start: { x: 306, y: 286 }, end: { x: 306, y: 268 }, thickness: 1.2, color: BANAMEX_TEAL });
      if (data.brigadeMode === 'multifuncional') {
        drawNode(306, 268, 340, 76, 'BRIGADA MULTIFUNCIONAL (EVACUACIÓN · AUXILIOS · INCENDIOS)', byRole('multifuncional'), BANAMEX_RED);
      } else {
        page.drawLine({ start: { x: 112, y: 268 }, end: { x: 500, y: 268 }, thickness: 1.2, color: BANAMEX_TEAL });
        for (const b of [
          { cx: 112, title: 'EVACUACIÓN', body: evacMembers, col: rgb(0.09, 0.52, 0.28) },
          { cx: 241, title: 'PRIMEROS AUXILIOS', body: auxMembers, col: rgb(0.08, 0.35, 0.65) },
          { cx: 370, title: 'INCENDIOS', body: fireMembers, col: BANAMEX_RED },
          { cx: 499, title: 'COMPLEMENTARIA', body: compMembers, col: BANAMEX_TEAL }
        ]) {
          page.drawLine({ start: { x: b.cx, y: 268 }, end: { x: b.cx, y: 254 }, thickness: 1.2, color: BANAMEX_TEAL });
          drawNode(b.cx, 254, 120, 86, b.title, b.body, b.col);
        }
      }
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
    } else if (pNum === 66) {
      const im = await embedImageAuto(outDoc, data.exportedLayerImages.senalizacion || data.planLevels[0]?.imageDataUrl);
      if (im) {
        page.drawRectangle({ x: 48, y: 240, width: 516, height: 360, color: rgb(1, 1, 1) });
        drawImageFitted(page, im, 52, 244, 508, 352);
      }
    } else if (pNum === 71) {
      const im = await embedImageAuto(outDoc, data.exportedLayerImages.equipos_emergencia || data.planLevels[0]?.imageDataUrl);
      if (im) {
        page.drawRectangle({ x: 48, y: 240, width: 516, height: 360, color: rgb(1, 1, 1) });
        drawImageFitted(page, im, 52, 244, 508, 352);
      }
    } else if (pNum === 78) {
      const im = await embedImageAuto(outDoc, data.exportedLayerImages.punto_reunion || data.planLevels[0]?.imageDataUrl);
      if (im) {
        page.drawRectangle({ x: 48, y: 280, width: 516, height: 320, color: rgb(1, 1, 1) });
        drawImageFitted(page, im, 52, 284, 508, 312);
      }
    } else if (pNum === 79) {
      const im = await embedImageAuto(outDoc, data.exportedLayerImages.detectores_humo || data.planLevels[0]?.imageDataUrl);
      if (im) {
        page.drawRectangle({ x: 48, y: 280, width: 516, height: 320, color: rgb(1, 1, 1) });
        drawImageFitted(page, im, 52, 284, 508, 312);
      }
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
      [419.9, 397.2, 374.6].forEach((cy, idx) => {
        drawMaskedText(page, contRows[idx].puesto, 50, cy, 150, 14, fontRegular, 8.5);
        drawMaskedText(page, contRows[idx].name, 210, cy, 340, 14, fontBold, 8.5);
      });
    }
  }

  // Estampar encabezados, pies dinámicos y numeración real corrida
  report('Actualizando encabezados, pies y numeración...', 88);
  const totalFinal = finalPagesMeta.length;
  for (let i = 1; i < finalPagesMeta.length; i++) {
    const meta = finalPagesMeta[i];
    if (meta.skipFrame) continue;
    const pg = meta.page;
    const { width: pw } = pg.getSize();

    if (meta.isStaticV15) {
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

    stampBanamexFooterAndPageNum(pg, fonts, sucursalClean, sirhClean, i + 1, totalFinal);
  }

  // Actualizar aviso de paginación real en Índice (Pág. 2)
  if (finalPagesMeta[1]) {
    const idxPg = finalPagesMeta[1].page;
    idxPg.drawRectangle({ x: 42, y: 630, width: 490, height: 16, color: rgb(1, 1, 1) });
    idxPg.drawText(`Índice actualizado automáticamente · Total de páginas del programa: ${totalFinal}`, {
      x: 44,
      y: 634,
      size: 9,
      font: fontRegular,
      color: BANAMEX_MUTED
    });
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
