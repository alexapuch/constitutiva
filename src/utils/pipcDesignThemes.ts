import { jsPDF } from 'jspdf';

export type PIPCDesignId = 'clasico' | 'institucional';

export interface PIPCDesignTheme {
  id: PIPCDesignId;
  name: string;
  shortName: string;
  description: string;
  badge: string;
  colors: {
    primary: [number, number, number];
    accent: [number, number, number];
    softBg: [number, number, number];
    white: [number, number, number];
    text: [number, number, number];
    muted: [number, number, number];
    border: [number, number, number];
    tableHeader: [number, number, number];
    tableHeaderText: [number, number, number];
  };
  margins: {
    left: number;
    right: number;
    top: number;
    bottom: number;
  };
  fonts: {
    heading: string;
    body: string;
  };
}

export const PIPC_DESIGN_STORAGE_KEY = 'pipc_default_design_id';

export const PIPC_DESIGN_THEMES: Record<PIPCDesignId, PIPCDesignTheme> = {
  clasico: {
    id: 'clasico',
    name: 'Diseño clásico SEPRISA',
    shortName: 'Clásico SEPRISA',
    description:
      'Machote tradicional con marco café institucional, marca de agua central y encabezados clásicos.',
    badge: 'Original',
    colors: {
      primary: [123, 31, 28], // #7b1f1c Guinda clásico
      accent: [31, 58, 96], // #1f3a60 Azul marino clásico
      softBg: [248, 249, 250],
      white: [255, 255, 255],
      text: [0, 0, 0],
      muted: [90, 90, 90],
      border: [110, 110, 110],
      tableHeader: [123, 31, 28],
      tableHeaderText: [255, 255, 255]
    },
    margins: { left: 13, right: 13, top: 24, bottom: 28 },
    fonts: { heading: 'helvetica', body: 'helvetica' }
  },
  institucional: {
    id: 'institucional',
    name: 'Diseño institucional SEPRISA',
    shortName: 'Institucional 2026',
    description:
      'Diseño limpio y corporativo en azul institucional (#132949), rojo SEPRISA (#A81F2B), tarjetas #EFF4F8 y paginación 01/85.',
    badge: 'Nuevo 2026',
    colors: {
      primary: [19, 41, 73], // #132949 Azul institucional
      accent: [168, 31, 43], // #A81F2B Rojo corporativo
      softBg: [239, 244, 248], // #EFF4F8 Gris azulado
      white: [255, 255, 255], // #FFFFFF Blanco
      text: [22, 30, 46],
      muted: [95, 108, 128],
      border: [203, 213, 225],
      tableHeader: [19, 41, 73],
      tableHeaderText: [255, 255, 255]
    },
    margins: { left: 13, right: 13, top: 26, bottom: 22 },
    fonts: { heading: 'helvetica', body: 'helvetica' }
  }
};

export function getSavedDefaultPIPCDesign(): PIPCDesignId {
  try {
    const val = localStorage.getItem(PIPC_DESIGN_STORAGE_KEY);
    if (val === 'clasico' || val === 'institucional') return val;
  } catch {
    // ignore
  }
  return 'clasico';
}

export function saveDefaultPIPCDesign(id: PIPCDesignId): void {
  try {
    localStorage.setItem(PIPC_DESIGN_STORAGE_KEY, id);
  } catch {
    // ignore
  }
}

/**
 * Dibuja el encabezado y pie de página institucional limpio (para Diseño Institucional SEPRISA).
 */
export function drawInstitutionalChrome(
  doc: jsPDF,
  opts: {
    commercialName: string;
    anio: string;
    sectionKicker: string;
    pageNum: number;
    totalPages?: number;
    watermarkDataUrl?: string | null;
    logoDataUrl?: string | null;
  }
): void {
  const pageW = doc.internal.pageSize.getWidth(); // 215.9
  const pageH = doc.internal.pageSize.getHeight(); // 279.4
  const theme = PIPC_DESIGN_THEMES.institucional;
  const [pR, pG, pB] = theme.colors.primary;
  const [aR, aG, aB] = theme.colors.accent;
  const [mR, mG, mB] = theme.colors.muted;
  const [bR, bG, bB] = theme.colors.border;

  // 1. Marca de agua sutil centrada (si está disponible)
  if (opts.watermarkDataUrl) {
    try {
      const wmW = 105;
      const wmH = 105;
      doc.addImage(
        opts.watermarkDataUrl,
        'JPEG',
        (pageW - wmW) / 2,
        (pageH - wmH) / 2 + 4,
        wmW,
        wmH,
        'pipc_inst_wm',
        'FAST'
      );
    } catch {
      // ignore
    }
  }

  // 2. Encabezado superior institucional
  const leftX = 13;
  const rightX = pageW - 13;

  // Pequeña barra de acento corporativo izquierda
  doc.setFillColor(aR, aG, aB);
  doc.rect(leftX, 8.2, 2.2, 5.2, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.setTextColor(pR, pG, pB);
  doc.text('SEPRISA', leftX + 4, 12.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(mR, mG, mB);
  doc.text('PROGRAMA INTERNO DE PROTECCIÓN CIVIL', leftX + 26, 12.1);

  const topRightLabel = `${opts.anio || '2026'} / ${(opts.commercialName || 'ESTABLECIMIENTO').toUpperCase()}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(pR, pG, pB);
  doc.text(topRightLabel.slice(0, 48), rightX, 12.1, { align: 'right' });

  // Línea recta discreta debajo del encabezado
  doc.setDrawColor(bR, bG, bB);
  doc.setLineWidth(0.25);
  doc.line(leftX, 14.8, rightX, 14.8);

  // Kicker de sección en rojo corporativo
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(aR, aG, aB);
  doc.text((opts.sectionKicker || 'INFORMACIÓN GENERAL').toUpperCase(), leftX, 18.6);

  // 3. Pie de página institucional
  doc.setDrawColor(bR, bG, bB);
  doc.setLineWidth(0.25);
  doc.line(leftX, pageH - 13.5, rightX, pageH - 13.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(mR, mG, mB);
  const footerLeft = `SEPRISA | ${(opts.commercialName || 'ESTABLECIMIENTO').toUpperCase()} | PIPC ${opts.anio || '2026'}`;
  doc.text(footerLeft.slice(0, 75), leftX, pageH - 9);

  if (opts.totalPages && opts.totalPages > 0) {
    const pStr = String(opts.pageNum).padStart(2, '0');
    const tStr = String(opts.totalPages).padStart(2, '0');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(pR, pG, pB);
    doc.text(`${pStr} / ${tStr}`, rightX, pageH - 9, { align: 'right' });
  }
}

/**
 * Dibuja la portada institucional (Página 1) para el Diseño Institucional SEPRISA.
 */
export function drawInstitutionalCover(
  doc: jsPDF,
  opts: {
    anio: string;
    nombreComercial: string;
    razonSocial: string;
    municipio: string;
    estado: string;
    logoDataUrl?: string | null;
  }
): void {
  const pageW = doc.internal.pageSize.getWidth(); // 215.9
  const pageH = doc.internal.pageSize.getHeight(); // 279.4
  const theme = PIPC_DESIGN_THEMES.institucional;
  const [pR, pG, pB] = theme.colors.primary;
  const [aR, aG, aB] = theme.colors.accent;
  const [sR, sG, sB] = theme.colors.softBg;
  const [mR, mG, mB] = theme.colors.muted;
  const [bR, bG, bB] = theme.colors.border;

  // Fondo blanco limpio
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Franja vertical institucional izquierda
  doc.setFillColor(pR, pG, pB);
  doc.rect(0, 0, 7, pageH, 'F');
  doc.setFillColor(aR, aG, aB);
  doc.rect(0, 0, 7, 68, 'F');

  const leftX = 18;
  const rightX = pageW - 16;

  // Encabezado con logotipo SEPRISA
  if (opts.logoDataUrl) {
    try {
      doc.addImage(opts.logoDataUrl, 'JPEG', leftX, 16, 16, 16, 'pipc_inst_logo', 'FAST');
    } catch {
      // ignore
    }
  }
  const brandTextX = opts.logoDataUrl ? leftX + 20 : leftX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(pR, pG, pB);
  doc.text('SEPRISA', brandTextX, 24);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(mR, mG, mB);
  doc.text('SEGURIDAD Y PROTECCIÓN CIVIL', brandTextX, 29.5);

  doc.setDrawColor(bR, bG, bB);
  doc.setLineWidth(0.3);
  doc.line(leftX, 38, rightX, 38);

  // Kicker del ejercicio
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(aR, aG, aB);
  doc.text(`DOCUMENTO TÉCNICO / EJERCICIO ${opts.anio || '2026'}`, leftX, 53);

  // Título apilado grande
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(38);
  doc.setTextColor(pR, pG, pB);
  const titleLines = ['PROGRAMA', 'INTERNO DE', 'PROTECCIÓN', 'CIVIL'];
  let ty = 74;
  titleLines.forEach((line) => {
    doc.text(line, leftX, ty);
    ty += 16.5;
  });

  // Línea roja corporativa separadora
  doc.setFillColor(aR, aG, aB);
  doc.rect(leftX, ty - 6, 36, 1.8, 'F');

  // Nombre comercial y razón social
  let cy = ty + 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(23);
  doc.setTextColor(pR, pG, pB);
  const comLines = doc.splitTextToSize((opts.nombreComercial || 'ESTABLECIMIENTO').toUpperCase(), rightX - leftX);
  doc.text(comLines.slice(0, 2), leftX, cy, { lineHeightFactor: 1.18 });
  cy += comLines.slice(0, 2).length * 10 + 3;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(mR, mG, mB);
  const razLines = doc.splitTextToSize((opts.razonSocial || '').toUpperCase(), rightX - leftX);
  doc.text(razLines.slice(0, 2), leftX, cy, { lineHeightFactor: 1.25 });

  // Caja gris azulado (#EFF4F8) de Ubicación del Establecimiento
  const boxY = 192;
  const boxH = 34;
  doc.setFillColor(sR, sG, sB);
  doc.setDrawColor(bR, bG, bB);
  doc.setLineWidth(0.3);
  doc.rect(leftX, boxY, rightX - leftX, boxH, 'FD');

  // Acento lateral azul en la caja
  doc.setFillColor(pR, pG, pB);
  doc.rect(leftX, boxY, 2.5, boxH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(aR, aG, aB);
  doc.text('UBICACIÓN DEL ESTABLECIMIENTO', leftX + 8, boxY + 9);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(pR, pG, pB);
  const locStr = `${opts.municipio || 'Playa del Carmen'}, ${opts.estado || 'Quintana Roo'}`;
  doc.text(locStr, leftX + 8, boxY + 18.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(mR, mG, mB);
  doc.text(`Ejercicio ${opts.anio || '2026'}`, leftX + 8, boxY + 27);

  // Pie de portada
  doc.setDrawColor(bR, bG, bB);
  doc.line(leftX, pageH - 22, rightX, pageH - 22);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(pR, pG, pB);
  doc.text('PROGRAMA INTERNO DE PROTECCIÓN CIVIL', leftX, pageH - 14.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(mR, mG, mB);
  doc.text(`${(opts.nombreComercial || 'ESTABLECIMIENTO').toUpperCase()} / ${opts.anio || '2026'}`, leftX, pageH - 9.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(pR, pG, pB);
  doc.text('01', rightX, pageH - 10, { align: 'right' });
}
