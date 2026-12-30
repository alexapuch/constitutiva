import { PDFDocument, PDFPage, PDFImage, PDFEmbeddedPage, LineCapStyle, degrees, rgb } from 'pdf-lib';
import {
  BANK_PROFILES,
  BankPIPCData,
  BankPersonnelMember,
  DEFAULT_BANK_EXIT_DOORS,
  DEFAULT_BANK_INTERNAL_RISKS,
  PastedEvidenceImage,
  PlanLayerId,
  buildColindanciaDescription,
  computeBankFireRiskEvaluation,
  getEffectiveLayerElements,
  getEffectiveSimulacroSchedule,
  getRegisteredFixedPopulation,
  inferColindanciaRisk,
  syncInventoriesFromPlanElements,
  translatePlaceToSpanishCategory
} from './pipcBankTypes';
import { migrateLegacyBotiquinRecord } from './pipcBotiquines';
import { getMunicipalityContent, resolveMunicipalityId } from './bankMunicipalityProfiles';
import {
  BANK_ACTIVITIES_INSTITUTIONAL_TEXT,
  resolveMeetingPointHasSignage
} from './bankCatalogs';
import {
  appendDetailedAreasTable,
  renderContinuityPlanPages
} from './bankNewSections';
import {
  BANK_SIGNAL_PALETTE,
  renderBotiquinHighlightedCroquis,
  renderPlanLayerToDataUrl
} from './bankPlanRenderer';
import { generateCroquis250mDataUrl } from './generateCroquis250mImage';
import {
  BANAMEX_DARK_TEXT,
  BANAMEX_MUTED,
  BankFonts,
  PageTrackRef,
  cleanPdfText,
  createBanamexPage,
  drawCorporateTable,
  drawFittedImageInBox,
  drawParagraphs,
  drawSectionHeading,
  wrapTextLines,
  getThemePrimary,
  getThemeAccent,
  getThemeCardBg,
  getThemeBorder} from './bankPdfPrimitives';

export interface DynamicRenderCtx {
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
  embedImage: (dataUrl?: string) => Promise<PDFImage | null>;
}

function makeRef(
  outDoc: PDFDocument,
  fonts: BankFonts,
  sectionLabel: string,
  sucursalClean: string,
  ejercicioClean: string,
  v15HeaderEmbed?: PDFEmbeddedPage
): PageTrackRef {
  const first = createBanamexPage(outDoc, fonts, sectionLabel, sucursalClean, ejercicioClean, v15HeaderEmbed);
  return {
    page: first,
    y: 702,
    pages: [first],
    v15HeaderEmbed,
    headerMeta: { sectionLabel, sucursal: sucursalClean, ejercicio: ejercicioClean }
  };
}

/** Pág. 1 — Portada institucional Banamex V15 reconstruida limpia */
export function renderPortadaPage(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, sirhClean, ejercicioClean } = ctx;
  const page = outDoc.addPage([612, 792]);

  // Fondo superior e izquierdo teal corporativo Banamex (#004650)
  page.drawRectangle({ x: 0, y: 310, width: 612, height: 482, color: getThemePrimary() });
  // Franja roja Banamex (#d71946)
  page.drawRectangle({ x: 0, y: 302, width: 612, height: 8, color: getThemeAccent() });
  // Fondo inferior claro
  page.drawRectangle({ x: 0, y: 0, width: 612, height: 302, color: rgb(1, 1, 1) });

  // Marca Banamex y ejercicio
  page.drawText('Banamex', { x: 44, y: 724, size: 30, font: fonts.bold, color: rgb(1, 1, 1) });
  page.drawText(`DOCUMENTO TÉCNICO / EJERCICIO ${ejercicioClean}`, {
    x: 44,
    y: 660,
    size: 11,
    font: fonts.bold,
    color: rgb(0.82, 0.92, 0.94)
  });

  // Título principal
  page.drawText('PROGRAMA INTERNO DE', { x: 44, y: 585, size: 24, font: fonts.bold, color: rgb(1, 1, 1) });
  page.drawText('PROTECCIÓN CIVIL', { x: 44, y: 554, size: 24, font: fonts.bold, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: 44, y: 538, width: 88, height: 3.5, color: getThemeAccent() });

  // Nombre de sucursal y SIRH
  const sucLines = wrapTextLines(sucursalClean, fonts.bold, 20, 520);
  let sy = 486;
  for (const ln of sucLines.slice(0, 2)) {
    page.drawText(ln, { x: 44, y: sy, size: 20, font: fonts.bold, color: rgb(1, 1, 1) });
    sy -= 25;
  }
  page.drawText(`SIRH ${sirhClean}`, {
    x: 44,
    y: sy - 4,
    size: 16,
    font: fonts.bold,
    color: rgb(0.95, 0.85, 0.88)
  });

  page.drawText(cleanPdfText(data.razonSocial).toUpperCase(), {
    x: 44,
    y: 332,
    size: 9.5,
    font: fonts.bold,
    color: rgb(0.84, 0.92, 0.94)
  });

  // Tarjeta de ubicación del establecimiento
  page.drawRectangle({
    x: 44,
    y: 168,
    width: 524,
    height: 102,
    color: getThemeCardBg(),
    borderColor: getThemePrimary(),
    borderWidth: 1
  });
  page.drawRectangle({ x: 44, y: 168, width: 5, height: 102, color: getThemeAccent() });
  page.drawText('UBICACIÓN DEL ESTABLECIMIENTO', {
    x: 58,
    y: 248,
    size: 9,
    font: fonts.bold,
    color: getThemePrimary()
  });
  const domLines = wrapTextLines(data.domicilio || 'Domicilio por confirmar', fonts.bold, 10.5, 495);
  let dy = 228;
  for (const ln of domLines.slice(0, 2)) {
    page.drawText(ln, { x: 58, y: dy, size: 10.5, font: fonts.bold, color: BANAMEX_DARK_TEXT });
    dy -= 15;
  }
  page.drawText(`${cleanPdfText(data.municipio)}, ${cleanPdfText(data.estado)}`, {
    x: 58,
    y: 184,
    size: 10,
    font: fonts.regular,
    color: BANAMEX_MUTED
  });

  // Pie institucional de portada
  page.drawText(`Tel. institucional: ${data.telefonoInstitucional || '800 021 2345'}`, {
    x: 44,
    y: 72,
    size: 9,
    font: fonts.regular,
    color: BANAMEX_MUTED
  });
  page.drawText(`Elaboración: ${cleanPdfText(data.fechaElaboracion)}`, {
    x: 44,
    y: 56,
    size: 9,
    font: fonts.regular,
    color: BANAMEX_MUTED
  });
  return [page];
}

/** Págs. 8–9 — Datos Generales y Áreas del Establecimiento */
export function renderDatosGeneralesYAreas(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, domicilioFull, v15HeaderEmbed } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Datos de la empresa', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = 714;

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'IDENTIFICACIÓN Y DATOS GENERALES DEL ESTABLECIMIENTO',
    ref.y,
    'Información corporativa y particular de la sucursal bancaria.'
  );

  const regFixedPop = getRegisteredFixedPopulation(data);
  const fixedPopDisplay =
    regFixedPop > 0
      ? String(regFixedPop)
      : String(data.poblacionFija || '0').trim() || '0';
  const actText =
    data.descripcionActividades?.trim() && !/recepci[oó]n\s*y\s*entrega\s*de\s*efectivo/i.test(data.descripcionActividades)
      ? data.descripcionActividades.trim()
      : BANK_ACTIVITIES_INSTITUTIONAL_TEXT;

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Concepto', 'Información registrada'],
    [
      ['Nombre comercial', commercialName],
      ['Razón social', data.razonSocial],
      ['Giro / Actividad', data.giro],
      ['Descripción de actividades', actText],
      ['Domicilio completo', domicilioFull],
      ['Coordenadas geográficas', `${data.lat.toFixed(6)}, ${data.lng.toFixed(6)}`],
      ['Propietario del inmueble', data.propietario || 'Banco Nacional de México, S.A.'],
      ['Representante legal', data.representanteLegal],
      ...(data.incluirResponsableElaboracion
        ? [['Responsable de elaboración', data.responsableElaboracion || 'Jorge Humberto Meza Contreras']]
        : []),
      ['Teléfono institucional', data.telefonoInstitucional],
      ['Horario de operación', data.horario],
      ['Capacidad máxima / habitual', `${data.capacidadMaxima || '0'} personas / ${data.capacidadHabitual || '0'} personas`],
      ['Población fija / flotante', `${fixedPopDisplay} personas / ${data.poblacionFlotante || '0'} personas`],
      ['Superficie total / construida', `${data.superficieTotal || '0'} m² / ${data.superficieConstruida || '0'} m²`]
    ],
    [175, 349],
    { boldCol0: true, fontSize: 8.8 }
  );

  ref.y -= 2;
  appendDetailedAreasTable(outDoc, ref.pages, ref, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed);
  return ref.pages;
}

/** Pág. 10 — Evidencia general del establecimiento */
export async function renderEvidenciaGeneral(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Evidencia general', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'EVIDENCIA GENERAL DEL ESTABLECIMIENTO',
    ref.y,
    `Descripción operativa y registro fotográfico de las áreas autorizadas de ${commercialName}.`
  );

  ref.y = drawJustifiedBlock(
    ref.page,
    `La sucursal ${commercialName} (${data.razonSocial}) opera como institución de banca múltiple dedicada a la prestación de servicios financieros, atención a clientes, asesoría comercial, recepción y entrega de efectivo y trámites administrativos. Por disposiciones internas de seguridad bancaria que restringen la captura de imágenes en áreas restringidas o de resguardo de valores, la evidencia fotográfica interior se enfoca en las áreas autorizadas de atención: Entrada principal, Sala de espera, Ejecutivos y Cajas.`,
    44,
    ref.y,
    524,
    fonts.regular,
    10,
    13.8
  );
  ref.y -= 10;

  if (data.generalEvidenceImages.length === 0) {
    drawParagraphs(outDoc, ref, fonts, [
      'Las vistas exteriores y condiciones físicas de accesibilidad de la sucursal se documentan en las páginas subsecuentes.'
    ]);
    return ref.pages;
  }

  for (let i = 0; i < data.generalEvidenceImages.length; i += 2) {
    if (i > 0) {
      const nextP = createBanamexPage(outDoc, fonts, 'PREVENCIÓN | Evidencia general', sucursalClean, ejercicioClean, v15HeaderEmbed);
      ref.pages.push(nextP);
      ref.page = nextP;
      ref.y = 702;
    }
    const items = [data.generalEvidenceImages[i], data.generalEvidenceImages[i + 1]].filter(Boolean);
    let cy = ref.y - 6;
    for (const item of items) {
      const im = await embedImage(item.dataUrl);
      if (im) {
        drawFittedImageInBox(ref.page, im, 44, cy - 196, 524, 196);
      }
      const areaLabel = cleanPdfText(item.area || 'Área general');
      const descText = cleanPdfText(item.description || 'Área de atención al público de la sucursal bancaria.');
      const capLines = wrapTextLines(`${areaLabel} — ${descText}`, fonts.bold, 8.2, 524).slice(0, 2);
      capLines.forEach((ln, li) => {
        ref.page.drawText(ln, {
          x: 44,
          y: cy - 210 - li * 10.5,
          size: 8.2,
          font: li === 0 ? fonts.bold : fonts.regular,
          color: BANAMEX_DARK_TEXT
        });
      });
      cy -= 244;
    }
  }
  return ref.pages;
}

/** Págs. 11–12 — Diagnóstico y Características del Inmueble */
export function renderDiagnosticoInmueble(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Diagnóstico del inmueble', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'DIAGNÓSTICO Y CARACTERÍSTICAS PARTICULARES DEL INMUEBLE',
    ref.y,
    'Condiciones estructurales, de evacuación, aforo y sistemas de alertamiento verificados.'
  );

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Concepto', 'Condición registrada en la sucursal'],
    [
      ['Capacidad máxima estimada', `${data.capacidadMaxima || '0'} personas`],
      ['Número de niveles', `${data.numNiveles || '1'} nivel(es)`],
      ['Salidas al exterior', data.salidasDescripcion || `${data.numSalidas || '1'} salida(s) al exterior`],
      ['Escaleras interiores / exteriores', data.escalerasDescripcion || data.escalerasResumen || 'Sin escaleras interiores'],
      ['Sistemas de alarma y alertamiento', data.alarmasP12 || 'Alarma sonora/visual de emergencia']
    ],
    [185, 339],
    { boldCol0: true, fontSize: 9.5 }
  );

  return ref.pages;
}

/** Pág. 13 — Vista Satelital Georreferenciada */
export async function renderVistaSatelital(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, domicilioFull, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Vista satelital', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'VISTA SATELITAL DEL ESTABLECIMIENTO',
    ref.y,
    'Ubicación georreferenciada mediante coordenadas reales de la sucursal.'
  );

  const satIm = await embedImage(data.sateliteMapDataUrl || data.accessibilitySateliteExportUrl);
  if (satIm) {
    drawFittedImageInBox(ref.page, satIm, 44, ref.y - 340, 524, 340);
    ref.y -= 356;
  } else {
    drawParagraphs(outDoc, ref, fonts, ['Vista satelital pendiente de captura en el módulo de Google Maps.']);
  }

  const coordsText = `${(data.lat || 20.96737).toFixed(6)}, ${(data.lng || -89.592586).toFixed(6)}`;
  const x0 = 44;
  const colW = [274, 250];
  const headerH = 22;
  ref.page.drawRectangle({ x: x0, y: ref.y - headerH, width: 524, height: headerH, color: getThemePrimary() });
  ref.page.drawText('Identificación del inmueble', { x: x0 + 8, y: ref.y - 14.5, size: 9, font: fonts.bold, color: rgb(1, 1, 1) });
  ref.page.drawText('Simbología / referencia', { x: x0 + colW[0] + 8, y: ref.y - 14.5, size: 9, font: fonts.bold, color: rgb(1, 1, 1) });
  ref.y -= headerH;

  const rowH = 58;
  ref.page.drawRectangle({ x: x0, y: ref.y - rowH, width: colW[0], height: rowH, color: rgb(1, 1, 1), borderColor: getThemeBorder(), borderWidth: 0.6 });
  ref.page.drawRectangle({ x: x0 + colW[0], y: ref.y - rowH, width: colW[1], height: rowH, color: rgb(1, 1, 1), borderColor: getThemeBorder(), borderWidth: 0.6 });

  let ly = ref.y - 16;
  for (const ln of wrapTextLines(commercialName, fonts.bold, 8.6, colW[0] - 16)) {
    ref.page.drawText(ln, { x: x0 + 8, y: ly, size: 8.6, font: fonts.bold, color: BANAMEX_DARK_TEXT });
    ly -= 11.5;
  }
  for (const ln of wrapTextLines(domicilioFull, fonts.regular, 8.3, colW[0] - 16)) {
    ref.page.drawText(ln, { x: x0 + 8, y: ly, size: 8.3, font: fonts.regular, color: BANAMEX_DARK_TEXT });
    ly -= 11;
  }

  // Pin rojo sin marco, alineado arriba con la primera línea de texto
  const pinIm = await fetchMapImageWithFallback(ctx, null, '/senales/pin_ubicacion.png');
  const textX = pinIm ? x0 + colW[0] + 36 : x0 + colW[0] + 8;
  if (pinIm) {
    const pScale = Math.min(20 / pinIm.width, 26 / pinIm.height);
    const pw = pinIm.width * pScale;
    const ph = pinIm.height * pScale;
    ref.page.drawImage(pinIm, {
      x: x0 + colW[0] + 10 + (20 - pw) / 2,
      y: ref.y - 10 - ph,
      width: pw,
      height: ph
    });
  }
  const symMaxW = colW[1] - (pinIm ? 46 : 16);
  const runs: Array<{ text: string; bold?: boolean }> = [
    { text: 'Pin rojo:', bold: true },
    { text: 'indica la ubicación exacta de' },
    ...commercialName.split(/\s+/).filter(Boolean).map((w) => ({ text: w, bold: true })),
    { text: 'en la vista satelital.' }
  ];
  const richWords = runs.flatMap((r) =>
    r.text.split(/\s+/).filter(Boolean).map((w) => ({ w, font: r.bold ? fonts.bold : fonts.regular }))
  );
  const richLines: Array<{ items: typeof richWords }> = [];
  let curLine: typeof richWords = [];
  let curW = 0;
  const spaceW = fonts.regular.widthOfTextAtSize(' ', 8.2);
  for (const rw of richWords) {
    const ww = rw.font.widthOfTextAtSize(rw.w, 8.2);
    if (curLine.length > 0 && curW + spaceW + ww > symMaxW) {
      richLines.push({ items: curLine });
      curLine = [rw];
      curW = ww;
    } else {
      curLine.push(rw);
      curW += (curLine.length > 1 ? spaceW : 0) + ww;
    }
  }
  if (curLine.length > 0) richLines.push({ items: curLine });
  let sy = ref.y - 16;
  richLines.forEach((ln, idx) => {
    const isLast = idx === richLines.length - 1;
    const wordsW = ln.items.reduce((acc, it) => acc + it.font.widthOfTextAtSize(it.w, 8.2), 0);
    const gap = !isLast && ln.items.length > 1 ? Math.min(8.2 * 1.4, (symMaxW - wordsW) / (ln.items.length - 1)) : spaceW;
    let wx = textX;
    for (const it of ln.items) {
      ref.page.drawText(it.w, { x: wx, y: sy, size: 8.2, font: it.font, color: BANAMEX_DARK_TEXT });
      wx += it.font.widthOfTextAtSize(it.w, 8.2) + gap;
    }
    sy -= 11.5;
  });
  ref.y -= rowH;

  // Fila combinada azul con coordenadas centradas en blanco
  const coordBarH = 24;
  ref.page.drawRectangle({
    x: x0,
    y: ref.y - coordBarH,
    width: 524,
    height: coordBarH,
    color: getThemePrimary(),
    borderColor: getThemeBorder(),
    borderWidth: 0.6
  });
  const coordLabel = `COORDENADAS: ${coordsText}`;
  const cw = fonts.bold.widthOfTextAtSize(coordLabel, 9);
  ref.page.drawText(coordLabel, {
    x: x0 + (524 - cw) / 2,
    y: ref.y - 15.5,
    size: 9,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  });

  return ref.pages;
}

/** Pág. 14 — Fotografía Exterior (Fachada) */
export async function renderFachadaExterior(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, domicilioFull, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Fotografía exterior', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'FOTOGRAFÍA EXTERIOR DE LA SUCURSAL (FACHADA)',
    ref.y,
    'Identificación visual del frente del establecimiento y acceso principal.'
  );

  const facIm = await embedImage(data.facadePhotoDataUrl);
  if (facIm) {
    drawFittedImageInBox(ref.page, facIm, 44, ref.y - 335, 524, 335);
    ref.y -= 352;
  } else {
    drawParagraphs(outDoc, ref, fonts, ['Fotografía exterior pendiente de captura o carga manual.']);
  }

  const coordsText = `${(data.lat || 20.96737).toFixed(6)}, ${(data.lng || -89.592586).toFixed(6)}`;
  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Campo', 'Información'],
    [
      ['Nombre comercial', commercialName],
      ['Razón social', data.razonSocial],
      ['Dirección', domicilioFull],
      ['Coordenadas', coordsText],
      ['Referencia', 'Fachada principal y acceso de usuarios y personal']
    ],
    [150, 374],
    { boldCol0: true, fontSize: 8.6 }
  );
  return ref.pages;
}

/** Pág. 15 — Condiciones Físicas de Accesibilidad (Tabla 3 filas × 2 columnas) */
export async function renderAccesibilidadP15(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Accesibilidad para rescate', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'CONDICIONES FÍSICAS DE ACCESIBILIDAD PARA SERVICIOS DE RESCATE',
    ref.y,
    'Rutas de aproximación vehicular, fachada principal y entorno inmediato de la sucursal.'
  );

  const accessText = `El acceso a ${commercialName} se puede realizar ${
    data.calleAcceso1Confirmed && data.calleAcceso1
      ? `por la calle ${data.calleAcceso1}${
          data.calleAcceso2Confirmed && data.calleAcceso2 ? ` y la calle ${data.calleAcceso2}` : ''
        }.`
      : 'por las vialidades principales adyacentes.'
  }`;

  const rows: { imgUrl?: string; title: string; desc: string }[] = [
    {
      imgUrl: data.accessibilitySateliteExportUrl || data.sateliteMapDataUrl,
      title: '1. Vista satelital con rutas de acceso',
      desc: accessText
    },
    {
      imgUrl: data.facadePhotoDataUrl,
      title: '2. Fotografía exterior de la sucursal',
      desc: data.emergencyAccessNote
    },
    {
      imgUrl: data.surroundingsPhotoDataUrl,
      title: '3. Fotografía de los alrededores',
      desc: data.surroundingsCaption || 'Vista desde las afueras de la sucursal.'
    }
  ];

  // Header de tabla 3x2
  ref.page.drawRectangle({ x: 44, y: ref.y - 20, width: 524, height: 20, color: getThemePrimary() });
  ref.page.drawText('Evidencia gráfica', { x: 52, y: ref.y - 13.5, size: 8.8, font: fonts.bold, color: rgb(1, 1, 1) });
  ref.page.drawText('Descripción de accesibilidad', { x: 306, y: ref.y - 13.5, size: 8.8, font: fonts.bold, color: rgb(1, 1, 1) });
  ref.y -= 20;

  const rowH = 195;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowTop = ref.y;
    const rowBot = rowTop - rowH;
    ref.page.drawRectangle({
      x: 44,
      y: rowBot,
      width: 524,
      height: rowH,
      color: i % 2 === 0 ? rgb(1, 1, 1) : getThemeCardBg(),
      borderColor: getThemePrimary(),
      borderWidth: 0.6
    });
    ref.page.drawLine({ start: { x: 298, y: rowBot }, end: { x: 298, y: rowTop }, thickness: 0.6, color: getThemePrimary() });

    const im = await embedImage(r.imgUrl);
    if (im) {
      const boxX = 50;
      const boxY = rowBot + 8;
      const boxW = 240;
      const boxH = rowH - 16;
      drawFittedImageInBox(ref.page, im, boxX, boxY, boxW, boxH);
      // Si es la vista satelital y no hay imagen raster exportada con flechas,
      // dibujar las flechas rojas vectoriales en vivo sobre la imagen para que nunca desaparezcan.
      if (
        i === 0 &&
        !data.accessibilitySateliteExportUrl &&
        Array.isArray(data.accessibilityArrows) &&
        data.accessibilityArrows.length > 0
      ) {
        const scale = Math.min(boxW / im.width, boxH / im.height);
        const drawW = im.width * scale;
        const drawH = im.height * scale;
        const drawX = boxX + (boxW - drawW) / 2;
        const drawY = boxY + (boxH - drawH) / 2;
        for (const arr of data.accessibilityArrows) {
          const x1 = drawX + (arr.x1Pct / 100) * drawW;
          const y1 = drawY + drawH - (arr.y1Pct / 100) * drawH;
          const x2 = drawX + (arr.x2Pct / 100) * drawW;
          const y2 = drawY + drawH - (arr.y2Pct / 100) * drawH;
          const lw = Math.max(2.6, (arr.strokeWidth || 6) * 0.48);
          const angle = Math.atan2(y2 - y1, x2 - x1);
          const headLen = Math.max(7.5, lw * 2.5);
          const hx1 = x2 - headLen * Math.cos(angle - Math.PI / 6);
          const hy1 = y2 - headLen * Math.sin(angle - Math.PI / 6);
          const hx2 = x2 - headLen * Math.cos(angle + Math.PI / 6);
          const hy2 = y2 - headLen * Math.sin(angle + Math.PI / 6);

          // Borde blanco para contraste sobre vista satelital
          ref.page.drawLine({
            start: { x: x1, y: y1 },
            end: { x: x2, y: y2 },
            thickness: lw + 1.4,
            color: rgb(1, 1, 1),
            lineCap: LineCapStyle.Round
          });
          // Trazo rojo principal
          ref.page.drawLine({
            start: { x: x1, y: y1 },
            end: { x: x2, y: y2 },
            thickness: lw,
            color: rgb(0.86, 0.15, 0.15),
            lineCap: LineCapStyle.Round
          });
          // Punta triangular roja con contorno blanco
          const tipDx = x2 - (hx1 + hx2) / 2;
          const tipDy = y2 - (hy1 + hy2) / 2;
          const triPath = `M 0 0 L ${hx1 - x2} ${-(hy1 - y2)} L ${hx2 - x2} ${-(hy2 - y2)} Z`;
          void tipDx;
          void tipDy;
          ref.page.drawSvgPath(triPath, {
            x: x2,
            y: y2,
            color: rgb(0.86, 0.15, 0.15),
            borderColor: rgb(1, 1, 1),
            borderWidth: 0.7
          });
        }
      }
    } else {
      ref.page.drawText('Imagen pendiente en editor', { x: 95, y: rowBot + rowH / 2, size: 8.5, font: fonts.regular, color: BANAMEX_MUTED });
    }

    ref.page.drawText(r.title, { x: 308, y: rowTop - 20, size: 9.5, font: fonts.bold, color: getThemePrimary() });
    drawJustifiedWithBoldPhrase(
      ref.page,
      r.desc,
      [commercialName],
      308,
      rowTop - 38,
      250,
      fonts,
      9,
      13
    );
    ref.y -= rowH;
  }
  return ref.pages;
}

/** Pág. 16 — Entorno, 6 establecimientos cercanos, salidas, alarmas, niveles y escaleras */
export async function renderEntornoSalidasP16(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Entorno inmediato', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'ENTORNO INMEDIATO, NIVELES Y ESCALERAS',
    ref.y,
    'Establecimientos cercanos identificados y características operativas de evacuación.'
  );

  const validPlaces = (data.nearbySixPlaces || []).filter((pl) => Boolean(pl?.name && pl.name.trim()));
  const sixRows: string[][] =
    validPlaces.length > 0
      ? validPlaces.map((pl, i) => [String(i + 1), pl.name.trim(), pl.category || 'Comercio / Servicio'])
      : [['—', 'Sin establecimientos registrados', '—']];
  drawCorporateTable(outDoc, ref, fonts, ['#', 'Establecimiento cercano', 'Giro o categoría'], sixRows, [32, 312, 180], {
    boldCol0: true,
    fontSize: 8.5
  });

  const exitImg = await embedImage(data.exportedLayerImages.salidas_exterior);
  if (exitImg) {
    if (ref.y < 240) {
      const p2 = createBanamexPage(outDoc, fonts, 'PREVENCIÓN | Entorno inmediato', sucursalClean, ejercicioClean, v15HeaderEmbed);
      ref.pages.push(p2);
      ref.page = p2;
      ref.y = 702;
    }
    drawFittedImageInBox(ref.page, exitImg, 44, ref.y - 185, 255, 185);
    ref.page.drawText('Salidas hacia el exterior:', { x: 312, y: ref.y - 18, size: 9.5, font: fonts.bold, color: getThemePrimary() });
    const sLines = wrapTextLines(
      `El inmueble cuenta con ${data.numSalidas || '1'} salida(s) hacia el exterior del banco, identificada(s) en el croquis.`,
      fonts.regular,
      9,
      252
    );
    let ty = ref.y - 34;
    for (const ln of sLines) {
      ref.page.drawText(ln, { x: 312, y: ty, size: 9, font: fonts.regular, color: BANAMEX_DARK_TEXT });
      ty -= 12.5;
    }
    ref.page.drawText('Sistemas de alarma:', { x: 312, y: ty - 8, size: 9.5, font: fonts.bold, color: getThemePrimary() });
    ty -= 24;
    for (const ln of wrapTextLines(data.alarmasP16, fonts.regular, 8.5, 252)) {
      ref.page.drawText(ln, { x: 312, y: ty, size: 8.5, font: fonts.regular, color: BANAMEX_DARK_TEXT });
      ty -= 11.5;
    }
    ref.y -= 200;
  }

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Niveles del inmueble', 'Escaleras interiores y exteriores'],
    [[`${data.numNiveles || '1'} nivel(es)`, data.escalerasResumen || 'Sin escaleras']],
    [160, 364],
    { boldCol0: true, fontSize: 8.8 }
  );

  // Medidas de puertas y salidas (exterior e interior)
  const doorsForP16 =
    data.exitDoors && data.exitDoors.length > 0 ? data.exitDoors : DEFAULT_BANK_EXIT_DOORS;
  if (doorsForP16.length > 0) {
    drawCorporateTable(
      outDoc,
      ref,
      fonts,
      ['Puerta / Salida', 'Medidas (alto × ancho)', 'Ubicación / Características'],
      doorsForP16.map((d) => [
        d.name || 'Puerta / Salida',
        d.dimensions || 'Por verificar',
        d.swingAndType || d.signalAndStatus || '—'
      ]),
      [145, 165, 214],
      { boldCol0: true, fontSize: 8.3, rowPad: 4, minRowH: 16, headerH: 19, lineHFactor: 1.18 }
    );
  }

  // Fase 5 — Colindancias inmediatas del inmueble (mantener título, intro y las 4 filas SIEMPRE juntas en una misma hoja)
  const colData = data.colindancias;
  const colRow = (label: string, item?: { predio: string; giro: string; descripcion: string; riesgo: string }) => {
    const predio = item?.predio?.trim() || 'Por verificar en sitio';
    const giro = item?.giro?.trim() || '—';
    const matchSr = (data.surroundingRisks || []).find(
      (r) => r?.name && r.name.trim().toLowerCase() === predio.toLowerCase()
    );
    const rawRisk = item?.riesgo?.trim() || '';
    const inferred = inferColindanciaRisk(matchSr?.types || [], predio, giro);
    const riesgo =
      rawRisk && rawRisk.toLowerCase() !== 'bajo'
        ? rawRisk
        : matchSr?.riskLevel && matchSr.riskLevel.toLowerCase() !== 'bajo'
          ? matchSr.riskLevel
          : inferred !== 'Bajo'
            ? inferred
            : rawRisk || 'Bajo';

    const distMatch =
      String(matchSr?.distance || item?.descripcion || '').match(/(\d+)\s*(?:m|mts|metros)\b/i);
    const distM = distMatch ? parseInt(distMatch[1], 10) : undefined;
    const rawDesc = (item?.descripcion || '').trim();
    const isBadDesc =
      !rawDesc ||
      /sin riesgo aparente/i.test(rawDesc) ||
      /colinda al \w+ con \d+\.?$/i.test(rawDesc) ||
      /riesgo bajo de afectaci[oó]n directa/i.test(rawDesc) && riesgo.toLowerCase() !== 'bajo' ||
      /establecimiento tipo .* ubicado a \d+ metros/i.test(rawDesc) ||
      /predio o vialidad inmediata colindante/i.test(rawDesc);

    const desc = isBadDesc
      ? buildColindanciaDescription({ label, predio, giro, riesgo, distM })
      : rawDesc;

    return [label, predio, giro, desc, riesgo];
  };

  const colWidths = [62, 132, 92, 152, 86];
  const colRowsData = [
    colRow('Norte', colData?.norte),
    colRow('Sur', colData?.sur),
    colRow('Este', colData?.este),
    colRow('Oeste', colData?.oeste)
  ];
  const colIntroText =
    'La identificación de las colindancias permite reconocer las características de los predios, construcciones, vialidades y actividades que se desarrollan de manera inmediata alrededor del establecimiento, con la finalidad de identificar posibles condiciones de exposición y factores que puedan influir en la atención de una emergencia.';
  const introLinesEst = wrapTextLines(colIntroText, fonts.regular, 8.2, 524).length;
  const rowsHeightEst = colRowsData.reduce((sum, r) => {
    const maxLines = Math.max(
      ...r.map((cell, ci) => wrapTextLines(cleanPdfText(cell), ci === 0 ? fonts.bold : fonts.regular, 7.5, colWidths[ci] - 12).length),
      1
    );
    return sum + Math.max(22, maxLines * (7.5 * 1.32) + 12);
  }, 0);
  // heading (~40) + intro + gap (6) + table header (~28) + todas las filas + margen de seguridad (14)
  const totalColNeeded = 40 + introLinesEst * 11.4 + 6 + 28 + rowsHeightEst + 14;
  if (ref.y - totalColNeeded < 56) {
    const pCol = createBanamexPage(outDoc, fonts, 'PREVENCIÓN | Entorno inmediato', sucursalClean, ejercicioClean, v15HeaderEmbed);
    ref.pages.push(pCol);
    ref.page = pCol;
    ref.y = 706;
  } else {
    ref.y -= 8;
  }
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'COLINDANCIAS INMEDIATAS DEL INMUEBLE',
    ref.y,
    'Identificación de predios, construcciones, vialidades y actividades inmediatas.'
  );
  ref.y = drawJustifiedBlock(
    ref.page,
    colIntroText,
    44,
    ref.y,
    524,
    fonts.regular,
    8.2,
    11.4
  );
  ref.y -= 6;
  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Orientación', 'Predio, establecimiento o vialidad', 'Giro / actividad', 'Descripción de la colindancia', 'Condición de riesgo'],
    colRowsData,
    colWidths,
    { boldCol0: true, fontSize: 7.5 }
  );
  return ref.pages;
}

/** Pág. 17 — Zonas Principales */
export async function renderZonasPrincipalesP17(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, domicilioFull, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Zonas principales', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'UBICACIÓN DE ZONAS PRINCIPALES DE LA SUCURSAL',
    ref.y,
    'Plano arquitectónico con la distribución de áreas operativas, atención al público y tableros.'
  );

  const liveZonasUrl =
    (await renderPlanLayerToDataUrl(data, 'zonas_principales', 0)) ||
    data.exportedLayerImages.zonas_principales ||
    data.planLevels[0]?.imageDataUrl;
  const zImg = await embedImage(liveZonasUrl || undefined);
  const boxX = 44;
  const boxW = 524;
  const croquisH = 386;
  if (zImg) {
    ref.page.drawRectangle({
      x: boxX,
      y: ref.y - croquisH,
      width: boxW,
      height: croquisH,
      color: rgb(1, 1, 1),
      borderColor: getThemePrimary(),
      borderWidth: 0.9
    });
    const sc = Math.min((boxW - 6) / zImg.width, (croquisH - 6) / zImg.height);
    const dw = zImg.width * sc;
    const dh = zImg.height * sc;
    ref.page.drawImage(zImg, {
      x: boxX + (boxW - dw) / 2,
      y: ref.y - croquisH + (croquisH - dh) / 2,
      width: dw,
      height: dh
    });
    ref.y -= croquisH + 14;
  } else {
    drawParagraphs(outDoc, ref, fonts, ['Croquis de zonas principales pendiente de exportación en el Editor de Planos.']);
  }

  // Lista numerada de simbología tomada de las etiquetas colocadas en el plano (o las predeterminadas del banco)
  const placedLabels = Array.from(
    new Set(
      (data.planElements || [])
        .filter((el) => el.layer === 'zonas_principales' && el.kind === 'label' && el.label?.trim())
        .map((el) => el.label!.trim().toUpperCase())
    )
  );
  const symList =
    placedLabels.length > 0
      ? placedLabels
      : BANK_PROFILES[data.bankId]?.zoneLabels || [
          'CAJEROS AUTOMÁTICOS',
          'EJECUTIVOS',
          'SALA DE ESPERA',
          'CAJEROS',
          'PAPELERÍA',
          'ZONA COMUNICACIÓN',
          'BAÑOS',
          'COMEDOR',
          'TABLEROS ELÉCTRICOS'
        ];

  const leftW = 224;
  const rightW = boxW - leftW; // 300
  const hdrH = 24;
  const symCols = symList.length > 5 ? 2 : 1;
  const symRows = Math.ceil(symList.length / symCols);
  const symRowH = 22;
  const bodyH = Math.max(122, symRows * symRowH + 22);
  const tableH = hdrH + bodyH;
  const cardTop = ref.y;
  const cardBot = cardTop - tableH;

  // Contenedor principal corporativo Banamex
  ref.page.drawRectangle({
    x: boxX,
    y: cardBot,
    width: boxW,
    height: tableH,
    color: getThemeCardBg(),
    borderColor: getThemePrimary(),
    borderWidth: 0.9
  });
  // Encabezado teal + franja roja sutil
  ref.page.drawRectangle({ x: boxX, y: cardTop - hdrH, width: boxW, height: hdrH, color: getThemePrimary() });
  ref.page.drawRectangle({ x: boxX, y: cardTop - hdrH - 2, width: leftW, height: 2, color: getThemeAccent() });
  ref.page.drawLine({
    start: { x: boxX + leftW, y: cardTop },
    end: { x: boxX + leftW, y: cardBot },
    thickness: 0.8,
    color: getThemeBorder()
  });

  ref.page.drawText('DATOS DEL ESTABLECIMIENTO', {
    x: boxX + 12,
    y: cardTop - 15.5,
    size: 8.6,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  });
  ref.page.drawText('SIMBOLOGÍA DE ZONAS', {
    x: boxX + leftW + 14,
    y: cardTop - 15.5,
    size: 8.6,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  });

  // Columna izquierda: tarjeta de identificación estructurada
  let ly = cardTop - hdrH - 18;
  ref.page.drawText('SUCURSAL IDENTIFICADA', {
    x: boxX + 12,
    y: ly,
    size: 6.8,
    font: fonts.bold,
    color: getThemeAccent()
  });
  ly -= 12;
  for (const ln of wrapTextLines(cleanPdfText(commercialName), fonts.bold, 9.2, leftW - 24).slice(0, 2)) {
    ref.page.drawText(ln, { x: boxX + 12, y: ly, size: 9.2, font: fonts.bold, color: getThemePrimary() });
    ly -= 11.5;
  }
  ly -= 2;
  for (const ln of wrapTextLines(cleanPdfText(data.razonSocial), fonts.regular, 7.2, leftW - 24).slice(0, 2)) {
    ref.page.drawText(ln, { x: boxX + 12, y: ly, size: 7.2, font: fonts.regular, color: BANAMEX_MUTED });
    ly -= 9.5;
  }
  ly -= 4;
  ref.page.drawLine({
    start: { x: boxX + 12, y: ly },
    end: { x: boxX + leftW - 12, y: ly },
    thickness: 0.6,
    color: getThemeBorder()
  });
  ly -= 12;
  ref.page.drawText('DIRECCIÓN:', { x: boxX + 12, y: ly, size: 7.2, font: fonts.bold, color: getThemePrimary() });
  ly -= 10.5;
  for (const ln of wrapTextLines(cleanPdfText(domicilioFull), fonts.regular, 7.6, leftW - 24).slice(0, 3)) {
    ref.page.drawText(ln, { x: boxX + 12, y: ly, size: 7.6, font: fonts.regular, color: BANAMEX_DARK_TEXT });
    ly -= 10;
  }
  if (data.lat && data.lng) {
    ref.page.drawText(`Coord.: ${data.lat.toFixed(6)}, ${data.lng.toFixed(6)}`, {
      x: boxX + 12,
      y: cardBot + 10,
      size: 6.8,
      font: fonts.regular,
      color: BANAMEX_MUTED
    });
  }

  // Columna derecha: cuadrícula de badges numerados en verde petróleo Banamex
  const miniColW = (rightW - 24) / symCols;
  const gridStartY = cardTop - hdrH - 14 - (bodyH - 22 - symRows * symRowH) / 2;
  symList.forEach((lbl, idx) => {
    const col = symCols === 2 ? idx % 2 : 0;
    const row = symCols === 2 ? Math.floor(idx / 2) : idx;
    const ix = boxX + leftW + 12 + col * miniColW;
    const iy = gridStartY - row * symRowH;

    // Pill circular teal con número blanco
    const badgeSize = 15;
    ref.page.drawRectangle({
      x: ix,
      y: iy - badgeSize,
      width: badgeSize,
      height: badgeSize,
      color: getThemePrimary()
    });
    const numStr = String(idx + 1);
    const nw = fonts.bold.widthOfTextAtSize(numStr, 7.5);
    ref.page.drawText(numStr, {
      x: ix + (badgeSize - nw) / 2,
      y: iy - badgeSize + 4.8,
      size: 7.5,
      font: fonts.bold,
      color: rgb(1, 1, 1)
    });

    const maxLabelW = miniColW - badgeSize - 10;
    const lblText = cleanPdfText(lbl);
    let fs = 7.6;
    while (fs > 6.0 && fonts.bold.widthOfTextAtSize(lblText, fs) > maxLabelW) {
      fs -= 0.25;
    }
    ref.page.drawText(lblText, {
      x: ix + badgeSize + 6,
      y: iy - badgeSize + 4.8,
      size: fs,
      font: fonts.bold,
      color: BANAMEX_DARK_TEXT
    });
  });

  ref.y -= tableH + 10;
  return ref.pages;
}

/** Pág. 18 — Carta de Responsabilidad */
export async function renderCartaResponsabilidadP18(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, domicilioFull, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Carta de responsabilidad', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(ref.page, fonts, 'CARTA DE RESPONSABILIDAD', ref.y);

  const mContent = getMunicipalityContent(resolveMunicipalityId(data));
  const fechaUpper = cleanPdfText(data.fechaElaboracion || '').toUpperCase();
  const dateLine = `${cleanPdfText(mContent.displayName).toUpperCase()}, ${cleanPdfText(mContent.state).toUpperCase()}, A ${fechaUpper}`;
  const dw = fonts.bold.widthOfTextAtSize(dateLine, 9.5);
  ref.page.drawText(dateLine, {
    x: 568 - dw,
    y: ref.y - 6,
    size: 9.5,
    font: fonts.bold,
    color: BANAMEX_DARK_TEXT
  });
  ref.y -= 32;

  // Destinatario (Mérida intacto; Cancún incluye C. Johan Alejandro Hendricks Interián; Playa del Carmen usa autoridad municipal correspondiente)
  const addresseeLines = mContent.addresseeLines;
  for (const ln of addresseeLines) {
    ref.page.drawText(ln, {
      x: 44,
      y: ref.y,
      size: 9.5,
      font: fonts.bold,
      color: BANAMEX_DARK_TEXT
    });
    ref.y -= 13.5;
  }
  ref.y -= 14;

  const razonUpper = cleanPdfText(data.razonSocial || 'BANCO NACIONAL DE MÉXICO, S.A., INTEGRANTE DEL GRUPO FINANCIERO BANAMEX').toUpperCase();
  const commUpper = cleanPdfText(commercialName).toUpperCase();
  const giroUpper = cleanPdfText(data.giro || 'SERVICIOS PÚBLICOS DE BANCA Y CRÉDITO').toUpperCase();
  const domUpper = cleanPdfText(domicilioFull).toUpperCase();

  const paragraphs = [
    `POR MEDIO DE LA PRESENTE MANIFIESTO QUE LOS DATOS, INFORMES Y DOCUMENTACIÓN QUE INTEGRAN LA CARPETA DEL PROGRAMA INTERNO DE PROTECCIÓN CIVIL A NOMBRE DE "${razonUpper}", DE NOMBRE COMERCIAL "${commUpper}" Y GIRO COMERCIAL "${giroUpper}", CON DIRECCIÓN: ${domUpper}, SON VERÍDICOS.`,
    `CON BASE EN LOS LINEAMIENTOS DEL CENTRO NACIONAL DE PREVENCIÓN DE DESASTRES; NORMAS OFICIALES DE LA SECRETARÍA DE GOBERNACIÓN Y DEL SISTEMA NACIONAL DE PROTECCIÓN CIVIL (NOM-002-STPS-2010, NOM-003-SEGOB-2011 Y GUÍA TÉCNICA PARA LA ELABORACIÓN E INSTRUMENTACIÓN DEL PROGRAMA INTERNO DE PROTECCIÓN CIVIL, EMITIDA POR LA SEGOB); NORMAS OFICIALES DE LA SECRETARÍA DEL TRABAJO Y PREVISIÓN SOCIAL (NOM-001-STPS-2008, NOM-002-STPS-2010 Y NOM-026-STPS-2008); Y EL ${mContent.legalFrameworkUpper}`,
    'POR LO QUE SE EXTIENDE ESTA CARTA DE RESPONSABILIDAD, CONOCIENDO LOS ALCANCES QUE PUDIERA TENER EL DAR INFORMACIÓN FALSA O INEXACTA A UNA AUTORIDAD.',
    'ANEXO LA DOCUMENTACIÓN CORRESPONDIENTE PARA DAR CUMPLIMIENTO A LOS TRÁMITES RESPECTIVOS.'
  ];

  for (const para of paragraphs) {
    ref.y = drawJustifiedBlock(ref.page, para, 44, ref.y, 524, fonts.regular, 9.5, 14.2);
    ref.y -= 10;
  }

  ref.y -= 28;
  ref.page.drawText('ATENTAMENTE', {
    x: 44,
    y: ref.y,
    size: 9.5,
    font: fonts.bold,
    color: BANAMEX_DARK_TEXT
  });

  ref.y -= 78;
  const rep = cleanPdfText(data.representanteLegal || 'DAVID ALONSO FLORES MARES').toUpperCase();
  const subRep = 'REPRESENTANTE LEGAL';

  const isRaul = /\bRA[UÚ]L\b/i.test(rep);
  const repSigPath = isRaul ? '/firmas/firma_raul.png' : '/firmas/firma_david.png';
  const repSigUrl = await tryFetchImageAsDataUrl(repSigPath);
  const davidSigIm = await embedImage(repSigUrl || undefined);

  const drawTransparentSig = (img: PDFImage, x: number, y: number, maxW: number, maxH: number) => {
    const scale = Math.min(maxW / img.width, maxH / img.height);
    const dw = img.width * scale;
    const dh = img.height * scale;
    ref.page.drawImage(img, {
      x: x + (maxW - dw) / 2,
      y: y + (maxH - dh) / 2,
      width: dw,
      height: dh
    });
  };

  if (data.incluirResponsableElaboracion) {
    const jorgeSigUrl = await tryFetchImageAsDataUrl('/firmas/firma_jorge.png');
    const jorgeSigIm = await embedImage(jorgeSigUrl || undefined);

    // Dos firmas sin recuadro ni borde: Representante legal (izq.) y Responsable de elaboración (der.)
    if (davidSigIm) {
      drawTransparentSig(davidSigIm, 84, ref.y + 1, 160, 56);
    }
    ref.page.drawLine({ start: { x: 54, y: ref.y }, end: { x: 274, y: ref.y }, thickness: 1, color: BANAMEX_DARK_TEXT });
    const srw = fonts.bold.widthOfTextAtSize(subRep, 8.2);
    ref.page.drawText(subRep, { x: 164 - srw / 2, y: ref.y - 14, size: 8.2, font: fonts.bold, color: BANAMEX_DARK_TEXT });
    const rw = fonts.regular.widthOfTextAtSize(rep, 8.4);
    ref.page.drawText(rep, { x: 164 - rw / 2, y: ref.y - 26, size: 8.4, font: fonts.regular, color: getThemePrimary() });

    if (jorgeSigIm) {
      drawTransparentSig(jorgeSigIm, 359, ref.y + 1, 160, 68);
    }
    ref.page.drawLine({ start: { x: 316, y: ref.y }, end: { x: 562, y: ref.y }, thickness: 1, color: BANAMEX_DARK_TEXT });
    const subResp1 = 'RESPONSABLE DE LA COORDINACIÓN DE LA';
    const subResp2 = 'ACTUALIZACIÓN/ELABORACIÓN DEL PROGRAMA INTERNO';
    const resp = cleanPdfText(data.responsableElaboracion || 'JORGE HUMBERTO MEZA CONTRERAS').toUpperCase();
    const s1w = fonts.bold.widthOfTextAtSize(subResp1, 7.6);
    const s2w = fonts.bold.widthOfTextAtSize(subResp2, 7.4);
    const respW = fonts.regular.widthOfTextAtSize(resp, 8.2);
    ref.page.drawText(subResp1, { x: 439 - s1w / 2, y: ref.y - 14, size: 7.6, font: fonts.bold, color: BANAMEX_DARK_TEXT });
    ref.page.drawText(subResp2, { x: 439 - s2w / 2, y: ref.y - 24, size: 7.4, font: fonts.bold, color: BANAMEX_DARK_TEXT });
    ref.page.drawText(resp, { x: 439 - respW / 2, y: ref.y - 36, size: 8.2, font: fonts.regular, color: getThemePrimary() });
  } else {
    // Solo Representante legal (sin nombre ni firma de Jorge Humberto, sin recuadro)
    if (davidSigIm) {
      drawTransparentSig(davidSigIm, 221, ref.y + 1, 170, 60);
    }
    ref.page.drawLine({ start: { x: 176, y: ref.y }, end: { x: 436, y: ref.y }, thickness: 1, color: BANAMEX_DARK_TEXT });
    const srw = fonts.bold.widthOfTextAtSize(subRep, 8.8);
    ref.page.drawText(subRep, { x: 306 - srw / 2, y: ref.y - 15, size: 8.8, font: fonts.bold, color: BANAMEX_DARK_TEXT });
    const rw = fonts.regular.widthOfTextAtSize(rep, 9.2);
    ref.page.drawText(rep, { x: 306 - rw / 2, y: ref.y - 28, size: 9.2, font: fonts.regular, color: getThemePrimary() });
  }

  return ref.pages;
}

/** Pág. 34 — Cronograma Anual de Actividades (prellenado) */
export function renderCronogramaP34(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Cronograma de actividades', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    `CRONOGRAMA DE ACTIVIDADES ${ejercicioClean}`,
    ref.y,
    `Programación anual de actividades de prevención, capacitación, mantenimiento y simulacros de ${commercialName}.`
  );

  // Helper para extraer mes (0-11) de fechas YYYY-MM-DD o texto en español (ej. "16 jun 2026")
  const parseMonthIndex = (raw?: string): number | null => {
    if (!raw) return null;
    const s = String(raw).trim().toLowerCase();
    const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (iso) {
      const m = parseInt(iso[2], 10) - 1;
      return m >= 0 && m <= 11 ? m : null;
    }
    const dmy = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/.exec(s);
    if (dmy) {
      const m = parseInt(dmy[2], 10) - 1;
      return m >= 0 && m <= 11 ? m : null;
    }
    const names = [
      ['ene', 'jan'], ['feb'], ['mar'], ['abr', 'apr'], ['may'], ['jun'],
      ['jul'], ['ago', 'aug'], ['sep', 'set'], ['oct'], ['nov'], ['dic', 'dec']
    ];
    for (let i = 0; i < names.length; i++) {
      if (names[i].some((tok) => s.includes(tok))) return i;
    }
    return null;
  };

  // Meses reales de recarga de extintores (fallback Junio [5] si no se ha capturado fecha)
  const extMonthSet = new Set<number>();
  for (const ext of data.extinguishers || []) {
    const mi = parseMonthIndex(ext?.rechargeDate);
    if (mi !== null) extMonthSet.add(mi);
  }
  const extinguisherMonths = extMonthSet.size > 0 ? Array.from(extMonthSet).sort((a, b) => a - b) : [5];

  // Mes real de vencimiento / renovación de póliza de seguro (fallback Diciembre [11] si no se ha capturado)
  const polizaMonth = parseMonthIndex(data.polizaSeguroVencimiento);
  const insuranceMonths = polizaMonth !== null ? [polizaMonth] : [11];

  const months = [
    'ENERO',
    'FEBRERO',
    'MARZO',
    'ABRIL',
    'MAYO',
    'JUNIO',
    'JULIO',
    'AGOSTO',
    'SEPTIEMBRE',
    'OCTUBRE',
    'NOVIEMBRE',
    'DICIEMBRE'
  ];
  const allMonths = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const bimonthly = [0, 2, 4, 6, 8, 10];
  const semestral = [2, 8];

  // Sincronización unidireccional desde los cronogramas específicos intactos del machote V15:
  //   V15 P86 (Cronograma de capacitación) -> filas de capacitación en Cronograma general (P34)
  //   V15 P93 (Calendario de simulacros, fila "Simulacro general**") -> fila de simulacro en Cronograma general (P34)
  const capMonth =
    typeof data.capacitacionMonth === 'number' && data.capacitacionMonth >= 0 && data.capacitacionMonth <= 11
      ? data.capacitacionMonth
      : 4; // Mayo por defecto
  const CAPACITACION_P86_MONTHS = {
    capacitacionGeneral: [capMonth],
    prevencionIncendio: [capMonth],
    primerosAuxilios: [capMonth],
    evacuacionBusquedaRescate: [capMonth],
    platicasSeguridadPC: [capMonth]
  };
  const simulacroSched = getEffectiveSimulacroSchedule(data);
  const SIMULACRO_GENERAL_P93_MONTHS = simulacroSched.unionSimulacroMonths;

  const rows: { activity: string; active: number[]; evidence: string }[] = [
    { activity: 'INTEGRACIÓN DEL COMITÉ INTERNO DE PROTECCIÓN CIVIL', active: [4], evidence: 'REPORTE' },
    { activity: 'REVISIÓN DEL PROGRAMA INTERNO DE PROTECCIÓN CIVIL (CADA EJERCICIO DE SIMULACRO)', active: SIMULACRO_GENERAL_P93_MONTHS, evidence: 'REPORTE' },
    { activity: 'PLÁTICAS Y ACCIONES DE DIFUSIÓN REFERENTES A LA PROTECCIÓN CIVIL', active: bimonthly, evidence: 'EVIDENCIA FOTOGRÁFICA' },
    { activity: 'REVISIÓN DE LA INTEGRIDAD DEL INMUEBLE (1 VEZ AL AÑO)', active: [4], evidence: 'REPORTE' },
    { activity: 'REVISIÓN DE LA INSTALACIÓN ELÉCTRICA, INCLUYENDO LUCES DE EMERGENCIA (MENSUAL)', active: allMonths, evidence: 'REPORTE' },
    { activity: 'REVISIÓN DE RUTAS DE EVACUACIÓN Y SALIDAS DE EMERGENCIA (DIARIO)', active: allMonths, evidence: 'REPORTE' },
    { activity: 'REVISIÓN INSTALACIÓN SANITARIA (MENSUAL)', active: allMonths, evidence: 'REPORTE' },
    { activity: 'REVISIÓN DE EXTINTORES (MENSUAL)', active: allMonths, evidence: 'REPORTE' },
    { activity: 'REVISIÓN DE EQUIPO CONTRA INCENDIO Y PRIMEROS AUXILIOS (MENSUAL)', active: allMonths, evidence: 'REPORTE' },
    { activity: 'MANTENIMIENTO Y RECARGA DEL EQUIPO CONTRA INCENDIOS (ANUAL)', active: extinguisherMonths, evidence: 'REPORTE' },
    { activity: 'RECORRIDO DE SEGURIDAD EN EL INMUEBLE (BIMESTRAL)', active: bimonthly, evidence: 'REPORTE' },
    { activity: 'CAPACITACIÓN EN MATERIA DE PROTECCIÓN CIVIL A TODO EL PERSONAL (ANUAL)', active: CAPACITACION_P86_MONTHS.capacitacionGeneral, evidence: 'REPORTE' },
    { activity: 'CURSO DE PREVENCIÓN Y PROTECCIÓN CONTRA INCENDIO (ANUAL)', active: CAPACITACION_P86_MONTHS.prevencionIncendio, evidence: 'CONSTANCIAS' },
    { activity: 'CURSO DE PRIMEROS AUXILIOS (ANUAL)', active: CAPACITACION_P86_MONTHS.primerosAuxilios, evidence: 'CONSTANCIAS' },
    { activity: 'CURSO DE EVACUACIÓN, BÚSQUEDA Y RESCATE (ANUAL)', active: CAPACITACION_P86_MONTHS.evacuacionBusquedaRescate, evidence: 'CONSTANCIAS' },
    { activity: 'PLÁTICAS DE SEGURIDAD Y PROTECCIÓN CIVIL (ANUAL)', active: CAPACITACION_P86_MONTHS.platicasSeguridadPC, evidence: 'REPORTE' },
    { activity: 'SIMULACRO DE EMERGENCIA EN EL CENTRO DE TRABAJO, MANEJO DE LA EMERGENCIA Y EVACUACIÓN', active: SIMULACRO_GENERAL_P93_MONTHS, evidence: 'REPORTE' },
    { activity: 'REVISIÓN DE SEÑALES Y AVISOS (MENSUAL)', active: allMonths, evidence: 'REPORTE' },
    { activity: 'ACTUALIZACIÓN DE DIRECTORIO E INVENTARIO (SEMESTRAL)', active: semestral, evidence: 'REPORTE' },
    { activity: 'RENOVACIÓN PÓLIZA DE SEGURO', active: insuranceMonths, evidence: 'REPORTE' },
    { activity: 'MANTENIMIENTO DETECTORES DE HUMO (MENSUAL)', active: allMonths, evidence: 'REPORTE' }
  ];

  // Geometría de tabla (ancho total = 540 pt, x = 36)
  const startX = 36;
  const actW = 196;
  const mW = 18; // 12 * 18 = 216
  const respW = 62;
  const evidW = 66;
  const headerH = 58;
  const topY = ref.y - 4;
  // Color acorde a la identidad Banamex (verde petróleo suave-medio)
  const activeBlue = rgb(0.0, 0.42, 0.48);
  const borderGray = rgb(0.28, 0.34, 0.39);
  const zebraBg = rgb(0.95, 0.97, 0.98);

  // Fondo encabezado corporativo
  ref.page.drawRectangle({
    x: startX,
    y: topY - headerH,
    width: actW + mW * 12 + respW + evidW,
    height: headerH,
    color: getThemePrimary(),
    borderColor: borderGray,
    borderWidth: 0.6
  });

  // Título ACTIVIDAD
  const actHdrW = fonts.bold.widthOfTextAtSize('ACTIVIDAD', 7.2);
  ref.page.drawText('ACTIVIDAD', {
    x: startX + (actW - actHdrW) / 2,
    y: topY - headerH / 2 - 2.5,
    size: 7.2,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  });

  // Encabezados de meses rotados 90°
  for (let m = 0; m < 12; m++) {
    const mx = startX + actW + m * mW;
    ref.page.drawLine({
      start: { x: mx, y: topY },
      end: { x: mx, y: topY - headerH },
      thickness: 0.45,
      color: rgb(1, 1, 1)
    });
    const label = months[m];
    const lw = fonts.bold.widthOfTextAtSize(label, 5.7);
    ref.page.drawText(label, {
      x: mx + mW / 2 + 2.1,
      y: topY - headerH + Math.max(4, (headerH - lw) / 2),
      size: 5.7,
      font: fonts.bold,
      color: rgb(1, 1, 1),
      rotate: degrees(90)
    });
  }

  // Encabezados RESPONSABLE y EVIDENCIA DOCUMENTAL
  const respX = startX + actW + mW * 12;
  const evidX = respX + respW;
  ref.page.drawLine({ start: { x: respX, y: topY }, end: { x: respX, y: topY - headerH }, thickness: 0.5, color: rgb(1, 1, 1) });
  ref.page.drawLine({ start: { x: evidX, y: topY }, end: { x: evidX, y: topY - headerH }, thickness: 0.5, color: rgb(1, 1, 1) });
  const rwHdr = fonts.bold.widthOfTextAtSize('RESPONSABLE', 6);
  ref.page.drawText('RESPONSABLE', {
    x: respX + (respW - rwHdr) / 2,
    y: topY - headerH / 2 - 2,
    size: 6,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  });
  const e1 = 'EVIDENCIA';
  const e2 = 'DOCUMENTAL';
  ref.page.drawText(e1, {
    x: evidX + (evidW - fonts.bold.widthOfTextAtSize(e1, 6)) / 2,
    y: topY - headerH / 2 + 2.5,
    size: 6,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  });
  ref.page.drawText(e2, {
    x: evidX + (evidW - fonts.bold.widthOfTextAtSize(e2, 6)) / 2,
    y: topY - headerH / 2 - 6.5,
    size: 6,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  });

  // Filas de actividades
  let curY = topY - headerH;
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const actLines = wrapTextLines(cleanPdfText(r.activity), fonts.regular, 5.8, actW - 8);
    const evLines = wrapTextLines(cleanPdfText(r.evidence), fonts.regular, 5.5, evidW - 6);
    const rowH = Math.max(22, Math.max(actLines.length, evLines.length) * 7.6 + 6);
    const rowBg = i % 2 === 0 ? rgb(1, 1, 1) : zebraBg;

    // Celda ACTIVIDAD
    ref.page.drawRectangle({
      x: startX,
      y: curY - rowH,
      width: actW,
      height: rowH,
      color: rowBg,
      borderColor: borderGray,
      borderWidth: 0.45
    });
    const actBlockH = actLines.length * 7;
    let ay = curY - (rowH - actBlockH) / 2 - 5.2;
    for (const al of actLines) {
      ref.page.drawText(al, {
        x: startX + 4,
        y: ay,
        size: 5.8,
        font: fonts.regular,
        color: BANAMEX_DARK_TEXT
      });
      ay -= 7;
    }

    // 12 celdas de meses (líneas divisorias blancas en celdas rellenas para que nunca se pierdan)
    const activeSet = new Set(r.active);
    for (let m = 0; m < 12; m++) {
      const isFilled = activeSet.has(m);
      ref.page.drawRectangle({
        x: startX + actW + m * mW,
        y: curY - rowH,
        width: mW,
        height: rowH,
        color: isFilled ? activeBlue : rgb(1, 1, 1),
        borderColor: isFilled ? rgb(1, 1, 1) : borderGray,
        borderWidth: isFilled ? 1.0 : 0.45
      });
    }

    // Celda RESPONSABLE
    ref.page.drawRectangle({
      x: respX,
      y: curY - rowH,
      width: respW,
      height: rowH,
      color: rowBg,
      borderColor: borderGray,
      borderWidth: 0.45
    });

    // Celda EVIDENCIA DOCUMENTAL
    ref.page.drawRectangle({
      x: evidX,
      y: curY - rowH,
      width: evidW,
      height: rowH,
      color: rowBg,
      borderColor: borderGray,
      borderWidth: 0.45
    });
    const evBlockH = evLines.length * 6.8;
    let ey = curY - (rowH - evBlockH) / 2 - 5;
    for (const el of evLines) {
      const ew = fonts.bold.widthOfTextAtSize(el, 5.4);
      ref.page.drawText(el, {
        x: evidX + (evidW - ew) / 2,
        y: ey,
        size: 5.4,
        font: fonts.bold,
        color: BANAMEX_DARK_TEXT
      });
      ey -= 6.8;
    }

    curY -= rowH;
  }

  return ref.pages;
}

const BRIGADE_SPECIALTY_LABELS: Record<string, string> = {
  evacuacion: 'Evacuación de Inmuebles',
  busqueda_rescate: 'Búsqueda y Rescate',
  primeros_auxilios: 'Primeros Auxilios',
  incendios: 'Prevención y Combate de Incendios'
};

const BRIGADE_SPECIALTY_SHORT: Record<string, string> = {
  evacuacion: 'Enc. Evacuación',
  busqueda_rescate: 'Enc. Búsqueda y Rescate',
  primeros_auxilios: 'Enc. Primeros Auxilios',
  incendios: 'Enc. Incendios'
};

/** Pág. 24 — Organigrama UIPC y Conformación de Brigadas */
export function renderOrganigramaP24(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Organigrama UIPC', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'ORGANIGRAMA DE LA UNIDAD INTERNA DE PROTECCIÓN CIVIL',
    ref.y,
    data.brigadeMode === 'multifuncional'
      ? 'Estructura operativa bajo esquema de Brigada Multifuncional.'
      : 'Estructura operativa con Brigadas Independientes.'
  );

  const byRole = (r: string) =>
    data.personnel
      .filter((p) => p.brigadeRole === r)
      .map((p) => p.name)
      .filter(Boolean)
      .join(', ') || 'Por asignar';

  const hasAnySpecialty = data.personnel.some(
    (p) => p.specialtyBrigade && p.specialtyBrigade !== 'ninguna'
  );

  const formatMultiBrigadeRow = (targetSpecialties: string[]) => {
    const multiPool = data.personnel.filter((p) => p.brigadeRole === 'multifuncional' && p.name.trim());
    const leads = data.personnel.filter(
      (p) => p.name.trim() && p.specialtyBrigade && targetSpecialties.includes(p.specialtyBrigade)
    );
    if (leads.length === 0) {
      return multiPool.map((p) => p.name.trim()).join(', ') || 'Por asignar';
    }
    const leadIds = new Set(leads.map((l) => l.id));
    const leadLabels = leads.map((l) => {
      const sp = l.specialtyBrigade || '';
      const tag = targetSpecialties.length > 1
        ? BRIGADE_SPECIALTY_SHORT[sp] || 'Encargado'
        : 'Encargado';
      return `${l.name.trim()} (${tag})`;
    });
    const supportNames = multiPool
      .filter((p) => !leadIds.has(p.id))
      .map((p) => p.name.trim());
    if (supportNames.length === 0) return leadLabels.join(', ');
    return `${leadLabels.join(', ')}\nApoyo multibrigada: ${supportNames.join(', ')}`;
  };

  const titularName = (data.titularNombre || '').trim() || byRole('titular');
  const suplenteName = (data.suplenteNombre || '').trim() || byRole('suplente');
  const evacMembers =
    data.brigadeMode === 'multifuncional'
      ? formatMultiBrigadeRow(['evacuacion', 'busqueda_rescate'])
      : byRole('evacuacion');
  const auxMembers =
    data.brigadeMode === 'multifuncional'
      ? formatMultiBrigadeRow(['primeros_auxilios'])
      : byRole('primeros_auxilios');
  const fireMembers =
    data.brigadeMode === 'multifuncional'
      ? formatMultiBrigadeRow(['incendios'])
      : byRole('incendios');

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Cargo / Brigada UIPC', 'Responsable(s) designado(s)'],
    [
      ['Jefe de Inmueble / Titular UIPC', titularName],
      ['Suplente del Jefe de Inmueble', suplenteName],
      ['Brigada de Evacuación, Búsqueda y Rescate', evacMembers],
      ['Brigada de Primeros Auxilios', auxMembers],
      ['Brigada de Prevención y Combate de Incendios', fireMembers]
    ],
    [215, 309],
    { boldCol0: true, fontSize: 8.5 }
  );

  if (data.brigadeMode === 'multifuncional' && hasAnySpecialty) {
    ref.page.drawText(
      '*Todos los integrantes participan como brigada multifuncional; se destaca al encargado asignado de cada función.',
      { x: 44, y: ref.y - 2, size: 7, font: fonts.regular, color: BANAMEX_MUTED }
    );
    ref.y -= 12;
  }

  // Árbol visual del organigrama
  if (ref.y < 310) {
    const p2 = createBanamexPage(outDoc, fonts, 'PREVENCIÓN | Organigrama UIPC', sucursalClean, ejercicioClean);
    ref.pages.push(p2);
    ref.page = p2;
    ref.y = 702;
  }

  const drawNode = (
    cx: number,
    topY: number,
    w: number,
    h: number,
    title: string,
    linesInput: string[],
    fillCol: ReturnType<typeof rgb>
  ) => {
    const left = cx - w / 2;
    ref.page.drawRectangle({
      x: left,
      y: topY - h,
      width: w,
      height: h,
      color: rgb(1, 1, 1),
      borderColor: fillCol,
      borderWidth: 1.4
    });
    ref.page.drawRectangle({ x: left, y: topY - 17, width: w, height: 17, color: fillCol });
    let tSize = 7.4;
    while (tSize > 5.8 && fonts.bold.widthOfTextAtSize(title, tSize) > w - 10) tSize -= 0.3;
    const tw = fonts.bold.widthOfTextAtSize(title, tSize);
    ref.page.drawText(title, {
      x: cx - tw / 2,
      y: topY - 11.5,
      size: tSize,
      font: fonts.bold,
      color: rgb(1, 1, 1)
    });
    const lines = linesInput.filter(Boolean);
    const bodyLines = lines.length > 0 ? lines : ['Por asignar'];
    let ly = topY - 29;
    for (const ln of bodyLines) {
      let lSize = 7.4;
      while (lSize > 5.6 && fonts.regular.widthOfTextAtSize(ln, lSize) > w - 14) lSize -= 0.25;
      const lw = fonts.regular.widthOfTextAtSize(ln, lSize);
      ref.page.drawText(ln, {
        x: cx - lw / 2,
        y: ly,
        size: lSize,
        font: fonts.regular,
        color: BANAMEX_DARK_TEXT
      });
      ly -= 10.8;
    }
  };

  const splitNames = (s: string) => (s || 'Por asignar').split(/,\s*/).filter(Boolean).slice(0, 6);

  const topY = ref.y - 10;
  drawNode(306, topY, 290, 42, 'JEFE DE INMUEBLE / TITULAR UIPC', [titularName], getThemePrimary());
  ref.page.drawLine({ start: { x: 306, y: topY - 42 }, end: { x: 306, y: topY - 58 }, thickness: 1.3, color: getThemePrimary() });
  drawNode(306, topY - 58, 290, 42, 'SUPLENTE DEL JEFE DE INMUEBLE', [suplenteName], rgb(0.15, 0.25, 0.3));
  ref.page.drawLine({ start: { x: 306, y: topY - 100 }, end: { x: 306, y: topY - 120 }, thickness: 1.3, color: getThemePrimary() });

  if (data.brigadeMode === 'multifuncional') {
    const multiMembers = data.personnel.filter(
      (p) =>
        p.name.trim() &&
        (p.brigadeRole === 'multifuncional' ||
          (p.specialtyBrigade && p.specialtyBrigade !== 'ninguna'))
    );
    const multiLines = multiMembers.map((p) => {
      const sp = p.specialtyBrigade;
      if (sp && sp !== 'ninguna' && BRIGADE_SPECIALTY_LABELS[sp]) {
        return `${p.name.trim()} — Enc. ${BRIGADE_SPECIALTY_LABELS[sp]}`;
      }
      return p.name.trim();
    });
    const boxLines = multiLines.length > 0 ? multiLines : ['Por asignar'];
    const boxH = Math.max(82, 24 + boxLines.length * 10.8 + 10);
    drawNode(
      306,
      topY - 120,
      440,
      boxH,
      'BRIGADA MULTIFUNCIONAL (EVACUACIÓN · AUXILIOS · INCENDIOS)',
      boxLines,
      getThemeAccent()
    );
  } else {
    ref.page.drawLine({ start: { x: 132, y: topY - 120 }, end: { x: 480, y: topY - 120 }, thickness: 1.3, color: getThemePrimary() });
    const branches = [
      { cx: 132, title: 'EVACUACIÓN, BÚSQ. Y RESCATE', body: splitNames(evacMembers), col: rgb(0.09, 0.52, 0.28) },
      { cx: 306, title: 'PRIMEROS AUXILIOS', body: splitNames(auxMembers), col: rgb(0.08, 0.35, 0.65) },
      { cx: 480, title: 'PREVENCIÓN DE INCENDIOS', body: splitNames(fireMembers), col: getThemeAccent() }
    ];
    for (const b of branches) {
      ref.page.drawLine({ start: { x: b.cx, y: topY - 120 }, end: { x: b.cx, y: topY - 136 }, thickness: 1.3, color: getThemePrimary() });
      drawNode(b.cx, topY - 136, 154, 98, b.title, b.body, b.col);
    }
  }

  return ref.pages;
}

/** Pág. 36 — Directorio de Recursos Humanos */
export function renderDirectorioP36(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Directorio UIPC', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'DIRECTORIO DE RECURSOS HUMANOS Y BRIGADISTAS',
    ref.y,
    'Personal adscrito a la sucursal y teléfonos institucionales autorizados.'
  );

  const directoryRows: string[][] = [];
  if (data.titularNombre?.trim()) {
    directoryRows.push([
      data.titularPuesto || 'GERENTE / TITULAR UIPC',
      data.titularNombre.trim(),
      data.telefonoInstitucional,
      data.telefonoInstitucional
    ]);
  }
  if (data.suplenteNombre?.trim()) {
    directoryRows.push([
      data.suplentePuesto || 'SUPLENTE UIPC',
      data.suplenteNombre.trim(),
      data.telefonoInstitucional,
      data.telefonoInstitucional
    ]);
  }
  for (const per of data.personnel) {
    const spLabel =
      per.specialtyBrigade && per.specialtyBrigade !== 'ninguna'
        ? BRIGADE_SPECIALTY_LABELS[per.specialtyBrigade]
        : '';
    const baseRole = per.puesto || 'Brigadista';
    const roleCell = spLabel
      ? `${baseRole}\nMultibrigada asignada a ${spLabel}`
      : baseRole;
    directoryRows.push([
      roleCell,
      per.name || 'Por asignar',
      per.officePhone || data.telefonoInstitucional,
      per.authorizedPhone || data.telefonoInstitucional
    ]);
  }
  if (directoryRows.length === 0) {
    directoryRows.push(['Personal pendiente', 'Por asignar', data.telefonoInstitucional, data.telefonoInstitucional]);
  }

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Puesto / Rol', 'Nombre completo', 'Tel. oficina', 'Tel. autorizado'],
    directoryRows,
    [168, 176, 90, 90],
    { boldCol0: true, fontSize: 9.2 }
  );
  return ref.pages;
}

/** Pág. 37 — Inventario de Recursos Materiales (sin columna de foto; medidas estándar y cantidades desde croquis) */
export function renderRecursosMaterialesP37(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Recursos materiales', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'INVENTARIO DE RECURSOS MATERIALES DE EMERGENCIA',
    ref.y,
    'Equipos, señaléticas y recursos disponibles en la sucursal con medidas estándar de referencia.'
  );

  const synced = data.planElements.length > 0 ? syncInventoriesFromPlanElements(data.planElements, data) : null;
  const rawResourceRows =
    (synced?.resourceInventoryRows && synced.resourceInventoryRows.length > 0)
      ? synced.resourceInventoryRows
      : data.resourceInventoryRows;
  const mpHasSignage = resolveMeetingPointHasSignage(data);
  const resourceRows = rawResourceRows.filter(
    (r) => mpHasSignage || !/punto\s*de\s*reuni[oó]n/i.test(r.equipo || '')
  );

  const normalizeEq = (s: string) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const isLampRow = (name: string) => /lamparas?\s+de\s+emergencia/.test(normalizeEq(name));

  // Deduplicar posibles registros repetidos de lámpara de emergencia (singular/plural/acentos)
  const rows: string[][] =
    resourceRows.length > 0
      ? resourceRows
          .filter((r) => !/zonas\s+operativas\s+y\s+rutas\s+de\s+evacuaci/i.test(r.ubicacion || ''))
          .map((r) => [r.cantidad || '0', r.equipo || '—', r.ubicacion || '—', r.medida || '20 x 25 cm'])
      : [['0', 'Sin recursos registrados', '—', '—']];

  if (data.hasEmergencyLamps && (data.emergencyLamps?.length || 0) > 0) {
    const lamps = data.emergencyLamps!;
    const uniqueAreas = Array.from(
      new Set(lamps.map((l) => (l.area || '').trim()).filter(Boolean))
    );
    const areaLabel = uniqueAreas.length > 0 ? uniqueAreas.join(', ') : 'Por definir';
    const existingLampIdx = rows.findIndex((r) => isLampRow(r[1]));
    if (existingLampIdx >= 0) {
      // Sincronizar cantidad y ubicación real sin duplicar la fila
      rows[existingLampIdx] = [
        String(lamps.length),
        'Lámpara de emergencia',
        uniqueAreas.length > 0 ? areaLabel : rows[existingLampIdx][2],
        'Según equipo'
      ];
    } else {
      rows.push([
        String(lamps.length),
        'Lámpara de emergencia',
        areaLabel,
        'Según equipo'
      ]);
    }
  }

  drawCorporateTable(outDoc, ref, fonts, ['Cant.', 'Equipo / Recurso / Señalética', 'Ubicación / Área', 'Medidas estándar'], rows, [48, 206, 170, 100], {
    boldCol0: true,
    fontSize: 9.2
  });
  return ref.pages;
}

/** Págs. 45–46 — Matrices Editables de Riesgos (Naturales y Antropogénicos) */
export function renderMatricesRiesgos(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Matrices de riesgos', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'MATRICES DE IDENTIFICACIÓN DE AGENTES PERTURBADORES',
    ref.y,
    'Valoración regional y verificación particular de fenómenos naturales y antropogénicos.'
  );

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Categoría (Natural)', 'Fenómeno perturbador', 'Valor sucursal'],
    data.naturalMatrices.map((m) => [m.category, m.phenomenon, m.selectedValue]),
    [152, 268, 104],
    { boldCol0: true, fontSize: 9.0 }
  );

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Categoría (Antropogénica)', 'Fenómeno perturbador', 'Valor sucursal'],
    data.anthropogenicMatrices.map((m) => [m.category, m.phenomenon, m.selectedValue]),
    [152, 268, 104],
    { boldCol0: true, fontSize: 9.0 }
  );

  return ref.pages;
}

/** Págs. 54–55 — Determinación del Grado de Riesgo de Incendio */
export function renderRiesgoIncendio(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Riesgo de incendio', sucursalClean, ejercicioClean);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'DETERMINACIÓN DEL GRADO DE RIESGO DE INCENDIO (NOM-002-STPS-2010)',
    ref.y,
    `${data.razonSocial} · ${commercialName}`
  );

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Parámetro evaluado', 'Valor registrado'],
    [
      ['Superficie construida', `${data.superficieConstruida || '0'} m²`],
      ['Gases inflamables', `${data.fireGasLiters || '0'} litros`],
      ['Líquidos inflamables', `${data.fireFlammableLiqLiters || '0'} litros`],
      ['Líquidos combustibles', `${data.fireCombustibleLiqLiters || '0'} litros`],
      ['Sólidos combustibles', `${data.fireSolidsKg || '0'} kg`],
      ['Materiales pirofóricos o explosivos', `${data.firePyrophoricKg || '0'} kg`],
      ['RESULTADO DEL GRADO DE RIESGO', `RIESGO ${String(data.fireRiskGrade || 'Ordinario').toUpperCase()}`]
    ],
    [280, 244],
    { boldCol0: true, fontSize: 9.8 }
  );

  drawParagraphs(outDoc, ref, fonts, [
    'Evaluación generada con base en la superficie construida y el inventario de materiales combustibles e inflamables presentes en la sucursal.'
  ]);
  return ref.pages;
}

async function tryFetchImageAsDataUrl(url?: string): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/')) return url;
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function parseDateParts(raw?: string): { y: number; m: number; d: number } | null {
  const s = (raw || '').trim();
  if (!s) return null;
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (iso) return { y: Number(iso[1]), m: Number(iso[2]), d: Number(iso[3]) };
  const dmy = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
  if (dmy) return { y: Number(dmy[3]), m: Number(dmy[2]), d: Number(dmy[1]) };
  const months: Record<string, number> = {
    ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6,
    jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12
  };
  const es = /^(\d{1,2})\s+([a-záéíóú]{3,})\s+(\d{4})$/i.exec(s);
  if (es) {
    const mon = months[es[2].slice(0, 3).toLowerCase()];
    if (mon) return { y: Number(es[3]), m: mon, d: Number(es[1]) };
  }
  return null;
}

function formatDateDMY(raw?: string): string {
  const p = parseDateParts(raw);
  if (!p) return raw || '—';
  return `${String(p.d).padStart(2, '0')}/${String(p.m).padStart(2, '0')}/${p.y}`;
}

function computeNextRechargeDMY(rechargeDate?: string, fallback?: string): string {
  const p = parseDateParts(rechargeDate);
  if (p) {
    return `${String(p.d).padStart(2, '0')}/${String(p.m).padStart(2, '0')}/${p.y + 1}`;
  }
  if (fallback) return formatDateDMY(fallback);
  return '—';
}

/** Págs. 56–59 — Riesgos Circundantes (Croquis 200m + Tabla de riesgos + Evidencia fotográfica) */
export async function renderRiesgosCircundantes(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Riesgos circundantes', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = 714;
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'ANÁLISIS Y CROQUIS DE RIESGOS CIRCUNDANTES (RADIO >= 200 M)',
    ref.y,
    'Identificación georreferenciada de establecimientos y factores de riesgo externos.'
  ) + 6;

  // Generar siempre el croquis satelital recortado (solo mapa + lista de establecimientos + simbología, sin franjas negras)
  let croqDataUrl = data.croquis200mDataUrl;
  if (
    ctx.mapsApiKey &&
    typeof data.lat === 'number' &&
    typeof data.lng === 'number' &&
    !isNaN(data.lat) &&
    !isNaN(data.lng) &&
    data.lat !== 0 &&
    data.lng !== 0 &&
    Array.isArray(data.surroundingRisks) &&
    data.surroundingRisks.length > 0
  ) {
    try {
      const liveCroq = await generateCroquis250mDataUrl({
        lat: data.lat,
        lng: data.lng,
        places: data.surroundingRisks,
        mapsApiKey: ctx.mapsApiKey,
        bareMapAndLegend: true
      });
      if (liveCroq) croqDataUrl = liveCroq;
    } catch {
      // Fallback al croquis almacenado
    }
  }

  const croqIm = await embedImage(croqDataUrl);
  // Ajustado para aprovechar la página: croquis más amplio + tabla legible en una sola hoja
  const croqBoxH = 322;
  const croqBoxW = croqIm ? Math.min(524, Math.round(croqBoxH * (croqIm.width / Math.max(1, croqIm.height)))) : 464;
  const croqBoxX = 44 + (524 - croqBoxW) / 2;
  const croqBoxTop = ref.y;
  const croqBoxBot = croqBoxTop - croqBoxH;
  ref.page.drawRectangle({
    x: croqBoxX,
    y: croqBoxBot,
    width: croqBoxW,
    height: croqBoxH,
    color: rgb(1, 1, 1),
    borderColor: getThemePrimary(),
    borderWidth: 0.9
  });
  if (croqIm) {
    const scale = Math.min((croqBoxW - 4) / croqIm.width, (croqBoxH - 4) / croqIm.height);
    const dw = croqIm.width * scale;
    const dh = croqIm.height * scale;
    ref.page.drawImage(croqIm, {
      x: croqBoxX + (croqBoxW - dw) / 2,
      y: croqBoxBot + (croqBoxH - dh) / 2,
      width: dw,
      height: dh
    });
  } else {
    const ph = 'Croquis satelital pendiente — confirma coordenadas en el editor para generarlo.';
    const phW = fonts.regular.widthOfTextAtSize(ph, 8.5);
    ref.page.drawText(ph, {
      x: 306 - phW / 2,
      y: croqBoxBot + croqBoxH / 2,
      size: 8.5,
      font: fonts.regular,
      color: BANAMEX_MUTED
    });
  }
  ref.page.drawText(
    `Mapa satelital georreferenciado de riesgos circundantes (${data.lat.toFixed(6)}, ${data.lng.toFixed(6)}) — Radio de referencia >= 200 m.`,
    {
      x: 44,
      y: croqBoxBot - 10,
      size: 7.2,
      font: fonts.regular,
      color: BANAMEX_MUTED
    }
  );
  ref.y = croqBoxBot - 17;

  const rows =
    data.surroundingRisks.length > 0
      ? data.surroundingRisks.map((r, i) => {
          const catEs = translatePlaceToSpanishCategory(r.types, undefined, r.name);
          const descFull = r.riskDescription ? `${catEs}\n${r.riskDescription}` : catEs;
          const distStr = r.distance
            ? /\b(m|mts)\b/i.test(r.distance)
              ? r.distance
              : `${r.distance} m`
            : '—';
          return [
            String(i + 1),
            r.name || '—',
            descFull,
            distStr,
            r.riskLevel || 'Bajo'
          ];
        })
      : [['—', 'Sin riesgos circundantes registrados en el radio consultado', '—', '—', '—']];

  drawCorporateTable(outDoc, ref, fonts, ['#', 'Establecimiento / Factor', 'Categoría y descripción', 'Distancia', 'Nivel'], rows, [22, 122, 276, 54, 50], {
    boldCol0: true,
    fontSize: 8.1
  });

  // Evidencia fotográfica de establecimientos circundantes en tabla unificada de 2 columnas con recorte cover uniforme
  const withPhotos = (data.surroundingRisks || []).filter((r) => Boolean(r.photoUri));
  if (withPhotos.length > 0) {
    const cropCoverToRatio = async (srcDataUrl: string, targetAspect: number): Promise<string> => {
      try {
        const img = await new Promise<HTMLImageElement | null>((resolve) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => resolve(null);
          el.src = srcDataUrl;
        });
        if (!img || !img.width || !img.height) return srcDataUrl;
        const srcAspect = img.width / img.height;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;
        if (srcAspect > targetAspect) {
          // Foto más ancha: recortar lados
          sw = img.height * targetAspect;
          sx = (img.width - sw) / 2;
        } else if (srcAspect < targetAspect) {
          // Foto vertical / más alta: recortar arriba y abajo centrado
          sh = img.width / targetAspect;
          sy = (img.height - sh) / 2;
        }
        const outW = 800;
        const outH = Math.round(outW / targetAspect);
        const canvas = document.createElement('canvas');
        canvas.width = outW;
        canvas.height = outH;
        const cCtx = canvas.getContext('2d');
        if (!cCtx) return srcDataUrl;
        cCtx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
        const out = canvas.toDataURL('image/jpeg', 0.88);
        canvas.width = 0;
        canvas.height = 0;
        return out;
      } catch {
        return srcDataUrl;
      }
    };

    const resolvedItems: { name: string; catShort: string; dist: string; rawDataUrl: string }[] = [];
    for (const r of withPhotos) {
      const dataUrl = await tryFetchImageAsDataUrl(r.photoUri);
      if (!dataUrl) continue;
      const catFull = translatePlaceToSpanishCategory(r.types, undefined, r.name);
      const catShort = catFull.split('—')[0].trim().toUpperCase();
      const distStr = r.distance
        ? /\b(m|mts)\b/i.test(r.distance)
          ? r.distance
          : `${r.distance} m`
        : '';
      resolvedItems.push({
        name: (r.name || 'ESTABLECIMIENTO').toUpperCase(),
        catShort,
        dist: distStr,
        rawDataUrl: dataUrl
      });
    }

    if (resolvedItems.length > 0) {
      // Iniciar siempre la evidencia fotográfica de riesgos circundantes en su propia página
      const next = makeRef(outDoc, fonts, 'PREVENCIÓN | Riesgos circundantes', sucursalClean, ejercicioClean, v15HeaderEmbed);
      ref.pages.push(next.page);
      ref.page = next.page;
      ref.y = next.y;

      ref.y = drawSectionHeading(
        ref.page,
        fonts,
        'EVIDENCIA FOTOGRÁFICA DE RIESGOS CIRCUNDANTES',
        ref.y,
        'Registro visual de los establecimientos identificados alrededor de la sucursal.'
      );

      const tableX = 44;
      const tableW = 524;
      const pad = 4;
      const capH = 22;
      const numRows = Math.ceil(resolvedItems.length / 2);
      // Ajustar altura de fila para llenar la hoja armoniosamente (hasta 3 filas = 5-6 fotos)
      const availH = Math.max(220, ref.y - 54);
      const rowH = numRows <= 2 ? Math.min(255, Math.floor(availH / numRows)) : Math.min(196, Math.floor(availH / Math.min(3, numRows)));
      const imgH = rowH - capH - pad * 2;

      for (let i = 0; i < resolvedItems.length; i += 2) {
        if (ref.y - rowH < 48) {
          const nextP = makeRef(outDoc, fonts, 'PREVENCIÓN | Riesgos circundantes', sucursalClean, ejercicioClean, v15HeaderEmbed);
          ref.pages.push(nextP.page);
          ref.page = nextP.page;
          ref.y = nextP.y;
        }
        const chunk = resolvedItems.slice(i, i + 2);
        const isFullSpan = chunk.length === 1;
        const rowBot = ref.y - rowH;

        for (let j = 0; j < chunk.length; j++) {
          const item = chunk[j];
          const cellW = isFullSpan ? tableW : tableW / 2;
          const cellX = tableX + j * cellW;

          // Fondo teal unificado con bordes blancos nítidos (estilo tabla corporativa)
          ref.page.drawRectangle({
            x: cellX,
            y: rowBot,
            width: cellW,
            height: rowH,
            color: getThemePrimary(),
            borderColor: rgb(1, 1, 1),
            borderWidth: 1.8
          });

          const imgBoxW = cellW - pad * 2;
          const targetAspect = isFullSpan ? Math.min(2.2, imgBoxW / imgH) : imgBoxW / imgH;
          const croppedUrl = await cropCoverToRatio(item.rawDataUrl, targetAspect);
          const im = await embedImage(croppedUrl);
          if (im) {
            const drawW = isFullSpan ? Math.min(imgBoxW, imgH * targetAspect) : imgBoxW;
            const drawX = cellX + (cellW - drawW) / 2;
            ref.page.drawImage(im, {
              x: drawX,
              y: rowBot + capH + pad,
              width: drawW,
              height: imgH
            });
          }

          const rawCap = `${item.name} (${item.catShort})${item.dist ? ` · ${item.dist}` : ''}`;
          const capText = cleanPdfText(rawCap);
          const maxCapW = cellW - 14;
          let fontSize = 7.4;
          while (fontSize > 5.8 && fonts.bold.widthOfTextAtSize(capText, fontSize) > maxCapW) {
            fontSize -= 0.25;
          }
          const capW = fonts.bold.widthOfTextAtSize(capText, fontSize);
          ref.page.drawText(capText, {
            x: cellX + Math.max(6, (cellW - capW) / 2),
            y: rowBot + 8,
            size: fontSize,
            font: fonts.bold,
            color: rgb(1, 1, 1)
          });
        }

        ref.y -= rowH;
      }
    }
  }

  // Página dedicada: Croquis de situaciones de riesgo externo (Gas LP, postes eléctricos, manifestaciones, colisión)
  const hazardMarkers = data.externalHazardMarkers || [];
  if (hazardMarkers.length > 0) {
    const hzPage = makeRef(outDoc, fonts, 'PREVENCIÓN | Riesgos externos', sucursalClean, ejercicioClean, v15HeaderEmbed);
    ref.pages.push(hzPage.page);
    ref.page = hzPage.page;
    ref.y = hzPage.y;

    ref.y = drawSectionHeading(
      ref.page,
      fonts,
      'CROQUIS DE SITUACIONES DE RIESGO EXTERNO',
      ref.y,
      'Identificación visual de peligros externos alrededor de la sucursal (gas LP, postes eléctricos, manifestaciones y tránsito vehicular).'
    );

    const drawVectorHazardIcon = (pg: PDFPage, type: string, cx: number, cy: number, size: number) => {
      const r = size / 2;
      if (type === 'pin_sucursal') {
        // En pdf-lib drawSvgPath usa eje Y hacia abajo (SVG), por eso la punta inferior lleva +y
        pg.drawCircle({ x: cx, y: cy + r * 0.25, size: r * 0.62, color: rgb(0.86, 0.15, 0.15), borderColor: rgb(1, 1, 1), borderWidth: 1 });
        pg.drawSvgPath(`M 0 ${r * 0.95} L ${-r * 0.56} ${-r * 0.02} L ${r * 0.56} ${-r * 0.02} Z`, {
          x: cx,
          y: cy,
          color: rgb(0.86, 0.15, 0.15)
        });
        pg.drawCircle({ x: cx, y: cy + r * 0.25, size: r * 0.25, color: rgb(1, 1, 1) });
      } else if (type === 'riesgo_electrico') {
        // Triángulo con vértice hacia arriba (-y en SVG) y base plana abajo (+y)
        pg.drawSvgPath(`M 0 ${-r * 0.85} L ${r * 0.92} ${r * 0.78} L ${-r * 0.92} ${r * 0.78} Z`, {
          x: cx,
          y: cy,
          color: rgb(0.98, 0.8, 0.08),
          borderColor: rgb(0.1, 0.1, 0.1),
          borderWidth: 1
        });
        pg.drawSvgPath(`M ${r * 0.12} ${-r * 0.35} L ${-r * 0.28} ${r * 0.1} L ${r * 0.05} ${r * 0.1} L ${-r * 0.12} ${r * 0.62} L ${r * 0.32} ${-r * 0.02} L 0 ${-r * 0.02} Z`, {
          x: cx,
          y: cy,
          color: rgb(0.08, 0.08, 0.08)
        });
      } else if (type === 'gas_lp') {
        pg.drawRectangle({
          x: cx - r * 0.52,
          y: cy - r * 0.72,
          width: r * 1.04,
          height: r * 1.28,
          color: rgb(0.86, 0.15, 0.15),
          borderColor: rgb(1, 1, 1),
          borderWidth: 0.9
        });
        pg.drawRectangle({
          x: cx - r * 0.28,
          y: cy + r * 0.56,
          width: r * 0.56,
          height: r * 0.24,
          color: rgb(0.7, 0.1, 0.1)
        });
        const gTxt = 'GAS';
        const gw = fonts.bold.widthOfTextAtSize(gTxt, Math.max(4.5, size * 0.24));
        pg.drawText(gTxt, {
          x: cx - gw / 2,
          y: cy - r * 0.18,
          size: Math.max(4.5, size * 0.24),
          font: fonts.bold,
          color: rgb(1, 1, 1)
        });
      } else if (type === 'colision') {
        // Cono con punta hacia arriba (-y en SVG) y base plana apoyada sobre el rectángulo inferior
        pg.drawSvgPath(`M 0 ${-r * 0.85} L ${r * 0.65} ${r * 0.62} L ${-r * 0.65} ${r * 0.62} Z`, {
          x: cx,
          y: cy,
          color: rgb(0.97, 0.45, 0.09),
          borderColor: rgb(1, 1, 1),
          borderWidth: 0.8
        });
        pg.drawRectangle({ x: cx - r * 0.36, y: cy - r * 0.08, width: r * 0.72, height: r * 0.22, color: rgb(1, 1, 1) });
        pg.drawRectangle({ x: cx - r * 0.82, y: cy - r * 0.8, width: r * 1.64, height: r * 0.22, color: rgb(0.92, 0.35, 0.05) });
      } else {
        // manifestaciones
        pg.drawCircle({ x: cx, y: cy, size: r * 0.82, color: rgb(0.31, 0.27, 0.9), borderColor: rgb(1, 1, 1), borderWidth: 1 });
        pg.drawCircle({ x: cx - r * 0.3, y: cy + r * 0.18, size: r * 0.16, color: rgb(1, 1, 1) });
        pg.drawCircle({ x: cx + r * 0.3, y: cy + r * 0.18, size: r * 0.16, color: rgb(1, 1, 1) });
        pg.drawCircle({ x: cx, y: cy + r * 0.28, size: r * 0.2, color: rgb(0.99, 0.88, 0.28) });
        pg.drawRectangle({ x: cx - r * 0.52, y: cy - r * 0.36, width: r * 1.04, height: r * 0.34, color: rgb(1, 1, 1) });
      }
    };

    // Mapa satelital a todo lo ancho (4:3 exacto sin franjas blancas) + SIMBOLOGÍA de 2 columnas debajo
    const satUrl =
      data.sateliteMapDataUrl ||
      (ctx.mapsApiKey && data.lat && data.lng
        ? `https://maps.googleapis.com/maps/api/staticmap?center=${data.lat},${data.lng}&zoom=${data.sateliteZoom || 18}&size=640x480&scale=2&maptype=satellite&key=${ctx.mapsApiKey}`
        : undefined);
    const satData = satUrl ? await tryFetchImageAsDataUrl(satUrl) : null;
    const satIm = await embedImage(satData || undefined);

    const mapX = 44;
    const mapW = 524;
    const naturalRatio = satIm && satIm.width > 0 ? satIm.height / satIm.width : 0.75;
    const mapH = Math.min(396, Math.max(260, Math.round(mapW * naturalRatio)));
    const boxTop = ref.y - 4;
    const boxBot = boxTop - mapH;

    ref.page.drawRectangle({
      x: mapX,
      y: boxBot,
      width: mapW,
      height: mapH,
      color: rgb(1, 1, 1),
      borderColor: getThemePrimary(),
      borderWidth: 0.9
    });

    if (satIm) {
      // Llenar exactamente todo el recuadro de borde a borde
      ref.page.drawImage(satIm, {
        x: mapX + 2,
        y: boxBot + 2,
        width: mapW - 4,
        height: mapH - 4
      });

      for (const m of hazardMarkers) {
        const mx = mapX + 2 + (m.xPct / 100) * (mapW - 4);
        const my = boxBot + 2 + (mapH - 4) - (m.yPct / 100) * (mapH - 4);
        drawVectorHazardIcon(ref.page, m.type, mx, my, 26);
      }
    } else {
      const ph = 'Vista satelital pendiente en editor';
      const phw = fonts.regular.widthOfTextAtSize(ph, 9);
      ref.page.drawText(ph, { x: mapX + (mapW - phw) / 2, y: boxBot + mapH / 2, size: 9, font: fonts.regular, color: BANAMEX_MUTED });
    }

    // Tarjeta de SIMBOLOGÍA horizontal de 2 columnas debajo del mapa
    const legTop = boxBot - 12;
    const legW = 524;
    const hdrH = 22;
    const rowH = 44;
    const legendDefs: { type: string; text: string }[] = [
      { type: 'pin_sucursal', text: `UBICACIÓN ${cleanPdfText(data.sucursal || 'SUCURSAL').toUpperCase()}` },
      { type: 'riesgo_electrico', text: 'RIESGO ELÉCTRICO POR POSTES DE LUZ QUE PUEDEN CAER' },
      { type: 'manifestaciones', text: 'RIESGO DE MANIFESTACIONES POR INCONFORMIDADES' },
      { type: 'gas_lp', text: 'RIESGO FUGA / EXPLOSIÓN DE GAS LP' },
      { type: 'colision', text: 'RIESGO COLISIÓN EN CALLES CON TRÁNSITO FRECUENTE' }
    ];
    const numRows = Math.ceil(legendDefs.length / 2);
    const legH = hdrH + numRows * rowH;
    const legBot = legTop - legH;

    ref.page.drawRectangle({
      x: mapX,
      y: legBot,
      width: legW,
      height: legH,
      color: getThemeCardBg(),
      borderColor: getThemePrimary(),
      borderWidth: 0.8
    });
    ref.page.drawRectangle({ x: mapX, y: legTop - hdrH, width: legW, height: hdrH, color: getThemePrimary() });
    ref.page.drawText('SIMBOLOGÍA', { x: mapX + 12, y: legTop - 14.5, size: 9.5, font: fonts.bold, color: rgb(1, 1, 1) });

    for (let i = 0; i < legendDefs.length; i++) {
      const def = legendDefs[i];
      const r = Math.floor(i / 2);
      const isLastOdd = i === legendDefs.length - 1 && legendDefs.length % 2 === 1;
      const c = i % 2;
      const cw = isLastOdd ? legW : legW / 2;
      const cx = mapX + (isLastOdd ? 0 : c * cw);
      const cy = legTop - hdrH - r * rowH - rowH / 2;
      if (r > 0 && c === 0) {
        ref.page.drawLine({
          start: { x: mapX, y: legTop - hdrH - r * rowH },
          end: { x: mapX + legW, y: legTop - hdrH - r * rowH },
          thickness: 0.5,
          color: getThemeBorder()
        });
      }
      if (!isLastOdd && c === 1) {
        ref.page.drawLine({
          start: { x: cx, y: legTop - hdrH - r * rowH },
          end: { x: cx, y: legTop - hdrH - (r + 1) * rowH },
          thickness: 0.5,
          color: getThemeBorder()
        });
      }
      const iconX = isLastOdd ? mapX + 125 : cx + 26;
      drawVectorHazardIcon(ref.page, def.type, iconX, cy, 28);
      const txtMaxW = isLastOdd ? 290 : cw - 54;
      const tLines = wrapTextLines(def.text, fonts.bold, 7.6, txtMaxW).slice(0, 2);
      let ty = cy + ((tLines.length - 1) * 9) / 2 - 2.5;
      for (const tl of tLines) {
        ref.page.drawText(tl, { x: iconX + 24, y: ty, size: 7.6, font: fonts.bold, color: BANAMEX_DARK_TEXT });
        ty -= 9.5;
      }
    }
    ref.y = legBot - 12;
  }

  return ref.pages;
}

/** Pág. 60 — Croquis y análisis de riesgos internos */
export async function renderRiesgosInternosP60(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, domicilioFull, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Riesgos internos', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'RIESGOS INTERNOS',
    ref.y,
    'Localización de puntos eléctricos, equipos críticos y zonas de riesgo en el interior de la sucursal.'
  );

  const liveRiesgosUrl =
    (await renderPlanLayerToDataUrl(data, 'riesgos_internos', 0)) ||
    data.exportedLayerImages.riesgos_internos ||
    data.planLevels[0]?.imageDataUrl;
  const im = await embedImage(liveRiesgosUrl || undefined);
  if (im) {
    drawFittedImageInBox(ref.page, im, 44, ref.y - 295, 524, 295);
    ref.y -= 308;
  } else {
    drawParagraphs(outDoc, ref, fonts, ['Croquis de riesgos internos pendiente de exportación en el Editor de Planos.']);
  }

  const symText =
    'Señalética de Riesgo Eléctrico (precaución / alta tensión) y puntos de riesgo interno identificados en el croquis.';
  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Identificación del inmueble', 'Simbología / referencia'],
    [[`${commercialName} · ${domicilioFull}`, symText]],
    [274, 250],
    { boldCol0: true, fontSize: 8.2 }
  );

  ref.page.drawText('Descripción de las condiciones observadas y medidas preventivas:', {
    x: 44,
    y: ref.y,
    size: 9.2,
    font: fonts.bold,
    color: getThemePrimary()
  });
  ref.y -= 13;

  ref.y = drawJustifiedWithBoldPhrase(
    ref.page,
    `Durante la inspección interna de ${commercialName}, las áreas detectadas con mayor exposición a riesgo operativo son el Comedor, el Site (Zona de Comunicaciones) y los Tableros Eléctricos. Como medidas preventivas generales se establece mantener señalética de riesgo eléctrico visible, conservar libres de obstáculos los tableros y rutas de acceso, evitar la acumulación de papelería o materiales combustibles junto a fuentes de energía, realizar mantenimiento preventivo eléctrico periódico y verificar la cobertura con detectores de humo y extintores vigentes; el detalle particular por área se presenta en la tabla siguiente:`,
    [commercialName, 'Comedor', 'Site (Zona de Comunicaciones)', 'Tableros Eléctricos'],
    44,
    ref.y,
    524,
    fonts,
    8.5,
    11.8
  );
  ref.y -= 8;

  const existing = data.internalRisks && data.internalRisks.length > 0 ? data.internalRisks : [];
  const mergedRisks = [...DEFAULT_BANK_INTERNAL_RISKS.map((def) => {
    const found = existing.find((e) => e.area.toLowerCase().includes(def.area.split(' ')[0].toLowerCase()));
    return found || def;
  })];
  for (const r of existing) {
    if (!mergedRisks.some((m) => m.id === r.id || m.area.toLowerCase() === r.area.toLowerCase())) {
      mergedRisks.push(r);
    }
  }

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Área', 'Tipo de riesgo', 'Nivel', 'Descripción / medidas'],
    mergedRisks.map((r) => [r.area, r.riskType, r.level, r.description]),
    [100, 118, 48, 258],
    { boldCol0: true, fontSize: 7.9 }
  );

  return ref.pages;
}

/** Pág. 65 — Inventario de señalización e instructivos */
export async function renderSenalizacionP65(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Inventario señalización', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'INVENTARIO DE SEÑALIZACIÓN E INSTRUCTIVOS DE EMERGENCIA',
    ref.y,
    'Señaléticas informativas, preventivas, prohibitivas y de obligación instaladas en el inmueble.'
  );

  const synced = data.planElements.length > 0 ? syncInventoriesFromPlanElements(data.planElements, data) : null;
  const rawSigRows =
    (synced?.signalInventoryRows && synced.signalInventoryRows.length > 0)
      ? synced.signalInventoryRows
      : data.signalInventoryRows;
  const mpHasSignage = resolveMeetingPointHasSignage(data);
  const sigRows = rawSigRows.filter(
    (s) => mpHasSignage || !/punto\s*de\s*reuni[oó]n/i.test(s.typeOrNum || '')
  );

  const rows =
    sigRows.length > 0
      ? sigRows.map((s) => [s.quantity || '0', s.typeOrNum || '—', s.area || '—', s.dimensionsCm || '20 x 25 cm'])
      : [['0', 'Sin señaléticas registradas', '—', '—']];
  drawCorporateTable(outDoc, ref, fonts, ['Cant.', 'Tipo de señalética', 'Ubicación / Área', 'Dimensiones'], rows, [48, 200, 186, 90], {
    boldCol0: true,
    fontSize: 9.2
  });

  if (data.instructivosImages.length > 0) {
    const validImgs: PDFImage[] = [];
    for (const inst of data.instructivosImages) {
      const im = await embedImage(inst.dataUrl);
      if (im) validImgs.push(im);
    }
    if (validImgs.length > 0) {
      const descText =
        'Descripción y finalidad: Los instructivos de emergencia tienen como objetivo brindar al personal, clientes y visitantes orientación visual clara y accesible sobre las acciones básicas de prevención y respuesta ante situaciones de riesgo (como incendio, sismo, huracán o evacuación). Permiten identificar oportunamente los procedimientos de actuación, rutas de salida, ubicación de equipos contra incendio y puntos de reunión, contribuyendo a salvaguardar la integridad física de todas las personas dentro de la sucursal.';
      const descFontSize = 9.5;
      const descLineH = 13;
      const descLines = wrapTextLines(descText, fonts.regular, descFontSize, 524);
      const descH = descLines.length * descLineH + 10;
      const headingH = 34;
      const gap = 12;
      const cols = validImgs.length === 1 ? 1 : 2;
      const cellW = cols === 1 ? 524 : (524 - gap) / 2;
      const rowCount = Math.ceil(validImgs.length / cols);
      const defaultCellH = cols === 1 ? 260 : 230;
      const totalNeededDefault = headingH + rowCount * defaultCellH + (rowCount - 1) * gap + 12 + descH;

      // Si no cabe la sección completa (título + imágenes lado a lado + descripción) en el espacio restante,
      // moverla completa a una nueva página para que jamás se corte ni deje el texto huérfano.
      if (ref.y - totalNeededDefault < 62) {
        const p2 = createBanamexPage(outDoc, fonts, 'PREVENCIÓN | Instructivos', sucursalClean, ejercicioClean, v15HeaderEmbed);
        ref.pages.push(p2);
        ref.page = p2;
        ref.y = 702;
      }

      // Calcular alto máximo de fila para que todas las fotos + descripción quepan en 1 sola página
      const availForImgs = Math.max(120, ref.y - 62 - headingH - 12 - descH - (rowCount - 1) * gap);
      const cellH = Math.min(defaultCellH, Math.floor(availForImgs / rowCount));

      ref.y = drawSectionHeading(ref.page, fonts, 'INSTRUCTIVOS DE EMERGENCIA', ref.y);

      for (let i = 0; i < validImgs.length; i += cols) {
        const rowImgs = validImgs.slice(i, i + cols);
        for (let c = 0; c < rowImgs.length; c++) {
          const x =
            rowImgs.length === 1 && cols === 2
              ? 44 + (524 - cellW) / 2
              : 44 + c * (cellW + gap);
          drawFittedImageInBox(ref.page, rowImgs[c], x, ref.y - cellH, cellW, cellH);
        }
        ref.y -= cellH + gap;
      }

      drawParagraphs(outDoc, ref, fonts, [descText], descFontSize, descLineH);
    }
  }
  return ref.pages;
}

/** Tabla corporativa de 2 columnas para evidencia fotográfica (extintores, detectores de humo, etc.) */
async function drawTwoColumnPhotoEvidenceTable(
  outDoc: PDFDocument,
  ref: PageTrackRef,
  fonts: BankFonts,
  sectionLabel: string,
  sucursalClean: string,
  ejercicioClean: string,
  v15HeaderEmbed: PDFEmbeddedPage | undefined,
  headerTitle: string,
  images: PastedEvidenceImage[],
  embedImage: (dataUrl?: string) => Promise<PDFImage | null>,
  customCellH?: number
) {
  const valid = (images || []).filter((p) => Boolean(p.dataUrl));
  if (valid.length === 0) return;

  const tableX = 44;
  const tableW = 524;
  const colW = tableW / 2; // 262 pt
  const headerH = 22;
  const cellH = customCellH ?? 190;
  const pad = 8;

  const drawHeader = () => {
    ref.page.drawRectangle({
      x: tableX,
      y: ref.y - headerH,
      width: tableW,
      height: headerH,
      color: getThemePrimary(),
      borderColor: BANAMEX_DARK_TEXT,
      borderWidth: 0.7
    });
    const txt = cleanPdfText(headerTitle.toUpperCase());
    const tw = fonts.bold.widthOfTextAtSize(txt, 9.5);
    ref.page.drawText(txt, {
      x: tableX + (tableW - tw) / 2,
      y: ref.y - 14.5,
      size: 9.5,
      font: fonts.bold,
      color: rgb(1, 1, 1)
    });
    ref.y -= headerH;
  };

  if (ref.y - (headerH + cellH) < 65) {
    const next = makeRef(outDoc, fonts, sectionLabel, sucursalClean, ejercicioClean, v15HeaderEmbed);
    ref.pages.push(next.page);
    ref.page = next.page;
    ref.y = next.y;
  } else {
    ref.y -= 10;
  }

  drawHeader();

  for (let i = 0; i < valid.length; i += 2) {
    if (ref.y - cellH < 65) {
      const next = makeRef(outDoc, fonts, sectionLabel, sucursalClean, ejercicioClean, v15HeaderEmbed);
      ref.pages.push(next.page);
      ref.page = next.page;
      ref.y = next.y;
      drawHeader();
    }

    // Si la fila solo tiene 1 foto (ej. 1 sola foto en Punto de reunión o foto impar), usar ancho completo centrado
    const isSingleInRow = !valid[i + 1];
    const rowCols = isSingleInRow ? 1 : 2;
    const thisColW = isSingleInRow ? tableW : colW;
    for (let j = 0; j < rowCols; j++) {
      const cx = tableX + j * thisColW;
      ref.page.drawRectangle({
        x: cx,
        y: ref.y - cellH,
        width: thisColW,
        height: cellH,
        color: rgb(1, 1, 1),
        borderColor: BANAMEX_DARK_TEXT,
        borderWidth: 0.7
      });

      const item = valid[i + j];
      if (!item) continue;
      const pic = await embedImage(item.dataUrl);
      if (pic) {
        const innerW = thisColW - pad * 2;
        const innerH = cellH - pad * 2;
        const sc = Math.min(innerW / pic.width, innerH / pic.height);
        const dw = pic.width * sc;
        const dh = pic.height * sc;
        ref.page.drawImage(pic, {
          x: cx + (thisColW - dw) / 2,
          y: ref.y - cellH + (cellH - dh) / 2,
          width: dw,
          height: dh
        });
      }
    }

    ref.y -= cellH;
  }
  ref.y -= 10;
}

const SIGNAL_MEANINGS: Record<string, string> = {
  extintor: 'Ubicación de extintor portátil contra incendio listo para uso.',
  detector_humo: 'Dispositivo de detección temprana de humo o incendio.',
  botiquin: 'Equipo de primeros auxilios para atención inmediata de lesiones.',
  ruta_evacuacion: 'Indica la dirección del flujo hacia la salida de emergencia.',
  ruta_evacuacion_izq: 'Indica la dirección del flujo hacia la salida de emergencia.',
  salida_emergencia: 'Puerta o vía autorizada de evacuación hacia zona segura.',
  no_fumar: 'Prohibición permanente de fumar para evitar fuentes de ignición.',
  no_pasar: 'Acceso restringido únicamente a personal autorizado.',
  que_hacer_emergencia: 'Instructivo visual de actuación ante sismo o incendio.',
  riesgo_electrico: 'Zona con tableros o instalaciones eléctricas energizadas.',
  punto_reunion: 'Área segura externa para concentración y conteo del personal.',
  zona_segura: 'Zona de menor riesgo al interior del inmueble para resguardo temporal ante sismo u otra emergencia.',
  lampara_emergencia: 'Dispositivo de iluminación autónoma que facilita la identificación de las rutas de evacuación y salidas de emergencia ante una interrupción del suministro eléctrico.'
};

/** Dibuja el cuadro de simbología (ícono + significado) para las señaléticas de una capa específica */
export async function drawLayerSymbologyBox(
  ctx: DynamicRenderCtx,
  ref: PageTrackRef,
  sectionLabel: string,
  signalTypes: string[],
  compact = false,
  singleColumn = false
): Promise<void> {
  const { outDoc, fonts, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  const uniqueTypes = Array.from(new Set(signalTypes.filter((t) => Boolean(SIGNAL_MEANINGS[t]))));
  if (uniqueTypes.length === 0) return;

  const cols = singleColumn || uniqueTypes.length <= 3 ? 1 : 2;
  const headerH = compact ? 18 : 24;
  const rowH = compact ? 38 : cols === 1 ? (uniqueTypes.length >= 4 ? 48 : 54) : 48;
  const iconSize = compact ? 28 : cols === 1 ? (uniqueTypes.length >= 4 ? 38 : 42) : 36;
  const labelSize = compact ? 9.2 : cols === 1 ? 10.5 : 9.4;
  const meaningSize = compact ? 7.8 : cols === 1 ? 9.0 : 8.0;
  const rowsCount = Math.ceil(uniqueTypes.length / cols);
  const boxH = headerH + rowsCount * rowH;

  if (ref.y - boxH < 52) {
    const next = makeRef(outDoc, fonts, sectionLabel, sucursalClean, ejercicioClean, v15HeaderEmbed);
    ref.pages.push(next.page);
    ref.page = next.page;
    ref.y = next.y;
  }

  const topY = ref.y;
  // Encabezado SIMBOLOGÍA
  ref.page.drawRectangle({ x: 44, y: topY - headerH, width: 524, height: headerH, color: getThemePrimary() });
  ref.page.drawText('SIMBOLOGÍA', {
    x: 54,
    y: topY - 16,
    size: 10.5,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  });

  const colW = 524 / cols;
  for (let i = 0; i < uniqueTypes.length; i++) {
    const st = uniqueTypes[i];
    const pal = BANK_SIGNAL_PALETTE.find((s) => s.type === st);
    const r = Math.floor(i / cols);
    const c = i % cols;
    const cellX = 44 + c * colW;
    const cellTop = topY - headerH - r * rowH;
    const cellBot = cellTop - rowH;

    ref.page.drawRectangle({
      x: cellX,
      y: cellBot,
      width: colW,
      height: rowH,
      color: r % 2 === 0 ? rgb(1, 1, 1) : getThemeCardBg(),
      borderColor: getThemeBorder(),
      borderWidth: 0.6
    });

    if (pal?.imgUrl) {
      const dataUrl = await tryFetchImageAsDataUrl(pal.imgUrl);
      const iconIm = await embedImage(dataUrl || undefined);
      if (iconIm) {
        const sc = Math.min(iconSize / iconIm.width, iconSize / iconIm.height);
        const dw = iconIm.width * sc;
        const dh = iconIm.height * sc;
        ref.page.drawImage(iconIm, {
          x: cellX + 8 + (iconSize - dw) / 2,
          y: cellBot + (rowH - dh) / 2,
          width: dw,
          height: dh
        });
      }
    }

    const label = cleanPdfText(pal?.label || st.toUpperCase());
    const meaning = cleanPdfText(SIGNAL_MEANINGS[st] || '');
    const textX = cellX + iconSize + 16;
    const textMaxW = colW - iconSize - 24;
    const mLines = wrapTextLines(meaning, fonts.regular, meaningSize, textMaxW).slice(0, 2);
    const totalTxtH = labelSize + 4 + mLines.length * (meaningSize + 2);
    const txtTop = cellTop - (rowH - totalTxtH) / 2 - labelSize + 1.5;

    ref.page.drawText(label, {
      x: textX,
      y: txtTop,
      size: labelSize,
      font: fonts.bold,
      color: getThemePrimary()
    });
    mLines.forEach((ml, li) => {
      ref.page.drawText(ml, {
        x: textX,
        y: txtTop - (meaningSize + 4) - li * (meaningSize + 2),
        size: meaningSize,
        font: fonts.regular,
        color: BANAMEX_DARK_TEXT
      });
    });
  }

  ref.y = topY - boxH - 12;
}

/** Croquis genérico de capa (P66, P71, P74, P78, P79) */
export async function renderCroquisLayerPage(
  ctx: DynamicRenderCtx,
  sectionLabel: string,
  title: string,
  subtitle: string,
  layerImgUrl?: string,
  extraTable?: { headers: string[]; rows: string[][]; colWidths: number[] },
  extraPhotos?: { images: PastedEvidenceImage[]; heading: string; subtitle?: string },
  options?: {
    layerId?: PlanLayerId;
    symbologyTypes?: string[];
    compactSinglePage?: boolean;
    singleColumnSymbology?: boolean;
    compactSymbology?: boolean;
    croquisHeight?: number;
    tightTablePadding?: boolean;
  }
): Promise<PDFPage[]> {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  const compact = Boolean(options?.compactSinglePage);
  const compactSym = compact || Boolean(options?.compactSymbology);
  const ref = makeRef(outDoc, fonts, sectionLabel, sucursalClean, ejercicioClean, v15HeaderEmbed);
  if (compact || options?.compactSymbology) ref.y = 716;
  ref.y = drawSectionHeading(ref.page, fonts, title, ref.y, subtitle) + (compact || options?.compactSymbology ? 6 : 0);

  const im = await embedImage(layerImgUrl);
  if (im) {
    const croqH = options?.croquisHeight ?? (compact ? 225 : 325);
    ref.page.drawRectangle({
      x: 44,
      y: ref.y - croqH,
      width: 524,
      height: croqH,
      color: rgb(1, 1, 1),
      borderColor: getThemePrimary(),
      borderWidth: 0.8
    });
    const sc = Math.min(516 / im.width, (croqH - 8) / im.height);
    const dw = im.width * sc;
    const dh = im.height * sc;
    ref.page.drawImage(im, {
      x: 44 + (524 - dw) / 2,
      y: ref.y - croqH + (croqH - dh) / 2,
      width: dw,
      height: dh
    });
    ref.y -= croqH + (compact || options?.compactSymbology ? 8 : 14);
  } else {
    drawParagraphs(outDoc, ref, fonts, ['Croquis pendiente de exportación en el Editor de Planos.']);
  }

  // Simbología contextual según la capa del croquis
  let symTypes: string[] = options?.symbologyTypes || [];
  if (symTypes.length === 0 && options?.layerId) {
    const els = getEffectiveLayerElements(data.planElements || [], options.layerId, 0);
    symTypes = els
      .filter((el) => el.kind === 'signal' && Boolean(el.signalType))
      .map((el) => el.signalType as string);
  }
  if (symTypes.length > 0) {
    await drawLayerSymbologyBox(ctx, ref, sectionLabel, symTypes, compactSym, Boolean(options?.singleColumnSymbology));
  }

  if (extraTable && extraTable.rows.length > 0) {
    drawCorporateTable(outDoc, ref, fonts, extraTable.headers, extraTable.rows, extraTable.colWidths, {
      boldCol0: true,
      fontSize: compact ? 8.2 : 9.8,
      ...(options?.tightTablePadding ? { rowPad: 4, minRowH: 15, headerH: 19, lineHFactor: 1.15 } : {})
    });
  }

  if (extraPhotos && extraPhotos.images && extraPhotos.images.length > 0) {
    // Reservar headerH (22 pt) + margen de pie (72 pt) + separación (12 pt) para no disparar salto de página
    const customH = compact ? Math.max(120, Math.min(230, Math.floor(ref.y - 108))) : undefined;
    await drawTwoColumnPhotoEvidenceTable(
      outDoc,
      ref,
      fonts,
      sectionLabel,
      sucursalClean,
      ejercicioClean,
      v15HeaderEmbed,
      extraPhotos.heading || 'EVIDENCIA FOTOGRÁFICA',
      extraPhotos.images,
      embedImage,
      customH
    );
  }

  return ref.pages;
}

/** Págs. 72–73 — Inventario y Fichas Técnicas de Extintores */
export async function renderExtintoresP72(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Extintores', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'INVENTARIO Y FICHAS TÉCNICAS DE EXTINTORES',
    ref.y,
    'Control de agentes extintores, capacidades, ubicación y vigencia de recarga.'
  );

  const rows =
    data.extinguishers.length > 0
      ? data.extinguishers.map((e, i) => [
          e.code || `EXT-${String(i + 1).padStart(2, '0')}`,
          e.agentType || 'PQS',
          e.capacityKg || '4.5 kg',
          e.area || '—',
          formatDateDMY(e.rechargeDate),
          computeNextRechargeDMY(e.rechargeDate, e.hydrostaticDate),
          e.status || 'Vigente'
        ])
      : [['—', 'Sin extintores registrados', '—', '—', '—', '—', '—']];

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['ID', 'Tipo', 'Cap.', 'Ubicación', 'Últ. recarga', 'Próx. recarga', 'Estado'],
    rows,
    [48, 60, 52, 164, 70, 70, 60],
    { boldCol0: true, fontSize: 8.6 }
  );

  const providerText = (data.extinguisherProvider || '').trim() || 'Por especificar';
  if (ref.y - 40 < 65) {
    const next = makeRef(outDoc, fonts, 'PREVENCIÓN | Extintores', sucursalClean, ejercicioClean, v15HeaderEmbed);
    ref.pages.push(next.page);
    ref.page = next.page;
    ref.y = next.y;
  } else {
    ref.y -= 8;
  }
  ref.page.drawRectangle({
    x: 44,
    y: ref.y - 26,
    width: 524,
    height: 26,
    color: getThemeCardBg(),
    borderColor: getThemeBorder(),
    borderWidth: 0.6
  });
  ref.page.drawText(
    cleanPdfText(`Proveedor de mantenimiento y recarga de extintores: ${providerText}`).slice(0, 95),
    {
      x: 52,
      y: ref.y - 16.5,
      size: 8.5,
      font: fonts.bold,
      color: BANAMEX_DARK_TEXT
    }
  );
  ref.y -= 34;

  if (data.extinguisherPhotos && data.extinguisherPhotos.length > 0) {
    await drawTwoColumnPhotoEvidenceTable(
      outDoc,
      ref,
      fonts,
      'PREVENCIÓN | Extintores',
      sucursalClean,
      ejercicioClean,
      v15HeaderEmbed,
      'EVIDENCIA FOTOGRÁFICA DE EXTINTORES',
      data.extinguisherPhotos,
      embedImage
    );
  }

  return ref.pages;
}

/** Págs. 76–77 — Inventario de Botiquines Fijos y Portátiles */
export async function renderBotiquinesP76(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Botiquines', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'INVENTARIO Y CONTENIDO DE BOTIQUINES DE PRIMEROS AUXILIOS',
    ref.y,
    'Unidades fijas y portátiles confirmadas en la sucursal, medidas, fotografía y desglose de insumos verificados.'
  );

  const items = (data.botiquines?.items || []).map((b) => migrateLegacyBotiquinRecord(b));
  if (items.length === 0) {
    drawParagraphs(outDoc, ref, fonts, ['No hay botiquines registrados en el módulo correspondiente.']);
    return ref.pages;
  }

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['No.', 'Categoría', 'Ubicación', 'Medidas (alto × ancho)', 'Fecha revisión', 'Insumos'],
    items.map((b, i) => {
      const applicable = (b.materials || []).filter(
        (m) => m.status !== 'no_aplica' && String(m.quantity).trim() !== '0'
      );
      const avail = applicable.filter((m) => m.status === 'disponible').length;
      const dims = b.dimensions || (b.category === 'portatil' ? 'Por definir' : '37 cm de alto × 30 cm de largo × 8 cm de ancho');
      return [
        String(i + 1).padStart(2, '0'),
        b.category === 'portatil' ? 'Portátil' : 'Fijo',
        b.ubicacion || '—',
        dims,
        b.reviewDate || '—',
        `${avail} / ${applicable.length}`
      ];
    }),
    [32, 62, 134, 138, 78, 80],
    { boldCol0: true, fontSize: 8 }
  );

  for (let i = 0; i < items.length; i++) {
    const b = items[i];
    const mats = (b.materials || []).filter(
      (m) => m.status !== 'no_aplica' && String(m.quantity).trim() !== '0'
    );
    const photoUrl = b.photoDataUrl || b.recoveredPhotoDataUrl;
    const croquisUrl = await renderBotiquinHighlightedCroquis(data, i, b.sourceItemId);
    const hasVisual = Boolean(photoUrl || croquisUrl);
    const hasObs = Boolean(b.generalObservations && b.generalObservations.trim());

    // Garantizar que cada botiquín (foto/croquis + tabla completa de insumos + obs) quede en 1 sola página
    const visualH = hasVisual ? (mats.length >= 16 ? 150 : 168) : 0;
    const estHeadingH = 26;
    const estTableH = mats.length > 0 ? 20 + mats.length * 16.5 : 0;
    const estObsH = hasObs ? 28 : 0;
    const neededH = visualH + estHeadingH + estTableH + estObsH;

    if (ref.y - neededH < 60 && ref.y < 690) {
      const next = makeRef(outDoc, fonts, 'PREVENCIÓN | Botiquines', sucursalClean, ejercicioClean, v15HeaderEmbed);
      ref.pages.push(next.page);
      ref.page = next.page;
      ref.y = next.y;
    }

    if (hasVisual) {
      const boxH = mats.length >= 16 ? 132 : 148;
      const numLabel = String(i + 1).padStart(2, '0');
      const catLabel = b.category === 'portatil' ? 'Portátil' : 'Fijo';
      const locLabel = b.ubicacion ? ` (${b.ubicacion})` : '';
      const photoIm = photoUrl ? await embedImage(photoUrl) : null;
      const croqIm = croquisUrl ? await embedImage(croquisUrl) : null;

      if (photoIm && croqIm) {
        let leftTxt = cleanPdfText(`Fotografía — Botiquín ${catLabel} #${numLabel}${locLabel}`);
        let leftSize = 8;
        const maxLeftW = 194;
        while (leftSize > 5.4 && fonts.bold.widthOfTextAtSize(leftTxt, leftSize) > maxLeftW) {
          leftSize -= 0.25;
        }
        if (fonts.bold.widthOfTextAtSize(leftTxt, leftSize) > maxLeftW) {
          while (leftTxt.length > 10 && fonts.bold.widthOfTextAtSize(`${leftTxt}…`, leftSize) > maxLeftW) {
            leftTxt = leftTxt.slice(0, -1);
          }
          leftTxt = `${leftTxt}…`;
        }
        ref.page.drawText(leftTxt, {
          x: 44,
          y: ref.y - 10,
          size: leftSize,
          font: fonts.bold,
          color: getThemePrimary()
        });
        ref.page.drawText(cleanPdfText(`Ubicación en croquis — Botiquín #${numLabel} (círculo rojo)`), {
          x: 248,
          y: ref.y - 10,
          size: 8,
          font: fonts.bold,
          color: getThemeAccent()
        });
        ref.y -= 15;
        drawFittedImageInBox(ref.page, photoIm, 44, ref.y - boxH, 194, boxH);
        drawFittedImageInBox(ref.page, croqIm, 248, ref.y - boxH, 320, boxH);
        ref.y -= boxH + 10;
      } else if (photoIm) {
        ref.page.drawText(cleanPdfText(`Fotografía — Botiquín ${catLabel} #${numLabel}${locLabel}`), {
          x: 44,
          y: ref.y - 10,
          size: 8.5,
          font: fonts.bold,
          color: getThemePrimary()
        });
        ref.y -= 15;
        drawFittedImageInBox(ref.page, photoIm, 44, ref.y - boxH, 220, boxH);
        ref.y -= boxH + 10;
      } else if (croqIm) {
        ref.page.drawText(cleanPdfText(`Ubicación en croquis — Botiquín ${catLabel} #${numLabel}${locLabel} (círculo rojo)`), {
          x: 44,
          y: ref.y - 10,
          size: 8.5,
          font: fonts.bold,
          color: getThemeAccent()
        });
        ref.y -= 15;
        drawFittedImageInBox(ref.page, croqIm, 44, ref.y - boxH, 524, boxH);
        ref.y -= boxH + 10;
      }
    }

    if (mats.length === 0) continue;
    ref.y = drawSectionHeading(
      ref.page,
      fonts,
      `BOTIQUÍN ${b.category === 'portatil' ? 'PORTÁTIL' : 'FIJO'} #${String(i + 1).padStart(2, '0')} — ${b.ubicacion || 'Sin ubicación'}`,
      ref.y
    );

    // Calcular altura compacta dinámica para evitar filas huérfanas en otra hoja
    const availH = Math.max(120, ref.y - 62 - estObsH);
    const fitHeaderH = 19;
    const perRow = (availH - fitHeaderH) / Math.max(1, mats.length);
    const useCompact = perRow < 19.5;
    const matFontSize = perRow < 14.5 ? 7.0 : perRow < 16.5 ? 7.4 : useCompact ? 7.8 : 8.2;
    const matMinRowH = useCompact ? Math.max(12.5, Math.min(18, perRow - 0.5)) : 19;
    const matRowPad = useCompact ? 4.5 : 8;

    drawCorporateTable(
      outDoc,
      ref,
      fonts,
      ['Material / Insumo', 'Cant.', 'Unidad', 'Estado'],
      mats.map((m) => [
        m.name,
        m.quantity === '' ? '0' : String(m.quantity),
        m.unit || 'pza',
        m.status
      ]),
      [304, 50, 80, 90],
      {
        boldCol0: true,
        fontSize: matFontSize,
        minRowH: matMinRowH,
        rowPad: matRowPad,
        headerH: fitHeaderH,
        lineHFactor: useCompact ? 1.15 : 1.25
      }
    );
    if (hasObs) {
      ref.y -= 3;
      drawParagraphs(
        outDoc,
        ref,
        fonts,
        [`Observaciones generales del botiquín: ${b.generalObservations!.trim()}`],
        8.2,
        11
      );
    }
  }
  return ref.pages;
}

/** Pág. 83 — Equipo de Identificación */
export async function renderEquipoIdentificacionP83(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Equipo de identificación', sucursalClean, ejercicioClean, v15HeaderEmbed);
  const showPhotos =
    data.includeIdEquipmentPhotos !== false &&
    Array.isArray(data.idEquipmentPhotos) &&
    data.idEquipmentPhotos.length > 0;
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    showPhotos
      ? 'UBICACIÓN, INVENTARIO Y EVIDENCIA DEL EQUIPO DE IDENTIFICACIÓN'
      : 'UBICACIÓN E INVENTARIO DEL EQUIPO DE IDENTIFICACIÓN',
    ref.y,
    'Chalecos, brazaletes, silbatos o distintivos de los integrantes de la Unidad Interna de Protección Civil.'
  );

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Ubicación registrada'],
    [[data.idEquipmentLocation || 'Resguardado en área administrativa / acceso de brigadistas.']],
    [524],
    { fontSize: 9.2 }
  );

  const items = (data.idEquipmentItems || []).filter((it) => Boolean(it.item?.trim()));
  if (items.length > 0) {
    const rows = items.map((it, i) => [
      String(i + 1),
      it.item.trim(),
      it.quantity || '1',
      it.status || 'Buen estado'
    ]);
    drawCorporateTable(
      outDoc,
      ref,
      fonts,
      ['#', 'Equipo / Artículo', 'Cantidad', 'Estado'],
      rows,
      [34, 280, 90, 120],
      { boldCol0: true, fontSize: 9 }
    );
  }

  if (showPhotos) {
    await drawTwoColumnPhotoEvidenceTable(
      outDoc,
      ref,
      fonts,
      'PREVENCIÓN | Equipo de identificación',
      sucursalClean,
      ejercicioClean,
      v15HeaderEmbed,
      'EVIDENCIA FOTOGRÁFICA DEL EQUIPO DE IDENTIFICACIÓN',
      data.idEquipmentPhotos,
      embedImage
    );
  }
  return ref.pages;
}

/** Págs. 125–127 — Plan de Continuidad de Operaciones (12 componentes + mapa satelital de sede alterna) */
export async function renderContinuidadP126(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  return await renderContinuityPlanPages(ctx);
}

const SOFT_GREEN_BG = rgb(225 / 255, 243 / 255, 232 / 255);
const SOFT_GREEN_TEXT = rgb(20 / 255, 95 / 255, 48 / 255);
const SOFT_RED_BG = rgb(249 / 255, 226 / 255, 228 / 255);
const SOFT_RED_TEXT = rgb(165 / 255, 24 / 255, 44 / 255);
const SOFT_AMBER_BG = rgb(254 / 255, 243 / 255, 199 / 255);
const SOFT_AMBER_TEXT = rgb(146 / 255, 64 / 255, 14 / 255);

function drawJustifiedBlock(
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
  const lines = wrapTextLines(text, font, size, maxWidth);
  let curY = y;
  lines.forEach((ln, idx) => {
    const isLast = idx === lines.length - 1;
    const words = ln.trim().split(/\s+/);
    if (!isLast && words.length > 1) {
      const wordsWidth = words.reduce((acc, w) => acc + font.widthOfTextAtSize(w, size), 0);
      const totalGap = maxWidth - wordsWidth;
      const gap = totalGap / (words.length - 1);
      if (gap > 0 && gap < size * 1.4) {
        let wx = x;
        for (const w of words) {
          page.drawText(w, { x: wx, y: curY, size, font, color });
          wx += font.widthOfTextAtSize(w, size) + gap;
        }
        curY -= lineHeight;
        return;
      }
    }
    page.drawText(ln, { x, y: curY, size, font, color });
    curY -= lineHeight;
  });
  return curY;
}

function drawJustifiedWithBoldPhrase(
  page: PDFPage,
  text: string,
  boldPhrases: string[],
  x: number,
  y: number,
  maxWidth: number,
  fonts: BankFonts,
  size: number,
  lineHeight: number,
  color = BANAMEX_DARK_TEXT
): number {
  const clean = cleanPdfText(text);
  const validPhrases = boldPhrases.map((p) => cleanPdfText(p)).filter(Boolean);
  let segments: Array<{ text: string; bold: boolean }> = [{ text: clean, bold: false }];
  for (const phrase of validPhrases) {
    const nextSegs: typeof segments = [];
    for (const seg of segments) {
      if (seg.bold || !seg.text.includes(phrase)) {
        nextSegs.push(seg);
        continue;
      }
      const parts = seg.text.split(phrase);
      parts.forEach((pt, i) => {
        if (pt) nextSegs.push({ text: pt, bold: false });
        if (i < parts.length - 1) nextSegs.push({ text: phrase, bold: true });
      });
    }
    segments = nextSegs;
  }

  const words = segments.flatMap((s) =>
    s.text.split(/\s+/).filter(Boolean).map((w) => ({ w, font: s.bold ? fonts.bold : fonts.regular }))
  );
  const spaceW = fonts.regular.widthOfTextAtSize(' ', size);
  const lines: Array<typeof words> = [];
  let cur: typeof words = [];
  let curW = 0;
  for (const item of words) {
    const ww = item.font.widthOfTextAtSize(item.w, size);
    if (cur.length > 0 && curW + spaceW + ww > maxWidth) {
      lines.push(cur);
      cur = [item];
      curW = ww;
    } else {
      cur.push(item);
      curW += (cur.length > 1 ? spaceW : 0) + ww;
    }
  }
  if (cur.length > 0) lines.push(cur);

  let curY = y;
  lines.forEach((ln, idx) => {
    const isLast = idx === lines.length - 1;
    const wordsW = ln.reduce((acc, it) => acc + it.font.widthOfTextAtSize(it.w, size), 0);
    const gap = !isLast && ln.length > 1 ? Math.min(size * 1.4, (maxWidth - wordsW) / (ln.length - 1)) : spaceW;
    let wx = x;
    for (const it of ln) {
      page.drawText(it.w, { x: wx, y: curY, size, font: it.font, color });
      wx += it.font.widthOfTextAtSize(it.w, size) + gap;
    }
    curY -= lineHeight;
  });
  return curY;
}

/** Pág. 54 — Análisis de Riesgo de Incendio (NOM-002-STPS-2010, Tabla A.1) */
export function renderAnalisisIncendioP54(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, commercialName, sucursalClean, sirhClean, ejercicioClean, domicilioFull, v15HeaderEmbed } = ctx;
  const ref = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Análisis de Riesgo de Incendio',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'ANÁLISIS DE RIESGO DE INCENDIO',
    ref.y,
    'Fundamento normativo y metodología de evaluación conforme al Apéndice A de la NOM-002-STPS-2010.'
  );

  ref.y = drawJustifiedBlock(
    ref.page,
    `El presente estudio determina el grado de riesgo de incendio para las instalaciones de ${data.razonSocial}, sucursal ${commercialName} (SIRH ${sirhClean}), ubicada en ${domicilioFull}, en cumplimiento a la Norma Oficial Mexicana NOM-002-STPS-2010, "Condiciones de seguridad - Prevención y protección contra incendios en los centros de trabajo", Apéndice A, Tabla A.1 y numerales A.1.3 y A.1.4.`,
    44,
    ref.y,
    524,
    fonts.regular,
    9.5,
    13.2
  );
  ref.y -= 6;

  ref.y = drawJustifiedBlock(
    ref.page,
    'La metodología normativa evalúa la superficie construida del centro de trabajo y los inventarios máximos presentes de gases inflamables, líquidos inflamables, líquidos combustibles, sólidos combustibles (incluyendo el mobiliario) y materiales pirofóricos o explosivos, clasificándolos en Riesgo Ordinario o Riesgo Alto de acuerdo con los umbrales de la Tabla A.1:',
    44,
    ref.y,
    524,
    fonts.regular,
    9.5,
    13.2
  );
  ref.y -= 10;

  const colWidths = [244, 140, 140];
  const x0 = 44;
  const headerH = 24;
  ref.page.drawRectangle({ x: x0, y: ref.y - headerH, width: 524, height: headerH, color: getThemePrimary() });
  ref.page.drawText('Concepto', { x: x0 + 8, y: ref.y - 15.5, size: 9.5, font: fonts.bold, color: rgb(1, 1, 1) });
  ref.page.drawText('Riesgo Ordinario', { x: x0 + colWidths[0] + 24, y: ref.y - 15.5, size: 9.5, font: fonts.bold, color: rgb(1, 1, 1) });
  ref.page.drawText('Riesgo Alto', { x: x0 + colWidths[0] + colWidths[1] + 38, y: ref.y - 15.5, size: 9.5, font: fonts.bold, color: rgb(1, 1, 1) });
  ref.y -= headerH;

  const evalP54 = computeBankFireRiskEvaluation(data);
  // En bancos/sucursales no aplican gases inflamables, líquidos combustibles ni pirofóricos/explosivos (sin recuadro rojo)
  const tablaA1Rows: Array<[string, string, string, 'ord' | 'alto' | null]> = [
    ['Superficie construida (m²)', 'Menor de 3,000', 'Igual o mayor de 3,000', evalP54.m2 >= 3000 ? 'alto' : 'ord'],
    ['Inventario de gases inflamables (litros)', 'Menor de 3,000', 'Igual o mayor de 3,000', null],
    ['Inventario de líquidos inflamables (litros)', 'Menor de 1,400', 'Igual o mayor de 1,400', evalP54.flamm >= 1400 ? 'alto' : 'ord'],
    ['Inventario de líquidos combustibles (litros)', 'Menor de 2,000', 'Igual o mayor de 2,000', null],
    ['Inventario de sólidos combustibles, incluido el mobiliario del centro de trabajo (kg)', 'Menor de 15,000', 'Igual o mayor de 15,000', evalP54.solids >= 15000 ? 'alto' : 'ord'],
    ['Materiales pirofóricos y explosivos (kg)', 'No aplica', 'Cualquier cantidad', null]
  ];

  for (const [concepto, ordTxt, altoTxt, matchCol] of tablaA1Rows) {
    const cLines = wrapTextLines(concepto, fonts.regular, 8.8, colWidths[0] - 14);
    const rowH = Math.max(24, cLines.length * 11.5 + 10);
    // Celdas con bordes y colorimetría diferenciada
    ref.page.drawRectangle({
      x: x0,
      y: ref.y - rowH,
      width: colWidths[0],
      height: rowH,
      color: rgb(1, 1, 1),
      borderColor: getThemeBorder(),
      borderWidth: 0.6
    });
    ref.page.drawRectangle({
      x: x0 + colWidths[0],
      y: ref.y - rowH,
      width: colWidths[1],
      height: rowH,
      color: SOFT_GREEN_BG,
      borderColor: getThemeBorder(),
      borderWidth: 0.6
    });
    ref.page.drawRectangle({
      x: x0 + colWidths[0] + colWidths[1],
      y: ref.y - rowH,
      width: colWidths[2],
      height: rowH,
      color: SOFT_RED_BG,
      borderColor: getThemeBorder(),
      borderWidth: 0.6
    });
    // Contorno rojo nítido únicamente en los conceptos que aplican al inmueble
    if (matchCol) {
      const hiX = matchCol === 'ord' ? x0 + colWidths[0] : x0 + colWidths[0] + colWidths[1];
      const hiW = matchCol === 'ord' ? colWidths[1] : colWidths[2];
      ref.page.drawRectangle({
        x: hiX + 1.5,
        y: ref.y - rowH + 1.5,
        width: hiW - 3,
        height: rowH - 3,
        borderColor: rgb(0.84, 0.12, 0.12),
        borderWidth: 2.0
      });
    }

    let ty = ref.y - 14;
    for (const ln of cLines) {
      ref.page.drawText(ln, { x: x0 + 8, y: ty, size: 8.8, font: fonts.regular, color: BANAMEX_DARK_TEXT });
      ty -= 11.5;
    }
    const midY = ref.y - rowH / 2 - 3;
    const ordW = fonts.bold.widthOfTextAtSize(ordTxt, 8.8);
    ref.page.drawText(ordTxt, {
      x: x0 + colWidths[0] + (colWidths[1] - ordW) / 2,
      y: midY,
      size: 8.8,
      font: fonts.bold,
      color: SOFT_GREEN_TEXT
    });
    const altoW = fonts.bold.widthOfTextAtSize(altoTxt, 8.8);
    ref.page.drawText(altoTxt, {
      x: x0 + colWidths[0] + colWidths[1] + (colWidths[2] - altoW) / 2,
      y: midY,
      size: 8.8,
      font: fonts.bold,
      color: SOFT_RED_TEXT
    });

    ref.y -= rowH;
  }

  ref.y -= 14;
  ref.page.drawText('Criterios normativos de clasificación (numerales A.1.3 y A.1.4):', {
    x: 44,
    y: ref.y,
    size: 10,
    font: fonts.bold,
    color: getThemePrimary()
  });
  ref.y -= 15;

  ref.y = drawJustifiedBlock(
    ref.page,
    '1. Los centros de trabajo con superficie construida igual o mayor a 3,000 m², o que manejen materiales pirofóricos o explosivos en cualquier cantidad, o que igualen o superen alguno de los umbrales individuales de la Tabla A.1, se clasificarán automáticamente como Riesgo de Incendio Alto.',
    44,
    ref.y,
    524,
    fonts.regular,
    9,
    12.5
  );
  ref.y -= 5;

  ref.y = drawJustifiedBlock(
    ref.page,
    '2. Cuando existan inventarios combinados por debajo de los umbrales individuales, se aplicará la suma de cocientes R = (Gases / 3,000) + (Líq. Inflamables / 1,400) + (Líq. Combustibles / 2,000) + (Sólidos Combustibles / 15,000). Si el resultado es igual o mayor a la unidad (R >= 1), el riesgo será Alto; si es menor a la unidad (R < 1) y la superficie es menor a 3,000 m², el riesgo será Ordinario.',
    44,
    ref.y,
    524,
    fonts.regular,
    9,
    12.5
  );

  return ref.pages;
}

/** Pág. 55 — Aplicación del Apéndice A y Conclusión Técnica */
export function renderAplicacionIncendioP55(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, commercialName, sucursalClean, sirhClean, ejercicioClean, domicilioFull, v15HeaderEmbed } = ctx;
  const ref = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Aplicación del Apéndice A',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );

  const evalRes = computeBankFireRiskEvaluation(data);
  const regWorkers =
    getRegisteredFixedPopulation(data) ||
    Math.max(0, parseInt(data.poblacionFija || '0', 10) || 0);

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'APLICACIÓN DEL APÉNDICE A',
    ref.y,
    `Evaluación particular de las instalaciones, superficie construida e inventario de materiales combustibles de ${commercialName}.`
  );

  const m2Str =
    evalRes.m2 > 0
      ? `${evalRes.m2.toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`
      : 'Pendiente de capturar';

  const constructiveDesc = data.fireConstructiveNote?.trim()
    ? data.fireConstructiveNote.trim()
    : 'Inmueble de uso bancario y atención a clientes (sin dictamen específico de resistencia al fuego adjunto en esta evaluación).';

  const hasSirhInName = sirhClean ? /\bSIRH\b/i.test(commercialName) || commercialName.includes(sirhClean) : true;
  const branchLabel = hasSirhInName ? commercialName : `${commercialName} (SIRH ${sirhClean})`;

  const fmtKg = (n: number) =>
    n.toLocaleString('es-MX', {
      minimumFractionDigits: Number.isInteger(Number(n.toFixed(2))) ? 0 : 2,
      maximumFractionDigits: 2
    });
  const solidsDisplay = fmtKg(evalRes.solids);
  const gasDisplay = evalRes.gas.toLocaleString('es-MX', { maximumFractionDigits: 2 });
  const flammDisplay = evalRes.flamm.toLocaleString('es-MX', { maximumFractionDigits: 2 });
  const combDisplay = evalRes.comb.toLocaleString('es-MX', { maximumFractionDigits: 2 });
  const pyroDisplay = evalRes.pyro.toLocaleString('es-MX', { maximumFractionDigits: 2 });

  ref.y = drawJustifiedBlock(
    ref.page,
    `Para la sucursal ${branchLabel}, ubicada en ${domicilioFull}, se registró una superficie construida de ${m2Str}. Características constructivas: ${constructiveDesc}`,
    44,
    ref.y,
    524,
    fonts.regular,
    9.2,
    12.8
  );
  ref.y -= 5;

  const baseMaterialsText =
    'Para la determinación del riesgo de incendio se consideran los materiales combustibles asociados a las actividades propias del establecimiento bancario, incluyendo mobiliario administrativo y de atención al público, archivo documental, papelería, materiales plásticos, textiles, componentes combustibles de equipos electrónicos, insumos de limpieza y mantenimiento, así como el combustible destinado a la operación de la planta de emergencia.';

  let solidsExplanation = '';
  if (evalRes.solidsMethod === 'confirmado') {
    solidsExplanation = ` El inventario de sólidos combustibles (${solidsDisplay} kg) procede del inventario documentado registrado en el apartado correspondiente del programa.`;
  } else if (evalRes.solidsMethod === 'desglose_personal') {
    solidsExplanation = ` El inventario de sólidos combustibles (${solidsDisplay} kg) corresponde a una estimación desglosada que considera ${regWorkers} trabajador(es) junto con mobiliario de atención, archivos, papelería, embalajes, equipo electrónico, cableado y acabados, sin duplicar conceptos.`;
  } else {
    solidsExplanation = ` Para los sólidos combustibles (${solidsDisplay} kg) se aplicó una metodología interna de estimación global de 12 kg/m² sobre la superficie construida, la cual contempla mobiliario, archivo, papelería y equipos sin constituir un inventario físicamente verificado ni un coeficiente normativo.`;
  }
  const liquidsNote = evalRes.liquidsConfirmed
    ? ` Los inventarios de líquidos inflamables (${flammDisplay} L) y combustibles (${combDisplay} L) corresponden a los registros documentados en el programa y sus Hojas de Datos de Seguridad (HDS).`
    : ` Los líquidos inflamables (${flammDisplay} L de referencia para insumos de limpieza, desinfección y mantenimiento) y combustibles (${combDisplay} L de referencia para planta de emergencia diésel) corresponden a parámetros internos de estimación del perfil bancario, sujetos a verificación documental con Hojas de Datos de Seguridad (HDS).`;

  ref.y = drawJustifiedBlock(
    ref.page,
    `${baseMaterialsText}${solidsExplanation}${liquidsNote}`,
    44,
    ref.y,
    524,
    fonts.regular,
    8.7,
    12.1
  );
  ref.y -= 9;

  const colW = [42, 332, 150];
  const x0 = 44;
  const headerH = 22;
  ref.page.drawRectangle({ x: x0, y: ref.y - headerH, width: 524, height: headerH, color: getThemePrimary() });
  ref.page.drawText('Id.', { x: x0 + 14, y: ref.y - 14.5, size: 9, font: fonts.bold, color: rgb(1, 1, 1) });
  ref.page.drawText('Concepto', { x: x0 + colW[0] + 8, y: ref.y - 14.5, size: 9, font: fonts.bold, color: rgb(1, 1, 1) });
  ref.page.drawText('Cantidad', { x: x0 + colW[0] + colW[1] + 45, y: ref.y - 14.5, size: 9, font: fonts.bold, color: rgb(1, 1, 1) });
  ref.y -= headerH;

  const missingSet = new Set(evalRes.missingFields);
  const appRows: Array<{ id: string; label: string; qty: string; isHigh: boolean; isPending: boolean }> = [
    {
      id: 'A',
      label: 'Superficie construida',
      qty: evalRes.m2 > 0 ? m2Str : 'Pendiente',
      isHigh: evalRes.m2 >= 3000,
      isPending: missingSet.has('Superficie construida')
    },
    {
      id: 'B',
      label: 'Gases inflamables',
      qty: missingSet.has('Gases inflamables') ? 'Pendiente' : `${gasDisplay} L`,
      isHigh: evalRes.gas >= 3000,
      isPending: missingSet.has('Gases inflamables')
    },
    {
      id: 'C',
      label: 'Líquidos inflamables',
      qty: missingSet.has('Líquidos inflamables') ? 'Pendiente' : `${flammDisplay} L`,
      isHigh: evalRes.flamm >= 1400,
      isPending: missingSet.has('Líquidos inflamables')
    },
    {
      id: 'D',
      label: 'Líquidos combustibles',
      qty: missingSet.has('Líquidos combustibles') ? 'Pendiente' : `${combDisplay} L`,
      isHigh: evalRes.comb >= 2000,
      isPending: missingSet.has('Líquidos combustibles')
    },
    {
      id: 'E',
      label: 'Sólidos combustibles (incluye mobiliario)',
      qty: missingSet.has('Sólidos combustibles') ? 'Pendiente' : `${solidsDisplay} kg`,
      isHigh: evalRes.solids >= 15000,
      isPending: missingSet.has('Sólidos combustibles')
    },
    {
      id: 'F',
      label: 'Materiales pirofóricos y explosivos',
      qty: missingSet.has('Materiales pirofóricos y explosivos') ? 'Pendiente' : `${pyroDisplay} kg`,
      isHigh: evalRes.pyro > 0,
      isPending: missingSet.has('Materiales pirofóricos y explosivos')
    }
  ];

  for (const row of appRows) {
    const rowH = 22;
    const qtyBg = row.isPending ? SOFT_AMBER_BG : row.isHigh ? SOFT_RED_BG : SOFT_GREEN_BG;
    const qtyFg = row.isPending ? SOFT_AMBER_TEXT : row.isHigh ? SOFT_RED_TEXT : SOFT_GREEN_TEXT;

    ref.page.drawRectangle({ x: x0, y: ref.y - rowH, width: colW[0], height: rowH, color: rgb(1, 1, 1), borderColor: getThemeBorder(), borderWidth: 0.6 });
    ref.page.drawRectangle({ x: x0 + colW[0], y: ref.y - rowH, width: colW[1], height: rowH, color: rgb(1, 1, 1), borderColor: getThemeBorder(), borderWidth: 0.6 });
    ref.page.drawRectangle({ x: x0 + colW[0] + colW[1], y: ref.y - rowH, width: colW[2], height: rowH, color: qtyBg, borderColor: getThemeBorder(), borderWidth: 0.6 });

    ref.page.drawText(row.id, { x: x0 + 17, y: ref.y - 14.5, size: 9, font: fonts.bold, color: BANAMEX_DARK_TEXT });
    ref.page.drawText(row.label, { x: x0 + colW[0] + 8, y: ref.y - 14.5, size: 9, font: fonts.regular, color: BANAMEX_DARK_TEXT });
    const qw = fonts.bold.widthOfTextAtSize(row.qty, 9);
    ref.page.drawText(row.qty, { x: x0 + colW[0] + colW[1] + (colW[2] - qw) / 2, y: ref.y - 14.5, size: 9, font: fonts.bold, color: qtyFg });
    ref.y -= rowH;
  }

  ref.y -= 12;
  ref.page.drawText('Aplicación de la fórmula (NOM-002-STPS-2010, Apéndice A):', {
    x: 44,
    y: ref.y,
    size: 9.5,
    font: fonts.bold,
    color: getThemePrimary()
  });
  ref.y -= 16;

  const expr1 = `R = (${gasDisplay} / 3,000) + (${flammDisplay} / 1,400) + (${combDisplay} / 2,000) + (${solidsDisplay} / 15,000)`;
  const expr2 = `R = ${evalRes.ratioGas.toFixed(6)} + ${evalRes.ratioFlamm.toFixed(6)} + ${evalRes.ratioComb.toFixed(6)} + ${evalRes.ratioSolids.toFixed(6)} = ${evalRes.formulaResult.toFixed(6)}`;
  const e1w = fonts.regular.widthOfTextAtSize(expr1, 9.5);
  const e2w = fonts.bold.widthOfTextAtSize(expr2, 10);
  ref.page.drawText(expr1, { x: Math.max(44, (612 - e1w) / 2), y: ref.y, size: 9.5, font: fonts.regular, color: BANAMEX_DARK_TEXT });
  ref.y -= 15;
  ref.page.drawText(expr2, { x: Math.max(44, (612 - e2w) / 2), y: ref.y, size: 10, font: fonts.bold, color: BANAMEX_DARK_TEXT });
  ref.y -= 18;

  ref.page.drawText('RESULTADO DEL APÉNDICE A', {
    x: 44,
    y: ref.y,
    size: 9.5,
    font: fonts.bold,
    color: getThemePrimary()
  });
  ref.y -= 8;

  const bannerH = 28;
  const bannerBg = evalRes.status === 'Alto' ? SOFT_RED_BG : evalRes.status === 'Pendiente' ? SOFT_AMBER_BG : SOFT_GREEN_BG;
  const bannerFg = evalRes.status === 'Alto' ? SOFT_RED_TEXT : evalRes.status === 'Pendiente' ? SOFT_AMBER_TEXT : SOFT_GREEN_TEXT;
  const bannerTxt =
    evalRes.status === 'Alto'
      ? 'RIESGO ALTO'
      : evalRes.status === 'Pendiente'
      ? 'PENDIENTE DE EVALUACIÓN'
      : 'RIESGO ORDINARIO';

  ref.page.drawRectangle({
    x: 44,
    y: ref.y - bannerH,
    width: 524,
    height: bannerH,
    color: bannerBg,
    borderColor: getThemeBorder(),
    borderWidth: 0.7
  });
  const bw = fonts.bold.widthOfTextAtSize(bannerTxt, 12);
  ref.page.drawText(bannerTxt, {
    x: 44 + (524 - bw) / 2,
    y: ref.y - 18,
    size: 12,
    font: fonts.bold,
    color: bannerFg
  });
  ref.y -= bannerH + 10;

  if (evalRes.preventiveWarning80 && evalRes.status === 'Ordinario') {
    const warnH = 26;
    ref.page.drawRectangle({
      x: 44,
      y: ref.y - warnH,
      width: 524,
      height: warnH,
      color: SOFT_AMBER_BG,
      borderColor: getThemeBorder(),
      borderWidth: 0.6
    });
    const warnTxt = `ADVERTENCIA PREVENTIVA COMPLEMENTARIA: R = ${evalRes.formulaResult.toFixed(4)} alcanzó >= 80% del umbral normativo (no constituye una tercera categoría).`;
    const ww = fonts.bold.widthOfTextAtSize(warnTxt, 7.8);
    ref.page.drawText(warnTxt, {
      x: 44 + Math.max(6, (524 - ww) / 2),
      y: ref.y - 16,
      size: 7.8,
      font: fonts.bold,
      color: SOFT_AMBER_TEXT
    });
    ref.y -= warnH + 10;
  } else {
    ref.y -= 4;
  }

  ref.page.drawText('Conclusión técnica y evaluación preventiva complementaria:', {
    x: 44,
    y: ref.y,
    size: 9.5,
    font: fonts.bold,
    color: getThemePrimary()
  });
  ref.y -= 14;

  const densityTxt = `Densidad de carga combustible aplicada: ${evalRes.densidadCombustibles.toFixed(2)} kg/m².`;
  const inventoriesSummary = `gases inflamables: ${gasDisplay} L; líquidos inflamables: ${flammDisplay} L; líquidos combustibles: ${combDisplay} L; sólidos combustibles: ${solidsDisplay} kg; materiales pirofóricos y explosivos: ${pyroDisplay} kg`;
  const prevNotesTxt = data.firePreventiveNotes?.trim() ? ` Condiciones preventivas registradas: ${data.firePreventiveNotes.trim()}` : '';

  let conclusion = '';
  if (evalRes.status === 'Pendiente') {
    conclusion = `La evaluación de riesgo de incendio de ${branchLabel} permanece PENDIENTE DE EVALUACIÓN debido a que faltan datos por confirmar (${evalRes.missingFields.join(', ')}). ${densityTxt}${prevNotesTxt}`;
  } else if (evalRes.status === 'Alto') {
    conclusion = `Con base en el Apéndice A de la NOM-002-STPS-2010, la sucursal ${branchLabel} cuenta con ${m2Str} construidos y los siguientes inventarios evaluados (${inventoriesSummary}), obteniendo R = ${evalRes.formulaResult.toFixed(6)}, por lo que se clasifica como RIESGO DE INCENDIO ALTO (${evalRes.reasons.join('; ')}). ${densityTxt}${prevNotesTxt}`;
  } else {
    const subjNote =
      !evalRes.isEstimateSolids && evalRes.liquidsConfirmed
        ? ', respaldada por los inventarios documentados del programa'
        : ' (escenario estimado sujeto a verificación documental de inventarios reales)';
    conclusion = `Con base en el Apéndice A de la NOM-002-STPS-2010, la sucursal ${branchLabel} presenta ${m2Str} construidos (< 3,000 m²) y los siguientes inventarios evaluados (${inventoriesSummary}), obteniendo R = ${evalRes.formulaResult.toFixed(6)} (< 1.000000), por lo que se clasifica como RIESGO DE INCENDIO ORDINARIO${subjNote}. ${densityTxt}${prevNotesTxt}`;
  }

  drawJustifiedBlock(ref.page, conclusion, 44, ref.y, 524, fonts.regular, 9, 12.4);

  return ref.pages;
}

/** Pág. 74 — Croquis resaltado de Salidas de Emergencia, Zonas y Medidas */
export async function renderSalidasEvacuacionP74(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Salidas de emergencia',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'CROQUIS Y DESCRIPCIÓN DE SALIDAS DE EMERGENCIA',
    ref.y,
    'Localización resaltada en plano de las salidas de emergencia, zona a la que pertenecen y sus medidas.'
  );

  const liveSalidasUrl =
    (await renderPlanLayerToDataUrl(data, 'salidas_emergencia', 0)) ||
    data.exportedLayerImages.salidas_emergencia ||
    data.exportedLayerImages.evacuacion ||
    data.exportedLayerImages.salidas_exterior ||
    data.planLevels[0]?.imageDataUrl;
  const im = await embedImage(liveSalidasUrl || undefined);
  if (im) {
    const croqH = 345;
    ref.page.drawRectangle({
      x: 44,
      y: ref.y - croqH,
      width: 524,
      height: croqH,
      color: rgb(1, 1, 1),
      borderColor: getThemePrimary(),
      borderWidth: 0.8
    });
    const sc = Math.min(516 / im.width, (croqH - 8) / im.height);
    const dw = im.width * sc;
    const dh = im.height * sc;
    ref.page.drawImage(im, {
      x: 44 + (524 - dw) / 2,
      y: ref.y - croqH + (croqH - dh) / 2,
      width: dw,
      height: dh
    });
    ref.y -= croqH + 16;
  } else {
    drawParagraphs(outDoc, ref, fonts, [
      'Croquis de salidas de emergencia pendiente de exportación en el Editor de Planos (capa Salidas y rutas de evacuación).'
    ]);
  }

  const doors =
    data.exitDoors && data.exitDoors.length > 0 ? data.exitDoors : DEFAULT_BANK_EXIT_DOORS;

  const rows = doors.map((d, i) => [
    d.name || `Salida ${i + 1}`,
    d.swingAndType || 'Área operativa',
    d.dimensions || '2.20 m × 1.80 m',
    d.signalAndStatus || 'Salida de evacuación señalizada.'
  ]);

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Salida', 'Zona / Ubicación', 'Medidas (Alto × Ancho)', 'Descripción'],
    rows,
    [102, 114, 128, 180],
    { boldCol0: true, fontSize: 9.8 }
  );

  return ref.pages;
}

/** Pág. 75 — Detalle técnico y evidencia fotográfica de Salidas de Emergencia (sin Escaleras de emergencia) */
export async function renderSalidasDetalleP75(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed, embedImage } = ctx;
  const ref = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Salidas de emergencia',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'SALIDAS DE EMERGENCIA',
    ref.y,
    'Especificaciones técnicas, abatimiento, señalización y evidencia fotográfica de las salidas de emergencia.'
  );

  const doors =
    data.exitDoors && data.exitDoors.length > 0 ? data.exitDoors : DEFAULT_BANK_EXIT_DOORS;

  const rows = doors.map((d, i) => [
    `${d.name || `Salida ${i + 1}`}${d.swingAndType ? `\n${d.swingAndType}` : ''}`,
    d.dimensions || '2.20 m de alto × 1.80 m de ancho',
    'Abatible con cerradura, abre hacia ambos lados',
    'Cuenta con señal de Salida de Emergencia · Estado: Bueno'
  ]);

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['ID / ubicación', 'Dimensiones', 'Abatimiento / cerradura', 'Señalización / estado'],
    rows,
    [130, 128, 134, 132],
    { boldCol0: true, fontSize: 8.3 }
  );

  ref.y -= 10;
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'EVIDENCIA FOTOGRÁFICA DE SALIDAS DE EMERGENCIA',
    ref.y,
    'Registro visual de las puertas de salida y su señalización operativa.'
  );

  const photoItems: { dataUrl: string; label: string }[] = [];
  for (let i = 0; i < (data.exitPhotos || []).length; i++) {
    const p = data.exitPhotos![i];
    if (p.dataUrl) {
      photoItems.push({
        dataUrl: p.dataUrl,
        label: doors[i]?.name || `Salida de emergencia ${i + 1}`
      });
    }
  }
  for (let i = 0; i < doors.length; i++) {
    const d = doors[i];
    if (d.photoDataUrl) {
      photoItems.push({
        dataUrl: d.photoDataUrl,
        label: d.name || `Salida ${i + 1}`
      });
    }
  }

  if (photoItems.length === 0) {
    ref.page.drawRectangle({
      x: 44,
      y: ref.y - 110,
      width: 524,
      height: 110,
      color: getThemeCardBg(),
      borderColor: getThemeBorder(),
      borderWidth: 0.7
    });
    const msg =
      'Pendiente de adjuntar fotografías de salidas de emergencia en Características del inmueble (Salidas de emergencia).';
    const mw = fonts.regular.widthOfTextAtSize(msg, 9);
    ref.page.drawText(msg, {
      x: 44 + Math.max(12, (524 - mw) / 2),
      y: ref.y - 58,
      size: 9,
      font: fonts.regular,
      color: BANAMEX_MUTED
    });
    return ref.pages;
  }

  const colW = photoItems.length === 1 ? 524 : 254;
  const imgH = photoItems.length === 1 ? 260 : 190;
  const gap = 16;

  for (let i = 0; i < photoItems.length; i += photoItems.length === 1 ? 1 : 2) {
    if (ref.y - imgH - 28 < 65) {
      const next = makeRef(
        outDoc,
        fonts,
        'PREVENCIÓN | Salidas de emergencia',
        sucursalClean,
        ejercicioClean,
        v15HeaderEmbed
      );
      ref.pages.push(next.page);
      ref.page = next.page;
      ref.y = next.y;
    }

    const rowPair = photoItems.length === 1 ? [photoItems[i]] : photoItems.slice(i, i + 2);
    for (let j = 0; j < rowPair.length; j++) {
      const item = rowPair[j];
      const boxX = 44 + j * (colW + gap);
      const im = await embedImage(item.dataUrl);
      if (im) {
        drawFittedImageInBox(ref.page, im, boxX, ref.y - imgH, colW, imgH);
      }
      ref.page.drawText(item.label.slice(0, 48), {
        x: boxX + 2,
        y: ref.y - imgH - 13,
        size: 8.5,
        font: fonts.bold,
        color: BANAMEX_DARK_TEXT
      });
    }
    ref.y -= imgH + 26;
  }

  return ref.pages;
}

async function fetchMapImageWithFallback(
  ctx: DynamicRenderCtx,
  staticMapUrl: string | null,
  fallbackPublicPath: string
): Promise<PDFImage | null> {
  const tryUrlToDataUrl = async (url: string): Promise<string | null> => {
    try {
      const resp = await fetch(url);
      if (!resp.ok) return null;
      const blob = await resp.blob();
      return await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  };

  if (staticMapUrl) {
    const dataUrl = await tryUrlToDataUrl(staticMapUrl);
    if (dataUrl) {
      const im = await ctx.embedImage(dataUrl);
      if (im) return im;
    }
  }
  const fbUrl = await tryUrlToDataUrl(fallbackPublicPath);
  if (fbUrl) return ctx.embedImage(fbUrl);
  return null;
}

/** Pág. 41 — Análisis de riesgos internos/externos y Localización (Cartografía de referencia por municipio) */
export async function renderCartografiaP41(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, commercialName, sucursalClean, sirhClean, ejercicioClean, domicilioFull, v15HeaderEmbed, mapsApiKey } = ctx;
  const isMerida = resolveMunicipalityId(data) === 'merida';
  const mContent = getMunicipalityContent(resolveMunicipalityId(data));
  const codeLabel = (BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex).branchCodeLabel || 'SIRH';
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Análisis de riesgos y localización', sucursalClean, ejercicioClean, v15HeaderEmbed);

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'ANÁLISIS DE RIESGOS INTERNOS Y EXTERNOS',
    ref.y,
    `${commercialName} · ${codeLabel} ${sirhClean}`
  );

  ref.y = drawJustifiedBlock(
    ref.page,
    `La identificación de riesgos del inmueble permite reconocer los fenómenos que pueden afectar a las personas, la infraestructura y la continuidad de las operaciones bancarias. Comprende tanto las condiciones del establecimiento como las amenazas del entorno urbano de ${mContent.displayName}, ${mContent.state}.`,
    44,
    ref.y,
    524,
    fonts.regular,
    9,
    12.2
  );
  ref.y -= 6;

  ref.page.drawText('Riesgos internos', { x: 44, y: ref.y, size: 9.5, font: fonts.bold, color: getThemePrimary() });
  ref.y -= 13;
  ref.y = drawJustifiedBlock(
    ref.page,
    'Se analizan las instalaciones eléctricas, equipos electrónicos, mobiliario, materiales combustibles, condiciones de circulación, accesos y salidas, así como las actividades de atención al público y las situaciones de emergencia médica. La evaluación considera el estado real de las instalaciones, la exposición de los ocupantes y las medidas de prevención disponibles.',
    44,
    ref.y,
    524,
    fonts.regular,
    8.8,
    12
  );
  ref.y -= 6;

  ref.page.drawText('Riesgos externos', { x: 44, y: ref.y, size: 9.5, font: fonts.bold, color: getThemePrimary() });
  ref.y -= 13;
  ref.y = drawJustifiedBlock(
    ref.page,
    isMerida
      ? 'Se estudian los fenómenos naturales y antropogénicos de la región, las actividades de los predios colindantes, la circulación vehicular y peatonal y los establecimientos que pueden constituir amenazas o recursos de apoyo. El análisis del entorno inmediato comprende un radio mínimo de 200 metros conforme al esquema municipal.'
      : 'Se estudian los fenómenos naturales y antropogénicos de la región, las actividades de los predios colindantes, la circulación vehicular y peatonal y los establecimientos que pueden constituir amenazas o recursos de apoyo. El análisis del entorno inmediato comprende un radio mínimo de 200 metros como criterio técnico preventivo de evaluación.',
    44,
    ref.y,
    524,
    fonts.regular,
    8.8,
    12
  );
  ref.y -= 10;

  ref.page.drawText(`Localización del inmueble — Cartografía de referencia (${mContent.displayName}, ${mContent.state})`, {
    x: 44,
    y: ref.y,
    size: 10,
    font: fonts.bold,
    color: getThemePrimary()
  });
  ref.y -= 8;

  const lat = data.lat || mContent.defaultLat;
  const lng = data.lng || mContent.defaultLng;
  const staticUrl = mapsApiKey
    ? `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=13&size=640x320&scale=2&maptype=roadmap&markers=color:red|${lat},${lng}&key=${encodeURIComponent(mapsApiKey)}`
    : null;

  const mapIm = await fetchMapImageWithFallback(ctx, staticUrl, isMerida ? '/maps/merida_localizacion_ref.png' : '');
  if (mapIm) {
    drawFittedImageInBox(ref.page, mapIm, 44, ref.y - 215, 524, 215);
    ref.y -= 228;
  }

  ref.y = drawJustifiedBlock(
    ref.page,
    `Identificación del inmueble: ${commercialName} · ${domicilioFull}. Coordenadas: ${lat.toFixed(6)}, ${lng.toFixed(6)}.`,
    44,
    ref.y,
    524,
    fonts.bold,
    8.5,
    11.5
  );
  ref.y -= 4;

  drawJustifiedBlock(
    ref.page,
    'El diagnóstico regional proporciona una referencia preventiva; su aplicación al inmueble depende de la exposición, vulnerabilidad y recursos verificados durante el levantamiento.',
    44,
    ref.y,
    524,
    fonts.regular,
    8.5,
    11.5,
    BANAMEX_MUTED
  );

  return ref.pages;
}

/** Pág. 47 — Identificación de agentes perturbadores y Cartografía regional (Península de Yucatán / Quintana Roo) */
export async function renderCartografiaRegionalP47(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, data, commercialName, sucursalClean, sirhClean, ejercicioClean, domicilioFull, v15HeaderEmbed, mapsApiKey } = ctx;
  const isMerida = resolveMunicipalityId(data) === 'merida';
  const mContent = getMunicipalityContent(resolveMunicipalityId(data));
  const codeLabel = (BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex).branchCodeLabel || 'SIRH';
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Cartografía regional', sucursalClean, ejercicioClean, v15HeaderEmbed);

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'IDENTIFICACIÓN DE AGENTES PERTURBADORES',
    ref.y,
    `Conclusión regional y cartografía territorial · ${commercialName} (${codeLabel} ${sirhClean})`
  );

  ref.page.drawText('Conclusión de la evaluación regional', { x: 44, y: ref.y, size: 9.5, font: fonts.bold, color: getThemePrimary() });
  ref.y -= 13;
  ref.y = drawJustifiedBlock(
    ref.page,
    isMerida
      ? 'La planeación preventiva de las sucursales de Mérida debe dar especial atención a lluvias intensas, inundaciones, ciclones tropicales y calor extremo, así como a las interrupciones de servicios esenciales. La naturaleza del terreno exige considerar hundimientos y agrietamientos en la evaluación física de cada inmueble. En el ámbito bancario se añaden los riesgos eléctricos, incendios, urgencias médicas e incidentes de seguridad y continuidad de operaciones.'
      : mContent.regionalSummary,
    44,
    ref.y,
    524,
    fonts.regular,
    8.8,
    12
  );
  ref.y -= 5;
  ref.y = drawJustifiedBlock(
    ref.page,
    isMerida
      ? 'La valoración específica de la sucursal se obtiene al contrastar estas amenazas con las condiciones verificadas de la construcción, ocupación, equipos, accesibilidad y actividades de los predios circundantes. Los resultados permiten determinar medidas de prevención, recursos de respuesta y procedimientos aplicables.'
      : mContent.regionalConclusion,
    44,
    ref.y,
    524,
    fonts.regular,
    8.8,
    12
  );
  ref.y -= 10;

  ref.page.drawText(
    isMerida
      ? 'Cartografía regional de fuente oficial — Mapa de referencia territorial (Península de Yucatán)'
      : `Cartografía regional de fuente oficial — ${mContent.regionalTitle}`,
    {
      x: 44,
      y: ref.y,
      size: 9.5,
      font: fonts.bold,
      color: getThemePrimary()
    }
  );
  ref.y -= 8;

  const lat = data.lat || mContent.defaultLat;
  const lng = data.lng || mContent.defaultLng;
  const staticUrl = mapsApiKey && isMerida
    ? `https://maps.googleapis.com/maps/api/staticmap?center=20.75,-89.10&zoom=7&size=640x320&scale=2&maptype=terrain&markers=color:0x004650|label:M|${lat},${lng}&key=${encodeURIComponent(mapsApiKey)}`
    : null;

  const mapIm = await fetchMapImageWithFallback(
    ctx,
    staticUrl,
    isMerida ? '/maps/peninsula_yucatan_regional_ref.png' : '/maps/qroo_ubicacion.jpg'
  );
  if (mapIm) {
    drawFittedImageInBox(ref.page, mapIm, 44, ref.y - (isMerida ? 210 : 300), 524, isMerida ? 210 : 300);
    ref.y -= isMerida ? 224 : 314;
  }

  ref.y = drawJustifiedBlock(
    ref.page,
    isMerida
      ? `Identificación: ${commercialName} · ${domicilioFull}. Fuente y fecha de capa: Google Maps / PROCIVY Yucatán — Atlas de Peligros y PACMUN Mérida (${ejercicioClean}).`
      : `Identificación: ${commercialName} · ${domicilioFull}. Fuente cartográfica: PEACC Quintana Roo 2025–2035 (INEGI, 2021) · Coordinación Estatal de Protección Civil de Quintana Roo — Municipio de ${mContent.legalMunicipality} (${ejercicioClean}).`,
    44,
    ref.y,
    524,
    fonts.bold,
    8.5,
    11.5
  );
  ref.y -= 6;

  ref.page.drawText('Referencias territoriales:', { x: 44, y: ref.y, size: 9, font: fonts.bold, color: getThemePrimary() });
  ref.y -= 12;
  drawJustifiedBlock(
    ref.page,
    isMerida
      ? 'Ayuntamiento de Mérida. Actualización del Plan de Acción Climática Municipal (PACMUN), 2024, sección 7.1. Coordinación Estatal de Protección Civil de Yucatán (PROCIVY). Atlas de Peligros por Fenómenos Naturales; Programa Especial de Protección Civil, temporada de lluvias y ciclones tropicales. Consulta: merida.gob.mx/proteccioncivil/ · atlasderiesgos.yucatan.gob.mx/'
      : `Programa Especial de Acción ante el Cambio Climático (PEACC) Quintana Roo 2025–2035; INEGI (2021). Coordinación Estatal de Protección Civil de Quintana Roo (COEPROC) — Atlas Estatal de Riesgos y Programa Especial de Temporada de Lluvias y Ciclones Tropicales. Protección Civil del Municipio de ${mContent.legalMunicipality} (${mContent.displayName}, Quintana Roo). ${mContent.emergencyDirectoryNote}.`,
    44,
    ref.y,
    524,
    fonts.regular,
    8.3,
    11.3,
    BANAMEX_MUTED
  );

  // Páginas adicionales de cartografía hidrometeorológica de Quintana Roo (adaptadas del Atlas Institucional al diseño bancario)
  if (!isMerida) {
    const pages: PDFPage[] = [...ref.pages];

    // Página A: Ciclones tropicales y huracanes + Escala Saffir-Simpson + Mapa de trayectorias
    const pHur = makeRef(outDoc, fonts, 'PREVENCIÓN | Riesgos hidrometeorológicos', sucursalClean, ejercicioClean, v15HeaderEmbed);
    pHur.y = drawSectionHeading(
      pHur.page,
      fonts,
      'RIESGOS HIDROMETEOROLÓGICOS: CICLONES Y HURACANES',
      pHur.y,
      `Análisis regional de Quintana Roo · ${commercialName} (${codeLabel} ${sirhClean})`
    );

    pHur.y = drawJustifiedBlock(
      pHur.page,
      'Los ciclones tropicales son sistemas atmosféricos organizados que pueden producir vientos intensos, lluvias prolongadas, oleaje y elevación del nivel del mar. En el Caribe mexicano y la península de Quintana Roo constituyen un escenario prioritario que amerita preparación anual durante la temporada ciclónica y seguimiento permanente de los avisos oficiales del Servicio Meteorológico Nacional (SMN) y Protección Civil.',
      44,
      pHur.y,
      524,
      fonts.regular,
      8.8,
      12
    );
    pHur.y -= 6;

    pHur.y = drawJustifiedBlock(
      pHur.page,
      'Mecanismos de daño y preparación bancaria: el viento puede afectar fachadas, cristales, anuncios luminosos y equipos exteriores; la lluvia prolongada favorece infiltraciones, anegamientos y fallas eléctricas; la marejada ciclónica compromete vialidades y zonas costeras. La sucursal debe verificar drenajes, respaldo energético (planta de emergencia o UPS), protección de cristales, resguardo documental y protocolos de suspensión y retorno seguro.',
      44,
      pHur.y,
      524,
      fonts.regular,
      8.6,
      11.8
    );
    pHur.y -= 8;

    drawCorporateTable(
      outDoc,
      pHur,
      fonts,
      ['CATEGORÍA', 'VIENTO SOSTENIDO', 'EFECTOS ESPERADOS EN LA SUCURSAL Y ENTORNO'],
      [
        ['Categoría 1', '119 – 153 km/h', 'Daños menores en anuncios, ramas caídas y posibles interrupciones eléctricas breves.'],
        ['Categoría 2', '154 – 177 km/h', 'Daños considerables en cristales expuestos, vegetación y fallas temporales en servicios.'],
        ['Categoría 3', '178 – 208 km/h', 'Daños importantes en cubiertas ligeras, suspensión de actividades y bloqueos viales.'],
        ['Categoría 4', '209 – 251 km/h', 'Daños severos en infraestructura exterior, inundaciones costeras y cortes prolongados.'],
        ['Categoría 5', '252 km/h o más', 'Afectación catastrófica en infraestructura; requiere cierre preventivo y evacuación oportuna.']
      ],
      [84, 112, 328],
      { fontSize: 7.8, boldCol0: true, rowPad: 4, headerH: 18, minRowH: 15, lineHFactor: 1.2 }
    );
    pHur.y -= 10;

    pHur.page.drawText('Trayectorias históricas de huracanes — Quintana Roo (PEACC 2025–2035 / NOAA)', {
      x: 44,
      y: pHur.y,
      size: 9.2,
      font: fonts.bold,
      color: getThemePrimary()
    });
    pHur.y -= 6;

    const hurIm = await fetchMapImageWithFallback(ctx, null, '/maps/qroo_huracanes.jpg');
    if (hurIm) {
      drawFittedImageInBox(pHur.page, hurIm, 44, pHur.y - 315, 524, 315);
      pHur.y -= 326;
    }

    drawJustifiedBlock(
      pHur.page,
      `Fuente: Programa Especial de Acción ante el Cambio Climático (PEACC) Quintana Roo 2025–2035, p. 49; NOAA (2022). Cartografía de contexto regional aplicable a ${mContent.displayName} (${mContent.legalMunicipality}), Quintana Roo. El seguimiento operativo se realiza mediante el Sistema de Alerta Temprana para Ciclones Tropicales (SIAT-CT).`,
      44,
      pHur.y,
      524,
      fonts.regular,
      7.8,
      10.8,
      BANAMEX_MUTED
    );
    pages.push(...pHur.pages);

    // Página B: Lluvias extremas e inundaciones pluviales y costeras
    const pInu = makeRef(outDoc, fonts, 'PREVENCIÓN | Riesgos hidrometeorológicos', sucursalClean, ejercicioClean, v15HeaderEmbed);
    pInu.y = drawSectionHeading(
      pInu.page,
      fonts,
      'RIESGOS HIDROMETEOROLÓGICOS: INUNDACIONES Y LLUVIAS',
      pInu.y,
      `Peligro de inundaciones en Quintana Roo · ${commercialName} (${codeLabel} ${sirhClean})`
    );

    pInu.y = drawJustifiedBlock(
      pInu.page,
      'Las precipitaciones intensas en Quintana Roo pueden presentarse con o sin presencia de un ciclón tropical. Su impacto depende de la intensidad y duración de la lluvia, la saturación del suelo kárstico, la capacidad del drenaje pluvial y el grado de impermeabilización urbana. Incluso lluvias breves pero intensas pueden generar acumulaciones relevantes en vialidades y accesos peatonales.',
      44,
      pInu.y,
      524,
      fonts.regular,
      8.8,
      12
    );
    pInu.y -= 6;

    pInu.y = drawJustifiedBlock(
      pInu.page,
      'Afectaciones y medidas preventivas en la sucursal: posibles anegamientos en accesos y estacionamiento, filtraciones en cubiertas, humedad en áreas de archivo y riesgo eléctrico en tableros o equipos a nivel de piso. Se recomienda mantener limpios bajantes y registros pluviales, resguardar documentación y equipos críticos en niveles elevados y suspender maniobras eléctricas o de acceso ante encharcamientos severos.',
      44,
      pInu.y,
      524,
      fonts.regular,
      8.6,
      11.8
    );
    pInu.y -= 10;

    pInu.page.drawText('Mapa de peligro de inundaciones pluviales y costeras — Quintana Roo', {
      x: 44,
      y: pInu.y,
      size: 9.2,
      font: fonts.bold,
      color: getThemePrimary()
    });
    pInu.y -= 6;

    const inuIm = await fetchMapImageWithFallback(ctx, null, '/maps/qroo_inundaciones.jpg');
    if (inuIm) {
      drawFittedImageInBox(pInu.page, inuIm, 44, pInu.y - 405, 524, 405);
      pInu.y -= 418;
    }

    drawJustifiedBlock(
      pInu.page,
      `Fuente: Programa Especial de Acción ante el Cambio Climático (PEACC) Quintana Roo 2025–2035. Este mapa regional identifica terrenos sujetos a inundación y niveles municipales de peligro (muy bajo, medio y alto) como referencia para la prevención; deberá contrastarse con las condiciones particulares de drenaje, accesibilidad y cota del inmueble en ${mContent.displayName}, Quintana Roo.`,
      44,
      pInu.y,
      524,
      fonts.regular,
      7.9,
      11,
      BANAMEX_MUTED
    );
    pages.push(...pInu.pages);

    // Página C: Ondas de calor y eventos hidrometeorológicos complementarios
    const pCal = makeRef(outDoc, fonts, 'PREVENCIÓN | Riesgos hidrometeorológicos', sucursalClean, ejercicioClean, v15HeaderEmbed);
    pCal.y = drawSectionHeading(
      pCal.page,
      fonts,
      'ONDAS DE CALOR Y EVENTOS COMPLEMENTARIOS',
      pCal.y,
      `Exposición térmica y meteorológica · ${commercialName} (${codeLabel} ${sirhClean})`
    );

    pCal.y = drawJustifiedBlock(
      pCal.page,
      `En ${mContent.displayName}, ${mContent.state}, las temperaturas extremas propias del clima cálido-húmedo incrementan la demanda energética en sistemas de climatización y pueden provocar agotamiento térmico, deshidratación o golpe de calor en personal y usuarios, particularmente durante cortes de energía eléctrica. Es indispensable asegurar agua potable, ventilación adecuada y comunicación de síntomas de alarma.`,
      44,
      pCal.y,
      524,
      fonts.regular,
      8.8,
      12
    );
    pCal.y -= 8;

    drawCorporateTable(
      outDoc,
      pCal,
      fonts,
      ['FENÓMENO', 'MECANISMO DE AFECTACIÓN Y MEDIDA PREVENTIVA EN SUCURSAL'],
      [
        ['Tormentas eléctricas', 'Descargas atmosféricas y sobretensiones en equipos de cómputo o cajeros. Verificar puesta a tierra, supresores de picos y evitar labores en exteriores durante la tormenta.'],
        ['Rachas de viento / granizo', 'Posible rotura de cristales, caída de ramas y desprendimiento de anuncios. Mantener asegurados elementos exteriores y resguardar al personal lejos de ventanales.'],
        ['Sequías / estiaje', 'Reducción temporal de presión o disponibilidad de agua en sanitarios y servicios básicos. Prever reservas de agua potable independientes de equipos contra incendio.'],
        ['Ondas de calor', 'Sobrecarga eléctrica en aires acondicionados y estrés térmico en ocupantes. Dar mantenimiento preventivo a climatización y garantizar hidratación continua.']
      ],
      [122, 402],
      { fontSize: 7.9, boldCol0: true, rowPad: 4, headerH: 18, minRowH: 16, lineHFactor: 1.22 }
    );
    pCal.y -= 10;

    pCal.page.drawText('Mapa de riesgo de ondas de calor — Quintana Roo', {
      x: 44,
      y: pCal.y,
      size: 9.2,
      font: fonts.bold,
      color: getThemePrimary()
    });
    pCal.y -= 6;

    const calIm = await fetchMapImageWithFallback(ctx, null, '/maps/qroo_calor.jpg');
    if (calIm) {
      drawFittedImageInBox(pCal.page, calIm, 44, pCal.y - 340, 524, 340);
      pCal.y -= 352;
    }

    drawJustifiedBlock(
      pCal.page,
      `Fuente: Programa Especial de Acción ante el Cambio Climático (PEACC) Quintana Roo 2025–2035. Para reportes o emergencias en ${mContent.displayName} (${mContent.legalMunicipality}), consultar ${mContent.emergencyDirectoryNote}.`,
      44,
      pCal.y,
      524,
      fonts.regular,
      7.9,
      11,
      BANAMEX_MUTED
    );
    pages.push(...pCal.pages);

    return pages;
  }

  return ref.pages;
}

/** Página normativa de Señalización (NOM-026-STPS-2008 / NOM-003-SEGOB-2011): colores contrastantes, fórmula S >= L²/2000, tuberías y formas geométricas */
export function renderNormativaSenalizacionPage(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Señalización', sucursalClean, ejercicioClean, v15HeaderEmbed);
  ref.y = 712;
  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'CRITERIOS NORMATIVOS DE SEÑALIZACIÓN (NOM-026-STPS-2008)',
    ref.y,
    'Colores de seguridad y contrastantes, dimensiones mínimas, identificación de tuberías y formas geométricas.'
  );

  // ── 1. Tabla: Selección de Colores Contrastantes ──
  ref.page.drawText('TABLA DE SELECCIÓN DE COLORES CONTRASTANTES', {
    x: 44,
    y: ref.y - 2,
    size: 8.8,
    font: fonts.bold,
    color: getThemePrimary()
  });
  ref.y -= 10;

  const t1Cols = [125, 125, 274];
  const t1Headers = ['Color de seguridad', 'Color contrastante', 'Significado y aplicación'];
  const t1Rows: {
    seg: string;
    segBg: ReturnType<typeof rgb>;
    segFg: ReturnType<typeof rgb>;
    con: string;
    conBg: ReturnType<typeof rgb>;
    conFg: ReturnType<typeof rgb>;
    desc: string;
  }[] = [
    {
      seg: 'ROJO',
      segBg: rgb(0.76, 0.08, 0.08),
      segFg: rgb(1, 1, 1),
      con: 'BLANCO',
      conBg: rgb(1, 1, 1),
      conFg: BANAMEX_DARK_TEXT,
      desc: 'Paro, prohibición, material, equipo y sistemas contra incendio.'
    },
    {
      seg: 'AMARILLO',
      segBg: rgb(0.98, 0.85, 0.08),
      segFg: rgb(0.08, 0.08, 0.08),
      con: 'NEGRO',
      conBg: rgb(0.08, 0.08, 0.08),
      conFg: rgb(1, 1, 1),
      desc: 'Advertencia de peligro, delimitación de áreas y riesgo eléctrico.'
    },
    {
      seg: 'AMARILLO',
      segBg: rgb(0.98, 0.85, 0.08),
      segFg: rgb(0.08, 0.08, 0.08),
      con: 'MAGENTA*',
      conBg: rgb(0.8, 0.08, 0.72),
      conFg: rgb(1, 1, 1),
      desc: 'Advertencia específica de presencia de radiaciones ionizantes.'
    },
    {
      seg: 'VERDE',
      segBg: rgb(0.06, 0.56, 0.24),
      segFg: rgb(1, 1, 1),
      con: 'BLANCO',
      conBg: rgb(1, 1, 1),
      conFg: BANAMEX_DARK_TEXT,
      desc: 'Condición segura, rutas de evacuación, salidas y primeros auxilios.'
    },
    {
      seg: 'AZUL',
      segBg: rgb(0.06, 0.26, 0.62),
      segFg: rgb(1, 1, 1),
      con: 'BLANCO',
      conBg: rgb(1, 1, 1),
      conFg: BANAMEX_DARK_TEXT,
      desc: 'Obligación de realizar una acción específica de seguridad.'
    }
  ];

  const t1HdrH = 20;
  ref.page.drawRectangle({ x: 44, y: ref.y - t1HdrH, width: 524, height: t1HdrH, color: getThemePrimary() });
  let cx = 44;
  t1Headers.forEach((h, i) => {
    const hw = fonts.bold.widthOfTextAtSize(h, 8);
    ref.page.drawText(h, { x: cx + (t1Cols[i] - hw) / 2, y: ref.y - 13, size: 8, font: fonts.bold, color: rgb(1, 1, 1) });
    cx += t1Cols[i];
  });
  ref.y -= t1HdrH;

  const t1RowH = 21;
  t1Rows.forEach((r, idx) => {
    const yBot = ref.y - t1RowH;
    // Celda color seguridad
    ref.page.drawRectangle({ x: 44, y: yBot, width: t1Cols[0], height: t1RowH, color: r.segBg, borderColor: getThemeBorder(), borderWidth: 0.6 });
    const sw = fonts.bold.widthOfTextAtSize(r.seg, 8);
    ref.page.drawText(r.seg, { x: 44 + (t1Cols[0] - sw) / 2, y: yBot + 7.2, size: 8, font: fonts.bold, color: r.segFg });
    // Celda color contrastante
    ref.page.drawRectangle({ x: 44 + t1Cols[0], y: yBot, width: t1Cols[1], height: t1RowH, color: r.conBg, borderColor: getThemeBorder(), borderWidth: 0.6 });
    const cw = fonts.bold.widthOfTextAtSize(r.con, 8);
    ref.page.drawText(r.con, { x: 44 + t1Cols[0] + (t1Cols[1] - cw) / 2, y: yBot + 7.2, size: 8, font: fonts.bold, color: r.conFg });
    // Celda descripción
    ref.page.drawRectangle({ x: 44 + t1Cols[0] + t1Cols[1], y: yBot, width: t1Cols[2], height: t1RowH, color: idx % 2 === 0 ? rgb(1, 1, 1) : getThemeCardBg(), borderColor: getThemeBorder(), borderWidth: 0.6 });
    ref.page.drawText(r.desc, { x: 44 + t1Cols[0] + t1Cols[1] + 8, y: yBot + 7.5, size: 7.4, font: fonts.regular, color: BANAMEX_DARK_TEXT });
    ref.y = yBot;
  });

  ref.page.drawText('* El color magenta se utiliza únicamente como color contrastante en señales de radiaciones ionizantes (NOM-026-STPS-2008).', {
    x: 44,
    y: ref.y - 10,
    size: 6.7,
    font: fonts.regular,
    color: BANAMEX_MUTED
  });
  ref.y -= 24;

  // ── 2. Dimensiones de las señales de seguridad e higiene ──
  ref.page.drawText('DIMENSIONES DE LAS SEÑALES DE SEGURIDAD E HIGIENE', {
    x: 44,
    y: ref.y,
    size: 8.8,
    font: fonts.bold,
    color: getThemePrimary()
  });
  ref.y -= 13;

  ref.y = drawJustifiedBlock(
    ref.page,
    'Las dimensiones de las señales de seguridad e higiene deben ser tales que el área superficial (S) y la distancia máxima de observación (L) cumplan con la relación establecida por la NOM-026-STPS-2008 (aplicable para distancias de observación entre 5 m y 50 m):',
    44,
    ref.y,
    524,
    fonts.regular,
    8.2,
    11.5
  );
  ref.y -= 4;

  const formBoxH = 34;
  ref.page.drawRectangle({
    x: 44,
    y: ref.y - formBoxH,
    width: 524,
    height: formBoxH,
    color: getThemeCardBg(),
    borderColor: getThemePrimary(),
    borderWidth: 0.7
  });
  const formulaTxt = 'S  >=  L² / 2000';
  const fw = fonts.bold.widthOfTextAtSize(formulaTxt, 12.5);
  ref.page.drawText(formulaTxt, { x: 44 + (524 - fw) / 2, y: ref.y - 15, size: 12.5, font: fonts.bold, color: getThemePrimary() });
  const legendTxt = 'Donde:   S = superficie de la señal en m²     |     L = distancia máxima de observación en metros (m)';
  const lw = fonts.regular.widthOfTextAtSize(legendTxt, 7.6);
  ref.page.drawText(legendTxt, { x: 44 + (524 - lw) / 2, y: ref.y - 27, size: 7.6, font: fonts.regular, color: BANAMEX_DARK_TEXT });
  ref.y -= formBoxH + 16;

  // ── 3. Tabla: Colores de Seguridad para Tuberías ──
  ref.page.drawText('TABLA DE COLORES DE SEGURIDAD PARA TUBERÍAS Y SU SIGNIFICADO', {
    x: 44,
    y: ref.y,
    size: 8.8,
    font: fonts.bold,
    color: getThemePrimary()
  });
  ref.y -= 8;

  const t2Cols = [150, 374];
  ref.page.drawRectangle({ x: 44, y: ref.y - 20, width: 524, height: 20, color: getThemePrimary() });
  const t2h1 = 'Color de seguridad';
  const t2h2 = 'Significado';
  ref.page.drawText(t2h1, { x: 44 + (t2Cols[0] - fonts.bold.widthOfTextAtSize(t2h1, 8)) / 2, y: ref.y - 13, size: 8, font: fonts.bold, color: rgb(1, 1, 1) });
  ref.page.drawText(t2h2, { x: 44 + t2Cols[0] + (t2Cols[1] - fonts.bold.widthOfTextAtSize(t2h2, 8)) / 2, y: ref.y - 13, size: 8, font: fonts.bold, color: rgb(1, 1, 1) });
  ref.y -= 20;

  const t2Rows = [
    { label: 'ROJO', bg: rgb(0.76, 0.08, 0.08), fg: rgb(1, 1, 1), desc: 'Identificación de tuberías contra incendio.' },
    { label: 'AMARILLO', bg: rgb(0.98, 0.85, 0.08), fg: rgb(0.08, 0.08, 0.08), desc: 'Identificación de fluidos peligrosos.' },
    { label: 'VERDE', bg: rgb(0.06, 0.56, 0.24), fg: rgb(1, 1, 1), desc: 'Identificación de fluidos de bajo riesgo.' }
  ];
  t2Rows.forEach((r, idx) => {
    const rowH = 22;
    const yBot = ref.y - rowH;
    ref.page.drawRectangle({ x: 44, y: yBot, width: t2Cols[0], height: rowH, color: r.bg, borderColor: getThemeBorder(), borderWidth: 0.6 });
    const rw = fonts.bold.widthOfTextAtSize(r.label, 8.2);
    ref.page.drawText(r.label, { x: 44 + (t2Cols[0] - rw) / 2, y: yBot + 7.5, size: 8.2, font: fonts.bold, color: r.fg });
    ref.page.drawRectangle({ x: 44 + t2Cols[0], y: yBot, width: t2Cols[1], height: rowH, color: idx % 2 === 0 ? rgb(1, 1, 1) : getThemeCardBg(), borderColor: getThemeBorder(), borderWidth: 0.6 });
    ref.page.drawText(r.desc, { x: 44 + t2Cols[0] + 10, y: yBot + 7.5, size: 8.2, font: fonts.bold, color: BANAMEX_DARK_TEXT });
    ref.y = yBot;
  });

  ref.y -= 18;

  // ── 4. Tabla: Formas Geométricas para Señales de Seguridad e Higiene ──
  ref.page.drawText('FORMAS GEOMÉTRICAS PARA SEÑALES DE SEGURIDAD E HIGIENE Y SU SIGNIFICADO', {
    x: 44,
    y: ref.y,
    size: 8.8,
    font: fonts.bold,
    color: getThemePrimary()
  });
  ref.y -= 8;

  const t3Cols = [90, 96, 186, 152];
  const t3Headers = ['Significado', 'Forma geométrica', 'Descripción de forma geométrica', 'Utilización'];
  ref.page.drawRectangle({ x: 44, y: ref.y - 22, width: 524, height: 22, color: getThemePrimary() });
  let tx = 44;
  t3Headers.forEach((h, i) => {
    const hw = fonts.bold.widthOfTextAtSize(h, 7.6);
    ref.page.drawText(h, { x: tx + (t3Cols[i] - hw) / 2, y: ref.y - 14, size: 7.6, font: fonts.bold, color: rgb(1, 1, 1) });
    tx += t3Cols[i];
  });
  ref.y -= 22;

  const t3Rows: { sig: string; kind: 'prohibicion' | 'obligacion' | 'precaucion' | 'informacion'; desc: string; uso: string; h: number }[] = [
    {
      sig: 'PROHIBICIÓN',
      kind: 'prohibicion',
      desc: 'Círculo con banda circular y banda diametral oblicua a 45° con la horizontal, dispuesta de la parte superior izquierda a la inferior derecha.',
      uso: 'Prohibición de una acción susceptible de provocar un riesgo.',
      h: 54
    },
    {
      sig: 'OBLIGACIÓN',
      kind: 'obligacion',
      desc: 'Círculo relleno en color azul de seguridad con pictograma en color blanco contrastante.',
      uso: 'Descripción de una acción obligatoria.',
      h: 46
    },
    {
      sig: 'PRECAUCIÓN',
      kind: 'precaucion',
      desc: 'Triángulo equilátero. La base deberá ser paralela a la horizontal.',
      uso: 'Advierte de un peligro.',
      h: 48
    },
    {
      sig: 'INFORMACIÓN',
      kind: 'informacion',
      desc: 'Cuadrado o rectángulo. La base medirá entre una y una y media veces la altura y deberá ser paralela a la horizontal.',
      uso: 'Proporciona información para casos de emergencia y equipo contra incendio.',
      h: 58
    }
  ];

  t3Rows.forEach((r, idx) => {
    const yBot = ref.y - r.h;
    const rowBg = idx % 2 === 0 ? rgb(1, 1, 1) : getThemeCardBg();
    let cx3 = 44;
    t3Cols.forEach((w) => {
      ref.page.drawRectangle({ x: cx3, y: yBot, width: w, height: r.h, color: rowBg, borderColor: getThemeBorder(), borderWidth: 0.6 });
      cx3 += w;
    });

    // Col 0: Significado
    const sigW = fonts.bold.widthOfTextAtSize(r.sig, 8.2);
    ref.page.drawText(r.sig, { x: 44 + (t3Cols[0] - sigW) / 2, y: yBot + r.h / 2 - 3, size: 8.2, font: fonts.bold, color: getThemePrimary() });

    // Col 1: Forma geométrica vectorial nítida
    const midX = 44 + t3Cols[0] + t3Cols[1] / 2;
    const midY = yBot + r.h / 2;
    if (r.kind === 'prohibicion') {
      ref.page.drawCircle({ x: midX, y: midY, size: 16, color: rgb(1, 1, 1), borderColor: rgb(0.76, 0.08, 0.08), borderWidth: 3.6 });
      ref.page.drawLine({ start: { x: midX - 11.2, y: midY + 11.2 }, end: { x: midX + 11.2, y: midY - 11.2 }, thickness: 3.4, color: rgb(0.76, 0.08, 0.08) });
    } else if (r.kind === 'obligacion') {
      ref.page.drawCircle({ x: midX, y: midY, size: 16, color: rgb(0.06, 0.26, 0.62) });
    } else if (r.kind === 'precaucion') {
      // Y-down en drawSvgPath: vértice superior con -y
      ref.page.drawSvgPath('M 0 -16 L 18 14 L -18 14 Z', {
        x: midX,
        y: midY,
        color: rgb(0.98, 0.85, 0.08),
        borderColor: rgb(0.08, 0.08, 0.08),
        borderWidth: 1.8
      });
    } else {
      // Información: rojo (contra incendio) y verde (evacuación / emergencia)
      ref.page.drawRectangle({ x: midX - 30, y: midY + 4, width: 17, height: 17, color: rgb(0.76, 0.08, 0.08) });
      ref.page.drawRectangle({ x: midX - 8, y: midY + 4, width: 38, height: 17, color: rgb(0.76, 0.08, 0.08) });
      ref.page.drawRectangle({ x: midX - 30, y: midY - 21, width: 17, height: 17, color: rgb(0.06, 0.56, 0.24) });
      ref.page.drawRectangle({ x: midX - 8, y: midY - 21, width: 38, height: 17, color: rgb(0.06, 0.56, 0.24) });
    }

    // Col 2: Descripción
    const dLines = wrapTextLines(r.desc, fonts.regular, 7.3, t3Cols[2] - 12);
    let dy = yBot + (r.h + (dLines.length - 1) * 9.5) / 2 - 2.5;
    for (const dl of dLines) {
      ref.page.drawText(dl, { x: 44 + t3Cols[0] + t3Cols[1] + 6, y: dy, size: 7.3, font: fonts.regular, color: BANAMEX_DARK_TEXT });
      dy -= 9.5;
    }

    // Col 3: Utilización
    const uLines = wrapTextLines(r.uso, fonts.regular, 7.3, t3Cols[3] - 12);
    let uy = yBot + (r.h + (uLines.length - 1) * 9.5) / 2 - 2.5;
    for (const ul of uLines) {
      ref.page.drawText(ul, { x: 44 + t3Cols[0] + t3Cols[1] + t3Cols[2] + 6, y: uy, size: 7.3, font: fonts.regular, color: BANAMEX_DARK_TEXT });
      uy -= 9.5;
    }

    ref.y = yBot;
  });

  ref.page.drawText('Fundamento normativo: NOM-026-STPS-2008, Colores y señales de seguridad e higiene, e identificación de riesgos por fluidos conducidos en tuberías · NOM-003-SEGOB-2011.', {
    x: 44,
    y: ref.y - 12,
    size: 6.5,
    font: fonts.regular,
    color: BANAMEX_MUTED
  });

  return ref.pages;
}

/** Pág. 21 — Presentación (reemplaza marcadores [Nombre comercial] y [Domicilio completo] con datos reales) */
export function renderPresentacionP21(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, commercialName, domicilioFull, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const ref = makeRef(outDoc, fonts, 'PREVENCIÓN | Presentación', sucursalClean, ejercicioClean, v15HeaderEmbed);

  ref.page.drawText('PREVENCIÓN', {
    x: 44,
    y: 678,
    size: 8.5,
    font: fonts.bold,
    color: getThemeAccent()
  });
  ref.page.drawText('Presentación', {
    x: 44,
    y: 646,
    size: 20,
    font: fonts.bold,
    color: getThemePrimary()
  });
  ref.page.drawLine({
    start: { x: 44, y: 637 },
    end: { x: 568, y: 637 },
    thickness: 0.7,
    color: getThemeBorder()
  });

  let y = 618;
  y = drawJustifiedBlock(
    ref.page,
    'El Programa Interno de Protección Civil refleja la cultura de prevención y seguridad de las instituciones y constituye una herramienta de planeación y operación. Permite organizar al personal, identificar riesgos, preparar la respuesta y coordinar acciones ante emergencias o desastres.',
    44,
    y,
    524,
    fonts.regular,
    10.5,
    14.8
  );
  y -= 10;

  const drawBand = (label: string, topY: number) => {
    ref.page.drawRectangle({ x: 44, y: topY - 22, width: 524, height: 22, color: getThemeCardBg() });
    ref.page.drawRectangle({ x: 44, y: topY - 22, width: 4.5, height: 22, color: getThemePrimary() });
    ref.page.drawText(label, { x: 56, y: topY - 14.5, size: 11, font: fonts.bold, color: getThemePrimary() });
    return topY - 36;
  };

  // Finalidad y alcance
  y = drawBand('Finalidad y alcance', y);
  y = drawJustifiedBlock(
    ref.page,
    `El presente Programa corresponde a ${cleanPdfText(commercialName)}, ubicado en ${cleanPdfText(domicilioFull)}. Su finalidad es salvaguardar la integridad física del personal, clientes, proveedores, visitantes y demás usuarios, así como proteger los bienes, equipos, instalaciones y el entorno.`,
    44,
    y,
    524,
    fonts.regular,
    10.5,
    14.8
  );
  y -= 8;
  y = drawJustifiedBlock(
    ref.page,
    'Es de observancia para propietarios, responsables y trabajadores, dentro del ámbito de sus respectivas funciones, y promueve la participación de todos en una cultura de autoprotección.',
    44,
    y,
    524,
    fonts.regular,
    10.5,
    14.8
  );
  y -= 14;

  // Estructura del Programa Interno
  y = drawBand('Estructura del Programa Interno', y);
  const items = [
    ['I. Plan operativo.', 'Establece la organización de protección civil, las brigadas, medidas preventivas, recursos y procedimientos de los subprogramas de prevención, auxilio y recuperación.'],
    ['II. Plan de contingencias.', 'Identifica y valora riesgos por puesto y actividad, y establece medidas y acciones de autoprotección, difusión y socialización.'],
    ['III. Plan de continuidad de operaciones.', 'Define las acciones para mantener o restablecer las actividades prioritarias del establecimiento después de una emergencia o desastre.']
  ];
  for (const [lead, body] of items) {
    y = drawJustifiedBlock(
      ref.page,
      `${lead} ${body}`,
      44,
      y,
      524,
      fonts.regular,
      10.5,
      14.6
    );
    y -= 6;
  }
  y -= 10;

  // Marco de elaboración
  const mPres = getMunicipalityContent(ctx.data.municipalityId);
  y = drawBand('Marco de elaboración', y);
  drawJustifiedBlock(
    ref.page,
    `La metodología atiende la Ley General de Protección Civil y su Reglamento, ${mPres.legalFrameworkShort}, las normas oficiales mexicanas y demás disposiciones aplicables. ${mPres.normativeReference}`,
    44,
    y,
    524,
    fonts.regular,
    10.5,
    14.8
  );

  return ref.pages;
}

/**
 * Cronograma de Difusión (matriz mensual ENE–DIC con P/R y responsable UIPC)
 * + Difusión y concientización + Información a la población externa.
 * Se adapta automáticamente a los colores y año (ejercicio) del banco activo.
 */
export function renderCronogramaDifusionPages(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const ref = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Cronograma de difusión',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const pg = ref.page;
  const primary = getThemePrimary();
  const accent = getThemeAccent();
  const cardBg = getThemeCardBg();
  const rowAlt = rgb(0.93, 0.95, 0.96);
  const borderCol = getThemeBorder();
  const textDark = BANAMEX_DARK_TEXT;
  const textMuted = BANAMEX_MUTED;

  let y = drawSectionHeading(
    pg,
    fonts,
    'CRONOGRAMA DE DIFUSIÓN',
    ref.y,
    `Programación anual de difusión y concientización para población interna y externa · Ejercicio ${ejercicioClean}.`
  );
  y -= 4;

  // --- Tabla mensual CRONOGRAMA DE DIFUSIÓN ---
  const tableX = 44;
  const tableW = 524;
  const actW = 148;
  const prW = 20;
  const respW = 72;
  const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  const monthW = (tableW - actW - prW - respW) / months.length; // 23.666 pt

  // Banda título superior
  const titleH = 21;
  pg.drawRectangle({ x: tableX, y: y - titleH, width: tableW, height: titleH, color: primary });
  const titleTxt = cleanPdfText(`CRONOGRAMA DE DIFUSIÓN ${ejercicioClean}`);
  const titleW = fonts.bold.widthOfTextAtSize(titleTxt, 10);
  pg.drawText(titleTxt, {
    x: tableX + (tableW - titleW) / 2,
    y: y - titleH + 6.5,
    size: 10,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  });
  y -= titleH;

  // Fila encabezados (ACTIVIDADES | ENE..DIC | RESPONSABLE)
  const hdrH = 24;
  pg.drawRectangle({
    x: tableX,
    y: y - hdrH,
    width: tableW,
    height: hdrH,
    color: rowAlt,
    borderColor: borderCol,
    borderWidth: 0.6
  });
  // Divisor columnas principales
  pg.drawLine({ start: { x: tableX + actW, y }, end: { x: tableX + actW, y: y - hdrH }, thickness: 0.6, color: borderCol });
  pg.drawLine({
    start: { x: tableX + actW + prW, y },
    end: { x: tableX + actW + prW, y: y - hdrH },
    thickness: 0.6,
    color: borderCol
  });
  pg.drawText('ACTIVIDADES', {
    x: tableX + 8,
    y: y - hdrH + 8.5,
    size: 7.4,
    font: fonts.bold,
    color: primary
  });
  pg.drawText('P/R', {
    x: tableX + actW + 3.5,
    y: y - hdrH + 8.5,
    size: 6.2,
    font: fonts.bold,
    color: primary
  });
  months.forEach((m, idx) => {
    const mx = tableX + actW + prW + idx * monthW;
    pg.drawLine({ start: { x: mx, y }, end: { x: mx, y: y - hdrH }, thickness: 0.5, color: borderCol });
    const mw = fonts.bold.widthOfTextAtSize(m, 6.2);
    pg.drawText(m, {
      x: mx + (monthW - mw) / 2,
      y: y - hdrH + 8.5,
      size: 6.2,
      font: fonts.bold,
      color: primary
    });
  });
  const respX = tableX + actW + prW + months.length * monthW;
  pg.drawLine({ start: { x: respX, y }, end: { x: respX, y: y - hdrH }, thickness: 0.6, color: borderCol });
  const rHdr = 'RESPONSABLE';
  const rHdrW = fonts.bold.widthOfTextAtSize(rHdr, 6.6);
  pg.drawText(rHdr, {
    x: respX + (respW - rHdrW) / 2,
    y: y - hdrH + 8.5,
    size: 6.6,
    font: fonts.bold,
    color: primary
  });
  y -= hdrH;

  // Sub-fila de año bajo los meses
  const subH = 14;
  pg.drawRectangle({
    x: tableX,
    y: y - subH,
    width: tableW,
    height: subH,
    color: cardBg,
    borderColor: borderCol,
    borderWidth: 0.5
  });
  const yrStr = cleanPdfText(ejercicioClean);
  const yrW = fonts.bold.widthOfTextAtSize(yrStr, 7.2);
  pg.drawText(yrStr, {
    x: tableX + actW + prW + (months.length * monthW - yrW) / 2,
    y: y - subH + 4,
    size: 7.2,
    font: fonts.bold,
    color: accent
  });
  y -= subH;

  // Helper para dibujar grupo de filas (A Plan Operativo / 6. Difusión y concientización)
  const drawActivityGroup = (
    label: string,
    progMonths: number[],
    realMonths: number[],
    responsible: string,
    showPRLabels: boolean
  ) => {
    const rH = 17;
    const totalH = rH * 2;
    pg.drawRectangle({
      x: tableX,
      y: y - totalH,
      width: tableW,
      height: totalH,
      color: rgb(1, 1, 1),
      borderColor: borderCol,
      borderWidth: 0.6
    });
    // Línea horizontal entre fila P y fila R
    pg.drawLine({
      start: { x: tableX + actW, y: y - rH },
      end: { x: respX, y: y - rH },
      thickness: 0.5,
      color: borderCol
    });
    // Actividad
    pg.drawText(cleanPdfText(label), {
      x: tableX + 7,
      y: y - totalH / 2 - 2.5,
      size: 7.5,
      font: showPRLabels ? fonts.bold : fonts.regular,
      color: textDark
    });
    // Columna P / R
    pg.drawLine({ start: { x: tableX + actW, y }, end: { x: tableX + actW, y: y - totalH }, thickness: 0.6, color: borderCol });
    pg.drawLine({
      start: { x: tableX + actW + prW, y },
      end: { x: tableX + actW + prW, y: y - totalH },
      thickness: 0.6,
      color: borderCol
    });
    if (showPRLabels) {
      pg.drawRectangle({ x: tableX + actW + 0.5, y: y - rH + 0.5, width: prW - 1, height: rH - 1, color: rowAlt });
      pg.drawRectangle({ x: tableX + actW + 0.5, y: y - totalH + 0.5, width: prW - 1, height: rH - 1, color: cardBg });
      pg.drawText('P', { x: tableX + actW + 7.5, y: y - rH + 5.5, size: 7.2, font: fonts.bold, color: primary });
      pg.drawText('R', { x: tableX + actW + 7.3, y: y - totalH + 5.5, size: 7.2, font: fonts.bold, color: textDark });
    }
    // Meses
    for (let i = 0; i < months.length; i++) {
      const mx = tableX + actW + prW + i * monthW;
      pg.drawLine({ start: { x: mx, y }, end: { x: mx, y: y - totalH }, thickness: 0.5, color: borderCol });
      if (progMonths.includes(i)) {
        const xw = fonts.bold.widthOfTextAtSize('X', 8.2);
        pg.drawText('X', {
          x: mx + (monthW - xw) / 2,
          y: y - rH + 5,
          size: 8.2,
          font: fonts.bold,
          color: primary
        });
      }
      if (realMonths.includes(i)) {
        const xw = fonts.bold.widthOfTextAtSize('X', 8.2);
        pg.drawText('X', {
          x: mx + (monthW - xw) / 2,
          y: y - totalH + 5,
          size: 8.2,
          font: fonts.bold,
          color: accent
        });
      }
    }
    // Responsable
    pg.drawLine({ start: { x: respX, y }, end: { x: respX, y: y - totalH }, thickness: 0.6, color: borderCol });
    const rw = fonts.bold.widthOfTextAtSize(responsible, 7.6);
    pg.drawText(responsible, {
      x: respX + (respW - rw) / 2,
      y: y - totalH / 2 - 2.5,
      size: 7.6,
      font: fonts.bold,
      color: primary
    });
    y -= totalH;
  };

  drawActivityGroup('A. Plan Operativo', [], [], 'UIPC', false);
  // Prellenado con las mismas fechas solicitadas: P = ENE, MAR, MAY, AGO, NOV | R = ENE, MAR, MAY
  drawActivityGroup('6. Difusión y concientización', [0, 2, 4, 7, 10], [0, 2, 4], 'UIPC', true);

  // Pie de abreviaturas
  const legH = 26;
  pg.drawRectangle({
    x: tableX,
    y: y - legH,
    width: tableW,
    height: legH,
    color: rowAlt,
    borderColor: borderCol,
    borderWidth: 0.6
  });
  pg.drawText('P: Programado', { x: tableX + 8, y: y - 10.5, size: 6.8, font: fonts.bold, color: primary });
  pg.drawText('R: Real', { x: tableX + 8, y: y - 21, size: 6.8, font: fonts.bold, color: accent });
  const abvTitle = 'ABREVIATURAS';
  const abvTitleW = fonts.bold.widthOfTextAtSize(abvTitle, 6.8);
  pg.drawText(abvTitle, {
    x: tableX + 120 + (tableW - 130 - abvTitleW) / 2,
    y: y - 10.5,
    size: 6.8,
    font: fonts.bold,
    color: primary
  });
  const abvBody = 'P.I.P.C.: Programa Interno de Protección Civil     |     U.I.P.C.: Unidad Interna de Protección Civil';
  const abvBodyW = fonts.regular.widthOfTextAtSize(abvBody, 6.6);
  pg.drawText(abvBody, {
    x: tableX + 120 + (tableW - 130 - abvBodyW) / 2,
    y: y - 21,
    size: 6.6,
    font: fonts.regular,
    color: textMuted
  });
  y -= legH + 22;

  // --- Sección DIFUSIÓN Y CONCIENTIZACIÓN ---
  const drawSubHeading = (title: string) => {
    pg.drawRectangle({ x: 44, y: y - 2, width: 3.5, height: 14, color: accent });
    pg.drawText(cleanPdfText(title), {
      x: 54,
      y: y + 1,
      size: 10.5,
      font: fonts.bold,
      color: primary
    });
    y -= 17;
  };

  drawSubHeading('DIFUSIÓN Y CONCIENTIZACIÓN');
  const difParagraphs = [
    'Con esta herramienta se busca sensibilizar en materia de protección civil y promover la cultura de la prevención entre la población interna y externa del inmueble; esto se logra por medio de diversas estrategias como material impreso, audiovisuales, pláticas y semanas de prevención, entre otros.',
    'Los integrantes de la Unidad Interna de Protección Civil realizan reuniones informativas por turnos, departamentos o áreas operativas, de modo que todos los empleados del establecimiento reciban una explicación del plan de emergencias.',
    'Los temas para motivar deben estar enfocados en reforzar los resultados de la capacitación, sensibilizar para la evaluación de resultados durante los simulacros y promover cambios de conductas y actitudes difundiendo el programa interno. Por lo anterior, se considera la entrega de un tríptico o material informativo a cada uno de los colaboradores con al menos los siguientes puntos:'
  ];
  for (const para of difParagraphs) {
    y = drawJustifiedBlock(pg, cleanPdfText(para), 44, y, 524, fonts.regular, 8.8, 12.6, textDark);
    y -= 6;
  }

  const bullets = [
    'Precauciones para evitar condiciones que originen eventos de riesgo.',
    'Cómo informar cuando detecten una emergencia.',
    'Tipos de alarma que existen en el inmueble.',
    'Acciones de qué hacer en caso de emergencia.',
    'Prevención de incendios.',
    'Primeros auxilios.',
    'Evacuación.'
  ];
  y -= 2;
  for (const b of bullets) {
    pg.drawCircle({ x: 56, y: y + 2.5, size: 1.9, color: accent });
    const bLines = wrapTextLines(cleanPdfText(b), fonts.regular, 8.6, 496);
    for (const ln of bLines) {
      pg.drawText(ln, { x: 64, y, size: 8.6, font: fonts.regular, color: textDark });
      y -= 12;
    }
    y -= 2;
  }
  y -= 5;
  y = drawJustifiedBlock(
    pg,
    'Por medio de una lista de control firmada por el colaborador se evidencia la entrega de dicha información.',
    44,
    y,
    524,
    fonts.bold,
    8.6,
    12.4,
    primary
  );
  y -= 18;

  // --- Sección INFORMACIÓN A LA POBLACIÓN EXTERNA ---
  drawSubHeading('INFORMACIÓN A LA POBLACIÓN EXTERNA');
  const extParagraphs = [
    'Para la población externa se deberán incluir letreros, carteles y avisos visibles que contengan consignas sobre prevención de riesgos y actuación en caso de emergencias: señalización, rutas de evacuación, alarmas, ubicación de equipos de emergencia y zonas seguras dentro del inmueble. Dependiendo de la naturaleza de la población externa, la información se hace llegar por medio de inducciones, señalización visible, recepción y avisos informativos.',
    'De acuerdo con la zona propensa a huracanes, se contará con folletos, letreros o medios impresos en los que se indiquen a los visitantes y usuarios los procedimientos aplicables en caso de presentarse este fenómeno, especialmente durante la temporada de ciclones tropicales.'
  ];
  for (const para of extParagraphs) {
    y = drawJustifiedBlock(pg, cleanPdfText(para), 44, y, 524, fonts.regular, 8.8, 12.6, textDark);
    y -= 6;
  }

  return ref.pages;
}

/**
 * Página de Medios de Difusión con 4 carteles informativos modernos de nivel bancario
 * generados para exhibición en sucursal (cuadrícula 2×2).
 */
export async function renderMediosDifusionPages(ctx: DynamicRenderCtx): Promise<PDFPage[]> {
  const { outDoc, fonts, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const ref = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Medios de difusión',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const pg = ref.page;
  const primary = getThemePrimary();
  const cardBg = getThemeCardBg();
  const borderCol = getThemeBorder();

  const headerY = drawSectionHeading(
    pg,
    fonts,
    'MEDIOS DE DIFUSIÓN',
    ref.y,
    'Material gráfico informativo sugerido para exhibición visible en áreas de atención al público y personal de la sucursal.'
  );

  const posters = [
    { url: '/difusion/siat_ct_alertas.jpg', caption: 'Sistema de Alerta Temprana — Ciclones Tropicales (SIAT-CT)' },
    { url: '/difusion/huracan_guia.jpg', caption: '¿Qué hacer antes, durante y después de un huracán?' },
    { url: '/difusion/incendio_evacuacion.jpg', caption: 'Actuación ante incendio y evacuación ordenada' },
    { url: '/difusion/cultura_prevencion.jpg', caption: 'Cultura de prevención y atención a emergencias en sucursal' }
  ];

  const startX = 44;
  const topY = headerY - 6;
  const gapX = 16;
  const gapY = 14;
  const cardW = (524 - gapX) / 2; // 254 pt
  const cardH = 290;
  const capH = 22;

  for (let i = 0; i < posters.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const cx = startX + col * (cardW + gapX);
    const cy = topY - (row + 1) * cardH - row * gapY;

    pg.drawRectangle({
      x: cx,
      y: cy,
      width: cardW,
      height: cardH,
      color: rgb(1, 1, 1),
      borderColor: borderCol,
      borderWidth: 0.7
    });

    const img = await fetchMapImageWithFallback(ctx, null, posters[i].url);
    if (img) {
      drawFittedImageInBox(pg, img, cx + 6, cy + capH + 4, cardW - 12, cardH - capH - 10);
    }

    pg.drawRectangle({
      x: cx,
      y: cy,
      width: cardW,
      height: capH,
      color: cardBg,
      borderColor: borderCol,
      borderWidth: 0.5
    });
    const capTxt = cleanPdfText(posters[i].caption);
    const capSize = 6.7;
    const capW = fonts.bold.widthOfTextAtSize(capTxt, capSize);
    pg.drawText(capTxt, {
      x: cx + Math.max(6, (cardW - capW) / 2),
      y: cy + 7.5,
      size: capSize,
      font: fonts.bold,
      color: primary
    });
  }

  return ref.pages;
}

/**
 * Designación de Responsables y Brigadistas con nombres y puestos reales (solo BBVA y HSBC).
 * Agrupa automáticamente al personal registrado según `brigadeRole` y `specialtyBrigade`,
 * admitiendo múltiples integrantes en la misma brigada.
 */
export function renderDesignacionResponsablesPages(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, commercialName, sucursalClean, sirhClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const primary = getThemePrimary();
  const accent = getThemeAccent();
  const cardBg = getThemeCardBg();
  const borderCol = getThemeBorder();
  const textDark = BANAMEX_DARK_TEXT;
  const profile = BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex;
  const codeLabel = profile.branchCodeLabel || 'CR';

  const personnel = Array.isArray(data.personnel) ? data.personnel.filter((p) => p.name?.trim()) : [];

  const titularMember =
    personnel.find((p) => p.brigadeRole === 'titular') ||
    (data.titularNombre?.trim()
      ? { id: '__titular', name: data.titularNombre.trim(), puesto: 'Gerente / Responsable del inmueble', brigadeRole: 'titular' as const, officePhone: '', authorizedPhone: '' }
      : undefined);

  const suplenteMember =
    personnel.find((p) => p.brigadeRole === 'suplente' && p.id !== titularMember?.id) ||
    (data.suplenteNombre?.trim()
      ? { id: '__suplente', name: data.suplenteNombre.trim(), puesto: 'Suplente / Jefe de Piso', brigadeRole: 'suplente' as const, officePhone: '', authorizedPhone: '' }
      : undefined);

  const jefeBrigadaMember =
    personnel.find(
      (p) =>
        p.id !== titularMember?.id &&
        p.id !== suplenteMember?.id &&
        (p.specialtyBrigade === 'ninguna' || !p.specialtyBrigade) &&
        p.brigadeRole !== 'complementaria'
    ) ||
    personnel.find((p) => p.id !== titularMember?.id && p.id !== suplenteMember?.id) ||
    suplenteMember;

  const getBrigadeMembers = (
    specialty: 'incendios' | 'primeros_auxilios' | 'evacuacion' | 'busqueda_rescate',
    fallbackRole?: 'incendios' | 'primeros_auxilios' | 'evacuacion'
  ): BankPersonnelMember[] => {
    const out: BankPersonnelMember[] = [];
    const seen = new Set<string>();
    for (const p of personnel) {
      if (seen.has(p.id)) continue;
      const hasExplicitSpecialty = p.specialtyBrigade && p.specialtyBrigade !== 'ninguna';
      const matchesSpecialty = p.specialtyBrigade === specialty;
      const matchesFallback = !hasExplicitSpecialty && fallbackRole && p.brigadeRole === fallbackRole;
      if (matchesSpecialty || matchesFallback) {
        seen.add(p.id);
        out.push(p);
      }
    }
    return out;
  };

  // --- Helper visual para bloques de rol / brigada ---
  const drawRoleCard = (
    pg: PDFPage,
    topY: number,
    title: string,
    members: { name: string; puesto: string }[],
    bullets: string[],
    emptyLabel = 'Sin asignación específica (apoyo de brigada multifuncional)'
  ): number => {
    const x = 44;
    const w = 524;
    const padX = 12;

    // Pre-calcular altura
    const titleH = 20;
    const memberLines = members.length > 0 ? members.length : 1;
    const memberH = 14 * memberLines + 4;
    let bulletsH = 0;
    const wrappedBullets: string[][] = [];
    for (const b of bullets) {
      const lines = wrapTextLines(cleanPdfText(b), fonts.regular, 8.2, w - padX * 2 - 14);
      wrappedBullets.push(lines);
      bulletsH += lines.length * 10.8 + 2.5;
    }
    const cardH = titleH + memberH + 14 + bulletsH + 8;

    // Fondo y borde
    pg.drawRectangle({
      x,
      y: topY - cardH,
      width: w,
      height: cardH,
      color: rgb(1, 1, 1),
      borderColor: borderCol,
      borderWidth: 0.65
    });
    // Franja superior del rol
    pg.drawRectangle({ x, y: topY - titleH, width: w, height: titleH, color: cardBg });
    pg.drawRectangle({ x, y: topY - cardH, width: 3.5, height: cardH, color: primary });
    pg.drawText(cleanPdfText(title), {
      x: x + padX,
      y: topY - titleH + 6.5,
      size: 9.0,
      font: fonts.bold,
      color: primary
    });

    let cy = topY - titleH - 12;
    if (members.length === 0) {
      pg.drawText(cleanPdfText(emptyLabel), {
        x: x + padX,
        y: cy,
        size: 8.2,
        font: fonts.regular,
        color: BANAMEX_MUTED
      });
      cy -= 14;
    } else {
      for (const m of members) {
        const label = members.length > 1 ? 'Integrante: ' : 'Nombre: ';
        const lblW = fonts.bold.widthOfTextAtSize(label, 8.4);
        pg.drawText(label, { x: x + padX, y: cy, size: 8.4, font: fonts.bold, color: accent });
        const nameTxt = cleanPdfText(m.name.toUpperCase());
        pg.drawText(nameTxt, { x: x + padX + lblW, y: cy, size: 8.4, font: fonts.bold, color: textDark });
        const nameW = fonts.bold.widthOfTextAtSize(nameTxt, 8.4);
        if (m.puesto?.trim()) {
          const pTxt = cleanPdfText(`   |   Puesto: ${m.puesto.trim()}`);
          if (x + padX + lblW + nameW + fonts.regular.widthOfTextAtSize(pTxt, 8.0) < x + w - padX) {
            pg.drawText(pTxt, {
              x: x + padX + lblW + nameW,
              y: cy,
              size: 8.0,
              font: fonts.regular,
              color: BANAMEX_MUTED
            });
          }
        }
        cy -= 13.5;
      }
    }

    cy -= 2;
    pg.drawText('Responsabilidades y Funciones:', {
      x: x + padX,
      y: cy,
      size: 8.1,
      font: fonts.bold,
      color: primary
    });
    cy -= 12;

    for (const lines of wrappedBullets) {
      pg.drawCircle({ x: x + padX + 4, y: cy + 2.4, size: 1.6, color: accent });
      for (const ln of lines) {
        pg.drawText(ln, { x: x + padX + 12, y: cy, size: 8.2, font: fonts.regular, color: textDark });
        cy -= 10.8;
      }
      cy -= 2.5;
    }

    return topY - cardH - 10;
  };

  // ==================== PÁGINA 1: Introducción + Estructura Organizacional ====================
  const ref1 = makeRef(
    outDoc,
    fonts,
    'ORGANIZACIÓN | Designación de responsables',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const pg1 = ref1.page;
  let y1 = drawSectionHeading(
    pg1,
    fonts,
    'DESIGNACIÓN DE RESPONSABLES',
    ref1.y,
    `${cleanPdfText(commercialName)} · Unidad Interna de Protección Civil · Ejercicio ${ejercicioClean}`
  );
  y1 -= 4;

  // 1. INTRODUCCIÓN Y OBJETIVO
  pg1.drawRectangle({ x: 44, y: y1 - 2, width: 3.5, height: 13, color: accent });
  pg1.drawText('1. INTRODUCCIÓN Y OBJETIVO', {
    x: 53,
    y: y1 + 1,
    size: 9.8,
    font: fonts.bold,
    color: primary
  });
  y1 -= 16;
  y1 = drawJustifiedBlock(
    pg1,
    'DESIGNACIÓN DE RESPONSABILIDADES: Esta función requiere que se defina con toda claridad el nombre y ubicación del responsable y suplentes de la organización de respuesta del Programa Interno de Protección Civil en el inmueble, previendo su más amplia difusión entre el personal, a efecto de que quien detecte la presencia o proximidad de una emergencia la reporte de inmediato.',
    44,
    y1,
    524,
    fonts.regular,
    8.7,
    12.5,
    textDark
  );
  y1 -= 14;

  // 2. ESTRUCTURA ORGANIZACIONAL (MANDO Y COORDINACIÓN)
  pg1.drawRectangle({ x: 44, y: y1 - 2, width: 3.5, height: 13, color: accent });
  pg1.drawText('2. ESTRUCTURA ORGANIZACIONAL (MANDO Y COORDINACIÓN)', {
    x: 53,
    y: y1 + 1,
    size: 9.8,
    font: fonts.bold,
    color: primary
  });
  y1 -= 16;

  y1 = drawRoleCard(
    pg1,
    y1,
    'Responsable del Inmueble / Coordinador General de la UIPC',
    titularMember ? [{ name: titularMember.name, puesto: titularMember.puesto }] : [],
    [
      'Asumir la máxima autoridad y responsabilidad en la implementación del Programa Interno de Protección Civil.',
      'Coordinar la elaboración, actualización y difusión permanente del programa.',
      'Tomar el mando directo de las acciones de respuesta ante cualquier emergencia real.',
      'Determinar el inicio de la emergencia y dar la orden de evacuación o repliegue según corresponda.',
      'Fungir como único enlace oficial con las autoridades externas (Protección Civil, Bomberos, Seguridad Pública).'
    ],
    'Por designar en la sección de Personal y Brigadas'
  );

  y1 = drawRoleCard(
    pg1,
    y1,
    'Jefe de Piso',
    suplenteMember ? [{ name: suplenteMember.name, puesto: suplenteMember.puesto }] : [],
    [
      'Coordinar las acciones preventivas y de respuesta en el piso o área asignada.',
      'Verificar diariamente que las rutas de evacuación y salidas de emergencia de su zona estén despejadas.',
      'Recibir reportes de riesgos por parte de los brigadistas y canalizarlos a la Coordinación General.',
      'Asegurar que todo el personal a su cargo participe activamente en simulacros y capacitaciones.'
    ],
    'Por designar en la sección de Personal y Brigadas'
  );

  drawRoleCard(
    pg1,
    y1,
    'Jefe de Brigada',
    jefeBrigadaMember ? [{ name: jefeBrigadaMember.name, puesto: jefeBrigadaMember.puesto }] : [],
    [
      'Coordinar operativamente a los brigadistas de las distintas especialidades durante un siniestro.',
      'Supervisar que los equipos de emergencia (extintores, botiquines, señalización) estén disponibles y funcionales.',
      'Realizar el pase de lista de los brigadistas en el punto de reunión.',
      'Organizar el Puesto de Mando Unificado en la zona de seguridad.'
    ],
    'Por designar en la sección de Personal y Brigadas'
  );

  // ==================== PÁGINA 2: Designación de Brigadistas (A–D) ====================
  const ref2 = makeRef(
    outDoc,
    fonts,
    'ORGANIZACIÓN | Designación de brigadistas',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const pg2 = ref2.page;
  let y2 = drawSectionHeading(
    pg2,
    fonts,
    `3. DESIGNACIÓN DE BRIGADISTAS (${codeLabel} ${sirhClean})`,
    ref2.y,
    'Asignación automática por especialidad registrada en la sección de Personal y Brigadas de la sucursal.'
  );
  y2 -= 2;

  const brigIncendio = getBrigadeMembers('incendios', 'incendios');
  const brigAuxilios = getBrigadeMembers('primeros_auxilios', 'primeros_auxilios');
  const brigEvac = getBrigadeMembers('evacuacion', 'evacuacion');
  const brigRescate = getBrigadeMembers('busqueda_rescate');

  y2 = drawRoleCard(
    pg2,
    y2,
    'A. Brigada de Prevención y Combate de Conatos de Incendio (Uso y manejo de extintores)',
    brigIncendio.map((p) => ({ name: p.name, puesto: p.puesto })),
    [
      'Identificar y eliminar condiciones inseguras que puedan provocar fuego.',
      'Operar los equipos contra incendio (extintores e hidrantes) para combatir el fuego en su etapa inicial (conato).',
      'Solicitar apoyo externo si el fuego sale de control y replegarse.',
      'Verificar mensualmente la vigencia, presión y estado físico de los extintores.'
    ]
  );

  y2 = drawRoleCard(
    pg2,
    y2,
    'B. Brigada de Primeros Auxilios',
    brigAuxilios.map((p) => ({ name: p.name, puesto: p.puesto })),
    [
      'Proporcionar cuidados inmediatos y temporales a víctimas de accidentes o enfermedades repentinas.',
      'Realizar el triage (clasificación de lesionados) si la emergencia lo requiere.',
      'Mantener el botiquín de primeros auxilios abastecido y revisar la caducidad de los insumos.',
      'Entregar a los pacientes al personal médico profesional con la información recabada.'
    ]
  );

  y2 = drawRoleCard(
    pg2,
    y2,
    'C. Brigada de Evacuación',
    brigEvac.map((p) => ({ name: p.name, puesto: p.puesto })),
    [
      'Conducir al personal, clientes y visitantes hacia las rutas de evacuación y zonas de seguridad.',
      'Evitar el pánico y asegurar que la salida se realice de forma ordenada y rápida.',
      'Verificar que ninguna persona regrese al inmueble hasta que se declare el fin de la emergencia.',
      'Realizar el censo del personal evacuado en el Punto de Reunión.'
    ]
  );

  drawRoleCard(
    pg2,
    y2,
    'D. Brigada de Búsqueda y Rescate',
    brigRescate.map((p) => ({ name: p.name, puesto: p.puesto })),
    [
      'Realizar recorridos de búsqueda inmediatos tras el impacto de la emergencia (si es seguro hacerlo).',
      'Localizar y extraer a personas atrapadas o que no hayan podido evacuar por sus propios medios.',
      'Realizar la evaluación visual inicial de daños en la estructura del inmueble.',
      'Informar al Jefe de Brigada sobre los hallazgos y el estado de las instalaciones.'
    ]
  );

  return [pg1, pg2];
}

/**
 * Página introductoria del Subprograma de Auxilio, Fase de Alerta y Designación
 * de Responsables del Sistema de Alertamiento (solo BBVA y HSBC; Banamex intacto).
 * Se coloca inmediatamente antes de la tabla de códigos de colores (P99).
 */
export function renderSubprogramaAuxilioAlertamientoPage(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const primary = getThemePrimary();
  const accent = getThemeAccent();
  const cardBg = getThemeCardBg();
  const borderCol = getThemeBorder();
  const textDark = BANAMEX_DARK_TEXT;
  const bankName = (BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex).name;

  const ref = makeRef(
    outDoc,
    fonts,
    'AUXILIO | Subprograma de auxilio y fase de alerta',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const pg = ref.page;
  let y = drawSectionHeading(
    pg,
    fonts,
    'I. PLAN OPERATIVO — b) SUBPROGRAMA DE AUXILIO',
    ref.y,
    `Procedimientos de emergencia, fase de alerta y responsables del sistema de alertamiento · ${bankName}.`
  );
  y -= 4;

  const drawSubBar = (title: string) => {
    pg.drawRectangle({ x: 44, y: y - 2, width: 3.5, height: 13, color: accent });
    pg.drawText(cleanPdfText(title), {
      x: 53,
      y: y + 1,
      size: 9.8,
      font: fonts.bold,
      color: primary
    });
    y -= 16;
  };

  y = drawJustifiedBlock(
    pg,
    'Conjunto de actividades encaminadas principalmente a salvaguardar a la población que se encuentra en peligro, a fin de mantener en funcionamiento los servicios y equipamiento estratégicos, la seguridad de bienes y el equilibrio del entorno.',
    44,
    y,
    524,
    fonts.regular,
    9.0,
    13.0,
    textDark
  );
  y -= 8;

  // Comprende
  pg.drawRectangle({ x: 44, y: y - 50, width: 524, height: 52, color: cardBg, borderColor: borderCol, borderWidth: 0.6 });
  pg.drawRectangle({ x: 44, y: y - 50, width: 3.5, height: 52, color: primary });
  pg.drawText('Este plan comprende:', { x: 56, y: y - 13, size: 8.6, font: fonts.bold, color: primary });
  const compItems = ['•  Alertamiento', '•  Plan de emergencia para cada riesgo', '•  Evaluación de daños'];
  compItems.forEach((it, idx) => {
    pg.drawText(it, { x: 64, y: y - 25 - idx * 10.5, size: 8.5, font: fonts.regular, color: textDark });
  });
  y -= 66;

  // Objetivos
  drawSubBar('OBJETIVOS');
  const objetivos = [
    'Efectuar coordinadamente las acciones de auxilio en caso de que se produzca un siniestro en el inmueble (responsabilidades a cargo de las brigadas).',
    'Concertar con los elementos de seguridad y auxilio las acciones a efectuarse en caso de alto riesgo o siniestro.',
    'Contar con un directorio de los servicios de auxilio y seguridad, dividiendo el subprograma de auxilio en las actividades y tareas de trabajo a realizar ante una situación de alto riesgo, siniestro o desastre.'
  ];
  for (const obj of objetivos) {
    pg.drawCircle({ x: 52, y: y + 2.5, size: 1.8, color: accent });
    const lines = wrapTextLines(cleanPdfText(obj), fonts.regular, 8.7, 502);
    for (const ln of lines) {
      pg.drawText(ln, { x: 60, y, size: 8.7, font: fonts.regular, color: textDark });
      y -= 12.2;
    }
    y -= 3;
  }
  y -= 10;

  // 1. PROCEDIMIENTOS DE EMERGENCIA / 1.1 FASE DE ALERTA
  drawSubBar('1. PROCEDIMIENTOS DE EMERGENCIA — 1.1. FASE DE ALERTA');
  y = drawJustifiedBlock(
    pg,
    `La actividad de "alerta" es una de las piezas clave en la reducción de daños y pérdidas que puede originar un siniestro previsible. En caso de emergencia, ${bankName} cuenta con el siguiente sistema de alertamiento:`,
    44,
    y,
    524,
    fonts.regular,
    8.9,
    12.8,
    textDark
  );
  y -= 10;

  // Tabla de alertamiento (3 columnas)
  const tblX = 44;
  const colW = [118, 198, 208];
  const tblW = colW[0] + colW[1] + colW[2];
  const hdrH = 22;
  pg.drawRectangle({ x: tblX, y: y - hdrH, width: tblW, height: hdrH, color: primary });
  const headers = ['Alertamiento', 'Descripción', 'Activación'];
  let hx = tblX;
  headers.forEach((h, i) => {
    const hw = fonts.bold.widthOfTextAtSize(h, 8.6);
    pg.drawText(h, { x: hx + (colW[i] - hw) / 2, y: y - hdrH + 7, size: 8.6, font: fonts.bold, color: rgb(1, 1, 1) });
    hx += colW[i];
  });
  y -= hdrH;

  const rowH = 44;
  pg.drawRectangle({
    x: tblX,
    y: y - rowH,
    width: tblW,
    height: rowH,
    color: rgb(1, 1, 1),
    borderColor: borderCol,
    borderWidth: 0.65
  });
  pg.drawLine({ start: { x: tblX + colW[0], y }, end: { x: tblX + colW[0], y: y - rowH }, thickness: 0.6, color: borderCol });
  pg.drawLine({
    start: { x: tblX + colW[0] + colW[1], y },
    end: { x: tblX + colW[0] + colW[1], y: y - rowH },
    thickness: 0.6,
    color: borderCol
  });
  pg.drawText('Sistema de alarma', {
    x: tblX + 10,
    y: y - rowH / 2 - 2.5,
    size: 8.7,
    font: fonts.bold,
    color: primary
  });
  const descLines = wrapTextLines(
    'Audible y visual (se realizará mediante instrucciones del Coordinador General).',
    fonts.regular,
    8.3,
    colW[1] - 16
  );
  descLines.forEach((ln, idx) => {
    pg.drawText(ln, { x: tblX + colW[0] + 8, y: y - 16 - idx * 11, size: 8.3, font: fonts.regular, color: textDark });
  });
  const actLines = wrapTextLines(
    'El Coordinador emitirá los mensajes a través de los códigos de emergencia establecidos.',
    fonts.regular,
    8.3,
    colW[2] - 16
  );
  actLines.forEach((ln, idx) => {
    pg.drawText(ln, {
      x: tblX + colW[0] + colW[1] + 8,
      y: y - 16 - idx * 11,
      size: 8.3,
      font: fonts.regular,
      color: textDark
    });
  });
  y -= rowH + 22;

  // DESIGNACIÓN DE RESPONSABLES DEL SISTEMA DE ALERTAMIENTO
  drawSubBar('DESIGNACIÓN DE RESPONSABLES DEL SISTEMA DE ALERTAMIENTO');
  y = drawJustifiedBlock(
    pg,
    'El alertamiento para iniciar los procedimientos de auxilio será responsabilidad del Coordinador General de la UIPC, mediante la comunicación telefónica y avisos internos dirigidos al personal brigadista, así como para alertar oportunamente a los servicios externos de emergencia.',
    44,
    y,
    524,
    fonts.regular,
    8.9,
    12.9,
    textDark
  );
  y -= 8;
  y = drawJustifiedBlock(
    pg,
    'Posteriormente se esperará la orden oficial para iniciar el desalojo o repliegue del inmueble siguiendo las instrucciones del Coordinador responsable de la emergencia.',
    44,
    y,
    524,
    fonts.regular,
    8.9,
    12.9,
    textDark
  );
  y -= 12;

  // Nota destacada hacia el código de colores (siguiente página P99)
  pg.drawRectangle({ x: 44, y: y - 34, width: 524, height: 34, color: cardBg, borderColor: borderCol, borderWidth: 0.6 });
  pg.drawRectangle({ x: 44, y: y - 34, width: 3.5, height: 34, color: accent });
  pg.drawText(
    cleanPdfText(`${bankName} utiliza código de colores como sistema de alertamiento (ver tabla en la siguiente página).`),
    { x: 56, y: y - 20.5, size: 8.9, font: fonts.bold, color: primary }
  );

  return ref.pages;
}

/**
 * Hoja única imprimible de Verificación de Equipos y Daños en el Inmueble
 * (formato lista de inspección con cantidad 1–6, severidad Leve/Medio/Grave y observaciones).
 */
export function renderVerificacionEquiposDanosPage(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, commercialName, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const primary = getThemePrimary();
  const accent = getThemeAccent();
  const cardBg = getThemeCardBg();
  const rowAlt = rgb(0.96, 0.97, 0.98);
  const borderCol = rgb(0.55, 0.60, 0.65);
  const textDark = BANAMEX_DARK_TEXT;

  const ref = makeRef(
    outDoc,
    fonts,
    'RECUPERACIÓN | Verificación de equipos y daños',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const pg = ref.page;
  let y = drawSectionHeading(
    pg,
    fonts,
    'VERIFICACIÓN DE EQUIPOS Y DAÑOS EN EL INMUEBLE',
    ref.y,
    `${cleanPdfText(commercialName)} · Formato de inspección visual de instalaciones y equipos · Ejercicio ${ejercicioClean}.`
  );
  y -= 2;

  // Texto descriptivo introductorio
  y = drawJustifiedBlock(
    pg,
    'El presente formato se utiliza durante las revisiones preventivas o inmediatamente después de una emergencia para verificar las condiciones físicas del inmueble, identificar posibles daños en elementos estructurales, no estructurales, instalaciones o equipos, y determinar si es seguro continuar o reanudar operaciones.',
    44,
    y,
    524,
    fonts.regular,
    8.5,
    12.0,
    textDark
  );
  y -= 10;

  // Bloque de datos de llenado (Fecha, Hora inicio/fin, Comité de crisis, Revisó el inmueble)
  const metaH = 74;
  pg.drawRectangle({
    x: 44,
    y: y - metaH,
    width: 524,
    height: metaH,
    color: cardBg,
    borderColor: borderCol,
    borderWidth: 0.6
  });
  pg.drawRectangle({ x: 44, y: y - metaH, width: 3.5, height: metaH, color: accent });

  const drawFillLine = (label: string, x: number, ly: number, lineEndX: number) => {
    pg.drawText(label, { x, y: ly, size: 8.6, font: fonts.bold, color: primary });
    const lw = fonts.bold.widthOfTextAtSize(label, 8.6);
    pg.drawLine({
      start: { x: x + lw + 4, y: ly - 2 },
      end: { x: lineEndX, y: ly - 2 },
      thickness: 0.7,
      color: textDark
    });
  };

  drawFillLine('FECHA:', 56, y - 18, 225);
  drawFillLine('HORA INICIO:', 56, y - 36, 195);
  drawFillLine('HORA QUE FINALIZÓ:', 215, y - 36, 405);
  drawFillLine('COMITÉ DE CRISIS:', 56, y - 54, 290);
  drawFillLine('REVISÓ EL INMUEBLE:', 304, y - 54, 556);
  y -= metaH + 14;

  // --- Tabla principal: DAÑOS | CANTIDAD (1..6) | DAÑOS (LEVE / MEDIO / GRAVE) | OBSERVACIONES ---
  const tableX = 44;
  const colDanosW = 148;
  const qtyColW = 18; // 6 cols = 108 pt
  const qtyTotalW = qtyColW * 6;
  const sevColW = 42; // 3 cols = 126 pt
  const sevTotalW = sevColW * 3;
  const obsColW = 524 - colDanosW - qtyTotalW - sevTotalW; // 142 pt
  const tableW = 524;

  const topHdrH = 19;
  const subHdrH = 17;
  const hdrTotalH = topHdrH + subHdrH;

  // Fondo encabezado principal
  pg.drawRectangle({
    x: tableX,
    y: y - hdrTotalH,
    width: tableW,
    height: hdrTotalH,
    color: primary,
    borderColor: borderCol,
    borderWidth: 0.7
  });
  // Sub-encabezado para 1..6 y LEVE/MEDIO/GRAVE
  pg.drawRectangle({
    x: tableX + colDanosW,
    y: y - hdrTotalH,
    width: qtyTotalW + sevTotalW,
    height: subHdrH,
    color: cardBg,
    borderColor: borderCol,
    borderWidth: 0.6
  });

  // Títulos centrados
  const drawCentered = (txt: string, x: number, w: number, cy: number, size: number, bold: boolean, color = rgb(1, 1, 1)) => {
    const f = bold ? fonts.bold : fonts.regular;
    const tw = f.widthOfTextAtSize(txt, size);
    pg.drawText(txt, { x: x + (w - tw) / 2, y: cy, size, font: f, color });
  };

  drawCentered('DAÑOS', tableX, colDanosW, y - hdrTotalH / 2 - 3, 8.6, true);
  drawCentered('CANTIDAD', tableX + colDanosW, qtyTotalW, y - topHdrH + 5.5, 8.0, true);
  drawCentered('DAÑOS', tableX + colDanosW + qtyTotalW, sevTotalW, y - topHdrH + 5.5, 8.0, true);
  drawCentered('OBSERVACIONES', tableX + colDanosW + qtyTotalW + sevTotalW, obsColW, y - hdrTotalH / 2 - 3, 8.4, true);

  for (let i = 0; i < 6; i++) {
    const qx = tableX + colDanosW + i * qtyColW;
    pg.drawLine({ start: { x: qx, y: y - topHdrH }, end: { x: qx, y: y - hdrTotalH }, thickness: 0.5, color: borderCol });
    drawCentered(String(i + 1), qx, qtyColW, y - hdrTotalH + 5, 7.6, true, primary);
  }
  const sevLabels = ['LEVE', 'MEDIO', 'GRAVE'];
  sevLabels.forEach((lbl, i) => {
    const sx = tableX + colDanosW + qtyTotalW + i * sevColW;
    pg.drawLine({ start: { x: sx, y: y - topHdrH }, end: { x: sx, y: y - hdrTotalH }, thickness: 0.5, color: borderCol });
    drawCentered(lbl, sx, sevColW, y - hdrTotalH + 5, 6.9, true, primary);
  });

  // Separadores verticales principales del encabezado
  pg.drawLine({ start: { x: tableX + colDanosW, y }, end: { x: tableX + colDanosW, y: y - hdrTotalH }, thickness: 0.7, color: borderCol });
  pg.drawLine({
    start: { x: tableX + colDanosW + qtyTotalW, y },
    end: { x: tableX + colDanosW + qtyTotalW, y: y - hdrTotalH },
    thickness: 0.7,
    color: borderCol
  });
  pg.drawLine({
    start: { x: tableX + colDanosW + qtyTotalW + sevTotalW, y },
    end: { x: tableX + colDanosW + qtyTotalW + sevTotalW, y: y - hdrTotalH },
    thickness: 0.7,
    color: borderCol
  });
  y -= hdrTotalH;

  const damageRows = [
    'MUROS CUARTEADOS',
    'VIDRIOS ROTOS',
    'PLAFONES CAÍDOS',
    'LÁMPARAS CAÍDAS',
    'MUEBLES CAÍDOS',
    'FUGAS DE AGUA',
    'CORTOS CIRCUITOS',
    'CUARTEADURAS EN PISOS',
    'HUNDIMIENTOS EN PISOS',
    'PUERTAS DESNIVELADAS',
    'VENTANAS DESNIVELADAS'
  ];

  // Altura generosa para que ocupe la hoja entera y se pueda llenar a mano
  const rowH = 36;
  damageRows.forEach((label, idx) => {
    const bg = idx % 2 === 1 ? rowAlt : rgb(1, 1, 1);
    pg.drawRectangle({
      x: tableX,
      y: y - rowH,
      width: tableW,
      height: rowH,
      color: bg,
      borderColor: borderCol,
      borderWidth: 0.6
    });
    // Etiqueta del daño
    pg.drawText(cleanPdfText(label), {
      x: tableX + 8,
      y: y - rowH / 2 - 2.5,
      size: 8.1,
      font: fonts.bold,
      color: textDark
    });
    // Divisiones verticales de Cantidad (1..6)
    for (let i = 0; i < 6; i++) {
      const vx = tableX + colDanosW + i * qtyColW;
      pg.drawLine({ start: { x: vx, y }, end: { x: vx, y: y - rowH }, thickness: 0.5, color: borderCol });
    }
    // Divisiones verticales de Severidad (LEVE/MEDIO/GRAVE)
    for (let i = 0; i < 3; i++) {
      const vx = tableX + colDanosW + qtyTotalW + i * sevColW;
      pg.drawLine({ start: { x: vx, y }, end: { x: vx, y: y - rowH }, thickness: 0.5, color: borderCol });
    }
    // División Observaciones
    const obsX = tableX + colDanosW + qtyTotalW + sevTotalW;
    pg.drawLine({ start: { x: obsX, y }, end: { x: obsX, y: y - rowH }, thickness: 0.6, color: borderCol });
    y -= rowH;
  });

  // Nota al pie y líneas de firma
  y -= 10;
  pg.drawText(
    'Nota: Marque con una "X" la cantidad aproximada y el nivel de severidad identificado en cada concepto. En caso de daño grave, reporte de inmediato a la Coordinación General y no autorice el reingreso.',
    { x: 44, y, size: 6.7, font: fonts.regular, color: BANAMEX_MUTED }
  );
  y -= 32;

  pg.drawLine({ start: { x: 64, y }, end: { x: 264, y }, thickness: 0.7, color: textDark });
  pg.drawLine({ start: { x: 348, y }, end: { x: 548, y }, thickness: 0.7, color: textDark });
  drawCentered('Nombre y firma de quien verificó', 64, 200, y - 11, 7.6, true, primary);
  drawCentered('Vo. Bo. Coordinador General de la UIPC', 348, 200, y - 11, 7.6, true, primary);

  return ref.pages;
}

/**
 * Página de Clasificación Global, Recomendaciones, Reinicio de Actividades
 * y Procedimiento de Investigación del Accidente e Incidente (solo BBVA y HSBC).
 */
export function renderClasificacionGlobalReinicioPage(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, commercialName, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const primary = getThemePrimary();
  const accent = getThemeAccent();
  const cardBg = getThemeCardBg();
  const borderCol = rgb(0.55, 0.60, 0.65);
  const textDark = BANAMEX_DARK_TEXT;

  const ref = makeRef(
    outDoc,
    fonts,
    'RECUPERACIÓN | Clasificación global y reinicio',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const pg = ref.page;
  let y = drawSectionHeading(
    pg,
    fonts,
    'CLASIFICACIÓN GLOBAL Y REINICIO DE ACTIVIDADES',
    ref.y,
    `${cleanPdfText(commercialName)} · Dictamen preliminar post-emergencia e investigación de incidentes · Ejercicio ${ejercicioClean}.`
  );
  y -= 4;

  const drawCentered = (txt: string, x: number, w: number, cy: number, size: number, bold: boolean, color = rgb(1, 1, 1)) => {
    const f = bold ? fonts.bold : fonts.regular;
    const tw = f.widthOfTextAtSize(txt, size);
    pg.drawText(txt, { x: x + (w - tw) / 2, y: cy, size, font: f, color });
  };

  // --- Bloque Clasificación Global ---
  const boxX = 44;
  const boxW = 524;
  const hdrH = 22;

  pg.drawRectangle({ x: boxX, y: y - hdrH, width: boxW, height: hdrH, color: primary });
  drawCentered('Clasificación Global', boxX, boxW, y - hdrH + 7, 9.6, true);
  y -= hdrH;

  // Fila 1: Inspección exterior únicamente / Inspección Interior y Exterior
  const r1H = 24;
  pg.drawRectangle({ x: boxX, y: y - r1H, width: boxW, height: r1H, color: rgb(1, 1, 1), borderColor: borderCol, borderWidth: 0.6 });
  pg.drawText('Inspección exterior únicamente', { x: boxX + 26, y: y - 15, size: 8.5, font: fonts.regular, color: textDark });
  pg.drawCircle({ x: boxX + 185, y: y - 12, size: 4.5, borderColor: primary, borderWidth: 0.9 });
  pg.drawText('Inspección interior y exterior', { x: boxX + 310, y: y - 15, size: 8.5, font: fonts.regular, color: textDark });
  pg.drawCircle({ x: boxX + 462, y: y - 12, size: 4.5, borderColor: primary, borderWidth: 0.9 });
  y -= r1H;

  // Fila 2: Habitable / Seguridad en Duda / Insegura
  const r2H = 24;
  pg.drawRectangle({ x: boxX, y: y - r2H, width: boxW, height: r2H, color: cardBg, borderColor: borderCol, borderWidth: 0.6 });
  const estados: Array<[string, number]> = [
    ['Habitable', boxX + 55],
    ['Seguridad en duda', boxX + 230],
    ['Insegura', boxX + 415]
  ];
  estados.forEach(([lbl, ex]) => {
    pg.drawText(lbl, { x: ex, y: y - 15, size: 8.6, font: fonts.bold, color: primary });
    const lw = fonts.bold.widthOfTextAtSize(lbl, 8.6);
    pg.drawCircle({ x: ex + lw + 12, y: y - 12, size: 4.5, borderColor: primary, borderWidth: 0.9 });
  });
  y -= r2H;

  // Fila 3: Inspectores (Indicar profesión) + líneas 1, 2, 3 + Fecha y hora
  const r3H = 98;
  pg.drawRectangle({ x: boxX, y: y - r3H, width: boxW, height: r3H, color: rgb(1, 1, 1), borderColor: borderCol, borderWidth: 0.6 });
  pg.drawText('Inspectores (indicar profesión):', { x: boxX + 12, y: y - 16, size: 8.4, font: fonts.bold, color: primary });
  pg.drawLine({ start: { x: boxX + 162, y: y - 18 }, end: { x: boxX + boxW - 14, y: y - 18 }, thickness: 0.6, color: textDark });
  for (let i = 1; i <= 3; i++) {
    const ly = y - 18 - i * 18;
    pg.drawText(`${i}.`, { x: boxX + 12, y: ly + 2, size: 8.4, font: fonts.bold, color: primary });
    pg.drawLine({ start: { x: boxX + 26, y: ly }, end: { x: boxX + boxW - 14, y: ly }, thickness: 0.6, color: textDark });
  }
  pg.drawText('Fecha y hora de inspección:', { x: boxX + 12, y: y - 89, size: 8.4, font: fonts.bold, color: primary });
  pg.drawLine({ start: { x: boxX + 140, y: y - 91 }, end: { x: boxX + boxW - 14, y: y - 91 }, thickness: 0.6, color: textDark });
  y -= r3H;

  // Sub-encabezado RECOMENDACIONES
  pg.drawRectangle({ x: boxX, y: y - hdrH, width: boxW, height: hdrH, color: primary });
  drawCentered('RECOMENDACIONES', boxX, boxW, y - hdrH + 7, 9.2, true);
  y -= hdrH;

  const recH = 104;
  pg.drawRectangle({ x: boxX, y: y - recH, width: boxW, height: recH, color: rgb(1, 1, 1), borderColor: borderCol, borderWidth: 0.6 });
  const drawOpt = (cy: number, txt: string, lineStart?: number) => {
    pg.drawCircle({ x: boxX + 18, y: cy + 2.5, size: 4.2, borderColor: accent, borderWidth: 0.9 });
    pg.drawText(txt, { x: boxX + 30, y: cy, size: 8.4, font: fonts.regular, color: textDark });
    if (typeof lineStart === 'number') {
      pg.drawLine({ start: { x: lineStart, y: cy - 2 }, end: { x: boxX + boxW - 14, y: cy - 2 }, thickness: 0.6, color: textDark });
    }
  };
  drawOpt(y - 18, 'No requiere revisión futura.');
  drawOpt(y - 38, 'Es necesaria evaluación detallada (llamar al Director Responsable de Obra).');
  drawOpt(y - 58, 'Área(s) insegura(s). Colocar barreras en:', boxX + 206);
  pg.drawLine({ start: { x: boxX + 30, y: y - 72 }, end: { x: boxX + boxW - 14, y: y - 72 }, thickness: 0.6, color: textDark });
  drawOpt(y - 88, 'Otros (remover elementos en peligro de caer, apuntalar, limpiar, etc.):', boxX + 312);
  y -= recH + 22;

  // --- Reinicio de actividades ---
  const drawSubHeading = (title: string) => {
    pg.drawRectangle({ x: 44, y: y - 2, width: 3.5, height: 13, color: accent });
    pg.drawText(cleanPdfText(title), { x: 53, y: y + 1, size: 9.8, font: fonts.bold, color: primary });
    y -= 16;
  };

  drawSubHeading('REINICIO DE ACTIVIDADES');
  y = drawJustifiedBlock(
    pg,
    'Del resultado de la inspección se determinará la forma, tiempo y lugar en que se reiniciarán las actividades. Para ello, dentro del Programa Interno de Protección Civil se prevé el manejo y custodia de la información vital y estratégica del establecimiento, a efecto de poder reiniciar operaciones a la brevedad y dentro de los rangos de seguridad para la vida de las personas, sus bienes y el entorno.',
    44,
    y,
    524,
    fonts.regular,
    8.9,
    13.0,
    textDark
  );
  y -= 18;

  // --- Procedimiento de investigación del accidente e incidente ---
  drawSubHeading('PROCEDIMIENTO DE INVESTIGACIÓN DEL ACCIDENTE E INCIDENTE');
  const invParas = [
    'El Coordinador de la UIPC, conjuntamente con el Responsable del inmueble y el Jefe de brigadas, procederá a aislar la zona del accidente y convocar a la brevedad posible al equipo de investigación (equipo multidisciplinario formado en el proceso de investigación de accidentes). El nivel ejecutivo o máxima autoridad en el inmueble analizará y autorizará las medidas correctivas adecuadas para evitar la repetición de los accidentes y programará las acciones de restablecimiento de la operación.',
    'El Responsable del inmueble elaborará el boletín informativo para hacer del conocimiento de todos los colaboradores los hechos del accidente, cuáles fueron sus causas y cuáles serán las medidas correctivas implantadas para evitar la repetición de este tipo de eventos.',
    'Tan pronto la UIPC cuente con el informe técnico que asegure que no existen riesgos para la vida, los bienes materiales y el entorno ecológico, determinará formalmente el reinicio de las actividades.'
  ];
  for (const para of invParas) {
    y = drawJustifiedBlock(pg, cleanPdfText(para), 44, y, 524, fonts.regular, 8.9, 13.0, textDark);
    y -= 8;
  }

  return ref.pages;
}

/**
 * Clasificación de Agentes Perturbadores (5 grupos), resumen de vulnerabilidad regional
 * y evaluación mediante Método Mosler (4 páginas, solo BBVA y HSBC; Banamex intacto).
 */
export function renderAgentesPerturbadoresMoslerPages(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const primary = getThemePrimary();
  const accent = getThemeAccent();
  const cardBg = getThemeCardBg();
  const rowAlt = rgb(0.95, 0.96, 0.98);
  const borderCol = rgb(0.65, 0.69, 0.74);
  const textDark = BANAMEX_DARK_TEXT;
  const bankName = (BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex).name;
  const munLabel = (data.municipio || 'Benito Juárez (Cancún)').trim();

  const drawCentered = (pg: PDFPage, txt: string, x: number, w: number, cy: number, size: number, bold: boolean, color = rgb(1, 1, 1)) => {
    const f = bold ? fonts.bold : fonts.regular;
    const tw = f.widthOfTextAtSize(txt, size);
    pg.drawText(txt, { x: x + (w - tw) / 2, y: cy, size, font: f, color });
  };

  // ==================== PÁGINA 1: Clasificación de los 5 Grupos ====================
  const ref1 = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Agentes perturbadores',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const p1 = ref1.page;
  let y1 = drawSectionHeading(
    p1,
    fonts,
    'RIESGOS — AGENTES PERTURBADORES',
    ref1.y,
    `${cleanPdfText(commercialName)} · Clasificación por origen (Método Mosler) · ${munLabel}`
  );
  y1 -= 2;

  y1 = drawJustifiedBlock(
    p1,
    'Son el conjunto de acciones que pueden alterar el funcionamiento normal de los sistemas afectables y producir en ellos un estado de alto riesgo, siniestro o desastre; son de origen natural o antrópico. Evaluados con la metodología del Método Mosler, se clasifican en cinco grupos por su origen y cada uno se divide en fenómenos perturbadores:',
    44,
    y1,
    524,
    fonts.regular,
    8.5,
    12.0,
    textDark
  );
  y1 -= 10;

  const groups: Array<{ group: string; items: string[] }> = [
    {
      group: 'Geológicos',
      items: [
        'Sismos',
        'Erupciones y emisiones volcánicas',
        'Tsunamis (maremotos)',
        'Inestabilidad de laderas',
        'Flujos',
        'Derrumbes',
        'Hundimientos regionales y locales',
        'Subsidencia (hundimiento vertical)',
        'Agrietamientos'
      ]
    },
    {
      group: 'Hidrometeorológicos',
      items: [
        'Ciclones tropicales (huracanes)',
        'Lluvias extremas',
        'Inundaciones pluviales, fluviales, costeras y lacustres',
        'Tormentas de nieve, granizo, polvo y eléctricas',
        'Heladas y nevadas',
        'Sequías',
        'Ondas cálidas y gélidas',
        'Tornados'
      ]
    },
    {
      group: 'Químico-Tecnológicos',
      items: ['Incendios', 'Explosiones', 'Fugas tóxicas', 'Radiaciones', 'Derrames']
    },
    {
      group: 'Sanitario-Ecológicos',
      items: [
        'Epidemias o plagas',
        'Contaminación del aire',
        'Contaminación del agua',
        'Contaminación del suelo',
        'Contaminación de alimentos'
      ]
    },
    {
      group: 'Socio-organizativos',
      items: [
        'Demostraciones de inconformidad social',
        'Concentración masiva de población',
        'Terrorismo, sabotaje y vandalismo',
        'Accidentes aéreos, marítimos o terrestres',
        'Interrupción o afectación de servicios básicos o infraestructura estratégica'
      ]
    }
  ];

  const tx = 44;
  const gw = 132;
  const fw = 392;
  const hdrH = 19;
  p1.drawRectangle({ x: tx, y: y1 - hdrH, width: 524, height: hdrH, color: primary });
  drawCentered(p1, 'GRUPO', tx, gw, y1 - hdrH + 6, 8.2, true);
  drawCentered(p1, 'FENÓMENO PERTURBADOR', tx + gw, fw, y1 - hdrH + 6, 8.2, true);
  y1 -= hdrH;

  const itemH = 15.2;
  groups.forEach((g, gi) => {
    const gh = g.items.length * itemH;
    p1.drawRectangle({
      x: tx,
      y: y1 - gh,
      width: gw,
      height: gh,
      color: gi % 2 === 0 ? cardBg : rowAlt,
      borderColor: borderCol,
      borderWidth: 0.55
    });
    drawCentered(p1, cleanPdfText(g.group), tx, gw, y1 - gh / 2 - 2.5, 8.3, true, primary);
    g.items.forEach((it, ii) => {
      const iy = y1 - ii * itemH;
      p1.drawRectangle({
        x: tx + gw,
        y: iy - itemH,
        width: fw,
        height: itemH,
        color: ii % 2 === 1 ? rowAlt : rgb(1, 1, 1),
        borderColor: borderCol,
        borderWidth: 0.45
      });
      p1.drawText(cleanPdfText(it), {
        x: tx + gw + 8,
        y: iy - itemH + 4.8,
        size: 7.7,
        font: fonts.regular,
        color: textDark
      });
    });
    y1 -= gh;
  });

  // ==================== PÁGINA 2: Vulnerabilidad por Fenómeno (Resumen Regional) ====================
  const ref2 = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Vulnerabilidad por fenómeno',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const p2 = ref2.page;
  let y2 = drawSectionHeading(
    p2,
    fonts,
    'ANÁLISIS DE VULNERABILIDAD POR FENÓMENO',
    ref2.y,
    `Extracto regional basado en el Atlas Nacional de Riesgos (CENAPRED) · ${munLabel} · ${bankName}`
  );
  y2 -= 2;

  const vulnRows: Array<[string, string, string, string]> = [
    ['Geológicos', 'Sismos', 'Bajo', 'Baja sismicidad histórica en la península; aceleraciones menores al 10% de la gravedad.'],
    ['Geológicos', 'Tsunamis (maremotos)', 'Bajo', 'Probabilidad baja en la costa de Quintana Roo; se mantiene monitoreo oficial preventivo.'],
    ['Geológicos', 'Derrumbes / Hundimientos / Agrietamientos', 'Bajo', 'Suelo kárstico con oquedades puntuales; sin antecedentes directos graves en la sucursal.'],
    ['Hidrometeorológicos', 'Ciclones tropicales (huracanes)', 'Alto', 'Fenómeno de mayor severidad en la zona (temporada junio–noviembre). Aplicar SIAT-CT.'],
    ['Hidrometeorológicos', 'Lluvias extremas e inundaciones', 'Alto', 'Precipitaciones intensas generan encharcamientos pluviales y afectación de vialidades.'],
    ['Hidrometeorológicos', 'Tormentas eléctricas', 'Medio', 'Descargas eléctricas frecuentes asociadas a canales de baja presión y temporada de lluvias.'],
    ['Hidrometeorológicos', 'Granizo / Ondas cálidas', 'Bajo', 'Eventos poco frecuentes de granizo; operación en interiores climatizados reduce exposición al calor.'],
    ['Químico-Tecnológicos', 'Incendios y explosiones', 'Medio', 'Riesgo operativo y de entorno comercial; contar con extintores vigentes y brigada capacitada.'],
    ['Químico-Tecnológicos', 'Fugas o derrames', 'Medio', 'Presencia urbana y de locales cercanos con Gas LP o sustancias de limpieza/mantenimiento.'],
    ['Sanitario-Ecológicos', 'Epidemias', 'Alto', 'Atención directa al público con alta rotación de visitantes; aplicar protocolos sanitarios.'],
    ['Sanitario-Ecológicos', 'Plagas / Contaminación (agua, aire, suelo)', 'Bajo', 'Controlado mediante fumigación periódica y manejo adecuado de residuos urbanos.'],
    ['Socio-organizativos', 'Concentraciones masivas', 'Bajo', 'Operación interior controlada; seguimiento a cierres viales o eventos en la zona.'],
    ['Socio-organizativos', 'Interrupción de servicios básicos', 'Medio', 'Posible suspensión de energía, agua o conectividad ante tormentas o mantenimiento mayor.'],
    ['Socio-organizativos', 'Accidentes terrestres', 'Bajo', 'Tránsito vehicular en vialidades cercanas; sin riesgo marítimo directo para el inmueble.'],
    ['Socio-organizativos', 'Terrorismo, sabotaje y vandalismo', 'Medio', 'Por giro bancario y entorno urbano, se aplican protocolos corporativos de seguridad.']
  ];

  const vcW = [96, 128, 52, 248];
  const vHdrH = 19;
  p2.drawRectangle({ x: tx, y: y2 - vHdrH, width: 524, height: vHdrH, color: primary });
  let vx = tx;
  ['GRUPO', 'FENÓMENO', 'NIVEL', 'SÍNTESIS Y VULNERABILIDAD DEL INMUEBLE'].forEach((h, i) => {
    drawCentered(p2, h, vx, vcW[i], y2 - vHdrH + 6, 7.1, true);
    vx += vcW[i];
  });
  y2 -= vHdrH;

  vulnRows.forEach(([grp, fen, niv, syn], idx) => {
    const synLines = wrapTextLines(cleanPdfText(syn), fonts.regular, 7.1, vcW[3] - 10);
    const fenLines = wrapTextLines(cleanPdfText(fen), fonts.bold, 7.1, vcW[1] - 8);
    const rH = Math.max(synLines.length, fenLines.length, 1) * 9.8 + 8;
    const levelColor =
      niv === 'Alto' ? rgb(0.99, 0.89, 0.89) : niv === 'Medio' ? rgb(1.0, 0.96, 0.82) : rgb(0.89, 0.96, 0.90);
    const levelTxtColor =
      niv === 'Alto' ? rgb(0.65, 0.11, 0.11) : niv === 'Medio' ? rgb(0.55, 0.36, 0.0) : rgb(0.11, 0.45, 0.18);

    p2.drawRectangle({
      x: tx,
      y: y2 - rH,
      width: 524,
      height: rH,
      color: idx % 2 === 1 ? rowAlt : rgb(1, 1, 1),
      borderColor: borderCol,
      borderWidth: 0.45
    });
    p2.drawRectangle({
      x: tx + vcW[0] + vcW[1],
      y: y2 - rH + 0.5,
      width: vcW[2],
      height: rH - 1,
      color: levelColor
    });
    let cx = tx;
    p2.drawText(cleanPdfText(grp), { x: cx + 5, y: y2 - rH / 2 - 2.3, size: 6.9, font: fonts.bold, color: primary });
    cx += vcW[0];
    p2.drawLine({ start: { x: cx, y: y2 }, end: { x: cx, y: y2 - rH }, thickness: 0.45, color: borderCol });
    fenLines.forEach((ln, li) => {
      p2.drawText(ln, { x: cx + 4, y: y2 - 10 - li * 9.5, size: 7.0, font: fonts.bold, color: textDark });
    });
    cx += vcW[1];
    p2.drawLine({ start: { x: cx, y: y2 }, end: { x: cx, y: y2 - rH }, thickness: 0.45, color: borderCol });
    drawCentered(p2, niv, cx, vcW[2], y2 - rH / 2 - 2.3, 7.1, true, levelTxtColor);
    cx += vcW[2];
    p2.drawLine({ start: { x: cx, y: y2 }, end: { x: cx, y: y2 - rH }, thickness: 0.45, color: borderCol });
    synLines.forEach((ln, li) => {
      p2.drawText(ln, { x: cx + 5, y: y2 - 10 - li * 9.5, size: 7.0, font: fonts.regular, color: textDark });
    });
    y2 -= rH;
  });

  y2 -= 10;
  p2.drawText(
    'Fuente de referencia: Atlas Nacional de Riesgos (http://www.atlasnacionalderiesgos.gob.mx/) — CENAPRED.',
    { x: 44, y: y2, size: 6.8, font: fonts.regular, color: BANAMEX_MUTED }
  );

  // ==================== PÁGINA 3: Metodología Método Mosler ====================
  const ref3 = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Metodología Método Mosler',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const p3 = ref3.page;
  let y3 = drawSectionHeading(
    p3,
    fonts,
    'EVALUACIÓN GENERAL Y DIAGNÓSTICO (MÉTODO MOSLER)',
    ref3.y,
    'Fases, criterios de valoración (1 a 5), fórmulas de cálculo y escala de clasificación de riesgo.'
  );
  y3 -= 2;

  y3 = drawJustifiedBlock(
    p3,
    'El Método Mosler permite identificar, analizar y evaluar los factores que influyen en la manifestación de un riesgo, cuantificando su magnitud en cuatro fases: Fase 1 (Definición del peligro), Fase 2 (Análisis de riesgo y asignación de criterios), Fase 3 (Evaluación mediante fórmulas) y Fase 4 (Cálculo y clasificación de riesgo).',
    44,
    y3,
    524,
    fonts.regular,
    8.3,
    11.8,
    textDark
  );
  y3 -= 10;

  const drawCriteriaBox = (bx: number, by: number, title: string, rows: [string, string][]) => {
    const bw = 254;
    const bhH = 16;
    const rH = 13.5;
    p3.drawRectangle({ x: bx, y: by - bhH, width: bw, height: bhH, color: primary });
    drawCentered(p3, title, bx, bw, by - bhH + 5, 7.5, true);
    let cy = by - bhH;
    rows.forEach(([num, lbl], i) => {
      p3.drawRectangle({
        x: bx,
        y: cy - rH,
        width: bw,
        height: rH,
        color: i % 2 === 1 ? rowAlt : rgb(1, 1, 1),
        borderColor: borderCol,
        borderWidth: 0.45
      });
      p3.drawLine({ start: { x: bx + 26, y: cy }, end: { x: bx + 26, y: cy - rH }, thickness: 0.45, color: borderCol });
      drawCentered(p3, num, bx, 26, cy - rH + 4, 7.3, true, primary);
      p3.drawText(cleanPdfText(lbl), { x: bx + 33, y: cy - rH + 4, size: 7.3, font: fonts.regular, color: textDark });
      cy -= rH;
    });
    return cy;
  };

  const cPairs: Array<[string, [string, string][], string, [string, string][]]> = [
    [
      'Criterio de Función (F)',
      [['1', 'Muy levemente'], ['2', 'Levemente'], ['3', 'Medianamente'], ['4', 'Gravemente'], ['5', 'Muy gravemente']],
      'Criterio de Sustitución (S)',
      [['1', 'Muy fácilmente'], ['2', 'Fácilmente'], ['3', 'Sin muchas dificultades'], ['4', 'Difícilmente'], ['5', 'Muy difícilmente']]
    ],
    [
      'Criterio de Profundidad (P)',
      [['1', 'Perturbaciones muy leves'], ['2', 'Perturbaciones leves'], ['3', 'Perturbaciones limitadas'], ['4', 'Perturbaciones graves'], ['5', 'Perturbaciones muy graves']],
      'Criterio de Extensión (E)',
      [['1', 'Individual'], ['2', 'Local'], ['3', 'Regional'], ['4', 'Nacional'], ['5', 'Internacional']]
    ],
    [
      'Criterio de Agresión (A)',
      [['1', 'Muy reducida'], ['2', 'Reducida'], ['3', 'Normal'], ['4', 'Elevada'], ['5', 'Muy elevada']],
      'Criterio de Vulnerabilidad (V)',
      [['1', 'Muy reducida'], ['2', 'Reducida'], ['3', 'Normal'], ['4', 'Elevada'], ['5', 'Muy elevada']]
    ]
  ];

  for (const [tL, rL, tR, rR] of cPairs) {
    drawCriteriaBox(44, y3, tL, rL);
    y3 = drawCriteriaBox(314, y3, tR, rR) - 12;
  }

  // Fórmulas Fase 3
  p3.drawRectangle({ x: 44, y: y3 - 78, width: 524, height: 78, color: cardBg, borderColor: borderCol, borderWidth: 0.6 });
  p3.drawRectangle({ x: 44, y: y3 - 78, width: 3.5, height: 78, color: accent });
  p3.drawText('FASE 3 — FÓRMULAS DE EVALUACIÓN DEL RIESGO', { x: 56, y: y3 - 15, size: 8.4, font: fonts.bold, color: primary });
  p3.drawText('•  Importancia del suceso:   I = F × S        |        Daños ocasionados:   D = P × E', { x: 56, y: y3 - 31, size: 8.0, font: fonts.regular, color: textDark });
  p3.drawText('•  Carácter del riesgo:         C = I + D = (F × S) + (P × E)', { x: 56, y: y3 - 45, size: 8.0, font: fonts.bold, color: textDark });
  p3.drawText('•  Probabilidad:                  P = A × V', { x: 56, y: y3 - 59, size: 8.0, font: fonts.bold, color: textDark });
  p3.drawText('•  Cuantificación del riesgo:  ER = C × P', { x: 56, y: y3 - 72, size: 8.1, font: fonts.bold, color: accent });
  y3 -= 94;

  // Escala Fase 4
  p3.drawRectangle({ x: 130, y: y3 - 18, width: 352, height: 18, color: primary });
  drawCentered(p3, 'FASE 4 — VALOR (ER)', 130, 176, y3 - 12.5, 7.8, true);
  drawCentered(p3, 'CLASE DE RIESGO', 306, 176, y3 - 12.5, 7.8, true);
  y3 -= 18;
  const scaleRows: Array<[string, string, [number, number, number]]> = [
    ['Entre 2 y 250', 'Muy reducido', [0.85, 0.96, 0.87]],
    ['Entre 251 y 500', 'Reducido', [0.90, 0.97, 0.88]],
    ['Entre 501 y 750', 'Normal', [1.0, 0.96, 0.78]],
    ['Entre 751 y 1,000', 'Elevado', [1.0, 0.89, 0.82]],
    ['Entre 1,001 y 1,250', 'Muy elevado', [0.99, 0.84, 0.84]]
  ];
  scaleRows.forEach(([range, cls, rgbArr]) => {
    p3.drawRectangle({
      x: 130,
      y: y3 - 16,
      width: 176,
      height: 16,
      color: rgb(1, 1, 1),
      borderColor: borderCol,
      borderWidth: 0.45
    });
    p3.drawRectangle({
      x: 306,
      y: y3 - 16,
      width: 176,
      height: 16,
      color: rgb(rgbArr[0], rgbArr[1], rgbArr[2]),
      borderColor: borderCol,
      borderWidth: 0.45
    });
    drawCentered(p3, range, 130, 176, y3 - 11.2, 7.8, false, textDark);
    drawCentered(p3, cls, 306, 176, y3 - 11.2, 7.8, true, textDark);
    y3 -= 16;
  });

  // ==================== PÁGINA 4: Resultado Mosler y Prioridades ====================
  const ref4 = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Resultado evaluación Mosler',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const p4 = ref4.page;
  let y4 = drawSectionHeading(
    p4,
    fonts,
    'RESULTADO DE LA EVALUACIÓN — MÉTODO MOSLER',
    ref4.y,
    `${cleanPdfText(commercialName)} · Matriz consolidada de riesgos externos y prioridades de atención.`
  );
  y4 -= 2;

  const resRows: Array<[string, string, 'SI' | 'NO', string, string]> = [
    ['Geológicos', 'Sismos', 'SI', '32', 'Muy Reducido'],
    ['Geológicos', 'Erupciones y emisiones volcánicas', 'NO', '', ''],
    ['Geológicos', 'Tsunamis (maremotos)', 'NO', '', ''],
    ['Geológicos', 'Inestabilidad de laderas', 'NO', '', ''],
    ['Geológicos', 'Flujos (lodo)', 'NO', '', ''],
    ['Geológicos', 'Derrumbes', 'NO', '', ''],
    ['Geológicos', 'Hundimientos regionales y locales', 'SI', '108', 'Muy Reducido'],
    ['Geológicos', 'Subsidencia (hundimiento vertical)', 'NO', '', ''],
    ['Geológicos', 'Agrietamientos', 'SI', '84', 'Muy Reducido'],
    ['Hidrometeorológicos', 'Ciclones tropicales (huracanes)', 'SI', '650', 'Normal'],
    ['Hidrometeorológicos', 'Lluvias extremas', 'SI', '400', 'Reducido'],
    ['Hidrometeorológicos', 'Inundaciones pluviales, fluviales, costeras y lacustres', 'SI', '280', 'Reducido'],
    ['Hidrometeorológicos', 'Tormentas de nieve, granizo, polvo, eléctricas', 'SI', '48', 'Muy Reducido'],
    ['Hidrometeorológicos', 'Heladas y nevadas', 'NO', '', ''],
    ['Hidrometeorológicos', 'Sequías', 'NO', '', ''],
    ['Hidrometeorológicos', 'Ondas cálidas y gélidas', 'NO', '', ''],
    ['Hidrometeorológicos', 'Tornados', 'NO', '', ''],
    ['Químico-Tecnológicos', 'Incendios', 'SI', '600', 'Normal'],
    ['Químico-Tecnológicos', 'Explosiones', 'SI', '425', 'Reducido'],
    ['Químico-Tecnológicos', 'Fugas tóxicas', 'NO', '', ''],
    ['Químico-Tecnológicos', 'Radiaciones', 'NO', '', ''],
    ['Químico-Tecnológicos', 'Derrames', 'NO', '', ''],
    ['Sanitario-Ecológicos', 'Epidemias y plagas', 'SI', '640', 'Normal'],
    ['Sanitario-Ecológicos', 'Contaminación del aire', 'NO', '', ''],
    ['Sanitario-Ecológicos', 'Contaminación del agua', 'NO', '', ''],
    ['Sanitario-Ecológicos', 'Contaminación del suelo', 'NO', '', ''],
    ['Sanitario-Ecológicos', 'Contaminación de alimentos', 'NO', '', ''],
    ['Socio-organizativos', 'Demostraciones de inconformidad social', 'NO', '', ''],
    ['Socio-organizativos', 'Concentraciones masivas de población', 'NO', '', ''],
    ['Socio-organizativos', 'Terrorismo, sabotaje, vandalismo', 'SI', '256', 'Reducido'],
    ['Socio-organizativos', 'Accidentes aéreos, marítimos o terrestres', 'SI', '375', 'Reducido'],
    ['Socio-organizativos', 'Interrupción de servicios básicos / infraestructura', 'SI', '200', 'Muy Reducido']
  ];

  const rcW = [98, 250, 44, 42, 90];
  p4.drawRectangle({ x: tx, y: y4 - 17, width: 524, height: 17, color: primary });
  let rx = tx;
  ['GRUPO', 'FENÓMENO', 'EXISTE', 'ER', 'PRIORIDAD'].forEach((h, i) => {
    drawCentered(p4, h, rx, rcW[i], y4 - 11.5, 7.2, true);
    rx += rcW[i];
  });
  y4 -= 17;

  const rRowH = 13.4;
  resRows.forEach(([grp, fen, ex, er, prio], idx) => {
    const bg = idx % 2 === 1 ? rowAlt : rgb(1, 1, 1);
    const prioBg =
      prio === 'Normal'
        ? rgb(1.0, 0.95, 0.72)
        : prio === 'Reducido'
          ? rgb(0.84, 0.95, 0.85)
          : prio === 'Muy Reducido'
            ? rgb(0.75, 0.92, 0.78)
            : bg;

    p4.drawRectangle({ x: tx, y: y4 - rRowH, width: 524, height: rRowH, color: bg, borderColor: borderCol, borderWidth: 0.4 });
    if (prio) {
      p4.drawRectangle({
        x: tx + rcW[0] + rcW[1] + rcW[2] + 0.3,
        y: y4 - rRowH + 0.3,
        width: rcW[3] + rcW[4] - 0.6,
        height: rRowH - 0.6,
        color: prioBg
      });
    }
    let cx = tx;
    p4.drawText(grp, { x: cx + 4, y: y4 - rRowH + 4, size: 6.4, font: fonts.bold, color: primary });
    cx += rcW[0];
    p4.drawLine({ start: { x: cx, y: y4 }, end: { x: cx, y: y4 - rRowH }, thickness: 0.4, color: borderCol });
    p4.drawText(cleanPdfText(fen), { x: cx + 5, y: y4 - rRowH + 4, size: 6.6, font: fonts.regular, color: textDark });
    cx += rcW[1];
    p4.drawLine({ start: { x: cx, y: y4 }, end: { x: cx, y: y4 - rRowH }, thickness: 0.4, color: borderCol });
    drawCentered(p4, ex, cx, rcW[2], y4 - rRowH + 4, 6.6, ex === 'SI', ex === 'SI' ? primary : BANAMEX_MUTED);
    cx += rcW[2];
    p4.drawLine({ start: { x: cx, y: y4 }, end: { x: cx, y: y4 - rRowH }, thickness: 0.4, color: borderCol });
    if (er) drawCentered(p4, er, cx, rcW[3], y4 - rRowH + 4, 6.6, true, textDark);
    cx += rcW[3];
    p4.drawLine({ start: { x: cx, y: y4 }, end: { x: cx, y: y4 - rRowH }, thickness: 0.4, color: borderCol });
    if (prio) drawCentered(p4, prio, cx, rcW[4], y4 - rRowH + 4, 6.5, true, textDark);
    y4 -= rRowH;
  });

  // Prioridades de atención (1–9)
  y4 -= 12;
  p4.drawRectangle({ x: 44, y: y4 - 72, width: 524, height: 72, color: cardBg, borderColor: borderCol, borderWidth: 0.55 });
  p4.drawRectangle({ x: 44, y: y4 - 72, width: 3.5, height: 72, color: accent });
  p4.drawText('Con base en el análisis anterior, las prioridades de atención por mayor nivel de riesgo son:', {
    x: 55,
    y: y4 - 13,
    size: 7.6,
    font: fonts.bold,
    color: primary
  });
  const prioLeft = [
    '1. Ciclones tropicales (Huracanes)',
    '2. Epidemias y plagas',
    '3. Incendios',
    '4. Explosiones',
    '5. Lluvias extremas'
  ];
  const prioRight = [
    '6. Accidentes aéreos, marítimos o terrestres',
    '7. Inundaciones',
    '8. Terrorismo, sabotaje, vandalismo',
    '9. Interrupción o afectación de servicios básicos'
  ];
  prioLeft.forEach((t, i) => p4.drawText(t, { x: 58, y: y4 - 27 - i * 10, size: 7.2, font: fonts.bold, color: textDark }));
  prioRight.forEach((t, i) => p4.drawText(t, { x: 295, y: y4 - 27 - i * 10, size: 7.2, font: fonts.regular, color: textDark }));

  return [p1, p2, p3, p4];
}

/**
 * Listado de Riesgos Internos (Daños estructurales, escaleras, instalaciones hidrosanitarias,
 * eléctricas, aire acondicionado, elementos no estructurales, acabados y equipos de emergencia).
 * 2 páginas, solo BBVA y HSBC (Banamex intacto).
 */
export function renderListadoRiesgosInternosPages(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, commercialName, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const primary = getThemePrimary();
  const accent = getThemeAccent();
  const cardBg = getThemeCardBg();
  const rowAlt = rgb(0.95, 0.96, 0.98);
  const borderCol = rgb(0.65, 0.69, 0.74);
  const textDark = BANAMEX_DARK_TEXT;
  const markBg = rgb(0.84, 0.91, 0.96);

  const tx = 44;
  const tw = 524;
  const siW = 32;
  const noW = 32;
  const lblW = tw - siW - noW;

  const drawCentered = (pg: PDFPage, txt: string, x: number, w: number, cy: number, size: number, bold: boolean, color = rgb(1, 1, 1)) => {
    const f = bold ? fonts.bold : fonts.regular;
    const twTxt = f.widthOfTextAtSize(txt, size);
    pg.drawText(txt, { x: x + (w - twTxt) / 2, y: cy, size, font: f, color });
  };

  const drawSectionBar = (pg: PDFPage, y: number, label: string, showCols = true): number => {
    const h = 15.5;
    pg.drawRectangle({ x: tx, y: y - h, width: tw, height: h, color: primary, borderColor: borderCol, borderWidth: 0.45 });
    pg.drawText(cleanPdfText(label), { x: tx + 6, y: y - h + 4.8, size: 7.4, font: fonts.bold, color: rgb(1, 1, 1) });
    if (showCols) {
      drawCentered(pg, 'SÍ', tx + lblW, siW, y - h + 4.8, 7.2, true);
      drawCentered(pg, 'NO', tx + lblW + siW, noW, y - h + 4.8, 7.2, true);
    }
    return y - h;
  };

  const drawYesNoRow = (pg: PDFPage, y: number, label: string, ans: 'SI' | 'NO', idx: number, rH = 13.0): number => {
    const bg = idx % 2 === 1 ? rowAlt : rgb(1, 1, 1);
    pg.drawRectangle({ x: tx, y: y - rH, width: tw, height: rH, color: bg, borderColor: borderCol, borderWidth: 0.4 });
    pg.drawRectangle({
      x: ans === 'SI' ? tx + lblW + 0.3 : tx + lblW + siW + 0.3,
      y: y - rH + 0.3,
      width: siW - 0.6,
      height: rH - 0.6,
      color: markBg
    });
    pg.drawText(cleanPdfText(label), { x: tx + 6, y: y - rH + 3.9, size: 7.0, font: fonts.regular, color: textDark });
    pg.drawLine({ start: { x: tx + lblW, y }, end: { x: tx + lblW, y: y - rH }, thickness: 0.4, color: borderCol });
    pg.drawLine({ start: { x: tx + lblW + siW, y }, end: { x: tx + lblW + siW, y: y - rH }, thickness: 0.4, color: borderCol });
    drawCentered(pg, 'SÍ', tx + lblW, siW, y - rH + 3.9, 6.8, ans === 'SI', ans === 'SI' ? primary : BANAMEX_MUTED);
    drawCentered(pg, 'NO', tx + lblW + siW, noW, y - rH + 3.9, 6.8, ans === 'NO', ans === 'NO' ? primary : BANAMEX_MUTED);
    return y - rH;
  };

  const drawNoteRow = (pg: PDFPage, y: number, note: string): number => {
    const lines = wrapTextLines(cleanPdfText(note), fonts.regular, 6.4, tw - 12);
    const h = lines.length * 8.4 + 5;
    pg.drawRectangle({ x: tx, y: y - h, width: tw, height: h, color: cardBg, borderColor: borderCol, borderWidth: 0.4 });
    pg.drawRectangle({ x: tx, y: y - h, width: 2.5, height: h, color: accent });
    lines.forEach((ln, i) => pg.drawText(ln, { x: tx + 7, y: y - 9 - i * 8.4, size: 6.4, font: fonts.regular, color: textDark }));
    return y - h;
  };

  // ==================== PÁGINA 1: Daños Estructurales, Escaleras e Instalaciones ====================
  const ref1 = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Listado de riesgos internos',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const p1 = ref1.page;
  let y1 = drawSectionHeading(
    p1,
    fonts,
    'LISTADO DE RIESGOS INTERNOS',
    ref1.y,
    `${cleanPdfText(commercialName)} · Inspección visual estructural, escaleras e instalaciones · Ejercicio ${ejercicioClean}.`
  );
  y1 -= 1;

  // 1. Daños estructurales
  y1 = drawSectionBar(p1, y1, 'RIESGOS POR DAÑOS ESTRUCTURALES (evaluación por apreciación visual)');
  const structItems: Array<[string, 'SI' | 'NO']> = [
    ['1. Presenta inclinación', 'NO'],
    ['2. Separación de elementos estructurales', 'NO'],
    ['3. Deformación de muros, columnas, losas o trabes', 'NO'],
    ['4. Los muros presentan grietas', 'NO'],
    ['5. Hundimiento del inmueble', 'NO'],
    ['6. Grietas en el piso', 'NO']
  ];
  structItems.forEach(([lbl, ans], i) => { y1 = drawYesNoRow(p1, y1, lbl, ans, i); });
  y1 = drawNoteRow(p1, y1, 'Nota: Si respondió afirmativo en alguna de las cuestiones 1 a la 6, se requiere una evaluación detallada realizada por un experto en estructuras, quien emitirá el dictamen técnico conforme a la normativa vigente.');
  y1 = drawYesNoRow(p1, y1, '7. Existe filtración de agua', 'NO', 0);
  y1 = drawYesNoRow(p1, y1, '8. Presenta daños en escaleras y rampas', 'NO', 1);
  y1 = drawYesNoRow(p1, y1, 'Cuenta con dictamen técnico estructural', 'NO', 0);
  y1 -= 6;

  // Escaleras de servicio y de emergencia (compacto: SÍ/NO + Bueno/Regular/Malo)
  const drawStairBlock = (title: string) => {
    const descW = 290;
    const sW = 28;
    const nW = 28;
    const eW = (tw - descW - sW - nW) / 3; // 59.33
    const hH = 15;
    p1.drawRectangle({ x: tx, y: y1 - hH, width: tw, height: hH, color: primary, borderColor: borderCol, borderWidth: 0.4 });
    p1.drawText(title, { x: tx + 6, y: y1 - hH + 4.5, size: 7.2, font: fonts.bold, color: rgb(1, 1, 1) });
    drawCentered(p1, 'SÍ', tx + descW, sW, y1 - hH + 4.5, 6.8, true);
    drawCentered(p1, 'NO', tx + descW + sW, nW, y1 - hH + 4.5, 6.8, true);
    drawCentered(p1, 'Bueno', tx + descW + sW + nW, eW, y1 - hH + 4.5, 6.6, true);
    drawCentered(p1, 'Regular', tx + descW + sW + nW + eW, eW, y1 - hH + 4.5, 6.6, true);
    drawCentered(p1, 'Malo', tx + descW + sW + nW + eW * 2, eW, y1 - hH + 4.5, 6.6, true);
    y1 -= hH;
    const stairRows = ['Escaleras homogéneas', 'Cuenta con barandal', 'Cuenta con pasamanos', 'Cuenta con cinta antiderrapante', 'Iluminación artificial'];
    stairRows.forEach((sr, i) => {
      const rH = 12.2;
      p1.drawRectangle({ x: tx, y: y1 - rH, width: tw, height: rH, color: i % 2 === 1 ? rowAlt : rgb(1, 1, 1), borderColor: borderCol, borderWidth: 0.35 });
      p1.drawRectangle({ x: tx + descW + sW + 0.3, y: y1 - rH + 0.3, width: nW - 0.6, height: rH - 0.6, color: markBg });
      p1.drawText(sr, { x: tx + 6, y: y1 - rH + 3.5, size: 6.8, font: fonts.regular, color: textDark });
      [descW, descW + sW, descW + sW + nW, descW + sW + nW + eW, descW + sW + nW + eW * 2].forEach((ox) => {
        p1.drawLine({ start: { x: tx + ox, y: y1 }, end: { x: tx + ox, y: y1 - rH }, thickness: 0.35, color: borderCol });
      });
      drawCentered(p1, 'SÍ', tx + descW, sW, y1 - rH + 3.5, 6.4, false, BANAMEX_MUTED);
      drawCentered(p1, 'NO', tx + descW + sW, nW, y1 - rH + 3.5, 6.4, true, primary);
      y1 -= rH;
    });
    y1 -= 6;
  };
  drawStairBlock('Descripción de las escaleras de servicio');
  drawStairBlock('Descripción de las escaleras de emergencia');

  // Instalaciones de servicio
  y1 = drawSectionBar(p1, y1, 'RIESGOS POR DEFICIENCIA EN LAS INSTALACIONES DE SERVICIO DEL INMUEBLE');
  const hidroItems: Array<[string, 'SI' | 'NO']> = [
    ['1.1 Presenta fugas (instalación hidrosanitaria)', 'NO'],
    ['1.2 Daños en cisterna', 'NO'],
    ['1.3 Daños en tuberías', 'NO'],
    ['1.4 Fuga de agua en sanitarios y baños', 'NO'],
    ['1.5 Fuga de agua en cocina / comedor', 'NO']
  ];
  hidroItems.forEach(([lbl, ans], i) => { y1 = drawYesNoRow(p1, y1, lbl, ans, i, 12.6); });

  const elecItems: Array<[string, 'SI' | 'NO']> = [
    ['2.1 Subestación (protegida y señalada)', 'NO'],
    ['2.2 Tablero eléctrico (con tapa y señalado)', 'SI'],
    ['2.3 Cableado (entubado o empotrado)', 'SI'],
    ['2.4 Contactos (protegidos)', 'SI'],
    ['2.5 Interruptores (con tapa protectora)', 'SI'],
    ['2.6 Lámparas (funcionando)', 'SI'],
    ['2.7 Lámparas de emergencia (funcionando)', 'SI'],
    ['2.8 Planta de emergencia', 'NO'],
    ['2.9 Cajas de distribución', 'SI'],
    ['Cuenta con dictamen técnico de instalación eléctrica', 'NO']
  ];
  elecItems.forEach(([lbl, ans], i) => { y1 = drawYesNoRow(p1, y1, lbl, ans, i, 12.6); });

  // ==================== PÁGINA 2: Aire Acondicionado, No Estructurales, Acabados y Equipos ====================
  const ref2 = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Listado de riesgos internos (cont.)',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const p2 = ref2.page;
  let y2 = drawSectionHeading(
    p2,
    fonts,
    'LISTADO DE RIESGOS INTERNOS (CONTINUACIÓN)',
    ref2.y,
    'Aire acondicionado, elementos no estructurales, acabados y deficiencias en equipos de emergencia.'
  );
  y2 -= 1;

  y2 = drawSectionBar(p2, y2, '3. INSTALACIÓN DE AIRE ACONDICIONADO');
  const acItems: Array<[string, 'SI' | 'NO']> = [
    ['La instalación eléctrica se encuentra protegida', 'SI'],
    ['Cuenta con tierra física', 'SI'],
    ['Instalaciones especiales', 'NO']
  ];
  acItems.forEach(([lbl, ans], i) => { y2 = drawYesNoRow(p2, y2, lbl, ans, i, 12.8); });
  y2 = drawNoteRow(p2, y2, 'Nota: Si se identifican deficiencias en instalaciones de servicio o eléctricas, se implementarán medidas preventivas o correctivas y, cuando aplique, dictámenes técnicos por Unidad de Verificación o Perito Autorizado.');
  y2 -= 6;

  y2 = drawSectionBar(p2, y2, 'RIESGOS POR ELEMENTOS NO ESTRUCTURALES (condiciones de inseguridad)');
  const neItems: Array<[string, 'SI' | 'NO']> = [
    ['1. Anaqueles y/o estantería', 'NO'],
    ['2. Vidrios', 'NO'],
    ['3. Antenas', 'NO'],
    ['4. Plafones', 'NO'],
    ['5. Lámparas', 'NO'],
    ['6. Elevadores', 'NO'],
    ['7. Cancelería', 'NO'],
    ['8. Puertas y ventanas', 'NO'],
    ['9. Elementos suspendidos', 'NO'],
    ['10. Muros falsos', 'NO']
  ];
  neItems.forEach(([lbl, ans], i) => { y2 = drawYesNoRow(p2, y2, lbl, ans, i, 12.6); });
  y2 = drawNoteRow(p2, y2, 'Nota: Cuestiones 1–6 requieren medidas correctivas; cuestiones 7–10 requieren medidas preventivas.');
  y2 -= 6;

  y2 = drawSectionBar(p2, y2, 'RIESGOS POR ACABADOS DEL INMUEBLE');
  const acabItems: Array<[string, 'SI' | 'NO']> = [
    ['1. Lambrines', 'NO'],
    ['2. Recubrimiento de material incombustible', 'NO'],
    ['3. Recubrimiento de material combustible', 'NO'],
    ['4. Pisos y desniveles', 'NO'],
    ['5. Pisos falsos', 'NO'],
    ['6. Losetas y azulejos', 'NO']
  ];
  acabItems.forEach(([lbl, ans], i) => { y2 = drawYesNoRow(p2, y2, lbl, ans, i, 12.6); });
  y2 -= 6;

  y2 = drawSectionBar(p2, y2, 'RIESGO POR DEFICIENCIAS EN LOS EQUIPOS Y SERVICIOS DE EMERGENCIA');
  const eqItems: Array<[string, 'SI' | 'NO']> = [
    ['1. Sistema de alertamiento', 'NO'],
    ['2. Sistema contra incendio', 'NO'],
    ['3. Extintores', 'NO'],
    ['4. Equipo de protección personal para atención de emergencia', 'NO'],
    ['5. Material y equipo para atención de emergencia', 'NO'],
    ['6. Rutas de evacuación', 'NO'],
    ['7. Salidas de emergencia', 'NO'],
    ['8. Señalización', 'NO'],
    ['9. Brigadas de emergencia', 'NO'],
    ['10. Sistemas de comunicación de emergencia', 'NO'],
    ['11. Zonas de seguridad y de conteo', 'NO'],
    ['12. Servicios médicos o de primeros auxilios', 'NO']
  ];
  eqItems.forEach(([lbl, ans], i) => { y2 = drawYesNoRow(p2, y2, lbl, ans, i, 12.5); });
  drawNoteRow(p2, y2, 'Nota: Si respondió afirmativo en alguna de las cuestiones 1 a la 12 (carencia, insuficiencia o inoperancia), se requiere implementar medidas correctivas inmediatas.');

  return [p1, p2];
}

/**
 * Cronograma de Mantenimiento Preventivo y Correctivo (2 páginas, aplica a Banamex, BBVA y HSBC).
 * Reemplaza la tabla simple estática de P68 por un calendario anual con código de colores por periodicidad.
 */
export function renderCronogramaMantenimientoPages(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, commercialName, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const primary = getThemePrimary();
  const accent = getThemeAccent();
  const cardBg = getThemeCardBg();
  const rowAlt = rgb(0.95, 0.96, 0.98);
  const borderCol = rgb(0.62, 0.66, 0.71);
  const textDark = BANAMEX_DARK_TEXT;
  const greenFill = rgb(0.06, 0.67, 0.34);

  const tx = 44;
  const tw = 524;

  const drawCentered = (pg: PDFPage, txt: string, x: number, w: number, cy: number, size: number, bold: boolean, color = rgb(1, 1, 1)) => {
    const f = bold ? fonts.bold : fonts.regular;
    const twTxt = f.widthOfTextAtSize(txt, size);
    pg.drawText(txt, { x: x + (w - twTxt) / 2, y: cy, size, font: f, color });
  };

  // ==================== PÁGINA 1: Calendario de Mantenimiento y Servicios Externos ====================
  const ref1 = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Cronograma de mantenimiento',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const p1 = ref1.page;
  let y1 = drawSectionHeading(
    p1,
    fonts,
    'MANTENIMIENTO PREVENTIVO Y CORRECTIVO DE LAS INSTALACIONES',
    ref1.y,
    `${cleanPdfText(commercialName)} · Calendario anual de conservación y servicios externos · Ejercicio ${ejercicioClean}.`
  );
  y1 -= 4;

  p1.drawRectangle({ x: 44, y: y1 - 2, width: 3.5, height: 13, color: accent });
  p1.drawText('Tipos de mantenimiento', { x: 53, y: y1 + 1, size: 9.4, font: fonts.bold, color: primary });
  y1 -= 16;
  y1 = drawJustifiedBlock(
    p1,
    'En el inmueble se realizan dos tipos de mantenimiento: preventivo y correctivo.',
    44,
    y1,
    524,
    fonts.regular,
    8.9,
    12.8,
    textDark
  );
  y1 -= 10;

  p1.drawRectangle({ x: 44, y: y1 - 2, width: 3.5, height: 13, color: accent });
  p1.drawText('Programa preventivo y correctivo de mantenimiento', { x: 53, y: y1 + 1, size: 9.4, font: fonts.bold, color: primary });
  y1 -= 16;
  y1 = drawJustifiedBlock(
    p1,
    'A esta función le corresponde la determinación, estructuración y aplicación de normas y procedimientos internos de conservación, debiendo ser de carácter preventivo y correctivo, tendientes a disminuir la vulnerabilidad del inmueble mediante el óptimo estado de los sistemas eléctrico, hidrosanitario, de comunicación, gas y equipo de seguridad, evitando posibles fuentes de riesgo y/o encadenamientos de agentes perturbadores.',
    44,
    y1,
    524,
    fonts.regular,
    8.8,
    12.8,
    textDark
  );
  y1 -= 22;

  // Título calendario + recuadro VÁLIDO POR 12 MESES
  p1.drawText('CALENDARIO DE MANTENIMIENTO Y SERVICIOS EXTERNOS', {
    x: 44,
    y: y1 - 6,
    size: 9.2,
    font: fonts.bold,
    color: primary
  });
  p1.drawRectangle({
    x: 422,
    y: y1 - 20,
    width: 146,
    height: 30,
    color: cardBg,
    borderColor: accent,
    borderWidth: 1.0
  });
  drawCentered(p1, `VÁLIDO POR 12 MESES`, 422, 146, y1 - 3, 7.6, true, primary);
  drawCentered(p1, `(${ejercicioClean})`, 422, 146, y1 - 14, 7.6, true, accent);
  y1 -= 32;

  // Tabla ENE..DIC
  const months = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  const lblW = 164;
  const mW = (tw - lblW) / 12; // 30 pt
  const hdrH = 20;

  p1.drawRectangle({ x: tx, y: y1 - hdrH, width: tw, height: hdrH, color: primary, borderColor: borderCol, borderWidth: 0.6 });
  p1.drawText('EQUIPOS / INMUEBLE / SERVICIOS', { x: tx + 7, y: y1 - hdrH + 6.8, size: 7.0, font: fonts.bold, color: rgb(1, 1, 1) });
  months.forEach((m, i) => {
    const mx = tx + lblW + i * mW;
    p1.drawLine({ start: { x: mx, y: y1 }, end: { x: mx, y: y1 - hdrH }, thickness: 0.5, color: borderCol });
    drawCentered(p1, m, mx, mW, y1 - hdrH + 6.8, 6.8, true);
  });
  y1 -= hdrH;

  const calSections: Array<{ title: string; rows: Array<{ name: string; active: number[] }> }> = [
    {
      title: 'EQUIPOS EN GENERAL',
      rows: [
        { name: 'Aires acondicionados', active: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
        { name: 'Equipos de cómputo en general', active: [9] }
      ]
    },
    {
      title: 'INMUEBLE',
      rows: [
        { name: 'Puertas en general', active: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] },
        { name: 'Impermeabilización', active: [3] },
        { name: 'Pintura en general', active: [0, 6, 8, 9] }
      ]
    },
    {
      title: 'SERVICIOS',
      rows: [
        { name: 'Recarga a extintores', active: [2] },
        { name: 'Recolección de basura', active: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] }
      ]
    }
  ];

  calSections.forEach((sec) => {
    const sh = 17;
    p1.drawRectangle({ x: tx, y: y1 - sh, width: tw, height: sh, color: cardBg, borderColor: borderCol, borderWidth: 0.55 });
    p1.drawText(sec.title, { x: tx + 7, y: y1 - sh + 5.2, size: 7.4, font: fonts.bold, color: primary });
    y1 -= sh;

    sec.rows.forEach((row, ri) => {
      const rh = 22;
      p1.drawRectangle({ x: tx, y: y1 - rh, width: tw, height: rh, color: ri % 2 === 1 ? rowAlt : rgb(1, 1, 1), borderColor: borderCol, borderWidth: 0.5 });
      p1.drawText(cleanPdfText(row.name), { x: tx + 8, y: y1 - rh / 2 - 2.4, size: 7.6, font: fonts.regular, color: textDark });
      for (let i = 0; i < 12; i++) {
        const mx = tx + lblW + i * mW;
        if (row.active.includes(i)) {
          p1.drawRectangle({ x: mx + 0.5, y: y1 - rh + 0.5, width: mW - 1, height: rh - 1, color: greenFill });
        }
        p1.drawLine({ start: { x: mx, y: y1 }, end: { x: mx, y: y1 - rh }, thickness: 0.45, color: borderCol });
      }
      y1 -= rh;
    });
  });

  // Nota y firmas
  y1 -= 16;
  p1.drawText(
    'Nota: Las actividades relativas a instalaciones o equipos inexistentes se consideran no aplicables. Los trabajos correctivos se atienden de inmediato al detectar fallas.',
    { x: 44, y: y1, size: 7.0, font: fonts.regular, color: BANAMEX_MUTED }
  );
  y1 -= 52;
  p1.drawLine({ start: { x: 64, y: y1 }, end: { x: 254, y: y1 }, thickness: 0.7, color: textDark });
  p1.drawLine({ start: { x: 358, y: y1 }, end: { x: 548, y: y1 }, thickness: 0.7, color: textDark });
  drawCentered(p1, 'Elaboró', 64, 190, y1 - 11, 7.6, true, primary);
  drawCentered(p1, 'Autorizó', 358, 190, y1 - 11, 7.6, true, primary);

  // ==================== PÁGINA 2: Programa Anual con Colores por Periodicidad ====================
  const ref2 = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Periodicidad de mantenimiento',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const p2 = ref2.page;
  let y2 = drawSectionHeading(
    p2,
    fonts,
    `PROGRAMA DE MANTENIMIENTO PREVENTIVO Y CORRECTIVO ${ejercicioClean}`,
    ref2.y,
    'Colores descriptivos de periodicidad de ejecución y calendarización anual (meses 1 al 12).'
  );
  y2 -= 2;

  // Leyenda de colores (7 periodicidades)
  const C_DIARIO = rgb(0.92, 0.08, 0.08);
  const C_3DIAS = rgb(0.20, 0.88, 0.14);
  const C_8DIAS = rgb(0.98, 0.90, 0.08);
  const C_15DIAS = rgb(0.90, 0.08, 0.88);
  const C_MES = rgb(0.05, 0.05, 0.90);
  const C_3MES = rgb(0.26, 0.62, 0.94);
  const C_6MES = rgb(0.18, 0.18, 0.18);

  const legItems: Array<[ReturnType<typeof rgb>, string]> = [
    [C_DIARIO, 'DIARIO'],
    [C_3DIAS, 'CADA TERCER DÍA'],
    [C_8DIAS, 'CADA OCHO DÍAS'],
    [C_15DIAS, 'CADA 15 DÍAS'],
    [C_MES, 'CADA MES'],
    [C_3MES, 'CADA 3 MESES'],
    [C_6MES, 'CADA 6 MESES']
  ];
  const legH = 38;
  p2.drawRectangle({ x: tx, y: y2 - legH, width: tw, height: legH, color: cardBg, borderColor: borderCol, borderWidth: 0.6 });
  p2.drawText('Aplicaciones y ejecuciones de mantenimiento', { x: tx + 8, y: y2 - 11, size: 7.2, font: fonts.bold, color: primary });
  p2.drawText(`VÁLIDO POR 12 MESES (${ejercicioClean})`, { x: tx + 390, y: y2 - 11, size: 6.9, font: fonts.bold, color: accent });
  legItems.forEach(([col, lbl], idx) => {
    const row = idx < 4 ? 0 : 1;
    const colIdx = idx < 4 ? idx : idx - 4;
    const lx = tx + 10 + colIdx * 126;
    const ly = y2 - 23 - row * 12;
    p2.drawRectangle({ x: lx, y: ly - 1.5, width: 16, height: 8.5, color: col, borderColor: rgb(0.35, 0.35, 0.35), borderWidth: 0.35 });
    p2.drawText(lbl, { x: lx + 20, y: ly, size: 6.6, font: fonts.bold, color: textDark });
  });
  y2 -= legH + 8;

  // Tabla anual calendarizada (Partida | Descripción | 1..12)
  const descW = 248;
  const numW = (tw - descW) / 12; // 23 pt
  const mHdrH = 18;
  p2.drawRectangle({ x: tx, y: y2 - mHdrH, width: tw, height: mHdrH, color: primary, borderColor: borderCol, borderWidth: 0.5 });
  p2.drawText('DESCRIPCIÓN', { x: tx + 8, y: y2 - mHdrH + 5.8, size: 7.0, font: fonts.bold, color: rgb(1, 1, 1) });
  for (let i = 1; i <= 12; i++) {
    const mx = tx + descW + (i - 1) * numW;
    p2.drawLine({ start: { x: mx, y: y2 }, end: { x: mx, y: y2 - mHdrH }, thickness: 0.4, color: borderCol });
    drawCentered(p2, String(i), mx, numW, y2 - mHdrH + 5.8, 6.8, true);
  }
  y2 -= mHdrH;

  type ColorCell = { m: number[]; col: ReturnType<typeof rgb> };
  const all12 = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  const groups: Array<{
    title: string;
    barColor: ReturnType<typeof rgb>;
    barText: ReturnType<typeof rgb>;
    rows: Array<{ label: string; cells: ColorCell[] }>;
  }> = [
    {
      title: 'TRABAJOS DE PINTURA',
      barColor: rgb(0.08, 0.16, 0.72),
      barText: rgb(1, 1, 1),
      rows: [
        { label: 'Pintura de muros y paredes', cells: [{ m: [1, 4, 10], col: C_3DIAS }] },
        { label: 'Pintura de puertas y salidas de emergencia', cells: [{ m: [1], col: C_15DIAS }] },
        { label: 'Pintura de barandales de metal', cells: [{ m: [1, 9], col: C_8DIAS }] },
        { label: 'Pintura de cadenas y tubos (puerta principal)', cells: [{ m: [1], col: C_MES }] },
        { label: 'Pintura de mamparas de baños', cells: [{ m: [1], col: C_MES }] },
        { label: 'Pintura de plafones y baño', cells: [{ m: [1], col: C_8DIAS }] },
        { label: 'Barniz de madera', cells: [{ m: [1], col: C_6MES }] },
        { label: 'Pintura de marcos de espejos de servicio sanitario', cells: [{ m: [1], col: C_MES }] }
      ]
    },
    {
      title: 'TRABAJOS DE PLOMERÍA',
      barColor: rgb(0.05, 0.56, 0.16),
      barText: rgb(1, 1, 1),
      rows: [
        { label: 'Revisión de conexiones de mingitorios y WC', cells: [{ m: all12, col: C_DIARIO }] },
        { label: 'Desazolve de tuberías sanitarias', cells: [{ m: [1, 9], col: C_8DIAS }] },
        { label: 'Limpieza profunda de pisos de baños', cells: [{ m: all12, col: C_DIARIO }] },
        { label: 'Limpieza profunda de lavabos de baños', cells: [{ m: all12, col: C_DIARIO }] },
        { label: 'Revisión de tuberías hidráulicas y desagües', cells: [{ m: [4, 7, 10], col: C_3DIAS }] }
      ]
    },
    {
      title: 'TRABAJOS DE ELECTRICIDAD',
      barColor: rgb(0.76, 0.08, 0.08),
      barText: rgb(1, 1, 1),
      rows: [
        { label: 'Revisión de lámparas de emergencia', cells: [{ m: all12, col: C_DIARIO }] },
        { label: 'Revisión de lámparas, baños y plafones', cells: [{ m: all12, col: C_DIARIO }] },
        { label: 'Revisión de plafones', cells: [{ m: all12, col: C_DIARIO }] },
        { label: 'Revisión de señalamientos de seguridad', cells: [{ m: all12, col: C_DIARIO }] },
        { label: 'Reparación de herrería en general', cells: [{ m: [1, 4, 7, 10], col: C_3DIAS }] },
        { label: 'Limpieza general de oficinas y áreas comunes', cells: [{ m: [1], col: C_15DIAS }] }
      ]
    },
    {
      title: 'ESCALERAS',
      barColor: C_8DIAS,
      barText: textDark,
      rows: [
        { label: 'Pintura antiderrapante y mantenimiento antioxidante', cells: [{ m: [1], col: C_MES }] }
      ]
    },
    {
      title: 'AIRES ACONDICIONADOS',
      barColor: rgb(0.95, 0.56, 0.72),
      barText: textDark,
      rows: [
        { label: 'Mantenimiento preventivo y correctivo en equipos (quincenal)', cells: [{ m: [1], col: C_15DIAS }] },
        { label: 'Limpieza de filtros y trampas de retorno (semanal)', cells: [{ m: [1, 9], col: C_8DIAS }] },
        { label: 'Lavado general de equipos (mensual)', cells: [{ m: [1], col: C_MES }] },
        { label: 'Revisión y cambio de insumos según desgaste (semestral)', cells: [{ m: [1], col: C_MES }] }
      ]
    },
    {
      title: 'EXTINTORES',
      barColor: rgb(0.92, 0.36, 0.05),
      barText: rgb(1, 1, 1),
      rows: [
        { label: 'Revisión mensual de caducidad y presión', cells: [{ m: [3], col: C_DIARIO }] },
        { label: 'Rotación mensual de equipo y extintores', cells: [{ m: [1], col: C_MES }] }
      ]
    },
    {
      title: 'FUMIGACIÓN',
      barColor: rgb(0.68, 0.68, 0.68),
      barText: textDark,
      rows: [
        { label: 'Servicio de fumigación con control periódico en todas las áreas', cells: [{ m: [1], col: C_15DIAS }] }
      ]
    }
  ];

  groups.forEach((grp) => {
    const bh = 13.5;
    p2.drawRectangle({ x: tx, y: y2 - bh, width: tw, height: bh, color: grp.barColor, borderColor: borderCol, borderWidth: 0.4 });
    drawCentered(p2, grp.title, tx, tw, y2 - bh + 4, 6.9, true, grp.barText);
    y2 -= bh;

    grp.rows.forEach((r, ri) => {
      const rh = 13.2;
      p2.drawRectangle({ x: tx, y: y2 - rh, width: tw, height: rh, color: ri % 2 === 1 ? rowAlt : rgb(1, 1, 1), borderColor: borderCol, borderWidth: 0.35 });
      p2.drawText(cleanPdfText(r.label), { x: tx + 6, y: y2 - rh + 4, size: 6.4, font: fonts.regular, color: textDark });
      for (let i = 1; i <= 12; i++) {
        const mx = tx + descW + (i - 1) * numW;
        const match = r.cells.find((c) => c.m.includes(i));
        if (match) {
          p2.drawRectangle({ x: mx + 0.3, y: y2 - rh + 0.3, width: numW - 0.6, height: rh - 0.6, color: match.col });
        }
        p2.drawLine({ start: { x: mx, y: y2 }, end: { x: mx, y: y2 - rh }, thickness: 0.35, color: borderCol });
      }
      y2 -= rh;
    });
  });

  return [p1, p2];
}

/**
 * Cronograma de capacitación dinámico (reemplaza P86 estática).
 * Refleja el mes seleccionado en `data.capacitacionMonth` (default: Mayo = 4),
 * manteniendo sincronía exacta con el Cronograma General (P34).
 */
export function renderCronogramaCapacitacionP86(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, commercialName, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const primary = getThemePrimary();
  const accent = getThemeAccent();
  const cardBg = getThemeCardBg();
  const rowAlt = rgb(0.95, 0.96, 0.98);
  const borderCol = rgb(0.65, 0.69, 0.74);
  const textDark = BANAMEX_DARK_TEXT;

  const capMonth =
    typeof data.capacitacionMonth === 'number' && data.capacitacionMonth >= 0 && data.capacitacionMonth <= 11
      ? data.capacitacionMonth
      : 4;
  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const shortMonths = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];

  const ref = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Cronograma de capacitación',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const pg = ref.page;
  let y = drawSectionHeading(
    pg,
    fonts,
    'CRONOGRAMA DE CAPACITACIÓN',
    ref.y,
    `${cleanPdfText(commercialName)} · Programación anual de actividades formativas · Ejercicio ${ejercicioClean}.`
  );
  y -= 4;

  y = drawJustifiedBlock(
    pg,
    'La capacitación en protección civil fortalece las capacidades de prevención, auxilio y recuperación del personal de la sucursal. El presente calendario establece la programación anual de las actividades formativas.',
    44,
    y,
    524,
    fonts.regular,
    9.0,
    13.0,
    textDark
  );
  y -= 14;

  const tx = 44;
  const noW = 24;
  const actW = 196;
  const mW = 19; // 12 * 19 = 228
  const evW = 524 - noW - actW - mW * 12; // 76
  const hdrH = 22;

  const drawCentered = (txt: string, x: number, w: number, cy: number, size: number, bold: boolean, color = rgb(1, 1, 1)) => {
    const f = bold ? fonts.bold : fonts.regular;
    const twTxt = f.widthOfTextAtSize(txt, size);
    pg.drawText(txt, { x: x + (w - twTxt) / 2, y: cy, size, font: f, color });
  };

  pg.drawRectangle({ x: tx, y: y - hdrH, width: 524, height: hdrH, color: primary, borderColor: borderCol, borderWidth: 0.6 });
  drawCentered('No.', tx, noW, y - hdrH + 7.5, 7.0, true);
  pg.drawText('Actividad', { x: tx + noW + 6, y: y - hdrH + 7.5, size: 7.4, font: fonts.bold, color: rgb(1, 1, 1) });
  shortMonths.forEach((m, i) => {
    const mx = tx + noW + actW + i * mW;
    pg.drawLine({ start: { x: mx, y }, end: { x: mx, y: y - hdrH }, thickness: 0.4, color: borderCol });
    drawCentered(m, mx, mW, y - hdrH + 7.5, 6.2, true);
  });
  const evX = tx + noW + actW + mW * 12;
  pg.drawLine({ start: { x: evX, y }, end: { x: evX, y: y - hdrH }, thickness: 0.4, color: borderCol });
  drawCentered('Evidencia', evX, evW, y - hdrH + 7.5, 6.8, true);
  y -= hdrH;

  const capRows: Array<{ label: string; evidence: string }> = [
    { label: 'Capacitación en materia de protección civil a todo el personal', evidence: 'Reporte / Lista' },
    { label: 'Curso de prevención y protección contra incendio', evidence: 'Constancias' },
    { label: 'Curso de primeros auxilios', evidence: 'Constancias' },
    { label: 'Curso de evacuación, búsqueda y rescate', evidence: 'Constancias' },
    { label: 'Pláticas de seguridad y protección civil', evidence: 'Reporte / Lista' }
  ];

  capRows.forEach((row, idx) => {
    const lines = wrapTextLines(cleanPdfText(row.label), fonts.regular, 7.4, actW - 10);
    const rH = Math.max(26, lines.length * 10.2 + 12);
    const bg = idx % 2 === 1 ? rowAlt : rgb(1, 1, 1);

    pg.drawRectangle({ x: tx, y: y - rH, width: 524, height: rH, color: bg, borderColor: borderCol, borderWidth: 0.5 });
    drawCentered(String(idx + 1), tx, noW, y - rH / 2 - 2.3, 7.4, true, primary);
    pg.drawLine({ start: { x: tx + noW, y }, end: { x: tx + noW, y: y - rH }, thickness: 0.45, color: borderCol });
    const startTextY = y - (rH - lines.length * 10) / 2 - 6.5;
    lines.forEach((ln, li) => {
      pg.drawText(ln, { x: tx + noW + 5, y: startTextY - li * 10, size: 7.4, font: fonts.regular, color: textDark });
    });

    for (let i = 0; i < 12; i++) {
      const mx = tx + noW + actW + i * mW;
      if (i === capMonth) {
        pg.drawRectangle({ x: mx + 0.5, y: y - rH + 0.5, width: mW - 1, height: rH - 1, color: cardBg });
      }
      pg.drawLine({ start: { x: mx, y }, end: { x: mx, y: y - rH }, thickness: 0.4, color: borderCol });
      if (i === capMonth) {
        drawCentered('X', mx, mW, y - rH / 2 - 2.8, 8.6, true, accent);
      }
    }
    pg.drawLine({ start: { x: evX, y }, end: { x: evX, y: y - rH }, thickness: 0.45, color: borderCol });
    drawCentered(row.evidence, evX, evW, y - rH / 2 - 2.3, 6.8, true, primary);
    y -= rH;
  });

  y -= 16;
  pg.drawRectangle({ x: 44, y: y - 34, width: 524, height: 34, color: cardBg, borderColor: borderCol, borderWidth: 0.55 });
  pg.drawRectangle({ x: 44, y: y - 34, width: 3.5, height: 34, color: accent });
  pg.drawText(
    cleanPdfText(`Mes programado para la capacitación anual: ${monthNames[capMonth]} ${ejercicioClean}.`),
    { x: 56, y: y - 14.5, size: 8.6, font: fonts.bold, color: primary }
  );
  pg.drawText(
    'Nota: Sincronizado automáticamente con el Cronograma General de Actividades. Las constancias DC-3 y listas de asistencia se anexan al expediente.',
    { x: 56, y: y - 26.5, size: 7.0, font: fonts.regular, color: BANAMEX_MUTED }
  );

  y -= 70;
  pg.drawLine({ start: { x: 64, y }, end: { x: 254, y }, thickness: 0.7, color: textDark });
  pg.drawLine({ start: { x: 358, y }, end: { x: 548, y }, thickness: 0.7, color: textDark });
  drawCentered('Elaboró', 64, 190, y - 11, 7.6, true, primary);
  drawCentered('Autorizó', 358, 190, y - 11, 7.6, true, primary);

  return ref.pages;
}

/**
 * Páginas descriptivas de Ejercicios y Simulacros (10.1 Simulacros + 10.2 UIPC y elaboración del escenario).
 * Se insertan inmediatamente antes de P93 (Calendario de simulacros) para BBVA y HSBC (Banamex intacto).
 */
export function renderEjerciciosSimulacrosPages(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, commercialName, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const primary = getThemePrimary();
  const accent = getThemeAccent();
  const cardBg = getThemeCardBg();
  const borderCol = getThemeBorder();
  const textDark = BANAMEX_DARK_TEXT;

  const drawSubHeading = (pg: PDFPage, y: number, title: string): number => {
    pg.drawRectangle({ x: 44, y: y - 2, width: 3.5, height: 13, color: accent });
    pg.drawText(cleanPdfText(title), { x: 53, y: y + 1, size: 9.6, font: fonts.bold, color: primary });
    return y - 16;
  };

  const drawBullets = (pg: PDFPage, y: number, items: string[], size = 8.4, lead = 11.8): number => {
    let cy = y;
    for (const it of items) {
      pg.drawCircle({ x: 52, y: cy + 2.4, size: 1.7, color: accent });
      const lines = wrapTextLines(cleanPdfText(it), fonts.regular, size, 504);
      for (const ln of lines) {
        pg.drawText(ln, { x: 60, y: cy, size, font: fonts.regular, color: textDark });
        cy -= lead;
      }
      cy -= 2.5;
    }
    return cy;
  };

  // ==================== PÁGINA 1: 10.1. Simulacros ====================
  const ref1 = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Ejercicios y simulacros',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const p1 = ref1.page;
  let y1 = drawSectionHeading(
    p1,
    fonts,
    'EJERCICIOS Y SIMULACROS',
    ref1.y,
    `${cleanPdfText(commercialName)} · Modalidades, objetivos y planeación del escenario · Ejercicio ${ejercicioClean}.`
  );
  y1 -= 2;

  y1 = drawSubHeading(p1, y1, '10.1. SIMULACROS');
  y1 = drawJustifiedBlock(
    p1,
    'El simulacro es una representación ficticia de preparación para saber cómo actuar en caso de una emergencia, siguiendo un plan previamente establecido basado en procedimientos de seguridad y protección. Estos ejercicios de simulación podrán implementarse en cualquiera de las siguientes modalidades:',
    44,
    y1,
    524,
    fonts.regular,
    8.7,
    12.5,
    textDark
  );
  y1 -= 8;

  p1.drawRectangle({ x: 44, y: y1 - 44, width: 524, height: 44, color: cardBg, borderColor: borderCol, borderWidth: 0.55 });
  p1.drawRectangle({ x: 44, y: y1 - 44, width: 3.5, height: 44, color: primary });
  p1.drawText('•  Por su función: de gabinete y de campo.', { x: 56, y: y1 - 14, size: 8.4, font: fonts.bold, color: primary });
  p1.drawText('•  Por su programación: con previo aviso y sin previo aviso.', { x: 56, y: y1 - 26.5, size: 8.4, font: fonts.bold, color: primary });
  p1.drawText('•  Por su alcance: parciales o totales.', { x: 56, y: y1 - 39, size: 8.4, font: fonts.bold, color: primary });
  y1 -= 56;

  const tipos = [
    'Simulacro de gabinete: permite planear detalladamente todas las actividades a realizar durante el desalojo o repliegue del inmueble conforme a diferentes hipótesis. Participan únicamente los integrantes del Comité Interno de Protección Civil y los brigadistas.',
    'Simulacro con previo aviso (especificando fecha y hora): participa todo el personal del establecimiento si es un ejercicio total, o únicamente las áreas involucradas si es parcial.',
    'Simulacro con previo aviso (especificando fecha únicamente): se aplica cuando el personal ya cuenta con preparación derivada de ejercicios anteriores.',
    'Simulacro sin previo aviso: se realiza únicamente cuando el personal cuenta con preparación suficiente derivada de ejercicios previos y ya ha practicado los planes y programas del establecimiento.'
  ];
  y1 = drawBullets(p1, y1, tipos, 8.3, 11.7);
  y1 -= 8;

  y1 = drawJustifiedBlock(
    p1,
    'En todos los ejercicios de respuesta se requerirá una hipótesis de trabajo y se avisará previamente a vecinos y autoridades a efecto de evitar pánico y falsas alarmas. Asimismo, permiten probar la funcionalidad de los equipos de emergencia:',
    44,
    y1,
    524,
    fonts.regular,
    8.5,
    12.2,
    textDark
  );
  y1 -= 6;
  y1 = drawBullets(p1, y1, ['Alarmas', 'Extintores', 'Equipo de protección personal (máscaras, chalecos)', 'Herramientas de emergencia', 'Señalización y avisos de Protección Civil instalados'], 8.3, 11.4);
  y1 -= 8;

  y1 = drawJustifiedBlock(
    p1,
    'Para el desarrollo del simulacro de evacuación es imprescindible diseñar o planear un escenario (conjunto de hipótesis sobre las posibles consecuencias o daños en el inmueble) considerando:',
    44,
    y1,
    524,
    fonts.regular,
    8.5,
    12.2,
    textDark
  );
  y1 -= 6;
  drawBullets(p1, y1, ['Ubicación del inmueble', 'Hora del evento', 'Magnitud del fenómeno', 'Tipo de fenómeno', 'Condiciones del inmueble', 'Características o problemática de operación en el inmueble'], 8.3, 11.4);

  // ==================== PÁGINA 2: 10.2. UIPC y Elaboración del Escenario ====================
  const ref2 = makeRef(
    outDoc,
    fonts,
    'PREVENCIÓN | Coordinación de simulacros',
    sucursalClean,
    ejercicioClean,
    v15HeaderEmbed
  );
  const p2 = ref2.page;
  let y2 = drawSectionHeading(
    p2,
    fonts,
    'COORDINACIÓN UIPC Y ELABORACIÓN DEL ESCENARIO',
    ref2.y,
    'Funciones de la Unidad Interna de Protección Civil antes, durante y después de cada simulacro.'
  );
  y2 -= 2;

  y2 = drawSubHeading(p2, y2, '10.2. UNIDAD INTERNA DE PROTECCIÓN CIVIL (UIPC)');
  y2 = drawJustifiedBlock(
    p2,
    'La coordinación de ejercicios y simulacros estará a cargo de la Unidad Interna de Protección Civil, la cual efectuará sesiones de gabinete previas al simulacro donde se analizarán los lineamientos a seguir, tipo de desastre hipotético, medios de acondicionamiento, personal encargado de activar la alarma, capacitación de personal de nuevo ingreso, bitácora del evento, distribución de material informativo, ejecución con las brigadas, listas de asistencia y revisión de todo lo necesario.',
    44,
    y2,
    524,
    fonts.regular,
    8.7,
    12.5,
    textDark
  );
  y2 -= 8;
  y2 = drawJustifiedBlock(
    p2,
    'Al final de cada ejercicio programado se efectuará su evaluación para detectar áreas de oportunidad y corregirlas en simulacros posteriores, llevando una bitácora de control por parte del Comité Operativo del Programa Interno de Protección Civil. Actividades previas y de seguimiento:',
    44,
    y2,
    524,
    fonts.regular,
    8.7,
    12.5,
    textDark
  );
  y2 -= 6;
  y2 = drawBullets(p2, y2, [
    'Avisar a los vecinos y autoridades a efecto de evitar pánico y falsas alarmas.',
    'Invitación para la participación de visitantes y proveedores.',
    'Coordinación de los ejercicios a cargo de la Unidad Interna de Protección Civil.',
    'Registro, comentario y evaluación en bitácora, incluyendo material de apoyo como fotografías y evidencia documental.'
  ], 8.4, 12.0);
  y2 -= 12;

  y2 = drawSubHeading(p2, y2, 'ELABORACIÓN DEL ESCENARIO');
  y2 = drawJustifiedBlock(
    p2,
    'El escenario de un simulacro deberá apegarse a condiciones reales de una emergencia que pudiera ocurrir. En su planeación deben realizarse recorridos de reconocimiento de las áreas para identificar zonas inseguras, rutas de evacuación y posibilidades de rescate.',
    44,
    y2,
    524,
    fonts.regular,
    8.7,
    12.5,
    textDark
  );
  y2 -= 8;
  y2 = drawJustifiedBlock(
    p2,
    'En la elaboración del escenario se deberá indicar dónde se inicia el simulacro, hacia dónde se trasladará al lesionado (en su caso), qué rutas y salidas se utilizarán para desalojar el inmueble y los puntos de reunión internos y externos claramente identificados. Asimismo, se reforzará la conducta esperada (esperar órdenes, ubicarse en zonas seguras y desalojar en orden) y las responsabilidades de cada brigada.',
    44,
    y2,
    524,
    fonts.regular,
    8.7,
    12.5,
    textDark
  );
  y2 -= 18;

  p2.drawRectangle({ x: 44, y: y2 - 42, width: 524, height: 42, color: cardBg, borderColor: borderCol, borderWidth: 0.6 });
  p2.drawRectangle({ x: 44, y: y2 - 42, width: 3.5, height: 42, color: accent });
  p2.drawText(
    'Se recomienda llevar a cabo un simulacro al menos dos veces al año, integrando primeros auxilios,',
    { x: 56, y: y2 - 16, size: 8.6, font: fonts.bold, color: primary }
  );
  p2.drawText(
    'uso y manejo de extintores y evacuación. Las fechas podrán ajustarse a las convocatorias de la CNPC.',
    { x: 56, y: y2 - 29, size: 8.6, font: fonts.bold, color: primary }
  );

  return [p1, p2];
}










