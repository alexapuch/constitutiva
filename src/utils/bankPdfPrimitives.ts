import { PDFDocument, PDFPage, PDFFont, PDFImage, PDFEmbeddedPage, rgb } from 'pdf-lib';

export const BANAMEX_TEAL = rgb(0, 70 / 255, 80 / 255); // #004650
export const BANAMEX_TEAL_LIGHT = rgb(0.08, 0.36, 0.41);
export const BANAMEX_RED = rgb(215 / 255, 25 / 255, 70 / 255); // #d71946
export const BANAMEX_CARD_BG = rgb(238 / 255, 244 / 255, 244 / 255); // #eef4f4
export const BANAMEX_ROW_ALT = rgb(234 / 255, 240 / 255, 241 / 255); // #eaf0f1
export const BANAMEX_BORDER = rgb(0.78, 0.84, 0.86);
export const BANAMEX_DARK_TEXT = rgb(20 / 255, 38 / 255, 51 / 255); // #142633
export const BANAMEX_MUTED = rgb(0.35, 0.42, 0.48);

export interface ActiveBankTheme {
  name: string;
  primary: ReturnType<typeof rgb>;
  accent: ReturnType<typeof rgb>;
  rowAlt: ReturnType<typeof rgb>;
  cardBg: ReturnType<typeof rgb>;
  border: ReturnType<typeof rgb>;
  subprogramaBg: ReturnType<typeof rgb>;
}

let activeBankTheme: ActiveBankTheme | null = null;

export function setActiveBankTheme(theme: ActiveBankTheme | null): void {
  activeBankTheme = theme;
}

export function resetActiveBankTheme(): void {
  activeBankTheme = null;
}

export function getActiveBankTheme(): ActiveBankTheme | null {
  return activeBankTheme;
}

export function getThemePrimary() {
  return activeBankTheme ? activeBankTheme.primary : BANAMEX_TEAL;
}

export function getThemeAccent() {
  return activeBankTheme ? activeBankTheme.accent : BANAMEX_RED;
}

export function getThemeRowAlt() {
  return activeBankTheme ? activeBankTheme.rowAlt : BANAMEX_ROW_ALT;
}

export function getThemeCardBg() {
  return activeBankTheme ? activeBankTheme.cardBg : BANAMEX_CARD_BG;
}

export function getThemeBorder() {
  return activeBankTheme ? activeBankTheme.border : BANAMEX_BORDER;
}

export interface BankFonts {
  regular: PDFFont;
  bold: PDFFont;
}

export interface PageTrackRef {
  page: PDFPage;
  y: number;
  pages: PDFPage[];
  v15HeaderEmbed?: PDFEmbeddedPage;
  headerMeta: {
    sectionLabel: string;
    sucursal: string;
    ejercicio: string;
  };
}

export function cleanPdfText(text: unknown): string {
  return String(text ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim();
}

export function wrapTextLines(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number
): string[] {
  const safe = cleanPdfText(text);
  if (!safe) return ['—'];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let cur = '';
  for (const w of words) {
    const candidate = cur ? `${cur} ${w}` : w;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      cur = candidate;
    } else {
      if (cur) lines.push(cur);
      // Si una palabra sola excede maxWidth, recortar con seguridad
      if (font.widthOfTextAtSize(w, size) > maxWidth) {
        let part = '';
        for (const ch of w) {
          if (font.widthOfTextAtSize(part + ch, size) <= maxWidth) part += ch;
          else {
            if (part) lines.push(part);
            part = ch;
          }
        }
        cur = part;
      } else {
        cur = w;
      }
    }
  }
  if (cur) lines.push(cur);
  return lines.length > 0 ? lines : ['—'];
}

export function createBanamexPage(
  outDoc: PDFDocument,
  fonts: BankFonts,
  sectionLabel: string,
  sucursal: string,
  ejercicio: string,
  v15HeaderEmbed?: PDFEmbeddedPage
): PDFPage {
  const page = outDoc.addPage([612, 792]);
  if (v15HeaderEmbed) {
    // Encabezado vectorial original del V15 con el logo oficial de Banamex arriba a la izquierda y franjas roja/azul
    page.drawPage(v15HeaderEmbed, { x: 0, y: 722 });
    page.drawRectangle({ x: 410, y: 740, width: 165, height: 16, color: rgb(1, 1, 1) });
    const rightHeader = `${cleanPdfText(sucursal)} / ${cleanPdfText(ejercicio)}`;
    const rw = fonts.bold.widthOfTextAtSize(rightHeader, 8);
    page.drawText(rightHeader, {
      x: Math.max(300, 568 - rw),
      y: 745,
      size: 8,
      font: fonts.bold,
      color: BANAMEX_DARK_TEXT
    });
    if (sectionLabel) {
      page.drawRectangle({ x: 260, y: 728, width: 315, height: 12, color: rgb(1, 1, 1) });
      const sw = fonts.bold.widthOfTextAtSize(sectionLabel, 7.5);
      page.drawText(sectionLabel, {
        x: Math.max(265, 568 - sw),
        y: 731,
        size: 7.5,
        font: fonts.bold,
        color: getThemeAccent()
      });
    }
    return page;
  }

  // Respaldo si no se pasó el encabezado embebido
  page.drawText(activeBankTheme?.name || 'Banamex', {
    x: 44,
    y: 750,
    size: 18,
    font: fonts.bold,
    color: getThemePrimary()
  });
  page.drawText('PROGRAMA INTERNO DE PROTECCIÓN CIVIL', {
    x: 44,
    y: 737,
    size: 7.5,
    font: fonts.bold,
    color: BANAMEX_MUTED
  });
  const rightHeader = `${cleanPdfText(sucursal)} / ${cleanPdfText(ejercicio)}`;
  const rw = fonts.bold.widthOfTextAtSize(rightHeader, 8);
  page.drawText(rightHeader, {
    x: Math.max(300, 568 - rw),
    y: 745,
    size: 8,
    font: fonts.bold,
    color: BANAMEX_DARK_TEXT
  });

  // Etiqueta de sección
  if (sectionLabel) {
    const sw = fonts.bold.widthOfTextAtSize(sectionLabel, 7.5);
    page.drawText(sectionLabel, {
      x: Math.max(300, 568 - sw),
      y: 734,
      size: 7.5,
      font: fonts.bold,
      color: getThemeAccent()
    });
  }

  // Línea divisoria institucional
  page.drawLine({
    start: { x: 44, y: 724 },
    end: { x: 568, y: 724 },
    thickness: 1.5,
    color: getThemePrimary()
  });
  page.drawLine({
    start: { x: 44, y: 724 },
    end: { x: 118, y: 724 },
    thickness: 2.5,
    color: getThemeAccent()
  });

  return page;
}

export function drawSectionHeading(
  page: PDFPage,
  fonts: BankFonts,
  title: string,
  y: number,
  subtitle?: string
): number {
  const titleSize = 13;
  const lineH = 15.5;
  const titleLines = wrapTextLines(cleanPdfText(title), fonts.bold, titleSize, 514);
  const barH = Math.max(18, titleLines.length * lineH + 2.5);
  page.drawRectangle({
    x: 44,
    y: y - barH + 2,
    width: 4,
    height: barH,
    color: getThemeAccent()
  });
  let ty = y - 12;
  for (const tln of titleLines) {
    page.drawText(tln, {
      x: 54,
      y: ty,
      size: titleSize,
      font: fonts.bold,
      color: getThemePrimary()
    });
    ty -= lineH;
  }
  let nextY = y - (titleLines.length * lineH + 9);
  if (subtitle) {
    const lines = wrapTextLines(subtitle, fonts.regular, 9.6, 520);
    for (const ln of lines) {
      page.drawText(ln, {
        x: 44,
        y: nextY,
        size: 9.6,
        font: fonts.regular,
        color: BANAMEX_MUTED
      });
      nextY -= 12.8;
    }
    nextY -= 4;
  }
  return nextY;
}

export function drawParagraphs(
  outDoc: PDFDocument,
  ref: PageTrackRef,
  fonts: BankFonts,
  paragraphs: string[],
  fontSize = 10.5,
  lineHeight = 14.5
): void {
  for (const para of paragraphs) {
    const lines = wrapTextLines(para, fonts.regular, fontSize, 524);
    for (const ln of lines) {
      if (ref.y < 64) {
        const nextP = createBanamexPage(
          outDoc,
          fonts,
          ref.headerMeta.sectionLabel,
          ref.headerMeta.sucursal,
          ref.headerMeta.ejercicio,
          ref.v15HeaderEmbed
        );
        ref.pages.push(nextP);
        ref.page = nextP;
        ref.y = 702;
      }
      ref.page.drawText(ln, {
        x: 44,
        y: ref.y,
        size: fontSize,
        font: fonts.regular,
        color: BANAMEX_DARK_TEXT
      });
      ref.y -= lineHeight;
    }
    ref.y -= 5;
  }
}

export function drawCorporateTable(
  outDoc: PDFDocument,
  ref: PageTrackRef,
  fonts: BankFonts,
  headers: string[],
  rows: string[][],
  colWidths: number[],
  options: {
    fontSize?: number;
    boldCol0?: boolean;
    minRowH?: number;
    rowPad?: number;
    headerH?: number;
    lineHFactor?: number;
  } = {}
): void {
  const fontSize = options.fontSize ?? 8.8;
  const lineH = fontSize * (options.lineHFactor ?? 1.25);
  const rowPad = options.rowPad ?? 9;
  const minRowH = options.minRowH ?? 19;
  const baseHeaderH = options.headerH ?? 22;
  const totalW = colWidths.reduce((a, b) => a + b, 0);

  const drawHeaderRow = () => {
    const hLineH = fontSize * 1.18;
    const wrappedH = headers.map((hdr, i) =>
      wrapTextLines(cleanPdfText(hdr), fonts.bold, fontSize, Math.max(20, colWidths[i] - 12))
    );
    const maxHLines = Math.max(1, ...wrappedH.map((l) => l.length));
    const h = Math.max(baseHeaderH, maxHLines * hLineH + 6);
    ref.page.drawRectangle({
      x: 44,
      y: ref.y - h,
      width: totalW,
      height: h,
      color: getThemePrimary()
    });
    let cx = 44;
    for (let i = 0; i < wrappedH.length; i++) {
      const lines = wrappedH[i];
      const blockH = lines.length * hLineH;
      let hy = ref.y - (h - blockH) / 2 - fontSize * 0.85;
      for (const ln of lines) {
        ref.page.drawText(ln, {
          x: cx + 6,
          y: hy,
          size: fontSize,
          font: fonts.bold,
          color: rgb(1, 1, 1)
        });
        hy -= hLineH;
      }
      cx += colWidths[i];
    }
    ref.y -= h;
  };

  if (ref.y < 95) {
    const nextP = createBanamexPage(
      outDoc,
      fonts,
      ref.headerMeta.sectionLabel,
      ref.headerMeta.sucursal,
      ref.headerMeta.ejercicio,
      ref.v15HeaderEmbed
    );
    ref.pages.push(nextP);
    ref.page = nextP;
    ref.y = 702;
  }
  drawHeaderRow();

  rows.forEach((row, rIdx) => {
    const wrappedCells = row.map((cell, cIdx) => {
      const f = cIdx === 0 && options.boldCol0 ? fonts.bold : fonts.regular;
      return wrapTextLines(cell, f, fontSize, Math.max(20, colWidths[cIdx] - 12));
    });
    const maxLines = Math.max(1, ...wrappedCells.map((l) => l.length));
    const rowH = Math.max(minRowH, maxLines * lineH + rowPad);

    if (ref.y - rowH < 58) {
      const nextP = createBanamexPage(
        outDoc,
        fonts,
        ref.headerMeta.sectionLabel,
        ref.headerMeta.sucursal,
        ref.headerMeta.ejercicio,
        ref.v15HeaderEmbed
      );
      ref.pages.push(nextP);
      ref.page = nextP;
      ref.y = 702;
      drawHeaderRow();
    }

    const bg = rIdx % 2 === 0 ? getThemeRowAlt() : rgb(1, 1, 1);
    ref.page.drawRectangle({
      x: 44,
      y: ref.y - rowH,
      width: totalW,
      height: rowH,
      color: bg,
      borderColor: getThemeBorder(),
      borderWidth: 0.5
    });

    let cx = 44;
    for (let cIdx = 0; cIdx < wrappedCells.length; cIdx++) {
      const f = cIdx === 0 && options.boldCol0 ? fonts.bold : fonts.regular;
      let ty = ref.y - 12.5;
      for (const ln of wrappedCells[cIdx]) {
        ref.page.drawText(ln, {
          x: cx + 6,
          y: ty,
          size: fontSize,
          font: f,
          color: BANAMEX_DARK_TEXT
        });
        ty -= lineH;
      }
      cx += colWidths[cIdx];
    }
    ref.y -= rowH;
  });
  ref.y -= 10;
}

export function drawFittedImageInBox(
  page: PDFPage,
  img: PDFImage,
  x: number,
  y: number,
  maxW: number,
  maxH: number,
  borderColor = BANAMEX_BORDER
) {
  page.drawRectangle({
    x,
    y,
    width: maxW,
    height: maxH,
    color: rgb(1, 1, 1),
    borderColor,
    borderWidth: 0.75
  });
  const pad = 4;
  const bw = maxW - pad * 2;
  const bh = maxH - pad * 2;
  const scale = Math.min(bw / img.width, bh / img.height);
  const w = img.width * scale;
  const h = img.height * scale;
  page.drawImage(img, {
    x: x + pad + (bw - w) / 2,
    y: y + pad + (bh - h) / 2,
    width: w,
    height: h
  });
}

export function stampBanamexFooterAndPageNum(
  page: PDFPage,
  fonts: BankFonts,
  sucursal: string,
  sirh: string,
  pageNum: number,
  totalPages: number,
  theme?: { primary: ReturnType<typeof rgb>; accent: ReturnType<typeof rgb> },
  codeLabel = 'SIRH'
) {
  const { width: pw } = page.getSize();
  const primary = theme?.primary || BANAMEX_TEAL;
  const accent = theme?.accent || BANAMEX_RED;
  // Barra institucional completa (Banamex, BBVA o HSBC según selección)
  page.drawRectangle({ x: 0, y: 0, width: pw, height: 38, color: primary });
  page.drawLine({
    start: { x: 0, y: 38 },
    end: { x: pw, y: 38 },
    thickness: 1.5,
    color: accent
  });
  page.drawText('PROGRAMA INTERNO DE PROTECCIÓN CIVIL', {
    x: 44,
    y: 23,
    size: 7.5,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  });
  page.drawText(`${cleanPdfText(sucursal)} · ${codeLabel} ${cleanPdfText(sirh)}`, {
    x: 44,
    y: 11,
    size: 7.5,
    font: fonts.regular,
    color: rgb(0.88, 0.94, 0.95)
  });
  const numStr = `${String(pageNum).padStart(2, '0')} / ${String(totalPages).padStart(2, '0')}`;
  const nw = fonts.bold.widthOfTextAtSize(numStr, 9);
  page.drawText(numStr, {
    x: pw - 44 - nw,
    y: 16,
    size: 9,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  });
}
