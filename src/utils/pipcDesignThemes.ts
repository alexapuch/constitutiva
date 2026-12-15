import { jsPDF } from 'jspdf';

export type PIPCDesignId = 'clasico' | 'institucional';

export type PIPCInstitutionalSectionId =
  | 'criterios_riesgo_incendio'
  | 'senalizacion_colores'
  | 'senalizacion_contrastes'
  | 'senalizacion_formas'
  | 'senalizacion_rutas'
  | 'subprograma_auxilio'
  | 'incendio_extintores'
  | 'incendio_clases_fuego'
  | 'incendio_prevencion'
  | 'incendio_respuesta'
  | 'incendio_infografia'
  | 'evacuacion_procedimiento'
  | 'evacuacion_recomendaciones'
  | 'evacuacion_infografia'
  | 'auxilios_pas'
  | 'auxilios_evaluacion'
  | 'auxilios_soporte_vital'
  | 'auxilios_atragantamiento'
  | 'auxilios_rcp'
  | 'amenaza_bomba'
  | 'subprograma_recuperacion'
  | 'conclusiones_recomendaciones';

export const PIPC_INSTITUCIONAL_SECTIONS_PDF_URL = '/api/protected-assets/pipc-institucional-secciones.pdf';
export const PIPC_INSTITUCIONAL_ATLAS_PDF_URL = '/api/protected-assets/pipc-institucional-atlas.pdf';
export const PIPC_INSTITUCIONAL_SENALIZACION_V2_PDF_URL = '/api/protected-assets/pipc-institucional-senalizacion-v2.pdf';
export const PIPC_INSTITUCIONAL_PRIMEROS_AUXILIOS_COMP_URL =
  '/api/protected-assets/pipc-institucional-primeros-auxilios-comp.pdf';
export const PIPC_INSTITUCIONAL_PRIMEROS_AUXILIOS_V3_URL =
  '/api/protected-assets/pipc-institucional-primeros-auxilios-v3.pdf';
export const PIPC_INSTITUCIONAL_INCENDIO_EVAC_V5_URL =
  '/api/protected-assets/pipc-institucional-incendio-evacuacion-v5.pdf';

/**
 * Mapa 0-based de las 4 páginas actualizadas en V5 (incendio y evacuación).
 */
export const PIPC_INSTITUCIONAL_INCENDIO_EVAC_V5_MAP: Partial<
  Record<PIPCInstitutionalSectionId, number>
> = {
  incendio_prevencion: 0,
  incendio_infografia: 1,
  evacuacion_recomendaciones: 2,
  evacuacion_infografia: 3
};

/**
 * Mapa 1-based de las 22 secciones técnicas actualizadas dentro de
 * /pipc-institucional-secciones.pdf (independiente de la paginación dinámica).
 */
export const PIPC_INSTITUCIONAL_SECTION_PAGE_MAP: Record<PIPCInstitutionalSectionId, number> = {
  criterios_riesgo_incendio: 1,
  senalizacion_colores: 2,
  senalizacion_contrastes: 3,
  senalizacion_formas: 4,
  senalizacion_rutas: 5,
  subprograma_auxilio: 6,
  incendio_extintores: 7,
  incendio_clases_fuego: 8,
  incendio_prevencion: 9,
  incendio_respuesta: 10,
  incendio_infografia: 11,
  evacuacion_procedimiento: 12,
  evacuacion_recomendaciones: 13,
  evacuacion_infografia: 14,
  auxilios_pas: 15,
  auxilios_evaluacion: 16,
  auxilios_soporte_vital: 17,
  auxilios_atragantamiento: 18,
  auxilios_rcp: 19,
  amenaza_bomba: 20,
  subprograma_recuperacion: 21,
  conclusiones_recomendaciones: 22
};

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

export function drawInstitutionalWatermark(
  doc: jsPDF,
  watermarkDataUrl?: string | null
): void {
  if (!watermarkDataUrl) return;
  const pageW = doc.internal.pageSize.getWidth(); // 215.9
  const pageH = doc.internal.pageSize.getHeight(); // 279.4
  try {
    const wmW = 158;
    const wmH = 158;
    const fmt = watermarkDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
    doc.addImage(
      watermarkDataUrl,
      fmt,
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
  drawInstitutionalWatermark(doc, opts.watermarkDataUrl);

  // 2. Barra superior corporativa (rojo #A81F2B + azul #132949)
  doc.setFillColor(aR, aG, aB);
  doc.rect(0, 0, 34, 2.2, 'F');
  doc.setFillColor(pR, pG, pB);
  doc.rect(34, 0, pageW - 34, 2.2, 'F');

  // 3. Encabezado superior institucional
  const leftX = 13;
  const rightX = pageW - 13;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(pR, pG, pB);
  doc.text('SEPRISA', leftX, 10.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(mR, mG, mB);
  doc.text('PROGRAMA INTERNO DE PROTECCIÓN CIVIL', leftX + 23, 10.4);

  const topRightLabel = `${opts.anio || '2026'} / ${(opts.commercialName || 'ESTABLECIMIENTO').toUpperCase()}`;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(pR, pG, pB);
  doc.text(topRightLabel.slice(0, 48), rightX, 10.4, { align: 'right' });

  // Línea recta discreta debajo del encabezado
  doc.setDrawColor(bR, bG, bB);
  doc.setLineWidth(0.25);
  doc.line(leftX, 13.2, rightX, 13.2);

  // Kicker de sección debajo de la línea
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.6);
  doc.setTextColor(mR, mG, mB);
  doc.text((opts.sectionKicker || 'INFORMACIÓN GENERAL').toUpperCase(), leftX, 17.2);

  // 4. Pie de página institucional con acento rojo izquierdo
  doc.setDrawColor(bR, bG, bB);
  doc.setLineWidth(0.25);
  doc.line(leftX, pageH - 14.5, rightX, pageH - 14.5);
  doc.setFillColor(aR, aG, aB);
  doc.rect(leftX, pageH - 14.8, 18, 0.7, 'F');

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

  // Franja superior horizontal bicolor (rojo #A81F2B + azul #132949)
  doc.setFillColor(aR, aG, aB);
  doc.rect(0, 0, 44, 3.6, 'F');
  doc.setFillColor(pR, pG, pB);
  doc.rect(44, 0, pageW - 44, 3.6, 'F');

  const leftX = 15;
  const rightX = pageW - 15;

  // Encabezado con logotipo SEPRISA
  if (opts.logoDataUrl) {
    try {
      doc.addImage(opts.logoDataUrl, 'JPEG', leftX, 13, 13, 13, 'pipc_inst_logo', 'FAST');
    } catch {
      // ignore
    }
  }
  const brandTextX = opts.logoDataUrl ? leftX + 17 : leftX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(pR, pG, pB);
  doc.text('SEPRISA', brandTextX, 19.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(mR, mG, mB);
  doc.text('SEGURIDAD Y PROTECCIÓN CIVIL', brandTextX, 24.8);

  doc.setDrawColor(bR, bG, bB);
  doc.setLineWidth(0.28);
  doc.line(leftX, 34, rightX, 34);

  // Kicker del ejercicio
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(aR, aG, aB);
  doc.text(`DOCUMENTO TÉCNICO / EJERCICIO ${opts.anio || '2026'}`, leftX, 49);

  // Título apilado grande
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(32);
  doc.setTextColor(pR, pG, pB);
  const titleLines = ['PROGRAMA', 'INTERNO DE', 'PROTECCIÓN', 'CIVIL'];
  let ty = 67;
  titleLines.forEach((line) => {
    doc.text(line, leftX, ty);
    ty += 13.5;
  });

  // Barra divisora bicolor ancho completo (rojo izquierda + azul derecha)
  const divY = ty - 3;
  doc.setFillColor(aR, aG, aB);
  doc.rect(leftX, divY, 38, 1.4, 'F');
  doc.setFillColor(pR, pG, pB);
  doc.rect(leftX + 38, divY, rightX - leftX - 38, 1.4, 'F');

  // Nombre comercial y razón social
  let cy = divY + 14;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(21);
  doc.setTextColor(pR, pG, pB);
  const comLines = doc.splitTextToSize((opts.nombreComercial || 'ESTABLECIMIENTO').toUpperCase(), rightX - leftX);
  doc.text(comLines.slice(0, 2), leftX, cy, { lineHeightFactor: 1.18 });
  cy += comLines.slice(0, 2).length * 9 + 2;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11.5);
  doc.setTextColor(mR, mG, mB);
  const razLines = doc.splitTextToSize((opts.razonSocial || '').toUpperCase(), rightX - leftX);
  doc.text(razLines.slice(0, 2), leftX, cy, { lineHeightFactor: 1.25 });

  // Caja gris azulado (#EFF4F8) limpia de Ubicación del Establecimiento (sin borde ni franja lateral)
  const boxY = 178;
  const boxH = 32;
  doc.setFillColor(sR, sG, sB);
  doc.rect(leftX, boxY, rightX - leftX, boxH, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(mR, mG, mB);
  doc.text('UBICACIÓN DEL ESTABLECIMIENTO', leftX + 6, boxY + 8.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(pR, pG, pB);
  const locStr = `${opts.municipio || 'Playa del Carmen'}, ${opts.estado || 'Quintana Roo'}`;
  doc.text(locStr, leftX + 6, boxY + 17.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(mR, mG, mB);
  doc.text(`Ejercicio ${opts.anio || '2026'}`, leftX + 6, boxY + 25.5);

  // Franja inferior sólida azul oscuro (#132949) con acento superior rojo (#A81F2B)
  const footerTop = pageH - 22;
  doc.setFillColor(pR, pG, pB);
  doc.rect(0, footerTop, pageW, 22, 'F');
  doc.setFillColor(aR, aG, aB);
  doc.rect(0, footerTop, 40, 1.5, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(255, 255, 255);
  doc.text('PROGRAMA INTERNO DE PROTECCIÓN CIVIL', leftX, pageH - 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(203, 213, 225);
  doc.text(`${(opts.nombreComercial || 'ESTABLECIMIENTO').toUpperCase()}  /  ${opts.anio || '2026'}`, leftX, pageH - 6.8);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text('01', rightX, pageH - 8.5, { align: 'right' });
}
