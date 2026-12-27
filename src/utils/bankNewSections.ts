import { PDFDocument, PDFEmbeddedPage, PDFPage, rgb } from 'pdf-lib';
import type { BankPIPCData } from './pipcBankTypes';
import {
  BANAMEX_DARK_TEXT,
  BANAMEX_MUTED,
  BankFonts,
  cleanPdfText,
  createBanamexPage,
  drawSectionHeading,
  wrapTextLines,
  getThemePrimary,
  getThemeAccent,
  getThemeCardBg,
  getThemeRowAlt,
  getThemeBorder} from './bankPdfPrimitives';
import {
  isAtmOnlyOrInvalidAlternateBranch,
  resolveBankAreasForBranch,
  resolveBranchJobRiskProfiles
} from './bankCatalogs';
import { renderPlanLayerToDataUrl } from './bankPlanRenderer';
import { getMunicipalityContent } from './bankMunicipalityProfiles';

export interface NewSectionCtx {
  outDoc: PDFDocument;
  fonts: BankFonts;
  data: BankPIPCData;
  commercialName: string;
  sucursalClean: string;
  sirhClean: string;
  ejercicioClean: string;
  domicilioFull: string;
  v15HeaderEmbed?: PDFEmbeddedPage;
  mapsApiKey?: string;
  embedImage: (dataUrl?: string) => Promise<import('pdf-lib').PDFImage | null>;
}

const SOFT_GREEN_BG = rgb(225 / 255, 243 / 255, 232 / 255);
const SOFT_GREEN_TXT = rgb(20 / 255, 95 / 255, 48 / 255);
const SOFT_AMBER_BG = rgb(254 / 255, 243 / 255, 199 / 255);
const SOFT_AMBER_TXT = rgb(146 / 255, 64 / 255, 14 / 255);
const SOFT_RED_BG = rgb(249 / 255, 226 / 255, 228 / 255);
const SOFT_RED_TXT = rgb(165 / 255, 24 / 255, 44 / 255);

function drawJustified(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  font: BankFonts['regular'],
  size: number,
  lineHeight: number,
  color = BANAMEX_DARK_TEXT
): number {
  const safe = cleanPdfText(text);
  const lines = wrapTextLines(safe, font, size, maxWidth);
  let cy = y;
  lines.forEach((ln, idx) => {
    const isLast = idx === lines.length - 1;
    const words = ln.trim().split(/\s+/);
    if (!isLast && words.length > 1) {
      const wordsW = words.reduce((acc, w) => acc + font.widthOfTextAtSize(w, size), 0);
      const gap = (maxWidth - wordsW) / (words.length - 1);
      if (gap > 0 && gap < size * 1.45) {
        let wx = x;
        for (const w of words) {
          page.drawText(w, { x: wx, y: cy, size, font, color });
          wx += font.widthOfTextAtSize(w, size) + gap;
        }
        cy -= lineHeight;
        return;
      }
    }
    page.drawText(ln, { x, y: cy, size, font, color });
    cy -= lineHeight;
  });
  return cy;
}

function drawStyledTable(
  outDoc: PDFDocument,
  pages: PDFPage[],
  state: { page: PDFPage; y: number },
  fonts: BankFonts,
  headerLabel: string,
  sucursalClean: string,
  ejercicioClean: string,
  v15HeaderEmbed: PDFEmbeddedPage | undefined,
  headers: string[],
  rows: string[][],
  colWidths: number[],
  opts: {
    fontSize?: number;
    boldCols?: number[];
    centerCols?: number[];
    levelCol?: number;
    headerH?: number;
    lineH?: number;
    padY?: number;
    minBottomY?: number;
  } = {}
) {
  const x0 = 44;
  const totalW = colWidths.reduce((a, b) => a + b, 0);
  const fSize = opts.fontSize ?? 9;
  const lineH = opts.lineH ?? fSize * 1.28;
  const padY = opts.padY ?? 5;
  const headerH = opts.headerH ?? 23;
  const minBottomY = opts.minBottomY ?? 62;

  const drawHeader = () => {
    const hLineH = fSize * 1.2;
    const wrappedHeaders = headers.map((h, i) =>
      wrapTextLines(cleanPdfText(h), fonts.bold, fSize, colWidths[i] - 10)
    );
    const maxHLines = Math.max(...wrappedHeaders.map((l) => l.length), 1);
    const effHeaderH = Math.max(headerH, maxHLines * hLineH + 8);
    state.page.drawRectangle({
      x: x0,
      y: state.y - effHeaderH,
      width: totalW,
      height: effHeaderH,
      color: getThemePrimary()
    });
    let cx = x0;
    wrappedHeaders.forEach((lines, i) => {
      const isCenter = opts.centerCols?.includes(i);
      const blockH = lines.length * hLineH;
      let hy = state.y - (effHeaderH - blockH) / 2 - fSize * 0.85;
      for (const ln of lines) {
        const tw = fonts.bold.widthOfTextAtSize(ln, fSize);
        const tx = isCenter ? cx + (colWidths[i] - tw) / 2 : cx + 5;
        state.page.drawText(ln, {
          x: tx,
          y: hy,
          size: fSize,
          font: fonts.bold,
          color: rgb(1, 1, 1)
        });
        hy -= hLineH;
      }
      cx += colWidths[i];
    });
    state.y -= effHeaderH;
  };

  if (state.y < minBottomY + headerH + 24) {
    const np = createBanamexPage(outDoc, fonts, headerLabel, sucursalClean, ejercicioClean, v15HeaderEmbed);
    pages.push(np);
    state.page = np;
    state.y = 706;
  }
  drawHeader();

  rows.forEach((row, rIdx) => {
    const wrappedCells = row.map((cell, cIdx) => {
      const font = opts.boldCols?.includes(cIdx) ? fonts.bold : fonts.regular;
      const paragraphs = cleanPdfText(cell || '').split('\n');
      const lines: string[] = [];
      for (const p of paragraphs) {
        if (!p.trim()) continue;
        lines.push(...wrapTextLines(p, font, fSize, colWidths[cIdx] - 10));
      }
      return lines.length > 0 ? lines : [''];
    });
    const maxLines = Math.max(...wrappedCells.map((l) => l.length), 1);
    const rowH = maxLines * lineH + padY * 2;

    if (state.y - rowH < minBottomY) {
      const np = createBanamexPage(outDoc, fonts, headerLabel, sucursalClean, ejercicioClean, v15HeaderEmbed);
      pages.push(np);
      state.page = np;
      state.y = 706;
      drawHeader();
    }

    let cx = x0;
    const baseBg = rIdx % 2 === 1 ? getThemeRowAlt() : rgb(1, 1, 1);
    row.forEach((_, cIdx) => {
      let cellBg = baseBg;
      let txtColor = BANAMEX_DARK_TEXT;
      if (opts.levelCol === cIdx) {
        const val = (row[cIdx] || '').toLowerCase();
        if (val.includes('alto')) {
          cellBg = SOFT_RED_BG;
          txtColor = SOFT_RED_TXT;
        } else if (val.includes('medio') || val.includes('moder')) {
          cellBg = SOFT_AMBER_BG;
          txtColor = SOFT_AMBER_TXT;
        } else if (val.includes('bajo')) {
          cellBg = SOFT_GREEN_BG;
          txtColor = SOFT_GREEN_TXT;
        }
      }
      state.page.drawRectangle({
        x: cx,
        y: state.y - rowH,
        width: colWidths[cIdx],
        height: rowH,
        color: cellBg,
        borderColor: getThemeBorder(),
        borderWidth: 0.45
      });
      const font = opts.boldCols?.includes(cIdx) || opts.levelCol === cIdx ? fonts.bold : fonts.regular;
      const isCenter = opts.centerCols?.includes(cIdx) || opts.levelCol === cIdx;
      const lines = wrappedCells[cIdx];
      let ly = state.y - padY - fSize * 0.85;
      for (const ln of lines) {
        const lw = font.widthOfTextAtSize(ln, fSize);
        const lx = isCenter ? cx + (colWidths[cIdx] - lw) / 2 : cx + 5;
        state.page.drawText(ln, { x: lx, y: ly, size: fSize, font, color: txtColor });
        ly -= lineH;
      }
      cx += colWidths[cIdx];
    });
    state.y -= rowH;
  });

  state.y -= 8;
}

/* =========================================================================
 * FASE 4 — TABLA DETALLADA DE ÁREAS DEL ESTABLECIMIENTO
 * ========================================================================= */
export function appendDetailedAreasTable(
  outDoc: PDFDocument,
  pages: PDFPage[],
  state: { page: PDFPage; y: number },
  fonts: BankFonts,
  data: BankPIPCData,
  sucursalClean: string,
  ejercicioClean: string,
  v15HeaderEmbed?: PDFEmbeddedPage
) {
  const areas = resolveBankAreasForBranch(data);
  if (state.y < 190) {
    const np = createBanamexPage(
      outDoc,
      fonts,
      'PREVENCIÓN | Áreas del establecimiento',
      sucursalClean,
      ejercicioClean,
      v15HeaderEmbed
    );
    pages.push(np);
    state.page = np;
    state.y = 706;
  }
  state.y = drawSectionHeading(
    state.page,
    fonts,
    'ÁREAS DEL ESTABLECIMIENTO',
    state.y,
    'Identificación funcional de las áreas operativas, administrativas y de atención al público presentes en la sucursal.'
  );
  const rows = areas.map((a) => [a.number, a.name, a.description]);
  drawStyledTable(
    outDoc,
    pages,
    state,
    fonts,
    'PREVENCIÓN | Áreas del establecimiento',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed,
    ['ID', 'ÁREA DEL ESTABLECIMIENTO', 'DESCRIPCIÓN Y FUNCIÓN'],
    rows,
    [48, 148, 328],
    { fontSize: 9.2, lineH: 12.6, padY: 5.5, boldCols: [0, 1], centerCols: [0] }
  );
}

/* =========================================================================
 * FASE 7 — INVENTARIO CONDICIONAL DE LÁMPARAS DE EMERGENCIA
 * ========================================================================= */
export async function renderEmergencyLampsSection(ctx: NewSectionCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  if (!data.hasEmergencyLamps) return [];

  const lamps = data.emergencyLamps || [];
  const pages: PDFPage[] = [];
  const p1 = createBanamexPage(
    outDoc,
    fonts,
    'PREVENCIÓN | Lámparas de emergencia',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  pages.push(p1);
  const state = { page: p1, y: 706 };

  state.y = drawSectionHeading(
    state.page,
    fonts,
    'INVENTARIO Y UBICACIÓN DE LÁMPARAS DE EMERGENCIA',
    state.y,
    'Registro técnico, localización y evidencia fotográfica del sistema de iluminación de emergencia.'
  );

  state.y = drawJustified(
    state.page,
    'Las lámparas de emergencia constituyen un elemento de apoyo para mantener condiciones de visibilidad durante una interrupción del suministro eléctrico, facilitando la identificación de las rutas de evacuación, salidas y áreas de circulación del establecimiento.',
    44,
    state.y,
    524,
    fonts.regular,
    10.2,
    14
  );
  state.y -= 4;
  state.y = drawJustified(
    state.page,
    'La conservación y revisión periódica de estos equipos permite favorecer el desplazamiento de los ocupantes durante situaciones de emergencia que comprometan la iluminación convencional del inmueble.',
    44,
    state.y,
    524,
    fonts.regular,
    9.2,
    12.8
  );
  state.y -= 8;

  // Resumen total
  state.page.drawRectangle({
    x: 44,
    y: state.y - 22,
    width: 524,
    height: 22,
    color: getThemeCardBg(),
    borderColor: getThemeBorder(),
    borderWidth: 0.6
  });
  state.page.drawText(`Total de lámparas de emergencia registradas: ${lamps.length}`, {
    x: 54,
    y: state.y - 14.5,
    size: 9,
    font: fonts.bold,
    color: getThemePrimary()
  });
  state.y -= 30;

  const rows =
    lamps.length > 0
      ? lamps.map((l, i) => [
          l.code || `LE-${String(i + 1).padStart(2, '0')}`,
          l.area || 'Por definir',
          l.lampType || 'Lámpara autónoma de emergencia',
          l.physicalState || 'Bueno',
          l.functioning || 'Operativa'
        ])
      : [['—', 'Sin lámparas registradas', '—', '—', '—']];

  drawStyledTable(
    outDoc,
    pages,
    state,
    fonts,
    'PREVENCIÓN | Lámparas de emergencia',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed,
    ['ID', 'UBICACIÓN', 'TIPO', 'ESTADO FÍSICO', 'FUNCIONAMIENTO'],
    rows,
    [42, 134, 152, 86, 110],
    { fontSize: 9.2, lineH: 12.4, padY: 5.2, boldCols: [0], centerCols: [0, 3, 4] }
  );

  // Croquis de ubicación (capa dedicada exclusivamente a lámparas de emergencia)
  const croqUrl =
    (await renderPlanLayerToDataUrl(data, 'lamparas_emergencia', 0)) ||
    data.exportedLayerImages.lamparas_emergencia ||
    data.planLevels[0]?.imageDataUrl;
  const croqImg = await embedImage(croqUrl || undefined);
  if (croqImg) {
    const boxH = 260;
    if (state.y - boxH - 46 < 62) {
      const np = createBanamexPage(
        outDoc,
        fonts,
        'PREVENCIÓN | Lámparas de emergencia',
        sucursalClean,
        ejercicioClean,
        v15HeaderEmbed
      );
      pages.push(np);
      state.page = np;
      state.y = 706;
    }
    state.page.drawText('CROQUIS DE UBICACIÓN DE LÁMPARAS DE EMERGENCIA', {
      x: 44,
      y: state.y - 4,
      size: 9.2,
      font: fonts.bold,
      color: getThemePrimary()
    });
    state.y -= 12;
    state.page.drawRectangle({
      x: 44,
      y: state.y - boxH,
      width: 524,
      height: boxH,
      color: rgb(1, 1, 1),
      borderColor: getThemePrimary(),
      borderWidth: 0.8
    });
    const sc = Math.min(516 / croqImg.width, (boxH - 8) / croqImg.height);
    const dw = croqImg.width * sc;
    const dh = croqImg.height * sc;
    state.page.drawImage(croqImg, {
      x: 44 + (524 - dw) / 2,
      y: state.y - boxH + (boxH - dh) / 2,
      width: dw,
      height: dh
    });
    state.y -= boxH + 6;
    // Tabla institucional de SIMBOLOGÍA (idéntica a drawLayerSymbologyBox de Equipos de emergencia / Señalética)
    const symHeaderH = 24;
    const symRowH = 54;
    const symIconSize = 42;
    const symLabelSize = 10.5;
    const symMeaningSize = 9.0;
    const symBoxH = symHeaderH + symRowH;
    if (state.y - symBoxH < 52) {
      const np = createBanamexPage(
        outDoc,
        fonts,
        'PREVENCIÓN | Lámparas de emergencia',
        sucursalClean,
        ejercicioClean,
        v15HeaderEmbed
      );
      pages.push(np);
      state.page = np;
      state.y = 706;
    }
    const symTopY = state.y;
    state.page.drawRectangle({
      x: 44,
      y: symTopY - symHeaderH,
      width: 524,
      height: symHeaderH,
      color: getThemePrimary()
    });
    state.page.drawText('SIMBOLOGÍA', {
      x: 54,
      y: symTopY - 16,
      size: 10.5,
      font: fonts.bold,
      color: rgb(1, 1, 1)
    });
    const cellTop = symTopY - symHeaderH;
    const cellBot = cellTop - symRowH;
    state.page.drawRectangle({
      x: 44,
      y: cellBot,
      width: 524,
      height: symRowH,
      color: rgb(1, 1, 1),
      borderColor: getThemeBorder(),
      borderWidth: 0.6
    });
    const legendSignImg = await embedImage('/senales/lampara_emergencia.png');
    if (legendSignImg) {
      const sc = Math.min(symIconSize / legendSignImg.width, symIconSize / legendSignImg.height);
      const dw = legendSignImg.width * sc;
      const dh = legendSignImg.height * sc;
      state.page.drawImage(legendSignImg, {
        x: 44 + 8 + (symIconSize - dw) / 2,
        y: cellBot + (symRowH - dh) / 2,
        width: dw,
        height: dh
      });
    }
    const symTextX = 44 + symIconSize + 16;
    const symTextMaxW = 524 - symIconSize - 24;
    const symMeaning =
      'Dispositivo de iluminación autónoma que facilita la identificación de las rutas de evacuación y salidas de emergencia ante una interrupción del suministro eléctrico.';
    const mLines = wrapTextLines(symMeaning, fonts.regular, symMeaningSize, symTextMaxW).slice(0, 2);
    const totalTxtH = symLabelSize + 4 + mLines.length * (symMeaningSize + 2);
    const txtTop = cellTop - (symRowH - totalTxtH) / 2 - symLabelSize + 1.5;
    state.page.drawText('Lámpara de emergencia', {
      x: symTextX,
      y: txtTop,
      size: symLabelSize,
      font: fonts.bold,
      color: getThemePrimary()
    });
    mLines.forEach((ml, li) => {
      state.page.drawText(ml, {
        x: symTextX,
        y: txtTop - (symMeaningSize + 4) - li * (symMeaningSize + 2),
        size: symMeaningSize,
        font: fonts.regular,
        color: BANAMEX_DARK_TEXT
      });
    });
    state.y = symTopY - symBoxH - 12;
  }

  // Evidencia fotográfica (2 por fila)
  const lampsWithPhotos = lamps.filter((l) => Boolean(l.photoDataUrl));
  if (lampsWithPhotos.length > 0) {
    const phPage = createBanamexPage(
      outDoc,
      fonts,
      'PREVENCIÓN | Lámparas de emergencia',
      sucursalClean,
      ejercicioClean,
      v15HeaderEmbed
    );
    pages.push(phPage);
    state.page = phPage;
    state.y = drawSectionHeading(
      phPage,
      fonts,
      'EVIDENCIA FOTOGRÁFICA DE LÁMPARAS DE EMERGENCIA',
      706,
      'Identificación visual individual y ubicación de cada equipo registrado.'
    );

    const cardW = 252;
    const cardH = 225;
    const gap = 20;
    for (let i = 0; i < lampsWithPhotos.length; i += 2) {
      if (state.y - cardH < 64) {
        const np = createBanamexPage(
          outDoc,
          fonts,
          'PREVENCIÓN | Lámparas de emergencia',
          sucursalClean,
          ejercicioClean,
          v15HeaderEmbed
        );
        pages.push(np);
        state.page = np;
        state.y = 706;
      }
      const pair = lampsWithPhotos.slice(i, i + 2);
      for (let j = 0; j < pair.length; j++) {
        const l = pair[j];
        const x = pair.length === 1 ? 44 + (524 - cardW) / 2 : 44 + j * (cardW + gap);
        const yTop = state.y;
        state.page.drawRectangle({
          x,
          y: yTop - cardH,
          width: cardW,
          height: cardH,
          color: rgb(1, 1, 1),
          borderColor: getThemeBorder(),
          borderWidth: 0.7
        });
        const fullHeader = cleanPdfText(
          `${l.code || `LE-${String(i + j + 1).padStart(2, '0')}`} — ${l.lampType || 'Lámpara de emergencia'}`
        );
        const maxHdrW = cardW - 14;
        let hdrSize = 7.8;
        let hdrLines = wrapTextLines(fullHeader, fonts.bold, hdrSize, maxHdrW);
        if (hdrLines.length > 1 && fonts.bold.widthOfTextAtSize(fullHeader, 6.8) <= maxHdrW) {
          hdrSize = 6.8;
          hdrLines = [fullHeader];
        } else if (hdrLines.length > 2) {
          hdrSize = 6.6;
          hdrLines = wrapTextLines(fullHeader, fonts.bold, hdrSize, maxHdrW).slice(0, 2);
        }
        const hdrLineH = hdrSize * 1.25;
        const hdrH = Math.max(20, hdrLines.length * hdrLineH + 8);
        state.page.drawRectangle({ x, y: yTop - hdrH, width: cardW, height: hdrH, color: getThemePrimary() });
        let hy = yTop - (hdrH - hdrLines.length * hdrLineH) / 2 - hdrSize * 0.85;
        for (const hln of hdrLines) {
          state.page.drawText(hln, {
            x: x + 7,
            y: hy,
            size: hdrSize,
            font: fonts.bold,
            color: rgb(1, 1, 1)
          });
          hy -= hdrLineH;
        }
        const im = await embedImage(l.photoDataUrl);
        const locTxt = cleanPdfText(`Ubicación: ${l.area || 'Por definir'}`);
        let locSize = 7.6;
        let locLines = wrapTextLines(locTxt, fonts.bold, locSize, maxHdrW);
        if (locLines.length > 1 && fonts.bold.widthOfTextAtSize(locTxt, 6.6) <= maxHdrW) {
          locSize = 6.6;
          locLines = [locTxt];
        } else if (locLines.length > 2) {
          locSize = 6.4;
          locLines = wrapTextLines(locTxt, fonts.bold, locSize, maxHdrW).slice(0, 2);
        }
        const footerH = 18 + locLines.length * (locSize * 1.25);
        if (im) {
          const boxH = Math.max(100, cardH - hdrH - footerH - 8);
          const sc = Math.min((cardW - 14) / im.width, boxH / im.height);
          const dw = im.width * sc;
          const dh = im.height * sc;
          state.page.drawImage(im, {
            x: x + (cardW - dw) / 2,
            y: yTop - hdrH - 4 - boxH + (boxH - dh) / 2,
            width: dw,
            height: dh
          });
        }
        let ly = yTop - cardH + 14 + (locLines.length - 1) * (locSize * 1.25) + 8;
        for (const lln of locLines) {
          state.page.drawText(lln, {
            x: x + 7,
            y: ly,
            size: locSize,
            font: fonts.bold,
            color: BANAMEX_DARK_TEXT
          });
          ly -= locSize * 1.25;
        }
        state.page.drawText(
          `Estado: ${cleanPdfText(l.physicalState || 'Bueno')} · ${cleanPdfText(l.functioning || 'Operativa')}`,
          {
            x: x + 7,
            y: yTop - cardH + 9,
            size: 7.3,
            font: fonts.regular,
            color: BANAMEX_MUTED
          }
        );
      }
      state.y -= cardH + 18;
    }
  }

  return pages;
}

/* =========================================================================
 * FASE 8 — PROCEDIMIENTO DE EVACUACIÓN INCLUSIVA (5 PÁGINAS)
 * ========================================================================= */
function drawBulletList(
  page: PDFPage,
  fonts: BankFonts,
  items: string[],
  x: number,
  y: number,
  maxWidth: number,
  size = 8.7,
  lineH = 12.1
): number {
  let cy = y;
  for (const item of items) {
    page.drawCircle({ x: x + 3, y: cy + 3, size: 1.7, color: getThemeAccent() });
    cy = drawJustified(page, item, x + 10, cy, maxWidth - 10, fonts.regular, size, lineH);
    cy -= 2.2;
  }
  return cy;
}

function drawInstitutionalBannerBox(
  page: PDFPage,
  fonts: BankFonts,
  title: string,
  subtitle: string,
  x: number,
  yTop: number,
  w: number,
  h: number,
  accentColor: ReturnType<typeof rgb>
) {
  page.drawRectangle({
    x,
    y: yTop - h,
    width: w,
    height: h,
    color: getThemeCardBg(),
    borderColor: getThemeBorder(),
    borderWidth: 0.7
  });
  page.drawRectangle({ x, y: yTop - h, width: 5, height: h, color: accentColor });
  page.drawText(cleanPdfText(title), {
    x: x + 14,
    y: yTop - 16,
    size: 9.2,
    font: fonts.bold,
    color: getThemePrimary()
  });
  drawJustified(page, subtitle, x + 14, yTop - 30, w - 24, fonts.regular, 8.3, 11.4, BANAMEX_DARK_TEXT);
}

function drawInclusivePictogramStrip(
  page: PDFPage,
  fonts: BankFonts,
  x: number,
  yTop: number,
  w: number,
  labels: string[]
) {
  const gap = 10;
  const boxW = (w - gap * (labels.length - 1)) / labels.length;
  const boxH = 56;
  labels.forEach((lbl, idx) => {
    const bx = x + idx * (boxW + gap);
    page.drawRectangle({
      x: bx,
      y: yTop - boxH,
      width: boxW,
      height: boxH,
      color: rgb(1, 1, 1),
      borderColor: getThemePrimary(),
      borderWidth: 0.8
    });
    page.drawRectangle({ x: bx, y: yTop - 15, width: boxW, height: 15, color: getThemePrimary() });
    const stepTxt = `PASO ${String(idx + 1).padStart(2, '0')}`;
    const sw = fonts.bold.widthOfTextAtSize(stepTxt, 7.2);
    page.drawText(stepTxt, { x: bx + (boxW - sw) / 2, y: yTop - 10.5, size: 7.2, font: fonts.bold, color: rgb(1, 1, 1) });
    const lines = wrapTextLines(cleanPdfText(lbl), fonts.regular, 7.5, boxW - 10);
    let ly = yTop - 27;
    for (const ln of lines.slice(0, 3)) {
      const lw = fonts.regular.widthOfTextAtSize(ln, 7.5);
      page.drawText(ln, { x: bx + (boxW - lw) / 2, y: ly, size: 7.5, font: fonts.regular, color: BANAMEX_DARK_TEXT });
      ly -= 9.5;
    }
  });
  return yTop - boxH - 12;
}

async function loadStaticInclusivePhoto(
  outDoc: PDFDocument,
  fileName: string
): Promise<import('pdf-lib').PDFImage | null> {
  try {
    const res = await fetch(`/evacuacion_inclusiva/${fileName}`);
    if (!res.ok) return null;
    const bytes = await res.arrayBuffer();
    return await outDoc.embedJpg(new Uint8Array(bytes));
  } catch {
    return null;
  }
}

function drawFramedPhoto(
  page: PDFPage,
  img: import('pdf-lib').PDFImage | null,
  x: number,
  yTop: number,
  w: number,
  h: number,
  caption: string,
  fonts: BankFonts
) {
  page.drawRectangle({
    x,
    y: yTop - h,
    width: w,
    height: h,
    color: rgb(1, 1, 1),
    borderColor: getThemeBorder(),
    borderWidth: 0.7
  });
  const capH = 15;
  const imgH = h - capH - 4;
  if (img) {
    const sc = Math.min((w - 6) / img.width, imgH / img.height);
    const dw = img.width * sc;
    const dh = img.height * sc;
    page.drawImage(img, {
      x: x + (w - dw) / 2,
      y: yTop - 2 - imgH + (imgH - dh) / 2,
      width: dw,
      height: dh
    });
  }
  page.drawRectangle({ x, y: yTop - h, width: w, height: capH, color: getThemeRowAlt() });
  const cw = fonts.bold.widthOfTextAtSize(cleanPdfText(caption), 6.8);
  page.drawText(cleanPdfText(caption), {
    x: x + Math.max(4, (w - cw) / 2),
    y: yTop - h + 5,
    size: 6.8,
    font: fonts.bold,
    color: getThemePrimary()
  });
}

export async function renderInclusiveEvacuationPages(ctx: NewSectionCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const headerTag = 'AUXILIO | Evacuación inclusiva';
  const pages: PDFPage[] = [];

  const [img01, img02, img03, img04, img05, img06, img07, img08] = await Promise.all([
    loadStaticInclusivePhoto(outDoc, 'evacuacion_inclusiva_general.jpg'),
    loadStaticInclusivePhoto(outDoc, 'evacuacion_silla_ruedas.jpg'),
    loadStaticInclusivePhoto(outDoc, 'evacuacion_movilidad_reducida.jpg'),
    loadStaticInclusivePhoto(outDoc, 'evacuacion_discapacidad_visual.jpg'),
    loadStaticInclusivePhoto(outDoc, 'evacuacion_discapacidad_auditiva.jpg'),
    loadStaticInclusivePhoto(outDoc, 'evacuacion_apoyo_cognitivo.jpg'),
    loadStaticInclusivePhoto(outDoc, 'evacuacion_adultos_mayores.jpg'),
    loadStaticInclusivePhoto(outDoc, 'evacuacion_grupos_prioritarios.jpg')
  ]);

  // Página 1: Lineamientos generales
  const p1 = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
  pages.push(p1);
  let y = drawSectionHeading(
    p1,
    fonts,
    'PROCEDIMIENTO DE EVACUACIÓN Y ASISTENCIA A PERSONAS CON DISCAPACIDAD Y EN SITUACIÓN DE VULNERABILIDAD',
    706,
    'Lineamientos generales de evacuación inclusiva · Referencia normativa: NOM-008-SEGOB-2015.'
  );
  drawInstitutionalBannerBox(
    p1,
    fonts,
    'PRINCIPIO RECTOR DE ATENCIÓN',
    'Durante una emergencia, la Unidad Interna de Protección Civil y las brigadas correspondientes deberán considerar las necesidades particulares de las personas que, por sus condiciones físicas, sensoriales, cognitivas, emocionales o de movilidad, requieran asistencia adicional para realizar su evacuación de manera segura.',
    44,
    y,
    524,
    62,
    getThemeAccent()
  );
  y -= 72;

  if (img01) {
    drawFramedPhoto(p1, img01, 114, y, 384, 152, 'Ilustración: orientación tranquila y ordenada durante la evacuación', fonts);
    y -= 164;
  }

  y = drawInclusivePictogramStrip(p1, fonts, 44, y, 524, [
    'Identificarse como brigadista con calma',
    'Preguntar si requiere asistencia y cómo ayudar',
    'Coordinar ruta accesible sin obstáculos',
    'Verificar llegada al punto de reunión'
  ]);

  const sections1: Array<{ t: string; b: string }> = [
    { t: '1. Objetivo', b: 'Establecer acciones ordenadas, respetuosas y seguras para asistir durante una evacuación al personal, clientes y visitantes con discapacidad o en situación de vulnerabilidad dentro de la sucursal bancaria.' },
    { t: '2. Alcance', b: 'Aplica a todos los integrantes de la Unidad Interna de Protección Civil, brigadistas multifuncionales, personal operativo, seguridad y cualquier persona que se encuentre en el establecimiento durante una contingencia.' },
    { t: '3. Responsables', b: 'El Titular UIPC coordina la activación del procedimiento; los brigadistas designados proporcionan orientación, acompañamiento y apoyo directo conforme a sus capacidades y entrenamiento.' },
    { t: '4. Identificación de personas que requieren asistencia', b: 'Desde la atención ordinaria y al activarse la alerta, identificar de forma respetuosa y sin discriminación a usuarios que utilicen ayudas técnicas, animales de asistencia o presenten movilidad reducida.' },
    { t: '5. Comunicación accesible', b: 'Emplear mensajes breves, claros y tranquilos, verificando visual o verbalmente la comprensión de las indicaciones de seguridad.' }
  ];
  for (const s of sections1) {
    p1.drawText(cleanPdfText(s.t), { x: 44, y, size: 8.6, font: fonts.bold, color: getThemePrimary() });
    y -= 11;
    y = drawJustified(p1, s.b, 44, y, 524, fonts.regular, 8, 10.6);
    y -= 4;
  }

  p1.drawText('6. Acciones clave y acompañamiento al punto de reunión', { x: 44, y, size: 8.6, font: fonts.bold, color: getThemePrimary() });
  y -= 11;
  drawBulletList(p1, fonts, [
    'Presentarse e identificarse claramente como brigadista de la sucursal.',
    'Preguntar siempre si la persona requiere asistencia y consultar cómo desea ser auxiliada.',
    'Explicar brevemente la situación y respetar en todo momento su autonomía y dignidad.',
    'Evitar separaciones innecesarias de acompañantes, dispositivos de apoyo o animales de asistencia.',
    'Coordinar el desplazamiento por rutas accesibles, libres de obstáculos, verificando la llegada y contabilización en el punto de reunión.'
  ], 44, y, 524, 7.9, 10.4);

  // Página 2: Discapacidad motriz y movilidad reducida
  const p2 = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
  pages.push(p2);
  y = drawSectionHeading(
    p2,
    fonts,
    'DISCAPACIDAD MOTRIZ Y MOVILIDAD REDUCIDA',
    706,
    'Asistencia para personas usuarias de silla de ruedas, bastón, muletas, andaderas o con lesiones temporales.'
  );
  y = drawInclusivePictogramStrip(p2, fonts, 44, y, 524, [
    'Revisar rampas y rutas libres de obstáculos',
    'Solicitar consentimiento antes de apoyar',
    'Mantener espacio de circulación seguro',
    'Ubicar en zona segura y confirmar conteo'
  ]);
  drawInstitutionalBannerBox(
    p2,
    fonts,
    'CRITERIO FUNDAMENTAL DE SEGURIDAD',
    'No deben realizarse maniobras de carga improvisadas ni movilizaciones por personal sin capacitación especializada. Ante obstáculos que impidan el desplazamiento seguro, se deberá resguardar a la persona en zona segura y solicitar apoyo de los servicios de emergencia.',
    44,
    y,
    524,
    54,
    getThemeAccent()
  );
  y -= 64;

  if (img02 || img03) {
    drawFramedPhoto(p2, img02, 44, y, 254, 134, 'Asistencia a persona usuaria de silla de ruedas', fonts);
    drawFramedPhoto(p2, img03, 314, y, 254, 134, 'Acompañamiento a movilidad reducida', fonts);
    y -= 148;
  }

  const motrizBlocks = [
    {
      title: 'ANTES DE LA EMERGENCIA',
      items: [
        'Identificar y mantener señalizadas las rutas accesibles, rampas y accesos principales de la sucursal.',
        'Verificar permanentemente que los pasillos de sala de espera, ejecutivos y salidas estén libres de obstáculos.',
        'Organizar al personal de apoyo de la brigada para brindar acompañamiento oportuno cuando se detecte un usuario con movilidad reducida.'
      ]
    },
    {
      title: 'DURANTE LA EVACUACIÓN',
      items: [
        'Solicitar consentimiento verbal antes de tocar la silla de ruedas, bastón, muletas o andadera de la persona.',
        'Consultar la forma adecuada de apoyar el desplazamiento conforme a las indicaciones de la propia persona.',
        'Mantener libres los espacios de circulación, evitando empujones o aglomeraciones alrededor de los accesos.',
        'En caso de personas con lesiones temporales o dificultad para desplazarse, adaptar el ritmo de marcha y facilitar apoyo firme sin forzar posturas.',
        'Gestionar apoyo especializado de bomberos o paramédicos cuando exista algún obstáculo estructural que comprometa la salida.'
      ]
    },
    {
      title: 'DESPUÉS DE LA EVACUACIÓN',
      items: [
        'Facilitar la ubicación de la persona en un área segura, nivelada y protegida del tránsito vehicular dentro del punto de reunión.',
        'Verificar si requiere atención médica, hidratación o seguimiento por parte de la brigada de primeros auxilios.',
        'Confirmar su registro y contabilización en el listado de ocupantes evacuados.'
      ]
    }
  ];
  for (const blk of motrizBlocks) {
    p2.drawRectangle({ x: 44, y: y - 16, width: 524, height: 16, color: getThemePrimary() });
    p2.drawText(blk.title, { x: 54, y: y - 11.2, size: 8.2, font: fonts.bold, color: rgb(1, 1, 1) });
    y -= 24;
    y = drawBulletList(p2, fonts, blk.items, 44, y, 524, 8.1, 10.9);
    y -= 6;
  }

  // Página 3: Discapacidad visual y auditiva (dividida en 2 apartados)
  const p3 = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
  pages.push(p3);
  y = drawSectionHeading(
    p3,
    fonts,
    'DISCAPACIDAD VISUAL Y AUDITIVA',
    706,
    'Protocolos de comunicación accesible y acompañamiento durante la evacuación.'
  );
  const colW3 = 254;
  const drawColumnCard = (
    x: number,
    yTop: number,
    title: string,
    accent: ReturnType<typeof rgb>,
    photo: import('pdf-lib').PDFImage | null,
    photoCap: string,
    bullets: string[],
    note: string
  ) => {
    const cardH = 560;
    p3.drawRectangle({ x, y: yTop - cardH, width: colW3, height: cardH, color: rgb(1, 1, 1), borderColor: accent, borderWidth: 1.2 });
    p3.drawRectangle({ x, y: yTop - 26, width: colW3, height: 26, color: accent });
    const tw = fonts.bold.widthOfTextAtSize(title, 9.2);
    p3.drawText(title, { x: x + (colW3 - tw) / 2, y: yTop - 16.5, size: 9.2, font: fonts.bold, color: rgb(1, 1, 1) });
    let cy = yTop - 36;
    if (photo) {
      drawFramedPhoto(p3, photo, x + 10, cy, colW3 - 20, 148, photoCap, fonts);
      cy -= 162;
    }
    cy = drawBulletList(p3, fonts, bullets, x + 12, cy, colW3 - 24, 8.2, 11.4);
    p3.drawRectangle({ x: x + 10, y: yTop - cardH + 14, width: colW3 - 20, height: 64, color: getThemeCardBg(), borderColor: getThemeBorder(), borderWidth: 0.6 });
    drawJustified(p3, note, x + 18, yTop - cardH + 62, colW3 - 36, fonts.regular, 7.6, 10.4, BANAMEX_DARK_TEXT);
  };

  drawColumnCard(
    44,
    y,
    'DISCAPACIDAD VISUAL',
    getThemePrimary(),
    img04,
    'Técnica de guía ofreciendo el brazo',
    [
      'Identificarse verbalmente al acercarse y explicar el motivo del contacto.',
      'Informar de forma clara la naturaleza general de la emergencia.',
      'Preguntar si requiere orientación para desplazarse hacia la salida.',
      'Ofrecer el brazo o el hombro como guía; nunca jalar ni empujar a la persona.',
      'Describir verbalmente obstáculos, puertas, giros y cambios de dirección.',
      'Comunicar con anticipación la existencia de desniveles, rampas o escalones.',
      'Respetar el trabajo de los animales de asistencia; no distraerlos ni soltar su arnés.',
      'Orientar a la persona sobre su ubicación al llegar al punto de reunión y permanecer a su lado hasta que se encuentre segura.'
    ],
    'Recordatorio institucional: indique los giros con referencias precisas (derecha, izquierda, frente) y confirme verbalmente cuando haya llegado a la zona segura.'
  );
  drawColumnCard(
    314,
    y,
    'DISCAPACIDAD AUDITIVA',
    getThemeAccent(),
    img05,
    'Contacto visual y apoyo escrito',
    [
      'Establecer contacto visual antes de iniciar la comunicación; si es necesario, tocar suavemente el hombro.',
      'Utilizar señales visuales claras y gestuales para llamar su atención.',
      'Mantener siempre visible el rostro y evitar cubrir la boca para facilitar la lectura de labios.',
      'Emplear instrucciones escritas breves y concretas cuando resulte posible.',
      'Indicar claramente con la mano o señalética la dirección de desplazamiento.',
      'Confirmar mediante un gesto o asentimiento que comprendió las instrucciones.',
      'Acompañar a la persona durante todo el recorrido hasta el punto de reunión para garantizar su seguridad.'
    ],
    'Recordatorio institucional: en ambientes con ruido o baja iluminación, apoye las indicaciones con tarjetas visuales, gestos amplios y acompañamiento presencial continuo.'
  );

  // Página 4: Discapacidad intelectual, psicosocial y necesidades de apoyo cognitivo
  const p4 = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
  pages.push(p4);
  y = drawSectionHeading(
    p4,
    fonts,
    'DISCAPACIDAD INTELECTUAL, PSICOSOCIAL Y APOYO COGNITIVO',
    706,
    'Acciones respetuosas para personas con dificultades de comprensión, comunicación, orientación o regulación emocional.'
  );
  y = drawInclusivePictogramStrip(p4, fonts, 44, y, 524, [
    'Hablar con tono sereno e instrucciones breves',
    'Reducir estímulos y ruido cuando sea posible',
    'Respetar espacio personal y acompañantes',
    'Acompañar hasta el punto de reunión'
  ]);
  drawInstitutionalBannerBox(
    p4,
    fonts,
    'POBLACIÓN CONSIDERADA',
    'Este apartado aplica a personas con discapacidad intelectual, discapacidad psicosocial, personas dentro del espectro autista, así como personas que presenten desorientación o ansiedad intensa derivada de una situación de emergencia.',
    44,
    y,
    524,
    54,
    getThemePrimary()
  );
  y -= 66;

  if (img06) {
    drawFramedPhoto(p4, img06, 114, y, 384, 168, 'Orientación tranquila, clara y respetuosa del espacio personal', fonts);
    y -= 182;
  }

  y = drawBulletList(p4, fonts, [
    'Proporcionar instrucciones sencillas, concretas y en lenguaje cotidiano, evitando tecnicismos o frases ambiguas.',
    'Utilizar indicaciones secuenciales (una acción a la vez) para facilitar su comprensión y ejecución.',
    'Evitar transmitir información contradictoria o cambiar indicaciones bruscamente.',
    'Reducir en la medida de lo posible estímulos innecesarios como gritos, aglomeraciones o movimientos bruscos.',
    'Respetar en todo momento el espacio personal y evitar contacto físico no consentido.',
    'Facilitar el acompañamiento de familiares, cuidadores o personas de apoyo presentes en la sucursal.',
    'Mantener una comunicación tranquila y constante durante todo el desplazamiento hacia la salida.',
    'Confirmar la llegada segura al punto de reunión y verificar si la persona requiere apoyo adicional o contención emocional.'
  ], 44, y, 524, 8.4, 11.4);

  y -= 8;
  p4.drawRectangle({ x: 44, y: y - 82, width: 524, height: 82, color: getThemeRowAlt(), borderColor: getThemeBorder(), borderWidth: 0.7 });
  p4.drawText('GUÍA RÁPIDA DE COMUNICACIÓN SERENA', { x: 56, y: y - 16, size: 8.6, font: fonts.bold, color: getThemePrimary() });
  const tips = [
    ['Evitar', 'Hablar rápido, levantar la voz, dar varias órdenes simultáneas o tocar sin avisar.'],
    ['Aplicar', 'Mirar de frente con postura tranquila, frases cortas ("vamos por esta puerta") y validar que comprendió.'],
    ['Seguimiento', 'Una vez en zona segura, ofrecer un lugar tranquilo y comunicar a familiares o autoridades si requiere asistencia.']
  ];
  let ty = y - 32;
  for (const [k, v] of tips) {
    p4.drawText(`${k}:`, { x: 56, y: ty, size: 8, font: fonts.bold, color: BANAMEX_DARK_TEXT });
    p4.drawText(v, { x: 120, y: ty, size: 8, font: fonts.regular, color: BANAMEX_DARK_TEXT });
    ty -= 17;
  }

  // Página 5: Otros grupos que requieren asistencia y acciones en punto de reunión
  const p5 = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
  pages.push(p5);
  y = drawSectionHeading(
    p5,
    fonts,
    'OTROS GRUPOS QUE REQUIEREN ASISTENCIA Y ACCIONES EN EL PUNTO DE REUNIÓN',
    706,
    'Atención prioritaria durante la evacuación y verificación de seguridad al exterior.'
  );
  const groupCards: Array<{ title: string; color: ReturnType<typeof rgb>; items: string[] }> = [
    {
      title: 'PERSONAS ADULTAS MAYORES',
      color: getThemePrimary(),
      items: [
        'Brindar acompañamiento cercano durante todo el desplazamiento.',
        'Adaptar el ritmo de marcha evitando prisas excesivas o empujones.',
        'Prevenir caídas vigilando desniveles, tapetes y superficies resbalosas.',
        'Identificar necesidades médicas o de descanso al llegar al exterior.'
      ]
    },
    {
      title: 'MUJERES EMBARAZADAS',
      color: rgb(0.14, 0.36, 0.56),
      items: [
        'Facilitar el desplazamiento seguro por rutas despejadas y niveladas.',
        'Evitar empujones, aglomeraciones y esfuerzos físicos innecesarios.',
        'Brindar asistencia o apoyo cuando la persona lo solicite.',
        'Solicitar atención médica inmediata ante cualquier signo de malestar.'
      ]
    },
    {
      title: 'NIÑAS, NIÑOS Y ADOLESCENTES',
      color: rgb(0.09, 0.48, 0.32),
      items: [
        'Procurar mantenerlos junto a sus padres, tutores o acompañantes.',
        'Proporcionar instrucciones claras y adecuadas a su edad.',
        'Evitar separaciones durante el desplazamiento hacia la salida.',
        'Favorecer en todo momento la reunificación familiar en zona segura.'
      ]
    },
    {
      title: 'PERSONAS LESIONADAS O CON MOVILIDAD TEMPORAL',
      color: getThemeAccent(),
      items: [
        'Identificar de inmediato sus necesidades particulares de asistencia.',
        'Solicitar apoyo de la brigada de primeros auxilios.',
        'Evitar movilizaciones bruscas que puedan agravar lesiones existentes.',
        'Coordinar la intervención oportuna de servicios médicos especializados.'
      ]
    }
  ];

  const gW = 254;
  const gH = 152;
  groupCards.forEach((gc, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const gx = 44 + col * (gW + 16);
    const gyTop = y - row * (gH + 14);
    p5.drawRectangle({ x: gx, y: gyTop - gH, width: gW, height: gH, color: rgb(1, 1, 1), borderColor: gc.color, borderWidth: 1 });
    p5.drawRectangle({ x: gx, y: gyTop - 20, width: gW, height: 20, color: gc.color });
    p5.drawText(gc.title, { x: gx + 10, y: gyTop - 13.5, size: 8, font: fonts.bold, color: rgb(1, 1, 1) });
    drawBulletList(p5, fonts, gc.items, gx + 10, gyTop - 32, gW - 20, 8.1, 11.2);
  });

  y -= gH * 2 + 24;
  if (img07 || img08) {
    drawFramedPhoto(p5, img07, 44, y, 254, 130, 'Acompañamiento a personas adultas mayores', fonts);
    drawFramedPhoto(p5, img08, 314, y, 254, 130, 'Orientación a mujeres embarazadas y familias', fonts);
    y -= 142;
  }
  p5.drawRectangle({ x: 44, y: y - 16, width: 524, height: 16, color: getThemePrimary() });
  p5.drawText('ACCIONES EN EL PUNTO DE REUNIÓN', { x: 54, y: y - 11.2, size: 8.2, font: fonts.bold, color: rgb(1, 1, 1) });
  y -= 24;
  drawBulletList(p5, fonts, [
    'Realizar la contabilización ordenada de todos los ocupantes evacuados (trabajadores, clientes y visitantes).',
    'Atender necesidades inmediatas de primeros auxilios y verificar condiciones de salud.',
    'Identificar oportunamente a personas no localizadas y notificarlo al Titular UIPC.',
    'Mantener comunicación directa con los servicios de emergencia (911, Protección Civil, Bomberos, Cruz Roja).',
    'Facilitar la reunificación con familiares o acompañantes y permanecer en condiciones seguras hasta recibir indicaciones de la autoridad correspondiente.'
  ], 44, y, 524, 8, 10.6);

  return pages;
}

/* =========================================================================
 * FASE 9 — EVALUACIÓN INDIVIDUAL DE RIESGOS POR PUESTO (PLAN DE CONTINGENCIAS)
 * ========================================================================= */
export function renderJobRiskEvaluationPages(ctx: NewSectionCtx): PDFPage[] {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const profiles = resolveBranchJobRiskProfiles(data);
  const pages: PDFPage[] = [];
  const headerTag = 'CONTINGENCIAS | Evaluación por puesto';

  // Portada / Metodología
  const pIntro = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
  pages.push(pIntro);
  const introState = { page: pIntro, y: 706 };
  introState.y = drawSectionHeading(
    pIntro,
    fonts,
    'EVALUACIÓN INDIVIDUAL DE RIESGOS POR PUESTO Y AUTOPROTECCIÓN',
    introState.y,
    `Fichas técnicas por perfil laboral para ${commercialName}.`
  );
  introState.y = drawJustified(
    pIntro,
    'El presente apartado evalúa de manera individual los riesgos asociados a cada perfil laboral registrado en la sucursal, diferenciando las funciones ordinarias del puesto respecto de las responsabilidades complementarias asignadas en las brigadas de emergencia.',
    44,
    introState.y - 2,
    524,
    fonts.regular,
    10.5,
    15
  );
  introState.y -= 10;
  introState.y = drawJustified(
    pIntro,
    'Las valoraciones presentadas tienen carácter orientativo para fines de prevención y planeación interna de autoprotección, y no sustituyen mediciones instrumentales específicas realizadas en sitio.',
    44,
    introState.y,
    524,
    fonts.regular,
    10.2,
    14.5,
    BANAMEX_MUTED
  );
  introState.y -= 20;

  // Simbología de valoración
  pIntro.drawText('METODOLOGÍA DE VALORACIÓN ORIENTATIVA (PROBABILIDAD × SEVERIDAD)', {
    x: 44,
    y: introState.y,
    size: 10,
    font: fonts.bold,
    color: getThemePrimary()
  });
  introState.y -= 12;
  drawStyledTable(
    outDoc,
    pages,
    introState,
    fonts,
    headerTag,
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed,
    ['NIVEL DE RIESGO', 'CRITERIO INTERNO', 'ACCIÓN PREVENTIVA RECOMENDADA'],
    [
      ['Bajo', 'Probabilidad baja y severidad leve/moderada', 'Mantener controles de rutina, orden y limpieza.'],
      ['Medio', 'Combinación moderada de probabilidad y severidad', 'Aplicar medidas preventivas y seguimiento periódico.'],
      ['Alto', 'Probabilidad media/alta con severidad grave', 'Control prioritario, capacitación y protocolos estrictos.']
    ],
    [100, 194, 230],
    { fontSize: 9.4, lineH: 13, padY: 7, headerH: 25, levelCol: 0, centerCols: [0] }
  );

  introState.y -= 14;
  // Perfiles incluidos
  pIntro.drawText('PERFILES LABORALES IDENTIFICADOS EN LA SUCURSAL', {
    x: 44,
    y: introState.y,
    size: 10,
    font: fonts.bold,
    color: getThemePrimary()
  });
  introState.y -= 12;
  drawStyledTable(
    outDoc,
    pages,
    introState,
    fonts,
    headerTag,
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed,
    ['#', 'PERFIL LABORAL', 'PERSONAL ASOCIADO'],
    profiles.map((rp, i) => [
      String(i + 1).padStart(2, '0'),
      rp.profile.title,
      rp.employees.join(', ')
    ]),
    [36, 208, 280],
    { fontSize: 9.2, lineH: 12.8, padY: 6.5, headerH: 24, boldCols: [0, 1], centerCols: [0] }
  );

  // Una ficha técnica limpia por perfil laboral
  for (const rp of profiles) {
    const pg = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
    pages.push(pg);
    const st = { page: pg, y: 706 };

    st.y = drawSectionHeading(pg, fonts, rp.profile.title, st.y, `Área: ${rp.profile.area}`);

    // Encabezado ficha con salto de línea dinámico (nunca trunca nombres largos)
    const empFontSize = 8.9;
    const empLineH = 12.2;
    const empLines = wrapTextLines(cleanPdfText(rp.employees.join(', ')), fonts.regular, empFontSize, 384);
    const acts = rp.profile.activities.join(' · ');
    const actFontSize = 8.6;
    const actLineH = 11.8;
    const actLines = wrapTextLines(cleanPdfText(acts), fonts.regular, actFontSize, 384);

    const cardTop = st.y - 2;
    const empBlockH = Math.max(1, empLines.length) * empLineH;
    const actBlockH = Math.max(1, actLines.length) * actLineH;
    const cardH = 11 + empBlockH + 8 + actBlockH + 10;

    pg.drawRectangle({
      x: 44,
      y: cardTop - cardH,
      width: 524,
      height: cardH,
      color: getThemeCardBg(),
      borderColor: getThemeBorder(),
      borderWidth: 0.7
    });
    pg.drawRectangle({ x: 44, y: cardTop - cardH, width: 3.5, height: cardH, color: getThemePrimary() });

    let hy = cardTop - 16;
    pg.drawText('Personal correspondiente:', { x: 54, y: hy, size: empFontSize, font: fonts.bold, color: getThemePrimary() });
    for (const ln of empLines) {
      pg.drawText(ln, { x: 176, y: hy, size: empFontSize, font: fonts.regular, color: BANAMEX_DARK_TEXT });
      hy -= empLineH;
    }
    hy -= 6;
    pg.drawText('Actividades principales:', { x: 54, y: hy, size: actFontSize, font: fonts.bold, color: getThemePrimary() });
    for (const ln of actLines) {
      pg.drawText(ln, { x: 176, y: hy, size: actFontSize, font: fonts.regular, color: BANAMEX_DARK_TEXT });
      hy -= actLineH;
    }
    st.y = cardTop - cardH - 18;

    // Bloque A
    st.page.drawText('BLOQUE A · IDENTIFICACIÓN Y VALORACIÓN DE RIESGOS', { x: 44, y: st.y, size: 9.8, font: fonts.bold, color: getThemePrimary() });
    st.y -= 10;
    drawStyledTable(
      outDoc,
      pages,
      st,
      fonts,
      headerTag,
      sucursalClean,
      ejercicioClean,
      v15HeaderEmbed,
      ['Actividad', 'Peligro', 'Riesgo asociado', 'Consecuencia', 'Prob.', 'Sev.', 'Nivel'],
      rp.profile.blockA.map((r) => [r.actividad, r.peligro, r.riesgo, r.consecuencia, r.probabilidad, r.severidad, r.nivel]),
      [96, 86, 86, 94, 52, 58, 52],
      { fontSize: 8.2, lineH: 11, padY: 5.5, headerH: 23, centerCols: [4, 5, 6], levelCol: 6 }
    );

    st.y -= 10;
    // Bloque B
    st.page.drawText('BLOQUE B · MEDIDAS PREVENTIVAS Y AUTOPROTECCIÓN', { x: 44, y: st.y, size: 9.8, font: fonts.bold, color: getThemePrimary() });
    st.y -= 10;
    drawStyledTable(
      outDoc,
      pages,
      st,
      fonts,
      headerTag,
      sucursalClean,
      ejercicioClean,
      v15HeaderEmbed,
      ['Riesgo identificado', 'Medidas preventivas', 'Acciones de autoprotección', 'Responsable'],
      rp.profile.blockB.map((r) => [r.riesgo, r.medidas, r.autoproteccion, r.responsable]),
      [104, 168, 168, 84],
      { fontSize: 8.4, lineH: 11.4, padY: 5.8, headerH: 23, boldCols: [0] }
    );

    st.y -= 8;
    // Bloque C
    if (st.y < 120) {
      const np = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
      pages.push(np);
      st.page = np;
      st.y = 706;
    }
    st.page.drawText('BLOQUE C · RECOMENDACIONES GENERALES', { x: 44, y: st.y, size: 9.8, font: fonts.bold, color: getThemePrimary() });
    st.y -= 15;
    drawBulletList(st.page, fonts, rp.profile.recommendations, 44, st.y, 524, 9.6, 13.8);
  }

  return pages;
}

/* =========================================================================
 * FASE 10 — PLAN DE CONTINUIDAD DE OPERACIONES (12 COMPONENTES)
 * ========================================================================= */
export async function renderContinuityPlanPages(ctx: NewSectionCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, domicilioFull, v15HeaderEmbed, mapsApiKey } = ctx;
  const headerTag = 'CONTINUIDAD | Plan de continuidad de operaciones';
  const pages: PDFPage[] = [];
  const anchors: Record<string, number> = {};
  const markAnchor = (key: string) => {
    if (typeof anchors[key] !== 'number') {
      anchors[key] = Math.max(0, pages.length - 1);
    }
  };

  const p1 = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
  pages.push(p1);
  markAnchor('continuidadOperaciones');
  const st = { page: p1, y: 706 };

  st.y = drawSectionHeading(
    p1,
    fonts,
    'PLAN DE CONTINUIDAD DE OPERACIONES',
    st.y,
    `Estructura de respuesta y recuperación operativa para ${commercialName}.`
  );

  // 1 y 2: Fundamento legal y Propósito
  const drawSub = (title: string, body: string, anchorKey?: string) => {
    if (st.y < 120) {
      const np = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
      pages.push(np);
      st.page = np;
      st.y = 706;
    }
    if (anchorKey) markAnchor(anchorKey);
    st.page.drawText(title, { x: 44, y: st.y, size: 9.2, font: fonts.bold, color: getThemePrimary() });
    st.y -= 12.8;
    st.y = drawJustified(st.page, body, 44, st.y, 524, fonts.regular, 8.6, 11.9);
    st.y -= 7;
  };

  const mCont = getMunicipalityContent(data.municipalityId);
  drawSub(
    '1. Fundamento legal',
    `El presente Plan de Continuidad de Operaciones se elabora conforme a la Ley General de Protección Civil y su Reglamento, ${mCont.legalFrameworkShort} y los lineamientos institucionales correspondientes.`
  );
  drawSub(
    '2. Propósito',
    'Garantizar la protección de las personas, el restablecimiento ordenado de las funciones bancarias esenciales y la recuperación gradual de la operación de la sucursal ante eventos perturbadores que afecten temporalmente sus instalaciones o servicios.'
  );

  // 3. Funciones críticas
  st.page.drawText('3. Funciones críticas o esenciales', { x: 44, y: st.y, size: 9.2, font: fonts.bold, color: getThemePrimary() });
  st.y -= 8;
  drawStyledTable(
    outDoc,
    pages,
    st,
    fonts,
    headerTag,
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed,
    ['FUNCIÓN', 'AFECTACIÓN POR INTERRUPCIÓN', 'MEDIDA DE CONTINUIDAD', 'RESPONSABLE'],
    [
      ['Protección de trabajadores y usuarios', 'Riesgo a la integridad física', 'Activación de evacuación y resguardo en punto de reunión', 'Titular UIPC / Brigadas'],
      ['Atención y orientación de clientes', 'Suspensión temporal de servicios', 'Canalización ordenada hacia canales digitales y sede alterna', 'Gerencia / Ejecutivos'],
      ['Comunicación institucional', 'Desinformación operativa', 'Notificación por canales corporativos autorizados', 'Gerencia / Regional'],
      ['Continuidad de servicios esenciales', 'Interrupción de operaciones bancarias', 'Operación alterna en sucursal cercana designada', 'Áreas corporativas'],
      ['Protección documental', 'Pérdida o daño de expedientes', 'Resguardo en zonas seguras y digitalización institucional', 'Administración / Gerencia'],
      ['Disponibilidad de telecomunicaciones', 'Pérdida de enlace y voz', 'Respaldo de red corporativa y soporte tecnológico', 'TI Corporativo'],
      ['Recuperación de instalaciones', 'Inhabilitación parcial o total', 'Inspección técnica y mantenimiento correctivo autorizado', 'Inmuebles / Mantenimiento'],
      ['Coordinación con áreas corporativas', 'Retraso en reactivación', 'Enlace continuo con Seguridad, Legal y Operación Regional', 'Gerencia de sucursal'],
      ['Reanudación gradual de operaciones', 'Afectación prolongada a clientes', 'Restablecimiento escalonado previa validación de seguridad', 'Dirección / Gerencia']
    ],
    [118, 126, 174, 106],
    { fontSize: 7.6, lineH: 9.8, padY: 3.6, boldCols: [0] }
  );

  // 4. Sede alterna (con invalidación automática de cajeros/ATM)
  const altValid =
    data.alternateBranchName?.trim() &&
    !isAtmOnlyOrInvalidAlternateBranch(data.alternateBranchName, data.sucursal, data.bankId);

  drawSub(
    '4. Sedes alternas',
    'En caso de que las condiciones del inmueble impidan la continuidad de las operaciones, la gerencia coordinará con las áreas institucionales correspondientes la canalización de usuarios y la recuperación de los servicios esenciales, considerando como alternativa la sucursal identificada por su proximidad y disponibilidad operativa.',
    'sedeAlterna'
  );
  drawStyledTable(
    outDoc,
    pages,
    st,
    fonts,
    headerTag,
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed,
    ['CONCEPTO', 'INFORMACIÓN REGISTRADA'],
    [
      ['Sucursal de origen', `${commercialName} — ${domicilioFull}`],
      [
        'Sede alterna propuesta',
        altValid
          ? `${data.alternateBranchName.trim()}${data.alternateBranchAuthorized ? ' (sede alterna autorizada institucionalmente)' : ' (sede alterna propuesta para la continuidad de operaciones)'}`
          : 'La reasignación de sede alterna será determinada por las áreas corporativas competentes.'
      ],
      ['Dirección de referencia', altValid && data.alternateBranchAddress?.trim() ? data.alternateBranchAddress.trim() : 'Por confirmar mediante validación operativa institucional'],
      ['Distancia aproximada', altValid && data.alternateBranchDistance?.trim() ? `${data.alternateBranchDistance.trim()} (referencia geográfica aproximada)` : 'No aplicable'],
      ...(altValid && data.alternateBranchTravelTime?.trim() ? [['Tiempo estimado de traslado', data.alternateBranchTravelTime.trim()]] : []),
      ['Teléfono institucional', altValid && data.alternateBranchPhone?.trim() ? data.alternateBranchPhone.trim() : data.telefonoInstitucional]
    ],
    [156, 368],
    { fontSize: 7.9, lineH: 10.2, padY: 3.6, boldCols: [0] }
  );

  // Mapa satelital de ubicación geográfica de la sede alterna (marcadores + flecha roja + distancia en rojo)
  if (altValid && mapsApiKey && data.lat && data.lng) {
    let altLat = data.alternateBranchLat;
    let altLng = data.alternateBranchLng;
    let altAddr = data.alternateBranchAddress || '';
    let altPhone = data.alternateBranchPhone || '';
    let altDistLabel = data.alternateBranchDistance || '';

    if (typeof altLat !== 'number' || typeof altLng !== 'number') {
      try {
        const pRes = await fetch('https://places.googleapis.com/v1/places:searchText', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Goog-Api-Key': mapsApiKey,
            'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.location'
          },
          body: JSON.stringify({
            textQuery: `${data.alternateBranchName} ${data.municipio || ''} ${data.estado || ''}`.trim(),
            languageCode: 'es',
            locationBias: {
              circle: { center: { latitude: data.lat, longitude: data.lng }, radius: 15000 }
            },
            maxResultCount: 3
          })
        });
        if (pRes.ok) {
          const pj = await pRes.json();
          const first = pj?.places?.[0];
          if (typeof first?.location?.latitude === 'number' && typeof first?.location?.longitude === 'number') {
            altLat = first.location.latitude;
            altLng = first.location.longitude;
            if (!altAddr && first.formattedAddress) altAddr = String(first.formattedAddress);
            if (!altPhone && first.nationalPhoneNumber) altPhone = String(first.nationalPhoneNumber);
          }
        }
      } catch {
        // ignore network lookup failures
      }
    }

    if (typeof altLat === 'number' && typeof altLng === 'number') {
      // Calcular distancia aproximada en línea recta si no viene registrada
      if (!altDistLabel) {
        const toRad = (d: number) => (d * Math.PI) / 180;
        const R = 6371;
        const dLat = toRad(altLat - data.lat);
        const dLng = toRad(altLng - data.lng);
        const a =
          Math.sin(dLat / 2) ** 2 +
          Math.cos(toRad(data.lat)) * Math.cos(toRad(altLat)) * Math.sin(dLng / 2) ** 2;
        const km = 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
        altDistLabel = km < 1 ? `${km.toFixed(2)} km` : `${km.toFixed(1)} km`;
      }

      const mapW = 640;
      const mapH = 380;
      const staticUrl =
        `https://maps.googleapis.com/maps/api/staticmap?size=${mapW}x${mapH}&scale=2&maptype=hybrid` +
        `&markers=color:0xC8102E|label:O|${data.lat},${data.lng}` +
        `&markers=color:0x004650|label:A|${altLat},${altLng}` +
        `&path=color:0xC8102EFF|weight:5|${data.lat},${data.lng}|${altLat},${altLng}` +
        `&key=${encodeURIComponent(mapsApiKey)}`;

      let mapImg: import('pdf-lib').PDFImage | null = null;
      try {
        const mRes = await fetch(staticUrl);
        if (mRes.ok) {
          const mBytes = new Uint8Array(await mRes.arrayBuffer());
          // Intentar dibujar flecha roja y etiqueta de distancia directamente sobre canvas
          if (typeof document !== 'undefined') {
            const blob = new Blob([mBytes], { type: 'image/png' });
            const objUrl = URL.createObjectURL(blob);
            try {
              const imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
                const im = new Image();
                im.onload = () => resolve(im);
                im.onerror = reject;
                im.src = objUrl;
              });
              const canvas = document.createElement('canvas');
              canvas.width = imgEl.width;
              canvas.height = imgEl.height;
              const cctx = canvas.getContext('2d');
              if (cctx) {
                cctx.drawImage(imgEl, 0, 0);
                // Etiqueta destacada de distancia en rojo en la parte superior central
                const badgeText = `DISTANCIA APROX.: ${altDistLabel}`;
                cctx.font = 'bold 30px Arial, sans-serif';
                const tw = cctx.measureText(badgeText).width;
                const bx = (canvas.width - tw - 44) / 2;
                const by = 22;
                cctx.fillStyle = '#C8102E';
                cctx.beginPath();
                cctx.roundRect(bx, by, tw + 44, 48, 10);
                cctx.fill();
                cctx.strokeStyle = '#FFFFFF';
                cctx.lineWidth = 3;
                cctx.stroke();
                cctx.fillStyle = '#FFFFFF';
                cctx.textBaseline = 'middle';
                cctx.fillText(badgeText, bx + 22, by + 24);
                // Flecha indicadora de dirección (roja) en el pie derecho del mapa
                const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
                const bin = Uint8Array.from(atob(dataUrl.split(',')[1]), (c) => c.charCodeAt(0));
                mapImg = await outDoc.embedJpg(bin);
              }
            } finally {
              URL.revokeObjectURL(objUrl);
            }
          }
          if (!mapImg) {
            mapImg = await outDoc.embedPng(mBytes).catch(() => outDoc.embedJpg(mBytes));
          }
        }
      } catch {
        mapImg = null;
      }

      if (mapImg) {
        const mp = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
        pages.push(mp);
        markAnchor('mapaSedeAlterna');
        const mSt = { page: mp, y: 706 };
        mSt.y = drawSectionHeading(
          mp,
          fonts,
          'UBICACIÓN GEOGRÁFICA DE LA SEDE ALTERNA',
          mSt.y,
          'Vista satelital de referencia con la ubicación de la sucursal de origen, sede alterna propuesta y distancia aproximada.'
        );
        const boxW = 524;
        const boxH = 312;
        mp.drawRectangle({
          x: 44,
          y: mSt.y - boxH,
          width: boxW,
          height: boxH,
          color: rgb(1, 1, 1),
          borderColor: getThemePrimary(),
          borderWidth: 1
        });
        const sc = Math.min((boxW - 6) / mapImg.width, (boxH - 6) / mapImg.height);
        const dw = mapImg.width * sc;
        const dh = mapImg.height * sc;
        mp.drawImage(mapImg, {
          x: 44 + (boxW - dw) / 2,
          y: mSt.y - boxH + (boxH - dh) / 2,
          width: dw,
          height: dh
        });
        mSt.y -= boxH + 8;

        // Leyenda corporativa compacta
        mp.drawRectangle({
          x: 44,
          y: mSt.y - 26,
          width: boxW,
          height: 26,
          color: getThemeRowAlt(),
          borderColor: getThemeBorder(),
          borderWidth: 0.6
        });
        mp.drawCircle({ x: 60, y: mSt.y - 13, size: 6.5, color: getThemeAccent() });
        mp.drawText('O  Sucursal de origen', { x: 72, y: mSt.y - 16, size: 8, font: fonts.bold, color: BANAMEX_DARK_TEXT });
        mp.drawCircle({ x: 196, y: mSt.y - 13, size: 6.5, color: getThemePrimary() });
        mp.drawText('A  Sede alterna propuesta', { x: 208, y: mSt.y - 16, size: 8, font: fonts.bold, color: BANAMEX_DARK_TEXT });
        mp.drawLine({ start: { x: 342, y: mSt.y - 13 }, end: { x: 368, y: mSt.y - 13 }, thickness: 2.5, color: getThemeAccent() });
        mp.drawText(`Dirección y distancia aprox.: ${altDistLabel}`, { x: 376, y: mSt.y - 16, size: 8, font: fonts.bold, color: getThemeAccent() });
        mSt.y -= 36;

        drawStyledTable(
          outDoc,
          pages,
          mSt,
          fonts,
          headerTag,
          sucursalClean,
          ejercicioClean,
          v15HeaderEmbed,
          ['CONCEPTO', 'DETALLE'],
          [
            ['Sucursal de origen', commercialName],
            ['Dirección de origen', domicilioFull],
            ['Sede alterna propuesta', data.alternateBranchName.trim()],
            ['Dirección de destino', altAddr || 'Por confirmar mediante validación operativa institucional'],
            ['Distancia aprox. (línea recta)', altDistLabel],
            ['Teléfono disponible', altPhone || data.telefonoInstitucional]
          ],
          [160, 364],
          { fontSize: 8, boldCols: [0] }
        );
      }
    }
  }

  // 5. Línea de sucesión y cadena de mando — SIEMPRE en hoja limpia después del mapa satelital de sede alterna
  // Compactamos verticalmente 5–9 para que los 5 apartados quepan juntos en una sola hoja (sin dejar el punto 9 huérfano)
  const p5Chain = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
  pages.push(p5Chain);
  markAnchor('cadenaMando');
  st.page = p5Chain;
  st.y = 714;

  const spLabel: Record<string, string> = {
    evacuacion: 'Enc. Evacuación de Inmuebles',
    busqueda_rescate: 'Enc. Búsqueda y Rescate',
    primeros_auxilios: 'Enc. Primeros Auxilios',
    incendios: 'Enc. Prevención y Combate de Incendios'
  };
  const chainRows: string[][] = [
    ['Titular UIPC / Gerente', data.titularNombre?.trim() || 'Por asignar', 'Dirección general de la contingencia y enlace corporativo', data.telefonoInstitucional],
    ['Suplente del Titular', data.suplenteNombre?.trim() || 'Por asignar', 'Asume el mando operativo en ausencia del Titular', data.telefonoInstitucional]
  ];
  for (const p of data.personnel || []) {
    if (!p.name?.trim()) continue;
    const roleDesc =
      p.specialtyBrigade && p.specialtyBrigade !== 'ninguna' && spLabel[p.specialtyBrigade]
        ? `${spLabel[p.specialtyBrigade]} · Apoyo multibrigada`
        : p.brigadeRole === 'multifuncional'
        ? 'Integrante de Brigada Multifuncional'
        : p.puesto || 'Personal operativo';
    chainRows.push([
      p.puesto || 'Brigadista',
      p.name.trim(),
      roleDesc,
      p.authorizedPhone || p.officePhone || data.telefonoInstitucional
    ]);
  }
  st.page.drawText('5. Línea de sucesión o cadena de mando', { x: 44, y: st.y, size: 10.2, font: fonts.bold, color: getThemePrimary() });
  st.y -= 8;
  drawStyledTable(
    outDoc,
    pages,
    st,
    fonts,
    headerTag,
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed,
    ['CARGO', 'RESPONSABLE', 'FUNCIÓN DURANTE LA CONTINGENCIA', 'MEDIO DE CONTACTO'],
    chainRows,
    [110, 140, 174, 100],
    { fontSize: 7.9, lineH: 9.6, padY: 2.8, boldCols: [0] }
  );

  // 6. Recursos humanos (conteo real sin cifras heredadas de Word)
  const totalReg =
    (data.titularNombre?.trim() ? 1 : 0) +
    (data.suplenteNombre?.trim() ? 1 : 0) +
    (data.personnel || []).filter((p) => p.name?.trim()).length;
  st.y -= 2;
  drawSub(
    '6. Recursos humanos',
    `La sucursal cuenta con ${totalReg > 0 ? totalReg : data.poblacionFija || '0'} colaboradores registrados en la plantilla operativa y de respuesta del presente programa. Los requerimientos mínimos para el restablecimiento de servicios esenciales serán determinados por las áreas corporativas competentes en función de la naturaleza y duración de la contingencia.`,
    'recursosHumanos'
  );

  // 7. Dependencias e interdependencias
  markAnchor('dependenciasInterdependencias');
  st.page.drawText('7. Dependencias e interdependencias', { x: 44, y: st.y, size: 9.4, font: fonts.bold, color: getThemePrimary() });
  st.y -= 7;
  drawStyledTable(
    outDoc,
    pages,
    st,
    fonts,
    headerTag,
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed,
    ['RECURSO', 'FUNCIÓN', 'CONSECUENCIA DE INTERRUPCIÓN', 'MEDIDA DE CONTINUIDAD', 'RESPONSABLE'],
    [
      ['Energía eléctrica', 'Operación de sistemas y clima', 'Suspensión de equipos y cajeros', 'Respaldo eléctrico / reporte a CFE', 'Mantenimiento / CFE'],
      ['Telecomunicaciones', 'Voz y enlace institucional', 'Aislamiento operativo', 'Líneas alternas y telefonía móvil', 'TI Corporativo'],
      ['Conectividad', 'Transacciones en línea', 'Paro en ventanillas y ATM', 'Canalización a sede alterna', 'TI Corporativo'],
      ['Sistemas bancarios', 'Procesamiento financiero', 'Imposibilidad de operar cuentas', 'Activación de respaldo central', 'Áreas Tecnológicas'],
      ['Abastecimiento de agua', 'Higiene y servicios sanitarios', 'Afectación a condiciones sanitarias', 'Suministro alterno temporal', 'Inmuebles'],
      ['Seguridad', 'Control y resguardo', 'Vulnerabilidad en acceso', 'Refuerzo de vigilancia corporativa', 'Seguridad Bancaria'],
      ['Equipos de cómputo', 'Atención y registro', 'Retraso en trámites', 'Reubicación a estación alterna', 'Soporte TI'],
      ['Mantenimiento', 'Conservación del inmueble', 'Riesgos en instalaciones', 'Atención correctiva prioritaria', 'Inmuebles'],
      ['Personal operativo', 'Atención presencial', 'Reducción de capacidad', 'Reasignación desde red de sucursales', 'RH / Regional'],
      ['Accesibilidad al inmueble', 'Ingreso seguro de usuarios', 'Cierre temporal de sucursal', 'Canalización a sucursal cercana', 'Gerencia']
    ],
    [88, 92, 114, 134, 96],
    { fontSize: 7.2, lineH: 8.8, padY: 2.3, boldCols: [0] }
  );

  // 8 y 9 juntos debajo de la tabla 7 con separación clara
  const drawCompactSub = (title: string, body: string, anchorKey?: string) => {
    if (anchorKey) markAnchor(anchorKey);
    st.y -= 6;
    st.page.drawText(title, { x: 44, y: st.y, size: 9.4, font: fonts.bold, color: getThemePrimary() });
    st.y -= 11;
    st.y = drawJustified(st.page, body, 44, st.y, 524, fonts.regular, 8.1, 10.6);
    st.y -= 4;
  };
  drawCompactSub(
    '8. Requerimientos mínimos',
    'Para restablecer las funciones críticas se requiere contar con personal autorizado disponible, acceso seguro al inmueble o sede alterna, suministro eléctrico estable, enlaces de telecomunicaciones operativos, equipos de cómputo funcionales y validación de seguridad emitida por las áreas institucionales correspondientes.',
    'requerimientosMinimos'
  );
  drawCompactSub(
    '9. Interoperabilidad de las comunicaciones',
    'La notificación de interrupciones se realiza de forma escalonada a través de los canales institucionales autorizados entre la gerencia de la sucursal, coordinación regional, seguridad bancaria y soporte tecnológico. En caso de indisponibilidad de la telefonía fija se emplearán canales alternos designados por la institución.',
    'comunicaciones'
  );
  // 10 + 11 + 12 + Desactivación juntos en una sola hoja final equilibrada (evita dejar el punto 10 huérfano)
  const pFinal = createBanamexPage(outDoc, fonts, headerTag, sucursalClean, ejercicioClean, v15HeaderEmbed);
  pages.push(pFinal);
  markAnchor('respaldoInformacion');
  st.page = pFinal;
  st.y = 706;

  st.page.drawText('10. Protección y respaldo de la información', { x: 44, y: st.y, size: 10.6, font: fonts.bold, color: getThemePrimary() });
  st.y -= 13.5;
  st.y = drawJustified(
    st.page,
    'La información física y confidencial de la sucursal se resguarda conforme a las políticas internas de control documental y privacidad bancaria. Durante una contingencia se prioriza la integridad de las personas y el aseguramiento posterior de áreas restringidas bajo supervisión autorizada.',
    44,
    st.y,
    524,
    fonts.regular,
    9.8,
    13.8
  );
  st.y -= 12;

  st.page.drawText('11. Protección y respaldo de bases de datos', { x: 44, y: st.y, size: 10.6, font: fonts.bold, color: getThemePrimary() });
  markAnchor('respaldoBasesDatos');
  st.y -= 13.5;
  st.y = drawJustified(
    st.page,
    'Las bases de datos y operaciones electrónicas se encuentran administradas mediante infraestructura tecnológica centralizada e institucional, con mecanismos de respaldo, continuidad y validación previa a la reanudación de operaciones gestionados por las áreas de soporte tecnológico corporativo.',
    44,
    st.y,
    524,
    fonts.regular,
    9.8,
    13.8
  );
  st.y -= 12;

  st.page.drawText('12. Activación y desactivación del plan', { x: 44, y: st.y, size: 10.6, font: fonts.bold, color: getThemePrimary() });
  markAnchor('activacionPlan');
  st.y -= 10;
  drawStyledTable(
    outDoc,
    pages,
    st,
    fonts,
    headerTag,
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed,
    ['ETAPA', 'ACCIONES OPERATIVAS', 'RESPONSABLE'],
    [
      ['01', 'Identificación de la contingencia: detección y reporte inicial del evento que afecta las instalaciones o servicios.', 'Personal / Seguridad'],
      ['02', 'Evaluación inicial de daños: verificación preliminar de riesgos visibles en el inmueble y su entorno inmediato.', 'Titular UIPC / Brigadas'],
      ['03', 'Protección de los ocupantes: aplicación de medidas de repliegue o evacuación hacia el punto de reunión.', 'Brigadas UIPC'],
      ['04', 'Suspensión preventiva de actividades: interrupción temporal de operaciones presenciales cuando las condiciones lo ameriten.', 'Gerencia de sucursal'],
      ['05', 'Comunicación institucional: notificación formal a coordinación regional, seguridad y áreas de soporte.', 'Gerencia / Suplente'],
      ['06', 'Activación de mecanismos de continuidad: implementación de las medidas previstas para funciones críticas esenciales.', 'Titular UIPC / Regional'],
      ['07', 'Canalización hacia sedes alternas: orientación de clientes y usuarios hacia la sucursal alternativa propuesta.', 'Gerencia / Ejecutivos'],
      ['08', 'Recuperación de servicios esenciales: coordinación técnica para restablecer energía, conectividad y sistemas.', 'TI / Inmuebles'],
      ['09', 'Verificación de condiciones de seguridad: confirmación técnica del inmueble antes de autorizar el reingreso.', 'Autoridad / Inmuebles'],
      ['10', 'Reanudación gradual de operaciones: reactivación escalonada de ventanillas, ejecutivos y cajeros automáticos.', 'Gerencia de sucursal'],
      ['11', 'Evaluación posterior y mejora continua: registro de lecciones aprendidas y actualización del programa interno.', 'Titular UIPC']
    ],
    [46, 362, 116],
    { fontSize: 8.6, lineH: 11.8, padY: 4.8, headerH: 23, boldCols: [0], centerCols: [0] }
  );

  st.y -= 8;
  st.page.drawText('Desactivación del plan y retorno a la operación ordinaria', { x: 44, y: st.y, size: 10.6, font: fonts.bold, color: getThemePrimary() });
  st.y -= 13.5;
  drawJustified(
    st.page,
    'El plan se desactiva únicamente cuando las áreas competentes y, en su caso, la autoridad de Protección Civil confirman que las condiciones del inmueble, las instalaciones eléctricas y los servicios esenciales son seguros para el reingreso del personal y la atención al público, dejando registro de las acciones realizadas y oportunidades de mejora.',
    44,
    st.y,
    524,
    fonts.regular,
    9.8,
    13.8
  );

  (pages as any).__anchors = anchors;
  return pages;
}
