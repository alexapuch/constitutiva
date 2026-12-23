import { PDFArray, PDFDocument, PDFEmbeddedPage, PDFName, PDFPage, rgb } from 'pdf-lib';
import {
  BANAMEX_BORDER,
  BANAMEX_DARK_TEXT,
  BANAMEX_MUTED,
  BANAMEX_ROW_ALT,
  BANAMEX_TEAL,
  BankFonts,
  cleanPdfText,
  createBanamexPage,
  drawSectionHeading,
  getActiveBankTheme,
  getThemeBorder,
  getThemePrimary,
  getThemeRowAlt
} from './bankPdfPrimitives';

export interface BankTocEntry {
  title: string;
  v15Page: number;
  level: 'subprograma' | 'apartado' | 'item';
}

export const BANK_TOC_ENTRIES: BankTocEntry[] = [
  { title: 'Datos de la empresa', v15Page: 8, level: 'item' },
  { title: 'Evidencia general del establecimiento', v15Page: 10, level: 'item' },
  { title: 'Diagnóstico del inmueble', v15Page: 11, level: 'item' },
  { title: 'Vista satelital', v15Page: 13, level: 'item' },
  { title: 'Ubicación fachada', v15Page: 14, level: 'item' },
  { title: 'Accesibilidad para servicios de rescate', v15Page: 15, level: 'item' },
  { title: 'Entorno inmediato, niveles y escaleras', v15Page: 16, level: 'item' },
  { title: 'Ubicación zonas principales', v15Page: 17, level: 'item' },
  { title: 'Carta de responsabilidad', v15Page: 18, level: 'item' },
  { title: 'A. SUBPROGRAMA · Prevención', v15Page: 19, level: 'subprograma' },
  { title: 'APARTADO 1 · Organización', v15Page: 20, level: 'apartado' },
  { title: 'Presentación', v15Page: 21, level: 'item' },
  { title: 'Marco jurídico interno', v15Page: 22, level: 'item' },
  { title: 'Acta constitutiva de la organización de emergencia', v15Page: 23, level: 'item' },
  { title: 'Organigrama de colaboradores y brigadas', v15Page: 24, level: 'item' },
  { title: 'Organización de protección civil', v15Page: 25, level: 'item' },
  { title: 'Funciones y responsabilidades generales', v15Page: 26, level: 'item' },
  { title: 'Responsable operativo del Programa Interno', v15Page: 27, level: 'item' },
  { title: 'Jefe de brigada de primeros auxilios', v15Page: 28, level: 'item' },
  { title: 'Jefe de brigada de prevención y combate de conatos de incendios', v15Page: 29, level: 'item' },
  { title: 'Jefe de brigada de repliegue y evacuación', v15Page: 30, level: 'item' },
  { title: 'Jefe de brigada de búsqueda y rescate', v15Page: 31, level: 'item' },
  { title: 'Responsable de comunicación', v15Page: 32, level: 'item' },
  { title: 'APARTADO 2 · Calendario de actividades', v15Page: 33, level: 'apartado' },
  { title: 'Cronograma de actividades', v15Page: 34, level: 'item' },
  { title: 'APARTADO 3 · Directorios e inventarios', v15Page: 35, level: 'apartado' },
  { title: 'Directorio de recursos humanos y brigadas', v15Page: 36, level: 'item' },
  { title: 'Inventario de recursos materiales', v15Page: 37, level: 'item' },
  { title: 'Evidencia fotográfica del inventario de señaléticas y equipos', v15Page: 38, level: 'item' },
  { title: 'Directorio de instituciones de emergencia', v15Page: 39, level: 'item' },
  { title: 'APARTADO 4 · Identificación de riesgos y su evaluación', v15Page: 40, level: 'apartado' },
  { title: 'Análisis de riesgos internos y externos', v15Page: 41, level: 'item' },
  { title: 'Riesgos naturales y antropogénicos', v15Page: 42, level: 'item' },
  { title: 'Análisis de riesgos y recursos externos', v15Page: 48, level: 'item' },
  { title: 'Evaluación de seguridad de elementos no estructurales', v15Page: 51, level: 'item' },
  { title: 'Análisis de riesgo de incendio', v15Page: 54, level: 'item' },
  { title: 'Croquis y análisis de riesgos circundantes', v15Page: 56, level: 'item' },
  { title: 'Riesgos internos', v15Page: 60, level: 'item' },
  { title: 'APARTADO 5 · Señalización', v15Page: 61, level: 'apartado' },
  { title: 'Manual de señalización', v15Page: 62, level: 'item' },
  { title: 'Señales de evacuación y seguridad', v15Page: 63, level: 'item' },
  { title: 'Señales complementarias', v15Page: 64, level: 'item' },
  { title: 'Inventario de señalización', v15Page: 65, level: 'item' },
  { title: 'Croquis de señalética', v15Page: 66, level: 'item' },
  { title: 'APARTADO 6 · Mantenimiento preventivo y correctivo', v15Page: 67, level: 'apartado' },
  { title: 'Cronograma de mantenimiento', v15Page: 68, level: 'item' },
  { title: 'APARTADO 7 · Normas y equipos de seguridad', v15Page: 69, level: 'apartado' },
  { title: 'Medidas y equipos de seguridad', v15Page: 70, level: 'item' },
  { title: 'Croquis equipos de emergencia', v15Page: 71, level: 'item' },
  { title: 'Inventario y fichas técnicas de extintores', v15Page: 72, level: 'item' },
  { title: 'Croquis salidas de emergencia', v15Page: 74, level: 'item' },
  { title: 'Salidas de emergencia', v15Page: 75, level: 'item' },
  { title: 'Inventario y contenido de botiquines', v15Page: 76, level: 'item' },
  { title: 'Punto de reunión', v15Page: 78, level: 'item' },
  { title: 'Detectores de humo', v15Page: 79, level: 'item' },
  { title: 'Inventario y ubicación de lámparas de emergencia', v15Page: 7901, level: 'item' },
  { title: 'Dictamen eléctrico', v15Page: 80, level: 'item' },
  { title: 'Dictamen estructural', v15Page: 81, level: 'item' },
  { title: 'APARTADO 8 · Equipo de identificación', v15Page: 82, level: 'apartado' },
  { title: 'Registro de equipo de identificación', v15Page: 83, level: 'item' },
  { title: 'Colorimetría y funciones de brigadas', v15Page: 84, level: 'item' },
  { title: 'APARTADO 9 · Capacitación', v15Page: 85, level: 'apartado' },
  { title: 'Cronograma de capacitación', v15Page: 86, level: 'item' },
  { title: 'Constancias de capacitación', v15Page: 88, level: 'item' },
  { title: 'Registro estatal del capacitador', v15Page: 89, level: 'item' },
  { title: 'APARTADO 10 · Difusión y concientización', v15Page: 90, level: 'apartado' },
  { title: 'Programa de difusión y concientización', v15Page: 91, level: 'item' },
  { title: 'APARTADO 11 · Ejercicios y simulacros', v15Page: 92, level: 'apartado' },
  { title: 'Cronograma de ejercicios y simulacros', v15Page: 93, level: 'item' },
  { title: 'Cédula simulacro ante la autoridad', v15Page: 94, level: 'item' },
  { title: 'Cédula simulacro interno', v15Page: 95, level: 'item' },
  { title: 'Evidencia simulacro interno', v15Page: 96, level: 'item' },
  { title: 'Constancia simulacro nacional', v15Page: 97, level: 'item' },
  { title: 'B. SUBPROGRAMA · Auxilio', v15Page: 98, level: 'subprograma' },
  { title: 'Sistema de alertamiento', v15Page: 99, level: 'item' },
  { title: 'Plan de emergencia y evacuación', v15Page: 100, level: 'item' },
  { title: 'Procedimiento de evacuación inclusiva', v15Page: 1005, level: 'item' },
  { title: 'Tarjeta de amenaza de bomba por teléfono (anverso y reverso)', v15Page: 11501, level: 'item' },
  { title: 'C. SUBPROGRAMA · Recuperación', v15Page: 116, level: 'subprograma' },
  { title: 'Evaluación de daños y recuperación', v15Page: 117, level: 'item' },
  { title: 'Cédula de revisión', v15Page: 118, level: 'item' },
  { title: 'Vuelta a la normalidad', v15Page: 119, level: 'item' },
  { title: 'II. PLAN · Contingencias', v15Page: 120, level: 'subprograma' },
  { title: 'Desarrollo del plan de contingencias', v15Page: 121, level: 'item' },
  { title: 'Evaluación por puesto', v15Page: 123, level: 'item' },
  { title: 'III. PLAN · Continuidad de operaciones', v15Page: 124, level: 'subprograma' },
  { title: 'Desarrollo del Plan de Continuidad de Operaciones', v15Page: 125, level: 'item' },
  { title: 'Sedes alternas', v15Page: 12501, level: 'item' },
  { title: 'Ubicación geográfica de la sede alterna', v15Page: 12502, level: 'item' },
  { title: 'Cadena de mando y recursos humanos', v15Page: 126, level: 'item' },
  { title: 'Dependencias e interdependencias', v15Page: 12601, level: 'item' },
  { title: 'Requerimientos mínimos y comunicaciones', v15Page: 127, level: 'item' },
  { title: 'Protección y respaldo de la información', v15Page: 12701, level: 'item' },
  { title: 'Activación y desactivación del plan', v15Page: 128, level: 'item' },
  { title: 'DOCUMENTACIÓN COMPLEMENTARIA · Anexos', v15Page: 129, level: 'subprograma' },
  { title: 'Anexo I. Mantenimiento', v15Page: 130, level: 'apartado' },
  { title: 'Recarga de extintores', v15Page: 131, level: 'item' },
  { title: 'Anexo II. Documentación adicional', v15Page: 132, level: 'apartado' },
  { title: 'Planos arquitectónicos', v15Page: 133, level: 'item' },
  { title: 'Póliza de seguro', v15Page: 134, level: 'item' },
  { title: 'Reporte fotográfico', v15Page: 135, level: 'item' },
  { title: 'NOM-154', v15Page: 13501, level: 'item' },
  { title: 'Mantenimiento', v15Page: 13502, level: 'item' },
  { title: 'Evidencia capacitación', v15Page: 13503, level: 'item' }
];

function addPageLinkAnnotation(
  outDoc: PDFDocument,
  sourcePage: PDFPage,
  rect: [number, number, number, number],
  targetPage: PDFPage
) {
  const ctx = outDoc.context;
  const linkDict = ctx.obj({
    Type: 'Annot',
    Subtype: 'Link',
    Rect: rect,
    Border: [0, 0, 0],
    Dest: [targetPage.ref, PDFName.of('Fit')]
  });
  const linkRef = ctx.register(linkDict);
  const existing = sourcePage.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
  if (existing) {
    existing.push(linkRef);
  } else {
    sourcePage.node.set(PDFName.of('Annots'), ctx.obj([linkRef]));
  }
}

/**
 * Construye el Índice interactivo con números de página REALES (después de insertar
 * todas las secciones dinámicas y anexos) y enlaces clicables en cada fila.
 * Inserta las páginas del índice justo después de la portada (posición 1).
 */
export function buildInteractiveBankIndex(params: {
  outDoc: PDFDocument;
  fonts: BankFonts;
  sucursalClean: string;
  ejercicioClean: string;
  v15HeaderEmbed: PDFEmbeddedPage;
  v15ToFinalPage: Map<number, number>;
  finalPagesMeta: { page: PDFPage; isStaticV15?: boolean; skipFrame?: boolean }[];
}) {
  const { outDoc, fonts, sucursalClean, ejercicioClean, v15HeaderEmbed, v15ToFinalPage, finalPagesMeta } = params;

  const activeEntries = BANK_TOC_ENTRIES.filter((e) => {
    const raw = v15ToFinalPage.get(e.v15Page);
    return typeof raw === 'number' && raw >= 1 && raw <= finalPagesMeta.length;
  });

  if (activeEntries.length === 0) return;

  const ROWS_PER_PAGE = 35;
  const indexPageCount = Math.ceil(activeEntries.length / ROWS_PER_PAGE);
  const totalFinal = finalPagesMeta.length + indexPageCount;

  // Crear páginas del índice (en un documento ya ensamblado, se insertan después de la portada)
  const indexPages: PDFPage[] = [];
  for (let i = 0; i < indexPageCount; i++) {
    const pg = createBanamexPage(
      outDoc,
      fonts,
      'ESTRUCTURA DEL PROGRAMA | Índice',
      sucursalClean,
      ejercicioClean,
      v15HeaderEmbed
    );
    indexPages.push(pg);
  }

  // Mover las páginas recién creadas justo después de la portada conservando el orden [0, 1, 2...]
  for (let i = 0; i < indexPages.length; i++) {
    const lastIdx = outDoc.getPageCount() - 1;
    const pg = outDoc.getPage(lastIdx);
    outDoc.removePage(lastIdx);
    outDoc.insertPage(1, pg);
  }

  // Sincronizar finalPagesMeta ANTES de resolver destinos
  const metaInsert = indexPages.map((page) => ({ page, isStaticV15: false, skipFrame: false }));
  finalPagesMeta.splice(1, 0, ...metaInsert);

  const rowH = 16.2;
  const xLeft = 44;
  const xRight = 568;
  const tableW = xRight - xLeft;

  for (let pIdx = 0; pIdx < indexPages.length; pIdx++) {
    const pg = indexPages[pIdx];
    let y = drawSectionHeading(
      pg,
      fonts,
      pIdx === 0 ? 'ÍNDICE DE CONTENIDO' : 'ÍNDICE DE CONTENIDO (CONTINUACIÓN)',
      708,
      `Estructura general del programa · Total de páginas: ${totalFinal}`
    );

    const slice = activeEntries.slice(pIdx * ROWS_PER_PAGE, (pIdx + 1) * ROWS_PER_PAGE);
    for (let rIdx = 0; rIdx < slice.length; rIdx++) {
      const entry = slice[rIdx];
      const rawPos1Based = v15ToFinalPage.get(entry.v15Page)!; // 1-based antes de insertar el índice
      const realPageNum = rawPos1Based + indexPageCount;
      const targetMeta = finalPagesMeta[realPageNum - 1];

      const rowBottom = y - rowH;

      // Fondo por jerarquía
      const activeTheme = getActiveBankTheme();
      const tPrimary = getThemePrimary();
      const tBorder = getThemeBorder();
      const tRowAlt = getThemeRowAlt();

      if (entry.level === 'subprograma') {
        pg.drawRectangle({
          x: xLeft,
          y: rowBottom,
          width: tableW,
          height: rowH,
          color: activeTheme ? activeTheme.subprogramaBg : rgb(0.90, 0.94, 0.95),
          borderColor: tBorder,
          borderWidth: 0.4
        });
      } else if (entry.level === 'apartado') {
        pg.drawRectangle({
          x: xLeft,
          y: rowBottom,
          width: tableW,
          height: rowH,
          color: tRowAlt
        });
      } else if (rIdx % 2 === 1) {
        pg.drawRectangle({
          x: xLeft,
          y: rowBottom,
          width: tableW,
          height: rowH,
          color: rgb(0.985, 0.988, 0.992)
        });
      }

      const font = entry.level === 'item' ? fonts.regular : fonts.bold;
      const fontSize = entry.level === 'subprograma' ? 8.6 : entry.level === 'apartado' ? 8.4 : 8.1;
      const color =
        entry.level === 'subprograma'
          ? tPrimary
          : entry.level === 'apartado'
            ? BANAMEX_DARK_TEXT
            : BANAMEX_DARK_TEXT;
      const indent = entry.level === 'item' ? 14 : 6;

      const label = cleanPdfText(entry.title).slice(0, 74);
      const numStr = String(realPageNum).padStart(2, '0');
      const numW = fonts.bold.widthOfTextAtSize(numStr, fontSize);
      const textY = rowBottom + 4.8;

      pg.drawText(label, { x: xLeft + indent, y: textY, size: fontSize, font, color });
      pg.drawText(numStr, {
        x: xRight - 8 - numW,
        y: textY,
        size: fontSize,
        font: fonts.bold,
        color: entry.level === 'item' ? BANAMEX_MUTED : tPrimary
      });

      // Línea punteada discreta para filas de ítem
      if (entry.level === 'item') {
        const lw = font.widthOfTextAtSize(label, fontSize);
        const dotStart = xLeft + indent + lw + 6;
        const dotEnd = xRight - 14 - numW;
        if (dotEnd > dotStart + 10) {
          pg.drawLine({
            start: { x: dotStart, y: rowBottom + 5.5 },
            end: { x: dotEnd, y: rowBottom + 5.5 },
            thickness: 0.4,
            dashArray: [1, 3],
            color: tBorder
          });
        }
      }

      // Enlace clicable real hacia la página destino
      if (targetMeta?.page) {
        addPageLinkAnnotation(outDoc, pg, [xLeft, rowBottom, xRight, y], targetMeta.page);
      }

      y -= rowH;
    }
  }
}
