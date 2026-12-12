import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface InstitutionalVectorPageHelpers {
  addFramedPage: (sectionKicker?: string) => number;
  applyBlankFrameToCurrentPage: (sectionKicker?: string) => void;
  getCurrentPageNum: () => number;
  syncCurrentPageNum: (n: number) => void;
}

const drawSectionHeader = (
  doc: jsPDF,
  kicker: string,
  title: string,
  marginX: number = 14
): number => {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(168, 31, 43);
  doc.text(kicker.toUpperCase(), marginX, 24.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17.5);
  doc.setTextColor(19, 41, 73);
  doc.text(title, marginX, 31.8);

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.28);
  doc.line(marginX, 34.8, pageW - marginX, 34.8);
  return 39.5;
};

/**
 * Página 48 (ref): DIRECTORIO DE EMERGENCIAS en vector puro.
 */
export function renderDirectorioEmergenciasVector(
  doc: jsPDF,
  helpers: InstitutionalVectorPageHelpers,
  opts: { nombreComercial: string; direccion: string; municipio: string; estado: string }
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentW = pageW - marginX * 2;
  const pageNo = helpers.addFramedPage('SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD');

  let y = drawSectionHeader(doc, 'COMUNICACIÓN Y RESPUESTA INMEDIATA', 'Directorio de emergencias', marginX);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    'Teléfonos oficiales de atención inmediata ante emergencias médicas, incendios, fugas, contingencias climáticas y seguridad pública:',
    marginX,
    y,
    { maxWidth: contentW, lineHeightFactor: 1.3 }
  );
  y += 10;

  const rows = [
    ['EMERGENCIAS NACIONAL (24 HRS)', '911', 'Atención inmediata de ambulancias, bomberos, policía y protección civil.'],
    ['PROTECCIÓN CIVIL Y BOMBEROS SOLIDARIDAD', '(984) 877-3050\n911', 'Calle 8 Norte entre Av. 15 y 20, Col. Centro, Playa del Carmen, Q. Roo.'],
    ['H. CUERPO DE BOMBEROS', '(984) 879-3669\n911', 'Combate de incendios estructurales, fugas de gas L.P. y rescate urbano.'],
    ['CRUZ ROJA MEXICANA', '(984) 873-1233\n911', 'Av. Juárez esq. Av. 25, Col. Centro. Atención prehospitalaria y ambulancias.'],
    ['HOSPITAL GENERAL PLAYA DEL CARMEN', '(984) 803-0411', 'Av. Constituyentes esq. Arco Vial. Urgencias médicas hospitalarias.'],
    ['SEGURIDAD PÚBLICA Y TRÁNSITO', '(984) 877-3050\n911', 'Seguridad pública municipal, apoyo vial y resguardo perimetral.'],
    ['DENUNCIA ANÓNIMA', '089', 'Línea confidencial para reporte de amenazas, extorsión o incidentes.'],
    ['CFE (FALLAS ELÉCTRICAS)', '071', 'Atención las 24 horas para cables caídos, cortos circuitos y cortes de energía.'],
    ['AGUAKAN / RED HIDRÁULICA', '073\n(998) 891-4860', 'Reporte de fugas en tomas principales, hidrantes y alcantarillado.'],
    ['GUARDIA NACIONAL / COEPROC', '088\n(983) 832-2465', 'Apoyo estatal y federal en contingencias mayores y fenómenos perturbadores.'],
    ['ASESOR TÉCNICO PIPC (SEPRISA)', 'Jorge Humberto Meza Contreras', 'CENAPRED/ENAPROC-ENA-17011209 | MPDC/SPCPRyB/AUT-DT/RPS/028/2026']
  ];

  autoTable(doc, {
    startY: y,
    head: [['INSTITUCIÓN / SERVICIO', 'TELÉFONO / CONTACTO', 'COBERTURA / UBICACIÓN']],
    body: rows,
    theme: 'grid',
    margin: { left: marginX, right: marginX },
    headStyles: {
      fillColor: [19, 41, 73],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8,
      cellPadding: 2.3,
      lineColor: [203, 213, 225],
      lineWidth: 0.25
    },
    bodyStyles: {
      font: 'helvetica',
      fontSize: 7.8,
      textColor: [22, 30, 46],
      fillColor: [255, 255, 255],
      valign: 'middle',
      cellPadding: 2.5,
      lineColor: [203, 213, 225],
      lineWidth: 0.25
    },
    columnStyles: {
      0: { cellWidth: 56, fontStyle: 'bold', textColor: [19, 41, 73], fillColor: [239, 244, 248] },
      1: { cellWidth: 38, fontStyle: 'bold', textColor: [168, 31, 43], halign: 'center' },
      2: { cellWidth: contentW - 94 }
    }
  });

  const finalY = ((doc as any).lastAutoTable?.finalY || 220) + 6;
  if (finalY + 22 < 260) {
    doc.setFillColor(239, 244, 248);
    doc.rect(marginX, finalY, contentW, 20, 'F');
    doc.setFillColor(19, 41, 73);
    doc.rect(marginX, finalY, 1.5, 20, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(168, 31, 43);
    doc.text('ESTABLECIMIENTO REGISTRADO', marginX + 5, finalY + 5.8);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(19, 41, 73);
    doc.text((opts.nombreComercial || '').toUpperCase(), marginX + 5, finalY + 11.5);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(51, 65, 85);
    doc.text(
      `${(opts.direccion || '').toUpperCase()}, ${(opts.municipio || '').toUpperCase()}, ${(opts.estado || '').toUpperCase()}`,
      marginX + 5,
      finalY + 16.8,
      { maxWidth: contentW - 10 }
    );
  }

  return pageNo;
}

/**
 * Página 57 (ref): MANTENIMIENTO PREVENTIVO Y CORRECTIVO DEL INMUEBLE en vector puro.
 */
export function renderMantenimientoPreventivoVector(
  doc: jsPDF,
  helpers: InstitutionalVectorPageHelpers
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentW = pageW - marginX * 2;
  const pageNo = helpers.addFramedPage('SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS');

  let y = drawSectionHeader(
    doc,
    'CONSERVACIÓN DEL INMUEBLE',
    'Mantenimiento preventivo y correctivo del inmueble',
    marginX
  );

  doc.setFillColor(239, 244, 248);
  doc.rect(marginX, y, contentW, 13, 'F');
  doc.setFillColor(19, 41, 73);
  doc.rect(marginX, y, 1.5, 13, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(19, 41, 73);
  doc.text('CALENDARIO:', marginX + 4.5, y + 5.2);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(30, 41, 59);
  doc.text(
    'Se procederá a dar mantenimiento preventivo según el calendario; sin embargo, en caso de detectarse alguna anomalía se procederá a reparar o reemplazar de inmediato.',
    marginX + 4.5,
    y + 9.8,
    { maxWidth: contentW - 9 }
  );
  y += 17;

  const rows = [
    ['1', 'Mantenimiento a la instalación eléctrica del inmueble', 'PERMANENTE', 'PERSONAL / TÉCNICO', 'REPORTE'],
    ['2', 'Mantenimiento estructura del inmueble', 'PERMANENTE', 'RESPONSABLE', 'REPORTE'],
    ['3', 'Mantenimiento de las instalaciones sanitarias', 'PERMANENTE', 'RESPONSABLE', 'REPORTE'],
    ['4', 'Mantenimiento a Equipo de Comunicación', 'MENSUAL', 'RESPONSABLE', 'REPORTE'],
    ['5', 'Mantenimiento Red Hidrosanitaria', 'PERMANENTE', 'RESPONSABLE', 'REPORTE'],
    ['6', 'Mantenimiento Red Hidráulica Contra Incendio', 'SEMANAL', 'RESPONSABLE', 'REPORTE'],
    ['7', 'Inspección equipos Contra Incendio', 'MENSUAL', 'BRIGADA', 'REPORTE'],
    ['8', 'Mantenimiento y recarga del equipo contra incendio', 'ANUAL', 'PROVEEDOR AUTORIZADO', 'REPORTE'],
    ['9', 'Mantenimiento de extintores', 'ANUAL', 'PROVEEDOR AUTORIZADO', 'REPORTE'],
    ['10', 'Revisión y mantenimiento del botiquín', 'MENSUAL', 'BRIGADA PRIMEROS AUX.', 'REPORTE'],
    ['11', 'Mantenimiento equipos de Emergencia', 'MENSUAL', 'RESPONSABLE', 'REPORTE'],
    ['12', 'Inspección y mantenimiento de los sistemas de comunicación', 'PERMANENTE', 'RESPONSABLE', 'REPORTE'],
    ['13', 'Revisión de iluminación, incluyendo las de emergencia', 'PERMANENTE', 'RESPONSABLE', 'REPORTE'],
    ['14', 'Revisión y limpieza de azoteas, escaleras, interiores, patios', 'PERMANENTE', 'PERSONAL DE LIMPIEZA', 'REPORTE'],
    ['15', 'Revisión de sistemas de alertamiento', 'SEMANAL', 'RESPONSABLE', 'REPORTE'],
    ['16', 'Control de Plagas', 'MENSUAL', 'PROVEEDOR AUTORIZADO', 'REPORTE'],
    ['17', 'Control de Malezas', 'MENSUAL', 'RESPONSABLE', 'REPORTE'],
    ['18', 'Mantenimiento preventivo y correctivo instalaciones de gas', 'MENSUAL', 'TÉCNICO CERTIFICADO', 'REPORTE']
  ];

  autoTable(doc, {
    startY: y,
    head: [['NO.', 'PROCEDIMIENTO Y/O ACTIVIDAD', 'PERIODO', 'RESPONSABLE', 'EVIDENCIA\nDOCUMENTAL']],
    body: rows,
    theme: 'grid',
    margin: { left: marginX, right: marginX },
    headStyles: {
      fillColor: [19, 41, 73],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      valign: 'middle',
      fontSize: 7.4,
      cellPadding: 2,
      lineColor: [203, 213, 225],
      lineWidth: 0.25
    },
    bodyStyles: {
      font: 'helvetica',
      fontSize: 7.4,
      textColor: [22, 30, 46],
      fillColor: [255, 255, 255],
      valign: 'middle',
      cellPadding: 2.1,
      lineColor: [203, 213, 225],
      lineWidth: 0.25
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center', fontStyle: 'bold', fillColor: [239, 244, 248], textColor: [19, 41, 73] },
      1: { cellWidth: 82 },
      2: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
      3: { cellWidth: 42, halign: 'center' },
      4: { cellWidth: contentW - 160, halign: 'center' }
    }
  });

  return pageNo;
}

/**
 * Páginas 58 y 59 (ref): MEDIDAS Y EQUIPO DE SEGURIDAD + PARA INMUEBLES en vector puro.
 */
export function renderMedidasEquipoSeguridadVector(
  doc: jsPDF,
  helpers: InstitutionalVectorPageHelpers
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentW = pageW - marginX * 2;

  // Hoja 1 (ref P58): Medidas y equipo de seguridad (Para el personal)
  const firstPage = helpers.addFramedPage('SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS');
  let y = drawSectionHeader(doc, 'EQUIPAMIENTO DE BRIGADAS', 'Medidas y equipo de seguridad', marginX);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(19, 41, 73);
  doc.text('Para el personal:', marginX, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(
    'Se señala de manera enunciativa el equipamiento básico con el que se deberá contar para el funcionamiento y actuación de las brigadas que conforman el equipo de Protección Civil.',
    marginX,
    y,
    { maxWidth: contentW, lineHeightFactor: 1.35 }
  );
  y += 14;

  const cards = [
    {
      title: 'Primeros auxilios',
      items: ['Chaleco', 'Cachucha', 'Brazal', 'Botiquín']
    },
    {
      title: 'Prevención y combate contra incendio',
      items: [
        'Chaquetón y pantalón de bombero',
        'Casco con careta de alto impacto',
        'Guantes',
        'Botas',
        'Hacha',
        'Lámpara'
      ]
    },
    {
      title: 'Evacuación y búsqueda y rescate',
      items: ['Chaleco', 'Cachucha', 'Brazalete', 'Guantes', 'Pico y pala', 'Hacha', 'Lámpara']
    },
    {
      title: 'Equipamiento de comunicación',
      items: ['Megáfono o silbato']
    }
  ];

  cards.forEach((c) => {
    const cardH = 12 + c.items.length * 5.2;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.rect(marginX, y, contentW, cardH, 'FD');

    doc.setFillColor(239, 244, 248);
    doc.rect(marginX, y, contentW, 8.5, 'F');
    doc.setFillColor(19, 41, 73);
    doc.rect(marginX, y, 2, cardH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(19, 41, 73);
    doc.text(c.title, marginX + 5.5, y + 5.8);

    let iy = y + 13.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(30, 41, 59);
    c.items.forEach((it) => {
      doc.text(`•  ${it}`, marginX + 8, iy);
      iy += 5.2;
    });

    y += cardH + 5;
  });

  // Hoja 2 (ref P59): Para inmuebles + Tabla comparativa
  helpers.addFramedPage('SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS');
  y = drawSectionHeader(doc, 'EQUIPAMIENTO DEL ESTABLECIMIENTO', 'Para inmuebles', marginX);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(30, 41, 59);
  doc.text(
    'En equipo para combate de incendio se cuenta con extintores, detector de humo, señalizaciones, lámparas de emergencia y mobiliario. El sistema de alertamiento será mediante silbato y de viva voz.',
    marginX,
    y,
    { maxWidth: contentW, lineHeightFactor: 1.35 }
  );
  y += 13;

  doc.setFillColor(239, 244, 248);
  doc.rect(marginX, y, contentW, 18, 'F');
  doc.setFillColor(19, 41, 73);
  doc.rect(marginX, y, 1.5, 18, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(19, 41, 73);
  doc.text('1. Equipo de identificación', marginX + 5, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(30, 41, 59);
  doc.text(
    'Actualmente se cuenta con señalizaciones para los extintores, ruta de evacuación y salida de emergencia, así como un botiquín para primeros auxilios en el local.',
    marginX + 5,
    y + 11.2,
    { maxWidth: contentW - 9, lineHeightFactor: 1.3 }
  );
  y += 23;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(19, 41, 73);
  doc.text('Tabla comparativa de riesgo vs. equipo o equipamiento', marginX, y);
  y += 4;

  const compRows = [
    [
      'Explosión',
      'Botiquín, casco, botas, hacha, lámpara, pico, pala, etc.',
      'Sistema de sonido interno, megáfono o silbato.'
    ],
    [
      'Primeros Auxilios',
      'Botiquín, chaleco, camilla.',
      'Sistema de comunicación para llamar ambulancia.'
    ],
    [
      'Incendio no controlable',
      'Chaquetón y pantalón de bombero, casco con careta de alto impacto, guantes, botas, hacha y lámpara.',
      'Silbato, megáfono, sistema de comunicación y de alertamiento.'
    ],
    [
      'Amenaza confirmada de bomba',
      'Chaleco, cachucha, brazal, guantes, pico y pala, hacha y lámpara.',
      'Rutas de evacuación señaladas.'
    ],
    [
      'Antes de un huracán',
      'Cintas para ventanas de vidrio, bolsas de plástico para asegurar documentos y papeles de importancia, revisión de lámparas de emergencia.',
      'Sistema de protección a ventanas, cortinas anticiclónicas, sistema alterno de energía eléctrica, sistema de vigilancia y monitoreo.'
    ],
    [
      'Simulacros programados',
      'Silbato, megáfono, brazal, chaleco.',
      'Señalética de rutas de evacuación, sistema de alertamiento y de comunicación.'
    ]
  ];

  autoTable(doc, {
    startY: y,
    head: [['TIPO DE RIESGO', 'PARA PERSONAL', 'PARA EL INMUEBLE']],
    body: compRows,
    theme: 'grid',
    margin: { left: marginX, right: marginX },
    headStyles: {
      fillColor: [19, 41, 73],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      halign: 'center',
      fontSize: 8,
      cellPadding: 2.5,
      lineColor: [203, 213, 225],
      lineWidth: 0.25
    },
    bodyStyles: {
      font: 'helvetica',
      fontSize: 8,
      textColor: [22, 30, 46],
      fillColor: [255, 255, 255],
      valign: 'middle',
      cellPadding: 3,
      lineColor: [203, 213, 225],
      lineWidth: 0.25
    },
    columnStyles: {
      0: { cellWidth: 42, fontStyle: 'bold', textColor: [19, 41, 73], fillColor: [239, 244, 248] },
      1: { cellWidth: (contentW - 42) / 2 },
      2: { cellWidth: (contentW - 42) / 2 }
    }
  });

  return firstPage;
}

/**
 * Páginas 60, 61 y 62 (ref): CAPACITACIÓN Y GUÍA DE SIMULACRO en vector puro.
 */
export function renderCapacitacionYGuiaSimulacroVector(
  doc: jsPDF,
  helpers: InstitutionalVectorPageHelpers
): number {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageW - marginX * 2;
  const maxContentY = pageH - 20;

  const firstPage = helpers.addFramedPage('SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS');
  let y = drawSectionHeader(doc, 'FORMACIÓN Y DIFUSIÓN', 'Capacitación y guía de simulacro', marginX);

  const ensureSpace = (needed: number) => {
    if (y + needed > maxContentY) {
      helpers.addFramedPage('SUBPROGRAMA DE PREVENCIÓN / CAPACITACIÓN Y SIMULACROS');
      y = drawSectionHeader(doc, 'EJECUCIÓN Y EVALUACIÓN', 'Guía de simulacro (continuación)', marginX);
    }
  };

  const writeSectionBlock = (heading: string, body: string) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.7);
    const lines = doc.splitTextToSize(body, contentW - 8);
    const blockH = 9 + lines.length * 4.1;
    ensureSpace(blockH + 4);

    doc.setFillColor(239, 244, 248);
    doc.rect(marginX, y, contentW, blockH, 'F');
    doc.setFillColor(19, 41, 73);
    doc.rect(marginX, y, 1.5, blockH, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(19, 41, 73);
    doc.text(heading, marginX + 4.5, y + 5.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(30, 41, 59);
    doc.text(lines, marginX + 4.5, y + 10.5, { lineHeightFactor: 1.28 });
    y += blockH + 4.5;
  };

  writeSectionBlock(
    'CALENDARIO DE CAPACITACIONES',
    'Aunque el personal que trabaja en el establecimiento está debidamente preparado para responder ante cualquier tipo de emergencia de una manera correcta, ordenada y efectiva, se realizarán actividades de capacitación para actualizarlos y mantenerlos con un enfoque cultural de prevención de riesgos y protección civil.'
  );

  writeSectionBlock(
    'DIFUSIÓN Y CONCIENTIZACIÓN',
    'Se realizará mediante la publicación en la pizarra informativa del local con la colocación de folletos y carteles con la información relativa a protección civil, sistemas de alarmas, época de huracanes, simulacros programados y qué hacer en los no programados. Asimismo se involucrará al personal de la empresa, así como a la población flotante en los simulacros y se les dará amplia explicación y el respectivo agradecimiento.'
  );

  writeSectionBlock(
    'GUÍA DE SIMULACRO',
    'El responsable del Programa Interno de Protección Civil deberá convocar de manera ordinaria a los empleados o trabajadores, con la finalidad de programar, coordinar (fecha, hora, hipótesis, escenario, desarrollo, reportes) y realizar un simulacro del local (del personal) previo a la fecha del simulacro efectivo. El tiempo máximo de evacuación no deberá ser mayor a tres minutos. La hipótesis deberá ser de emergencia en la que necesariamente se requiera evacuar totalmente el inmueble; por ejemplo, durante un incendio se debe realizar un ejercicio de repliegue hacia las zonas de seguridad para posteriormente evacuar el inmueble y revisar estructura e instalaciones. Los simulacros pueden ser con o sin aviso previo, debiendo simular situaciones generadas por los diferentes fenómenos destructivos en los que los daños pueden ser parciales o totales, materiales o humanos.'
  );

  const writePhaseTitle = (label: string) => {
    ensureSpace(12);
    doc.setFillColor(19, 41, 73);
    doc.rect(marginX, y, contentW, 6.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(255, 255, 255);
    doc.text(label, marginX + 4, y + 4.7);
    y += 10.5;
  };

  const writeBulletItem = (title: string, text: string) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    const fullText = title ? `${title} ${text}` : text;
    const lines = doc.splitTextToSize(fullText, contentW - 4);
    ensureSpace(lines.length * 4.2 + 4);
    doc.setFontSize(8.4);
    if (title) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(19, 41, 73);
      doc.text(title, marginX + 2, y);
      const tW = doc.getTextWidth(title + ' ');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.4);
      doc.setTextColor(30, 41, 59);
      const firstRem = doc.splitTextToSize(text, contentW - 4 - tW);
      if (firstRem.length > 0 && contentW - 4 - tW > 35) {
        doc.text(firstRem[0], marginX + 2 + tW, y);
        const rest = firstRem.slice(1).join(' ');
        if (rest) {
          const restLines = doc.splitTextToSize(rest, contentW - 4);
          doc.text(restLines, marginX + 2, y + 4.1, { lineHeightFactor: 1.25 });
          y += (restLines.length + 1) * 4.1 + 1.5;
          return;
        }
        y += 5.6;
        return;
      }
      y += 4.2;
      const bodyLines = doc.splitTextToSize(text, contentW - 6);
      doc.text(bodyLines, marginX + 4, y, { lineHeightFactor: 1.25 });
      y += bodyLines.length * 4.1 + 1.8;
    } else {
      doc.setTextColor(30, 41, 59);
      doc.text(lines, marginX + 2, y, { lineHeightFactor: 1.25 });
      y += lines.length * 4.1 + 1.8;
    }
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(168, 31, 43);
  doc.text('DESARROLLO DE LA EVACUACIÓN', marginX, y);
  y += 4.5;

  writePhaseTitle('ANTES DE LA EVACUACIÓN');
  writeBulletItem(
    '1.- Detección del peligro:',
    'Reconocimiento y aviso del peligro al responsable del Programa Interno de Protección Civil (el tiempo en el que se origina y se detecta es determinante para las acciones subsecuentes).'
  );
  writeBulletItem(
    '2.- Evaluación:',
    'El responsable deberá evaluar rápidamente la emergencia, tomando en cuenta el tipo, magnitud, áreas de afectación probables y recursos disponibles, y determinará si se requiere evacuar total o parcialmente el inmueble.'
  );
  writeBulletItem(
    '3.- Alarma:',
    'Al tomar la decisión de evacuar el inmueble, el responsable dará aviso inmediato a los trabajadores de abandonar por medio de silbato, viva voz o megáfono.'
  );

  writeSectionBlock(
    'MENSAJE OFICIAL DE AVISO EN SIMULACRO',
    'Atención estimados compañeros: “En cumplimiento al Programa de Protección Civil, en estos momentos realizaremos un simulacro de evacuación, por lo que les suplicamos abandonen las instalaciones junto con los brigadistas, los cuales están preparados para hacerlo con orden y seguridad. Les rogamos sigan las instrucciones”.'
  );

  writeBulletItem(
    '4.- Preparación de la salida:',
    'Es responsabilidad de los ocupantes de un inmueble el conocimiento previo de: localización de las rutas de evacuación, localización de las salidas de emergencia más cercanas y localización del punto de reunión (fuera del inmueble).'
  );

  writePhaseTitle('DURANTE LA EVACUACIÓN');
  writeBulletItem(
    'El responsable:',
    'Deberá ubicarse en un punto clave donde pueda mantener comunicación con sus colaboradores y control de las rutas de evacuación del inmueble; recogerá las llaves de los accesos y es la única persona que puede autorizar el regreso a las instalaciones.'
  );
  writeBulletItem(
    '1.- Guía y desalojo:',
    'Guiar a las personas por la ruta de evacuación hasta el punto de reunión, apertura de puertas en caso de estar cerradas, no permitir el reingreso de las personas y revisar que no quede nadie en áreas críticas como cocina, comedor, bodega, almacén, baños, etc.'
  );
  writeBulletItem(
    '2.- Auxilio a personas atrapadas:',
    'Actuar en coordinación para auxiliar a personas atrapadas dentro del inmueble, transportándolas hasta el punto de reunión y apoyando en las labores de restablecimiento.'
  );
  writeBulletItem(
    '3.- Actividades de comunicación:',
    'Estar alerta para realizar las llamadas necesarias, concentrar la mayor información generada por la emergencia y solo proporcionarla con autorización del responsable.'
  );
  writeBulletItem(
    '4.- Aspectos importantes durante la evacuación:',
    'Conservar la calma, no correr, no empujar, no regresar por ningún motivo al lugar del siniestro, en caso de humo desplazarse agachado, revisar rutas de evacuación, cerrar puertas al salir (en caso de incendio), ayudar a personas con discapacidad y proporcionar nombre al llegar al punto de reunión.'
  );
  writeBulletItem(
    '5.- Enseres menores:',
    'Al escuchar el mensaje de evacuación, todas las áreas deberán suspender toda clase de ruidos (estéreos, televisores, etc.), excepto alarmas y sonido local.'
  );
  writeBulletItem(
    '6.- Mantenimiento:',
    'Cerrar la llave principal de la tubería de gas y bajar el interruptor principal de energía eléctrica.'
  );
  writeBulletItem(
    '7.- Protección:',
    'El responsable estará a cargo de que no se sustraigan cosas de valor de la propiedad y vigilar que nadie permanezca dentro ni regrese hasta que sea seguro su ingreso.'
  );

  writePhaseTitle('DESPUÉS DE LA EVACUACIÓN');
  writeBulletItem(
    '1.- El brigadista de emergencia:',
    'Verificará que todas las personas lograron salir; en caso contrario notificará al grupo de rescate o bomberos (no trate de hacerlo usted mismo). Realizará una evaluación rápida de la situación, elaborará inventario de daños si los hubiera y coordinará el restablecimiento y regreso al trabajo normal.'
  );
  writeBulletItem(
    '2.- Aspectos importantes después de la salida:',
    'Notificar las situaciones anormales observadas durante la evacuación, colaborar con las brigadas de emergencia e inspeccionar detalladamente su área de responsabilidad antes de reanudar operaciones (instalaciones y equipo).'
  );
  writeBulletItem(
    '3.- Mensaje de agradecimiento:',
    'Emitir el mensaje de cierre y agradecimiento al concluir satisfactoriamente el simulacro de evacuación.'
  );

  return firstPage;
}
