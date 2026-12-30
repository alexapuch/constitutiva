import { PDFDocument, PDFPage, PDFEmbeddedPage, PDFFont, rgb } from 'pdf-lib';
import type { DynamicRenderCtx } from './bankDynamicPages';
import { computeBankFireRiskEvaluation, getEffectiveSimulacroSchedule } from './pipcBankTypes';
import { getMunicipalityContent, resolveMunicipalityId } from './bankMunicipalityProfiles';
import {
  BANAMEX_DARK_TEXT,
  BANAMEX_MUTED,
  BankFonts,
  PageTrackRef,
  cleanPdfText,
  createBanamexPage,
  drawCorporateTable,
  drawSectionHeading,
  getThemeAccent,
  getThemeBorder,
  getThemeCardBg,
  getThemePrimary,
  getThemeRowAlt,
  wrapTextLines
} from './bankPdfPrimitives';

function makeTerritorialRef(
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

function drawSubHeading(page: PDFPage, fonts: BankFonts, title: string, y: number): number {
  page.drawText(cleanPdfText(title), {
    x: 44,
    y,
    size: 9.8,
    font: fonts.bold,
    color: getThemePrimary()
  });
  page.drawLine({
    start: { x: 44, y: y - 3 },
    end: { x: 568, y: y - 3 },
    thickness: 0.6,
    color: getThemeBorder()
  });
  return y - 14;
}

function drawJustified(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  font: PDFFont,
  size: number,
  lineHeight: number,
  color = BANAMEX_DARK_TEXT
): number {
  const lines = wrapTextLines(text, font, size, maxWidth);
  let curY = y;
  for (let i = 0; i < lines.length; i += 1) {
    const ln = lines[i];
    const words = ln.split(' ').filter(Boolean);
    const isLast = i === lines.length - 1;
    if (!isLast && words.length > 1) {
      const wordsW = words.reduce((acc, w) => acc + font.widthOfTextAtSize(w, size), 0);
      const gap = (maxWidth - wordsW) / (words.length - 1);
      if (gap > 0 && gap < size * 1.45) {
        let wx = x;
        for (const w of words) {
          page.drawText(w, { x: wx, y: curY, size, font, color });
          wx += font.widthOfTextAtSize(w, size) + gap;
        }
        curY -= lineHeight;
        continue;
      }
    }
    page.drawText(ln, { x, y: curY, size, font, color });
    curY -= lineHeight;
  }
  return curY;
}

function drawLabeledParagraph(
  page: PDFPage,
  fonts: BankFonts,
  label: string,
  body: string,
  y: number,
  size = 8.6,
  lineH = 11.8
): number {
  page.drawText(cleanPdfText(label), {
    x: 44,
    y,
    size: size + 0.2,
    font: fonts.bold,
    color: BANAMEX_DARK_TEXT
  });
  return drawJustified(page, body, 44, y - 11.5, 524, fonts.regular, size, lineH);
}

/**
 * Reemplazo territorial de P22 — Marco jurídico interno (no Mérida)
 */
export function renderMarcoJuridicoTerritorialPage(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const munId = resolveMunicipalityId(data);
  const m = getMunicipalityContent(munId);
  const isCancun = m.id === 'cancun';
  const isQRoo = m.state === 'Quintana Roo';
  const ref = makeTerritorialRef(outDoc, fonts, 'PREVENCIÓN | Marco jurídico interno', sucursalClean, ejercicioClean, v15HeaderEmbed);

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'Marco jurídico interno',
    ref.y,
    `${m.displayName}, Municipio de ${m.legalMunicipality}, ${m.state}`
  );

  ref.y = drawJustified(
    ref.page,
    'El Programa Interno de Protección Civil establece la organización, los recursos y las acciones de prevención, auxilio y recuperación para proteger a trabajadores, clientes, proveedores y visitantes de la sucursal bancaria. Su elaboración se sustenta en las disposiciones federales, estatales y municipales aplicables.',
    44,
    ref.y,
    524,
    fonts.regular,
    9.0,
    12.6
  );
  ref.y -= 10;

  // Marco federal
  ref.y = drawSubHeading(ref.page, fonts, 'Marco federal', ref.y);
  ref.y = drawLabeledParagraph(
    ref.page,
    fonts,
    'Ley General de Protección Civil y su Reglamento.',
    'El artículo 76 del Reglamento establece el contenido del plan operativo para la Unidad Interna de Protección Civil, el plan de contingencias y el plan de continuidad de operaciones.',
    ref.y
  );
  ref.y -= 5;
  ref.y = drawLabeledParagraph(
    ref.page,
    fonts,
    'Reglamento Federal de Seguridad y Salud en el Trabajo.',
    'Establece el marco preventivo aplicable a las condiciones de seguridad y salud en los centros de trabajo.',
    ref.y
  );
  ref.y -= 10;

  // Marco estatal y municipal
  ref.y = drawSubHeading(ref.page, fonts, 'Marco estatal y municipal', ref.y);
  ref.y = drawLabeledParagraph(
    ref.page,
    fonts,
    `Ley de Protección Civil del Estado de ${m.state}.`,
    isQRoo
      ? 'El artículo 72 obliga a los administradores, gerentes, poseedores, arrendatarios o propietarios de edificaciones que por su uso y destino reciban afluencia masiva de personas o representen un riesgo a contar con un Programa Interno de Protección Civil; el artículo 73 exige practicar simulacros cuando menos una vez cada seis meses. La coordinación estatal corresponde a la Coordinación Estatal de Protección Civil de Quintana Roo (COEPROC).'
      : `Regula el Sistema Estatal de Protección Civil, la coordinación interinstitucional y la obligatoriedad de contar con un Programa Interno de Protección Civil en dependencias, entidades e inmuebles con afluencia masiva de personas o actividades de riesgo.`,
    ref.y
  );
  ref.y -= 5;
  ref.y = drawLabeledParagraph(
    ref.page,
    fonts,
    `Reglamento de Protección Civil del Municipio de ${m.legalMunicipality}.`,
    isCancun
      ? 'El artículo 62 establece la obligación de los establecimientos mercantiles de mediano y alto riesgo y de las edificaciones con afluencia masiva de elaborar anualmente un Programa Interno de Protección Civil y/o Plan de Contingencia, capacitar a su personal e integrar la Unidad Interna de Protección Civil. El artículo 64 dispone la realización de simulacros de protección civil por lo menos dos veces al año.'
      : `Establece los requisitos para la integración, presentación anual y validación del Programa Interno de Protección Civil y la constitución de la Unidad Interna de Protección Civil ante la autoridad municipal competente de ${m.legalMunicipality}.`,
    ref.y
  );
  ref.y -= 5;
  ref.y = drawLabeledParagraph(
    ref.page,
    fonts,
    'Criterios administrativos y guía técnica aplicable.',
    isCancun
      ? 'Los expedientes técnicos se integran conforme a la normatividad vigente del Municipio de Benito Juárez (portal oficial cancun.gob.mx) y a la Guía Técnica para la elaboración e instrumentación del Programa Interno de Protección Civil.'
      : `Los expedientes técnicos se integran conforme a las disposiciones vigentes del Municipio de ${m.legalMunicipality} y a la Guía Técnica para la elaboración e instrumentación del Programa Interno de Protección Civil.`,
    ref.y
  );
  ref.y -= 10;

  // Normas Oficiales Mexicanas
  ref.y = drawSubHeading(ref.page, fonts, 'Normas oficiales mexicanas de referencia', ref.y);
  const noms: [string, string][] = [
    ['NOM-002-STPS-2010.', 'Condiciones de seguridad — Prevención y protección contra incendios en los centros de trabajo.'],
    ['NOM-026-STPS-2008.', 'Colores y señales de seguridad e higiene, e identificación de riesgos por fluidos conducidos en tuberías.'],
    ['NOM-003-SEGOB-2011.', 'Señales y avisos para protección civil — Colores, formas y símbolos a utilizar, incluyendo sus modificaciones aplicables.']
  ];
  for (const [title, desc] of noms) {
    ref.y = drawLabeledParagraph(ref.page, fonts, title, desc, ref.y);
    ref.y -= 4;
  }
  ref.y -= 8;

  // Ámbito de aplicación
  ref.y = drawSubHeading(ref.page, fonts, 'Ámbito de aplicación', ref.y);
  ref.y = drawJustified(
    ref.page,
    isCancun
      ? 'En el Estado de Quintana Roo y el Municipio de Benito Juárez, los establecimientos bancarios y de servicios que atienden afluencia de público o presentan nivel de riesgo medio o alto deben elaborar, actualizar y presentar anualmente su Programa Interno de Protección Civil para su evaluación y obtención del dictamen o anuencia municipal correspondiente, requisito vinculado a la licencia de funcionamiento. La concurrencia de facultades estatales y municipales dependerá de la competencia territorial, las características del inmueble, su aforo y las disposiciones vigentes de la COEPROC y de la Dirección General de Protección Civil del Municipio de Benito Juárez.'
      : `En el Estado de ${m.state} y el Municipio de ${m.legalMunicipality}, los establecimientos bancarios y de servicios con afluencia de público o riesgo medio o alto deben elaborar, actualizar y presentar anualmente su Programa Interno de Protección Civil ante la autoridad municipal competente. La concurrencia estatal y municipal depende de las características reales del inmueble, su aforo y su actividad.`,
    44,
    ref.y,
    524,
    fonts.regular,
    8.7,
    12.2
  );

  // Nota al pie de verificación normativa
  ref.y -= 14;
  ref.page.drawRectangle({
    x: 44,
    y: ref.y - 34,
    width: 524,
    height: 36,
    color: getThemeCardBg(),
    borderColor: getThemeBorder(),
    borderWidth: 0.6
  });
  ref.page.drawRectangle({ x: 44, y: ref.y - 34, width: 3.5, height: 36, color: getThemeAccent() });
  drawJustified(
    ref.page,
    `Nota: Las disposiciones citadas corresponden al marco normativo vigente de ${m.state} y del Municipio de ${m.legalMunicipality}. La obligación específica y el tipo de dictamen aplicable se confirman con la autoridad competente conforme al giro, superficie, aforo y nivel de riesgo verificado.`,
    54,
    ref.y - 12,
    504,
    fonts.regular,
    7.8,
    10.6,
    BANAMEX_MUTED
  );

  return ref.pages;
}

/**
 * Reemplazo territorial de P25 — Organización de protección civil (no Mérida)
 */
export function renderOrganizacionPCTerritorialPage(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const munId = resolveMunicipalityId(data);
  const m = getMunicipalityContent(munId);
  const isCancun = m.id === 'cancun';
  const ref = makeTerritorialRef(outDoc, fonts, 'PREVENCIÓN | Organización de protección civil', sucursalClean, ejercicioClean, v15HeaderEmbed);

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'Organización de protección civil',
    ref.y,
    `Estructura operativa y Unidad Interna · ${m.displayName}, ${m.state}`
  );

  ref.y = drawJustified(
    ref.page,
    'La organización de protección civil de la sucursal bancaria tiene como finalidad coordinar las medidas preventivas y las acciones de auxilio y recuperación, salvaguardando la integridad de los trabajadores, clientes, proveedores y visitantes. Se establece una cadena de mando que permita actuar oportunamente durante el horario de operación y en los periodos en que permanezca personal en el inmueble.',
    44,
    ref.y,
    524,
    fonts.regular,
    9.0,
    12.8
  );
  ref.y -= 12;

  ref.y = drawSubHeading(ref.page, fonts, 'Conformación y cobertura de las funciones', ref.y);
  ref.y = drawJustified(
    ref.page,
    'La gerencia o el responsable designado coordina la implementación del Programa Interno y la integración de las brigadas de emergencia. La estructura debe ser proporcional a la plantilla, los riesgos y la afluencia de usuarios, garantizando como mínimo la cobertura de las funciones de evacuación, primeros auxilios y prevención y combate de conatos de incendio.',
    44,
    ref.y,
    524,
    fonts.regular,
    8.9,
    12.6
  );
  ref.y -= 6;
  ref.y = drawJustified(
    ref.page,
    'En sucursales con una plantilla reducida, estas funciones pueden ser desempeñadas por una brigada multifuncional. En instalaciones que cuenten con personal suficiente, podrán organizarse brigadas independientes y asignarse funciones complementarias de comunicación, búsqueda y rescate, conforme a las capacidades y recursos disponibles.',
    44,
    ref.y,
    524,
    fonts.regular,
    8.9,
    12.6
  );
  ref.y -= 12;

  ref.y = drawSubHeading(ref.page, fonts, 'Unidad Interna de Protección Civil', ref.y);
  ref.y = drawJustified(
    ref.page,
    isCancun
      ? 'Conforme a la Ley General de Protección Civil, el artículo 72 de la Ley de Protección Civil del Estado de Quintana Roo y el artículo 62 del Reglamento de Protección Civil del Municipio de Benito Juárez, la Unidad Interna de Protección Civil (UIPC) es el órgano normativo y operativo del establecimiento encargado de elaborar, actualizar, operar y vigilar el cumplimiento del Programa Interno de Protección Civil.'
      : `Conforme a la Ley General de Protección Civil, la Ley de Protección Civil del Estado de ${m.state} y el Reglamento de Protección Civil del Municipio de ${m.legalMunicipality}, la Unidad Interna de Protección Civil (UIPC) es el órgano normativo y operativo encargado de elaborar, actualizar, operar y vigilar el cumplimiento del Programa Interno de Protección Civil.`,
    44,
    ref.y,
    524,
    fonts.regular,
    8.9,
    12.6
  );
  ref.y -= 6;
  ref.y = drawJustified(
    ref.page,
    'La integración y capacitación de las brigadas se determina en función de la plantilla real del centro de trabajo, el nivel de riesgo y el aforo de clientes y usuarios, asegurando cobertura en cada turno de operación.',
    44,
    ref.y,
    524,
    fonts.regular,
    8.9,
    12.6
  );
  ref.y -= 12;

  ref.y = drawSubHeading(ref.page, fonts, 'Formalización y operación', ref.y);
  ref.y = drawJustified(
    ref.page,
    isCancun
      ? 'La designación de los integrantes de la UIPC, sus responsabilidades, brigadas asignadas y suplencias se formaliza mediante el Acta Constitutiva y el organigrama de la sucursal, suscritos con firmas autógrafas del representante legal o responsable del inmueble y de los brigadistas designados, para su presentación e integración al expediente del Programa Interno ante la Dirección General de Protección Civil del Municipio de Benito Juárez.'
      : `La designación de los integrantes de la UIPC, sus responsabilidades y suplencias se formaliza mediante el Acta Constitutiva y el organigrama de la sucursal, suscritos con firmas autógrafas del responsable del inmueble y de los integrantes designados, conforme a los lineamientos de Protección Civil de ${m.legalMunicipality}.`,
    44,
    ref.y,
    524,
    fonts.regular,
    8.9,
    12.6
  );
  ref.y -= 6;
  ref.y = drawJustified(
    ref.page,
    'Las responsabilidades descritas en las páginas siguientes corresponden a funciones de protección civil. Cuando una misma persona desempeñe varias, se aplicarán según la asignación formal y sin crear cargos inexistentes.',
    44,
    ref.y,
    524,
    fonts.regular,
    8.9,
    12.6
  );

  // Recuadro resumen de brigadas
  ref.y -= 18;
  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['FUNCIÓN / BRIGADA', 'RESPONSABILIDAD PRINCIPAL'],
    [
      ['Evacuación', 'Conducir al personal, clientes y visitantes por las rutas señalizadas hacia las zonas seguras o puntos de reunión, verificando el desalojo completo.'],
      ['Primeros auxilios', 'Proporcionar atención inicial básica a personas lesionadas o con urgencias médicas en tanto arriban los servicios profesionales de emergencia.'],
      ['Prevención y combate de incendios', 'Vigilar condiciones de riesgo, verificar extintores y actuar únicamente ante conatos de incendio cuando sea seguro y se cuente con capacitación.'],
      ['Búsqueda, rescate y comunicación (opcional)', 'Apoyar la localización segura cuando las condiciones lo permitan, mantener el enlace con el 911 y las autoridades locales y coordinar el flujo de información.']
    ],
    [165, 359],
    { fontSize: 8.2, boldCol0: true, rowPad: 6, headerH: 20, minRowH: 24, lineHFactor: 1.24 }
  );

  return ref.pages;
}

/**
 * Reemplazo territorial de P39 — Directorio de Instituciones de Emergencia (no Mérida)
 */
export function renderDirectorioEmergenciasTerritorialPage(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const munId = resolveMunicipalityId(data);
  const m = getMunicipalityContent(munId);
  const isCancun = m.id === 'cancun';
  const ref = makeTerritorialRef(outDoc, fonts, 'PREVENCIÓN | Directorio de emergencias', sucursalClean, ejercicioClean, v15HeaderEmbed);

  const ladaLabel = isCancun
    ? 'Cancún, Benito Juárez, Quintana Roo (LADA: 998)'
    : m.id === 'playa_del_carmen'
      ? 'Playa del Carmen, Solidaridad, Quintana Roo (LADA: 984)'
      : `${m.displayName}, ${m.legalMunicipality}, ${m.state}`;

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'DIRECTORIO DE INSTITUCIONES DE EMERGENCIA',
    ref.y,
    ladaLabel
  );

  const rows: string[][] = isCancun
    ? [
        ['Emergencias generales', '911 (atención 24 horas: policía, bomberos, ambulancias y protección civil)'],
        ['Denuncia anónima', '089'],
        ['Dirección General de Protección Civil (Benito Juárez)', '(998) 898-04-51 · Ayuntamiento: (998) 881-28-00, ext. 7600'],
        ['Coordinación Estatal de Protección Civil (COEPROC)', '(983) 833-08-28 (Chetumal) · Emergencias: 911'],
        ['Heroico Cuerpo de Bomberos de Cancún', '(998) 884-12-02 · Emergencias: 911'],
        ['Secretaría de Seguridad Ciudadana / Policía Municipal', '(998) 283-20-70 y (998) 884-19-13 · Policía Turística: (998) 885-22-77'],
        ['Fiscalía General del Estado (Vicefiscalía Zona Norte)', '(998) 881-71-50 (Av. Xcaret esq. Kabah, Smza. 21)'],
        ['Servicio Médico Forense (SEMEFO Cancún)', '(998) 881-71-50 (Servicios Periciales — FGE Zona Norte)'],
        ['Cruz Roja Mexicana (Delegación Cancún)', '(998) 884-16-16, ext. 107 · Ambulancias: 911'],
        ['IMSS Cancún', 'HGZ No. 3: (998) 884-11-08 / 884-19-63 · HGR No. 17: (998) 267-86-44 / 267-86-45 · Módulos de atención: (998) 267-86-46, ext. 1056'],
        ['Hospital General "Dr. Jesús Kumate Rodríguez"', '(998) 234-00-00 (Av. Arco Norte)'],
        ['Comisión Federal de Electricidad (CFE)', '071'],
        ['Ángeles Verdes (asistencia vial)', '078']
      ]
    : [
        ['Emergencias generales', '911 (policía, bomberos, ambulancias y protección civil)'],
        ['Denuncia anónima', '089'],
        [`Protección Civil de ${m.legalMunicipality}`, m.emergencyDirectoryNote],
        ['Coordinación Estatal de Protección Civil (COEPROC)', '(983) 833-08-28 (Chetumal) · Emergencias: 911'],
        ['Comisión Federal de Electricidad (CFE)', '071'],
        ['Ángeles Verdes (asistencia vial)', '078']
      ];

  drawCorporateTable(
    outDoc,
    ref,
    fonts,
    ['Institución', 'Teléfono / contacto'],
    rows,
    [242, 282],
    { fontSize: 8.4, boldCol0: true, rowPad: 6, headerH: 22, minRowH: 22, lineHFactor: 1.24 }
  );

  ref.y -= 14;
  ref.y = drawJustified(
    ref.page,
    'Tener un directorio de instituciones de emergencia en sucursal ofrece acceso rápido a ayuda profesional en crisis, facilita la coordinación con las autoridades locales, brinda seguridad y tranquilidad al personal y clientes, y apoya el cumplimiento normativo. En una emergencia, llamar prioritariamente al 911. Los teléfonos directos son complementarios; verificar su vigencia periódicamente.',
    44,
    ref.y,
    524,
    fonts.regular,
    8.6,
    12.2
  );

  ref.y -= 10;
  ref.page.drawRectangle({
    x: 44,
    y: ref.y - 36,
    width: 524,
    height: 38,
    color: getThemeCardBg(),
    borderColor: getThemeBorder(),
    borderWidth: 0.6
  });
  ref.page.drawRectangle({ x: 44, y: ref.y - 36, width: 3.5, height: 38, color: getThemePrimary() });
  const srcText = isCancun
    ? 'Fuentes oficiales: Ayuntamiento de Benito Juárez (cancun.gob.mx), Coordinación Estatal de Protección Civil de Quintana Roo (qroo.gob.mx/coeproc), Fiscalía General del Estado de Quintana Roo (fgeqroo.gob.mx) y Cruz Roja Mexicana Delegación Cancún (cruzrojacancun.org).'
    : `Fuentes oficiales: Gobierno del Estado de ${m.state} (qroo.gob.mx/coeproc) y autoridad municipal de ${m.legalMunicipality}.`;
  drawJustified(ref.page, srcText, 54, ref.y - 12, 504, fonts.regular, 7.8, 10.6, BANAMEX_MUTED);

  return ref.pages;
}

/**
 * Reemplazo territorial de P42 — Riesgos hidrometeorológicos (no Mérida)
 */
export function renderRiesgosHidrometeorologicosTerritorialPage(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const munId = resolveMunicipalityId(data);
  const m = getMunicipalityContent(munId);
  const isCancun = m.id === 'cancun';
  const ref = makeTerritorialRef(outDoc, fonts, 'PREVENCIÓN | Riesgos hidrometeorológicos', sucursalClean, ejercicioClean, v15HeaderEmbed);

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'Riesgos hidrometeorológicos',
    ref.y,
    `${m.displayName}, ${m.state}`
  );

  ref.y = drawJustified(
    ref.page,
    isCancun
      ? 'En Cancún, municipio de Benito Juárez, Quintana Roo, el clima cálido subhúmedo costero y su ubicación frente al mar Caribe determinan una exposición prioritaria a fenómenos hidrometeorológicos durante todo el año, especialmente en la temporada oficial de lluvias y ciclones tropicales del Atlántico (1 de junio al 30 de noviembre).'
      : `En ${m.displayName}, municipio de ${m.legalMunicipality}, ${m.state}, las condiciones climáticas costeras del Caribe mexicano requieren medidas permanentes de prevención, especialmente durante la temporada de lluvias y ciclones tropicales.`,
    44,
    ref.y,
    524,
    fonts.regular,
    8.7,
    12.0
  );
  ref.y -= 9;

  const items: [string, string, string][] = [
    [
      'Ciclones tropicales (depresiones, tormentas y huracanes)',
      'Son los fenómenos de mayor impacto potencial en el norte de Quintana Roo, capaces de generar vientos destructivos, lluvias prolongadas, oleaje elevado, marejada ciclónica y fallas generalizadas en servicios esenciales.',
      'Pueden dañar fachadas, cristales, anuncios, cubiertas y equipos, además de restringir el acceso a la sucursal. Requiere seguimiento estricto del SIAT-CT, protección previa de instalaciones y continuidad operativa.'
    ],
    [
      'Lluvias intensas, inundaciones pluviales y costeras',
      'Las precipitaciones torrenciales asociadas a ondas tropicales, frentes fríos y ciclones pueden superar la capacidad de infiltración del suelo kárstico y del drenaje urbano, provocando encharcamientos severos y acumulación de agua.',
      'Dificultan el ingreso de clientes y trabajadores, ponen en riesgo equipos, archivos e instalaciones eléctricas y pueden interrumpir el servicio. Se requiere mantener limpios drenajes y proteger activos vulnerables.'
    ],
    [
      'Turbonadas, vientos fuertes y tormentas eléctricas',
      'Las ráfagas súbitas y la actividad eléctrica atmosférica son frecuentes en episodios convectivos locales y en bandas nubosas de sistemas tropicales.',
      'Pueden ocasionar caída de ramas u objetos, daños en elementos exteriores y sobretensiones o cortes eléctricos. Se debe evitar la exposición al exterior y verificar protecciones eléctricas y puesta a tierra.'
    ],
    [
      'Olas de calor y alta sensación térmica',
      'Las altas temperaturas combinadas con elevada humedad relativa incrementan el estrés térmico durante varios meses del año, particularmente cuando existen interrupciones en el suministro eléctrico.',
      'Pueden provocar deshidratación, agotamiento o golpe de calor y sobrecalentamiento de equipos de climatización y cómputo. Se requiere hidratación disponible, ventilación y mantenimiento preventivo.'
    ],
    [
      'Sequías y estiaje',
      'La disminución temporal de lluvias puede reducir la disponibilidad o presión del abastecimiento de agua en la red municipal.',
      'Puede afectar sanitarios, limpieza y operación cotidiana. Conviene verificar alternativas de suministro y fomentar el uso eficiente del agua.'
    ],
    [
      'Granizadas y eventos atípicos',
      'El granizo es poco frecuente en la zona costera de Quintana Roo, aunque puede presentarse ocasionalmente en tormentas severas aisladas; las nevadas no representan exposición habitual.',
      'En caso de ocurrir granizo, puede afectar cristales, cubiertas y vehículos. Se recomienda atender los avisos meteorológicos y evitar la exposición directa.'
    ]
  ];

  for (const [title, desc, impact] of items) {
    ref.page.drawText(title, {
      x: 44,
      y: ref.y,
      size: 9.0,
      font: fonts.bold,
      color: getThemePrimary()
    });
    ref.y -= 11.5;
    ref.y = drawJustified(
      ref.page,
      `Descripción. ${desc}`,
      44,
      ref.y,
      524,
      fonts.regular,
      8.2,
      11.2
    );
    ref.y -= 1.5;
    ref.y = drawJustified(
      ref.page,
      `Impacto en el establecimiento. ${impact}`,
      44,
      ref.y,
      524,
      fonts.regular,
      8.2,
      11.2
    );
    ref.y -= 9;
  }

  return ref.pages;
}

/**
 * Reemplazo territorial de P43 — Riesgos geológicos y químico-tecnológicos (no Mérida)
 */
export function renderRiesgosGeologicosQuimicosTerritorialPage(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const munId = resolveMunicipalityId(data);
  const m = getMunicipalityContent(munId);
  const isCancun = m.id === 'cancun';
  const ref = makeTerritorialRef(outDoc, fonts, 'PREVENCIÓN | Riesgos geológicos y químico-tecnológicos', sucursalClean, ejercicioClean, v15HeaderEmbed);

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'Riesgos geológicos y químico-tecnológicos',
    ref.y,
    `${m.displayName}, Municipio de ${m.legalMunicipality}, ${m.state}`
  );

  ref.y = drawSubHeading(ref.page, fonts, 'Fenómenos geológicos', ref.y);
  const geoItems: [string, string, string][] = [
    [
      'Sismicidad',
      isCancun
        ? 'El norte de Quintana Roo se considera una zona de baja sismicidad histórica; sin embargo, pueden percibirse movimientos lejanos originados en el límite entre la Placa del Caribe y la Placa Norteamericana (región de la Fosa de las Caimán).'
        : `La región costera de ${m.state} presenta baja sismicidad histórica, aunque pueden percibirse sismos lejanos asociados a la interacción tectónica regional del Caribe.`,
      'Los movimientos percibidos pueden provocar caída de objetos, afectaciones no estructurales y alarma entre ocupantes. Deben mantenerse rutas de evacuación libres y mobiliario asegurado.'
    ],
    [
      'Hundimientos y agrietamientos (terreno kárstico)',
      isCancun
        ? 'El municipio de Benito Juárez se asienta sobre roca caliza altamente permeable sujeta a karstificación, con presencia de oquedades subterráneas y cenotes urbanos. La infiltración y el drenaje deficiente pueden favorecer asentamientos diferenciales, subsidencia o fisuras localizadas.'
        : `El subsuelo calizo kárstico de ${m.state} puede presentar cavidades, disolución subterránea y asentamientos localizados.`,
      'Pueden comprometer pisos, cimentaciones y servicios subterráneos. Cualquier fisura nueva, deformación o hundimiento requiere revisión técnica especializada y delimitación inmediata del área.'
    ],
    [
      'Erupciones, tsunamis e inestabilidad de laderas',
      isCancun
        ? 'Por su topografía plana y ubicación geográfica, la exposición a erupciones volcánicas e inestabilidad de laderas en la zona urbana de Cancún es muy baja. En cuanto a tsunamis, aunque su probabilidad en el Caribe occidental es baja, la condición costera del municipio exige mantener seguimiento de alertas oficiales.'
        : `La topografía plana de ${m.displayName} reduce la exposición a inestabilidad de laderas y erupciones; por tratarse de una zona costera, se mantiene vigilancia preventiva ante alertas oficiales de tsunami.`,
      'Se conserva su identificación en el análisis regional sin asumir ausencia absoluta; la evaluación particular del inmueble debe considerar su elevación, cercanía a la costa y los avisos de la autoridad.'
    ]
  ];

  for (const [title, desc, impact] of geoItems) {
    ref.page.drawText(title, { x: 44, y: ref.y, size: 8.9, font: fonts.bold, color: BANAMEX_DARK_TEXT });
    ref.y -= 11;
    ref.y = drawJustified(ref.page, `Descripción. ${desc}`, 44, ref.y, 524, fonts.regular, 8.2, 11.2);
    ref.y -= 1.5;
    ref.y = drawJustified(ref.page, `Impacto en el establecimiento. ${impact}`, 44, ref.y, 524, fonts.regular, 8.2, 11.2);
    ref.y -= 8;
  }

  ref.y -= 4;
  ref.y = drawSubHeading(ref.page, fonts, 'Fenómenos químico-tecnológicos', ref.y);
  const chemItems: [string, string, string][] = [
    [
      'Incendio',
      'El fuego no controlado puede originarse por fallas eléctricas, sobrecargas, equipos electrónicos, materiales combustibles u otras fuentes de ignición.',
      'Puede ocasionar lesiones, daños en equipos, documentos e instalaciones e interrupción de servicios. Se requieren medidas preventivas, detección oportuna, extintores vigentes y procedimientos de evacuación.'
    ],
    [
      'Riesgo eléctrico, explosiones y materiales peligrosos',
      'Las instalaciones energizadas y los incidentes en servicios o predios próximos (como almacenamiento de combustibles o gas LP en inmuebles vecinos) pueden generar descargas, incendios o explosiones.',
      'Se requiere mantenimiento eléctrico, control de acceso a tableros y evaluación continua de las actividades colindantes. La presencia de materiales peligrosos debe verificarse en cada levantamiento de campo.'
    ]
  ];

  for (const [title, desc, impact] of chemItems) {
    ref.page.drawText(title, { x: 44, y: ref.y, size: 8.9, font: fonts.bold, color: BANAMEX_DARK_TEXT });
    ref.y -= 11;
    ref.y = drawJustified(ref.page, `Descripción. ${desc}`, 44, ref.y, 524, fonts.regular, 8.2, 11.2);
    ref.y -= 1.5;
    ref.y = drawJustified(ref.page, `Impacto en el establecimiento. ${impact}`, 44, ref.y, 524, fonts.regular, 8.2, 11.2);
    ref.y -= 8;
  }

  ref.y -= 6;
  ref.page.drawRectangle({
    x: 44,
    y: ref.y - 28,
    width: 524,
    height: 30,
    color: getThemeCardBg(),
    borderColor: getThemeBorder(),
    borderWidth: 0.6
  });
  ref.page.drawRectangle({ x: 44, y: ref.y - 28, width: 3.5, height: 30, color: getThemePrimary() });
  drawJustified(
    ref.page,
    isCancun
      ? 'Fuentes de referencia territorial: Atlas de Riesgos del Municipio de Benito Juárez (proteccioncivilcancun.gob.mx / cancun.gob.mx) y Coordinación Estatal de Protección Civil de Quintana Roo (COEPROC).'
      : `Fuentes de referencia territorial: Atlas Estatal de Riesgos de ${m.state} (COEPROC) y Protección Civil del Municipio de ${m.legalMunicipality}.`,
    54,
    ref.y - 11,
    504,
    fonts.regular,
    7.8,
    10.4,
    BANAMEX_MUTED
  );

  return ref.pages;
}

/**
 * Reemplazo territorial de P93 — Calendario de simulacros (no Mérida)
 * Conserva fechas, meses marcados (X), tabla y notas; actualiza SOLO el fundamento de Criterios de programación.
 */
export function renderCalendarioSimulacrosTerritorialPage(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const munId = resolveMunicipalityId(data);
  const m = getMunicipalityContent(munId);
  const isCancun = m.id === 'cancun';
  const isQRoo = m.state === 'Quintana Roo';
  const fireEval = computeBankFireRiskEvaluation(data);
  const fireFreqSentence =
    fireEval.status === 'Alto'
      ? 'De acuerdo con el numeral 5.7 de la NOM-002-STPS-2010 y la clasificación de riesgo de incendio Alto determinada para este inmueble, deberán practicarse al menos dos simulacros de incendio al año (conforme al Capítulo 10).'
      : fireEval.status === 'Ordinario'
        ? 'De acuerdo con el numeral 5.7 de la NOM-002-STPS-2010 y la clasificación de riesgo de incendio Ordinario determinada para este inmueble, deberá practicarse al menos un simulacro de incendio al año (conforme al Capítulo 10).'
        : 'De acuerdo con el numeral 5.7 de la NOM-002-STPS-2010, los simulacros de incendio se realizarán al menos una vez al año para centros de riesgo ordinario o dos veces al año para riesgo alto (conforme al Capítulo 10).';
  const ref = makeTerritorialRef(outDoc, fonts, 'PREVENCIÓN | Calendario de simulacros', sucursalClean, ejercicioClean, v15HeaderEmbed);

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    `Calendario de simulacros ${ejercicioClean}`,
    ref.y
  );

  ref.y = drawJustified(
    ref.page,
    'El programa anual de ejercicios permite evaluar la organización y la capacidad de respuesta de la sucursal, familiarizar al personal con las rutas de evacuación y fortalecer la coordinación ante situaciones de emergencia.',
    44,
    ref.y,
    524,
    fonts.regular,
    9.0,
    12.6
  );
  ref.y -= 14;

  // Meses tomados de la configuración manual del usuario (fuente única de verdad compartida con P34)
  const simulacroSched = getEffectiveSimulacroSchedule(data);
  const buildMonthRow = (label: string, months: number[]): string[] => {
    const set = new Set(months);
    return [label, ...Array.from({ length: 12 }, (_, mIdx) => (set.has(mIdx) ? 'X' : ''))];
  };
  const headers = ['Actividad / mes', 'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
  const colWidths = [164, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30];
  const rows = [
    buildMonthRow('Actualización de brigadas*', simulacroSched.brigadasMonths),
    buildMonthRow('Simulacro de gabinete', simulacroSched.gabineteMonths),
    buildMonthRow('Simulacro general**', simulacroSched.generalMonths)
  ];

  const headerH = 22;
  let tx = 44;
  ref.page.drawRectangle({ x: 44, y: ref.y - headerH, width: 524, height: headerH, color: getThemePrimary() });
  for (let c = 0; c < headers.length; c += 1) {
    const label = headers[c];
    const tw = fonts.bold.widthOfTextAtSize(label, 8);
    const cellX = c === 0 ? tx + 6 : tx + (colWidths[c] - tw) / 2;
    ref.page.drawText(label, { x: cellX, y: ref.y - 14.5, size: 8, font: fonts.bold, color: rgb(1, 1, 1) });
    tx += colWidths[c];
  }
  ref.y -= headerH;

  const rowH = 22;
  for (let r = 0; r < rows.length; r += 1) {
    const bg = r % 2 === 1 ? getThemeRowAlt() : rgb(1, 1, 1);
    ref.page.drawRectangle({
      x: 44,
      y: ref.y - rowH,
      width: 524,
      height: rowH,
      color: bg,
      borderColor: getThemeBorder(),
      borderWidth: 0.4
    });
    tx = 44;
    for (let c = 0; c < rows[r].length; c += 1) {
      const val = rows[r][c];
      if (val) {
        const f = c === 0 ? fonts.bold : fonts.bold;
        const col = c === 0 ? BANAMEX_DARK_TEXT : getThemeAccent();
        const tw = f.widthOfTextAtSize(val, 8.2);
        const cellX = c === 0 ? tx + 6 : tx + (colWidths[c] - tw) / 2;
        ref.page.drawText(val, { x: cellX, y: ref.y - 14, size: 8.2, font: f, color: col });
      }
      if (c > 0) {
        ref.page.drawLine({
          start: { x: tx, y: ref.y },
          end: { x: tx, y: ref.y - rowH },
          thickness: 0.3,
          color: getThemeBorder()
        });
      }
      tx += colWidths[c];
    }
    ref.y -= rowH;
  }

  ref.y -= 8;
  ref.page.drawText('* Según movimiento de integrantes.  ** Programado según la operación y autorizado por gerencia.', {
    x: 44,
    y: ref.y,
    size: 7.9,
    font: fonts.regular,
    color: BANAMEX_MUTED
  });
  ref.y -= 20;

  ref.y = drawSubHeading(ref.page, fonts, 'Criterios de programación', ref.y);
  ref.y = drawJustified(
    ref.page,
    isCancun
      ? `Se programarán por lo menos dos simulacros de protección civil al año (cuando menos uno cada seis meses), conforme al artículo 73 de la Ley de Protección Civil del Estado de Quintana Roo y al artículo 64 del Reglamento de Protección Civil del Municipio de Benito Juárez, considerando escenarios propios de la región como fenómenos hidrometeorológicos. ${fireFreqSentence}`
      : isQRoo
        ? `Se programarán simulacros de protección civil cuando menos una vez cada seis meses, conforme al artículo 73 de la Ley de Protección Civil del Estado de Quintana Roo y la reglamentación aplicable del Municipio de ${m.legalMunicipality}. ${fireFreqSentence}`
        : `Se programarán por lo menos dos simulacros al año (periodicidad semestral), en concordancia con la Ley General de Protección Civil, la Ley de Protección Civil del Estado de ${m.state} y la reglamentación aplicable del Municipio de ${m.legalMunicipality}. ${fireFreqSentence}`,
    44,
    ref.y,
    524,
    fonts.regular,
    8.7,
    12.3
  );
  ref.y -= 6;
  ref.y = drawJustified(
    ref.page,
    'Los ejercicios de gabinete permiten revisar la coordinación, la comunicación y los procedimientos antes de su ejecución práctica.',
    44,
    ref.y,
    524,
    fonts.regular,
    8.9,
    12.5
  );
  ref.y -= 6;
  ref.y = drawJustified(
    ref.page,
    'La programación no acredita la realización de los ejercicios. Las cédulas y evidencias correspondientes se incorporarán después de su ejecución.',
    44,
    ref.y,
    524,
    fonts.regular,
    8.9,
    12.5
  );

  return ref.pages;
}

/**
 * Reemplazo territorial de P110 — Huracán: preparación y respuesta (no Mérida)
 */
export function renderHuracanPreparacionTerritorialPage(ctx: DynamicRenderCtx): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const munId = resolveMunicipalityId(data);
  const m = getMunicipalityContent(munId);
  const isCancun = m.id === 'cancun';
  const ref = makeTerritorialRef(outDoc, fonts, 'AUXILIO | Huracán: preparación y respuesta', sucursalClean, ejercicioClean, v15HeaderEmbed);

  ref.y = drawSectionHeading(
    ref.page,
    fonts,
    'Huracán: preparación y respuesta',
    ref.y,
    `Protocolo ante ciclones tropicales · ${m.displayName}, ${m.state}`
  );

  ref.y = drawJustified(
    ref.page,
    isCancun
      ? 'El Sistema de Alerta Temprana para Ciclones Tropicales (SIAT-CT) orienta las acciones de prevención y respuesta ante la evolución de estos fenómenos. La sucursal mantendrá seguimiento permanente a los avisos oficiales y a las instrucciones de la Coordinación Estatal de Protección Civil de Quintana Roo (COEPROC) y de la Dirección General de Protección Civil del Municipio de Benito Juárez.'
      : `El Sistema de Alerta Temprana para Ciclones Tropicales (SIAT-CT) orienta las acciones de prevención y respuesta ante la evolución de estos fenómenos. La sucursal mantendrá seguimiento a los avisos oficiales y a las instrucciones de la Coordinación Estatal de Protección Civil de ${m.state} y de la autoridad municipal de Protección Civil de ${m.legalMunicipality}.`,
    44,
    ref.y,
    524,
    fonts.regular,
    8.9,
    12.5
  );
  ref.y -= 12;

  const phases: [string, string][] = [
    [
      '1. Preparación antes de la temporada',
      'Revisar el Programa Interno, directorios, integración de brigadas, rutas y medios de comunicación. Verificar botiquines, extintores, iluminación de emergencia y demás recursos aplicables. Gestionar con mantenimiento la revisión de cubiertas, drenajes, puertas, ventanales y elementos exteriores que puedan desprenderse.'
    ],
    [
      '2. Ante el acercamiento del ciclón',
      'El jefe de brigadas informará a gerencia y al personal sobre los avisos, coordinará las medidas de preparación y verificará las alternativas de traslado seguro. Proteger documentación y equipos sensibles mediante los procedimientos autorizados, comprobar el respaldo de información y prever la suspensión de servicios. Realizar las tareas de aseguramiento con anticipación, sin exponer al personal.'
    ],
    [
      '3. Durante la afectación',
      'Atender la instrucción de resguardo y las restricciones oficiales. Evitar desplazamientos, inspecciones y trabajos exteriores. Si existen ocupantes en el inmueble, permanecer en la zona segura determinada para el evento, lejos de cristales y elementos inestables. Mantener contacto con las autoridades y la coordinación si las condiciones lo permiten.'
    ],
    [
      '4. Después del evento',
      'Continuar el seguimiento de las alertas de alejamiento. Comprobar accesos, condiciones estructurales visibles, instalaciones eléctricas, disponibilidad de servicios y equipos de emergencia mediante personal competente, cuando sea seguro. Registrar daños y coordinar las medidas de recuperación y continuidad de operaciones.'
    ]
  ];

  for (const [title, body] of phases) {
    ref.y = drawSubHeading(ref.page, fonts, title, ref.y);
    ref.y = drawJustified(ref.page, body, 44, ref.y, 524, fonts.regular, 8.8, 12.4);
    ref.y -= 12;
  }

  ref.page.drawRectangle({
    x: 44,
    y: ref.y - 42,
    width: 524,
    height: 44,
    color: getThemeCardBg(),
    borderColor: getThemeBorder(),
    borderWidth: 0.6
  });
  ref.page.drawRectangle({ x: 44, y: ref.y - 42, width: 4, height: 44, color: getThemeAccent() });
  drawJustified(
    ref.page,
    'Criterio de seguridad. La reapertura requiere condiciones seguras y autorización institucional, atendiendo las disposiciones de la autoridad. No declarar el fin de la emergencia únicamente por la disminución del viento.',
    54,
    ref.y - 16,
    504,
    fonts.bold,
    8.5,
    12.0,
    BANAMEX_DARK_TEXT
  );

  return ref.pages;
}

interface SiatLevel {
  title: string;
  barColor: ReturnType<typeof rgb>;
  textColor: ReturnType<typeof rgb>;
  bgTint: ReturnType<typeof rgb>;
  chief: string;
  brigade: string;
}

function renderSiatPage(ctx: DynamicRenderCtx, mode: 'acercamiento' | 'alejamiento'): PDFPage[] {
  const { outDoc, fonts, data, sucursalClean, ejercicioClean, v15HeaderEmbed } = ctx;
  const munId = resolveMunicipalityId(data);
  const m = getMunicipalityContent(munId);
  const title =
    mode === 'acercamiento'
      ? 'SIAT-CT | Ciclón tropical en acercamiento'
      : 'SIAT-CT | Ciclón tropical en alejamiento';
  const ref = makeTerritorialRef(outDoc, fonts, `AUXILIO | ${title}`, sucursalClean, ejercicioClean, v15HeaderEmbed);

  ref.y = drawSectionHeading(ref.page, fonts, title, ref.y);

  const intro =
    mode === 'acercamiento'
      ? 'Las acciones se intensifican conforme a la alerta oficial. El jefe de brigadas coordina las decisiones con gerencia; la brigada interna ejecuta las medidas preventivas sin exponerse.'
      : 'La disminución de la alerta no implica que hayan desaparecido los peligros. El retorno, las inspecciones y la reapertura se efectuarán de forma gradual y conforme a las indicaciones oficiales.';
  ref.y = drawJustified(ref.page, intro, 44, ref.y, 524, fonts.regular, 8.8, 12.2);
  ref.y -= 10;

  const colors = {
    azul: { bar: rgb(0.05, 0.36, 0.72), bg: rgb(0.92, 0.96, 1), txt: rgb(1, 1, 1) },
    verde: { bar: rgb(0.08, 0.56, 0.28), bg: rgb(0.92, 0.98, 0.94), txt: rgb(1, 1, 1) },
    amarillo: { bar: rgb(0.92, 0.74, 0.05), bg: rgb(1, 0.98, 0.90), txt: rgb(0.16, 0.14, 0.05) },
    naranja: { bar: rgb(0.90, 0.42, 0.06), bg: rgb(1, 0.95, 0.90), txt: rgb(1, 1, 1) },
    rojo: { bar: rgb(0.78, 0.10, 0.14), bg: rgb(1, 0.93, 0.93), txt: rgb(1, 1, 1) }
  };

  const levels: SiatLevel[] =
    mode === 'acercamiento'
      ? [
          {
            title: 'Alerta azul | Aviso · peligro mínimo',
            barColor: colors.azul.bar,
            bgTint: colors.azul.bg,
            textColor: colors.azul.txt,
            chief: 'Informar al personal, iniciar el seguimiento de boletines oficiales y repasar los procedimientos de emergencia.',
            brigade: 'Verificar los suministros, botiquines y equipos disponibles; difundir las recomendaciones básicas de autoprotección.'
          },
          {
            title: 'Alerta verde | Prevención · peligro bajo',
            barColor: colors.verde.bar,
            bgTint: colors.verde.bg,
            textColor: colors.verde.txt,
            chief: 'Reunir al personal para revisar el plan, las rutas y los medios de comunicación. Mantener enlace con las autoridades y gerencia.',
            brigade: 'Revisar puertas, ventanas, drenajes y zonas vulnerables; preparar los equipos de emergencia y comunicar las medidas preventivas.'
          },
          {
            title: 'Alerta amarilla | Preparación · peligro moderado',
            barColor: colors.amarillo.bar,
            bgTint: colors.amarillo.bg,
            textColor: colors.amarillo.txt,
            chief: 'Reforzar las medidas preventivas, informar sobre un posible cierre o evacuación y confirmar alternativas seguras de traslado.',
            brigade: 'Asegurar mobiliario y elementos expuestos cuando sea seguro; proteger documentación, comprobar recursos y repasar el procedimiento con el personal.'
          },
          {
            title: 'Alerta naranja | Alarma · peligro alto',
            barColor: colors.naranja.bar,
            bgTint: colors.naranja.bg,
            textColor: colors.naranja.txt,
            chief: 'Coordinar la suspensión oportuna de actividades y la evacuación de zonas de riesgo conforme a las indicaciones oficiales. Comunicar las decisiones a personal y usuarios.',
            brigade: 'Apoyar el desalojo cuando todavía sea seguro, asistir a personas que requieran ayuda y confirmar la concentración o traslado a lugares seguros.'
          },
          {
            title: 'Alerta roja | Afectación · peligro máximo',
            barColor: colors.rojo.bar,
            bgTint: colors.rojo.bg,
            textColor: colors.rojo.txt,
            chief: 'Mantener el resguardo y atender instrucciones de la autoridad. No ordenar desplazamientos ni inspecciones durante condiciones peligrosas.',
            brigade: 'Permanecer en lugar seguro; mantener comunicación y prestar primeros auxilios si es posible sin exposición. No regresar a la sucursal para revisar instalaciones.'
          }
        ]
      : [
          {
            title: 'Alerta roja | Afectación · peligro máximo',
            barColor: colors.rojo.bar,
            bgTint: colors.rojo.bg,
            textColor: colors.rojo.txt,
            chief: 'Mantener el resguardo y consultar los avisos oficiales. Posponer las evaluaciones físicas de daños hasta que sea seguro.',
            brigade: 'Verificar el bienestar de las personas resguardadas, atender necesidades de primeros auxilios y comunicar incidencias sin salir a zonas peligrosas.'
          },
          {
            title: 'Alerta naranja | Alarma · peligro alto',
            barColor: colors.naranja.bar,
            bgTint: colors.naranja.bg,
            textColor: colors.naranja.txt,
            chief: 'Mantener el resguardo hasta que la autoridad indique lo contrario. Coordinar la preparación de la evaluación de daños sin disponer traslados prematuros.',
            brigade: 'Permanecer en zona segura; preparar recursos de atención y apoyar los traslados únicamente cuando estén autorizados y sean seguros.'
          },
          {
            title: 'Alerta amarilla | Seguimiento · peligro moderado',
            barColor: colors.amarillo.bar,
            bgTint: colors.amarillo.bg,
            textColor: colors.amarillo.txt,
            chief: 'Comunicar el nuevo nivel de alerta y verificar, con información oficial, las condiciones de los accesos antes de autorizar inspecciones.',
            brigade: 'Cuando sea seguro, revisar visualmente las instalaciones y equipos; reportar daños, evitar cables o inundaciones y solicitar revisión especializada.'
          },
          {
            title: 'Alerta verde | Vigilancia · peligro bajo',
            barColor: colors.verde.bar,
            bgTint: colors.verde.bg,
            textColor: colors.verde.txt,
            chief: 'Coordinar con gerencia la evaluación y el retorno gradual únicamente si las condiciones y las disposiciones oficiales lo permiten.',
            brigade: 'Completar las revisiones autorizadas, reponer insumos de emergencia y verificar que los recursos estén en condiciones de uso.'
          },
          {
            title: 'Alerta azul | Aviso · peligro mínimo',
            barColor: colors.azul.bar,
            bgTint: colors.azul.bg,
            textColor: colors.azul.txt,
            chief: 'Mantener informado al personal sobre los avisos vigentes y coordinar el cierre del seguimiento del incidente.',
            brigade: 'Archivar el informe, registrar acciones y afectaciones, actualizar inventarios y recopilar lecciones para la mejora del programa.'
          }
        ];

  for (const lv of levels) {
    const chiefLines = wrapTextLines(`Jefe de brigadas. ${lv.chief}`, fonts.regular, 8.2, 504);
    const brigLines = wrapTextLines(`Brigada interna. ${lv.brigade}`, fonts.regular, 8.2, 504);
    const barH = 20;
    const bodyH = (chiefLines.length + brigLines.length) * 11.4 + 16;
    const totalH = barH + bodyH;

    ref.page.drawRectangle({
      x: 44,
      y: ref.y - totalH,
      width: 524,
      height: totalH,
      color: lv.bgTint,
      borderColor: lv.barColor,
      borderWidth: 0.7
    });
    ref.page.drawRectangle({
      x: 44,
      y: ref.y - barH,
      width: 524,
      height: barH,
      color: lv.barColor
    });
    ref.page.drawText(lv.title, {
      x: 54,
      y: ref.y - 13.5,
      size: 9.0,
      font: fonts.bold,
      color: lv.textColor
    });

    let ty = ref.y - barH - 13;
    for (const ln of chiefLines) {
      ref.page.drawText(ln, { x: 54, y: ty, size: 8.2, font: fonts.regular, color: BANAMEX_DARK_TEXT });
      ty -= 11.4;
    }
    ty -= 3;
    for (const ln of brigLines) {
      ref.page.drawText(ln, { x: 54, y: ty, size: 8.2, font: fonts.regular, color: BANAMEX_DARK_TEXT });
      ty -= 11.4;
    }

    ref.y -= totalH + 10;
  }

  ref.y -= 2;
  drawJustified(
    ref.page,
    `Fuente: Coordinación Nacional de Protección Civil / CENAPRED, Sistema de Alerta Temprana para Ciclones Tropicales (preparados.gob.mx/SIAT-CT/) y Coordinación Estatal de Protección Civil de ${m.state} (qroo.gob.mx/coeproc). Acciones internas adaptadas a la actividad bancaria.`,
    44,
    ref.y,
    524,
    fonts.regular,
    7.6,
    10.4,
    BANAMEX_MUTED
  );

  return ref.pages;
}

export function renderSiatCtAcercamientoTerritorialPage(ctx: DynamicRenderCtx): PDFPage[] {
  return renderSiatPage(ctx, 'acercamiento');
}

export function renderSiatCtAlejamientoTerritorialPage(ctx: DynamicRenderCtx): PDFPage[] {
  return renderSiatPage(ctx, 'alejamiento');
}
