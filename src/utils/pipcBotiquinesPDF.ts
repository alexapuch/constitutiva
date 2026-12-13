import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  BOTIQUIN_STATUS_LABELS,
  BotiquinCategory,
  BotiquinMaterialItem,
  BotiquinRecord,
  BotiquinesSectionData
} from './pipcBotiquines';
import { InstitutionalVectorPageHelpers } from './pipcInstitutionalVectorPages';

function buildMaterialsSignature(materials: BotiquinMaterialItem[]): string {
  return materials
    .map(
      (m) =>
        `${m.name.trim()}|${m.quantity.trim()}|${m.unit.trim()}|${m.status}|${m.observations.trim()}`
    )
    .join(';;');
}

function getEffectiveBotiquinPhoto(rec: BotiquinRecord): {
  dataUrl: string | null;
  isReferenceSign: boolean;
} {
  if (rec.photoDataUrl) return { dataUrl: rec.photoDataUrl, isReferenceSign: false };
  if (rec.recoveredPhotoDataUrl) return { dataUrl: rec.recoveredPhotoDataUrl, isReferenceSign: false };
  return { dataUrl: null, isReferenceSign: true };
}

async function getImgDims(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth || 400, height: img.naturalHeight || 300 });
    img.onerror = () => resolve({ width: 400, height: 300 });
    img.src = dataUrl;
  });
}

async function renderCategoryBlock(
  doc: jsPDF,
  helpers: InstitutionalVectorPageHelpers,
  category: BotiquinCategory,
  records: BotiquinRecord[],
  defaultSignDataUrl: string | null,
  kickerSection: string
): Promise<number> {
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentW = pageW - marginX * 2;
  const isFijo = category === 'fijo';

  const firstPageNo = helpers.addFramedPage(kickerSection);

  // Encabezado institucional siguiendo PIPC_SEPRISA_INVENTARIO_BOTIQUINES_V2.pdf
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.setTextColor(168, 31, 43);
  doc.text('EQUIPAMIENTO DE EMERGENCIA', marginX, 22.5);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(19, 41, 73);
  doc.text(
    isFijo ? 'Botiquín fijo de primeros auxilios' : 'Botiquín portátil de primeros auxilios',
    marginX,
    29
  );

  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.28);
  doc.line(marginX, 31.8, pageW - marginX, 31.8);

  let y = 35.5;
  const descText = isFijo
    ? 'El botiquín fijo es un recurso de primeros auxilios instalado en un punto determinado del inmueble. Debe permanecer identificado, accesible y protegido del calor, la humedad y la contaminación. Su contenido se determina conforme a los riesgos del establecimiento y se verifica mediante inspecciones periódicas. El personal brigadista debe conocer su ubicación y disponer de los insumos durante la jornada.'
    : 'El botiquín portátil es un recurso transportable para la atención inicial de lesiones y enfermedades súbitas. Debe mantenerse identificado, accesible, limpio, protegido del calor y la humedad, y disponible para la brigada durante la jornada. Su contenido se ajusta a los riesgos del inmueble, población y capacitación.';

  // Bloque superior: descripción justificada a la izquierda + señal/foto a la derecha
  const photoBoxW = 38;
  const textColW = contentW - photoBoxW - 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.0);
  doc.setTextColor(30, 41, 59);
  const descLines = doc.splitTextToSize(descText, textColW);
  doc.text(descText, marginX, y, { align: 'justify', maxWidth: textColW, lineHeightFactor: 1.22 });

  // Imagen de referencia o primera foto disponible en la ficha superior
  const firstReal = records.find((r) => r.photoDataUrl || r.recoveredPhotoDataUrl);
  const heroPhoto = firstReal
    ? getEffectiveBotiquinPhoto(firstReal)
    : { dataUrl: defaultSignDataUrl, isReferenceSign: true };

  const photoX = pageW - marginX - photoBoxW;
  doc.setFillColor(239, 244, 248);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.rect(photoX, y - 1.5, photoBoxW, 28, 'FD');

  if (heroPhoto.dataUrl) {
    try {
      const dims = await getImgDims(heroPhoto.dataUrl);
      const maxW = photoBoxW - 6;
      const maxH = 19;
      let dw = maxW;
      let dh = (dims.height / dims.width) * dw;
      if (dh > maxH) {
        dh = maxH;
        dw = (dims.width / dims.height) * dh;
      }
      const px = photoX + (photoBoxW - dw) / 2;
      const py = y + (19 - dh) / 2;
      const fmt = heroPhoto.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
      doc.addImage(heroPhoto.dataUrl, fmt, px, py, dw, dh, undefined, 'FAST');
    } catch {
      // ignore image error
    }
  }
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.0);
  doc.setTextColor(71, 85, 105);
  doc.text(
    heroPhoto.isReferenceSign
      ? 'Señal de botiquín (referencia gráfica).'
      : 'Fotografía real del botiquín físico.',
    photoX + photoBoxW / 2,
    y + 22.8,
    { align: 'center', maxWidth: photoBoxW - 3 }
  );

  y = Math.max(y + descLines.length * 3.5 + 2.5, y + 29);

  // Tabla 1: Registro de ubicaciones (2 columnas: No. de botiquín | Ubicación)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(19, 41, 73);
  doc.text(
    isFijo ? 'Registro de botiquines fijos' : 'Registro de botiquines portátiles',
    marginX,
    y
  );
  y += 2.5;

  const regRows = records.map((rec, idx) => [
    String(idx + 1).padStart(2, '0'),
    (rec.ubicacion || 'Ubicación pendiente de especificar').toUpperCase()
  ]);

  autoTable(doc, {
    startY: y,
    head: [['No. de botiquín', 'Ubicación']],
    body: regRows,
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
    margin: { left: marginX, right: marginX, top: 24, bottom: 20 },
    willDrawPage: (data) => {
      if (data.pageNumber > 1) {
        helpers.syncCurrentPageNum(doc.getNumberOfPages());
        helpers.applyBlankFrameToCurrentPage(kickerSection);
      }
    },
    headStyles: {
      fillColor: [19, 41, 73],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.5,
      cellPadding: 1.6,
      lineColor: [203, 213, 225],
      lineWidth: 0.25
    },
    bodyStyles: {
      font: 'helvetica',
      fontSize: 7.5,
      textColor: [22, 30, 46],
      fillColor: [255, 255, 255],
      cellPadding: 1.5,
      lineColor: [203, 213, 225],
      lineWidth: 0.25
    },
    columnStyles: {
      0: { cellWidth: 32, halign: 'center', fontStyle: 'bold', fillColor: [239, 244, 248], textColor: [19, 41, 73] },
      1: { cellWidth: contentW - 32 }
    }
  });

  y = ((doc as any).lastAutoTable?.finalY || y + 16) + 3.2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.8);
  doc.setTextColor(19, 41, 73);
  doc.text(
    `Cantidad total: ${records.length} | Unidades físicas verificadas.`,
    marginX,
    y
  );
  y += 4.5;

  // Agrupar botiquines idénticos (solo si tienen exactamente mismo contenido, cantidades, estados y observaciones)
  const numbered = records.map((rec, idx) => ({
    numStr: String(idx + 1).padStart(2, '0'),
    rec
  }));

  const groups: {
    nums: string[];
    ubicaciones: string[];
    reviewDates: string[];
    materials: BotiquinMaterialItem[];
    photos: { numStr: string; dataUrl: string }[];
  }[] = [];

  for (const entry of numbered) {
    const sig = buildMaterialsSignature(entry.rec.materials);
    const hasCustomDiff = entry.rec.materials.some((m) => m.status !== 'pendiente' || m.quantity.trim() !== '');
    const existingGroup = hasCustomDiff
      ? groups.find((g) => buildMaterialsSignature(g.materials) === sig)
      : undefined;

    const effPhoto = getEffectiveBotiquinPhoto(entry.rec);
    if (existingGroup) {
      existingGroup.nums.push(entry.numStr);
      existingGroup.ubicaciones.push(entry.rec.ubicacion || 'Sin especificar');
      if (entry.rec.reviewDate) existingGroup.reviewDates.push(entry.rec.reviewDate);
      if (!effPhoto.isReferenceSign && effPhoto.dataUrl) {
        existingGroup.photos.push({ numStr: entry.numStr, dataUrl: effPhoto.dataUrl });
      }
    } else {
      groups.push({
        nums: [entry.numStr],
        ubicaciones: [entry.rec.ubicacion || 'Sin especificar'],
        reviewDates: entry.rec.reviewDate ? [entry.rec.reviewDate] : [],
        materials: entry.rec.materials,
        photos:
          !effPhoto.isReferenceSign && effPhoto.dataUrl
            ? [{ numStr: entry.numStr, dataUrl: effPhoto.dataUrl }]
            : []
      });
    }
  }

  for (let gIdx = 0; gIdx < groups.length; gIdx++) {
    const grp = groups[gIdx];
    if (y + 34 > pageH - 22) {
      helpers.addFramedPage(kickerSection);
      y = 24;
    }

    // Título oficial requerido
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(19, 41, 73);
    doc.text(isFijo ? 'CONTENIDO DEL BOTIQUÍN FIJO' : 'CONTENIDO DEL BOTIQUÍN PORTÁTIL', marginX, y);
    y += 3;

    const uniqueDates = Array.from(new Set(grp.reviewDates)).filter(Boolean);
    const revStr = uniqueDates.length > 0 ? uniqueDates.join(', ') : 'Pendiente de registro';
    const metaText = `Botiquín(es) No.: ${grp.nums.join(', ')}  |  Ubicación: ${grp.ubicaciones.join(' / ')}  |  Fecha de revisión: ${revStr}`;

    doc.setFillColor(239, 244, 248);
    const metaLines = doc.splitTextToSize(metaText, contentW - 8);
    const metaH = 3.2 + metaLines.length * 3.5;
    doc.rect(marginX, y, contentW, metaH, 'F');
    doc.setFillColor(168, 31, 43);
    doc.rect(marginX, y, 1.5, metaH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.3);
    doc.setTextColor(19, 41, 73);
    doc.text(metaLines, marginX + 4, y + 4.0);
    y += metaH + 2;

    const matRows = grp.materials.map((m) => {
      const qtyUnit =
        m.quantity.trim() !== '' ? `${m.quantity.trim()} ${m.unit}`.trim() : `— (${m.unit})`;
      const statusLabel = BOTIQUIN_STATUS_LABELS[m.status] || 'No aplica';
      const usoConObs = m.observations.trim()
        ? `${m.mainUse}\nObs.: ${m.observations.trim()}`
        : m.mainUse;
      return [m.name, qtyUnit, statusLabel, usoConObs];
    });

    autoTable(doc, {
      startY: y,
      head: [['Material o insumo', 'Cantidad existente y unidad', 'Estado', 'Uso principal']],
      body: matRows,
      theme: 'grid',
      showHead: 'everyPage',
      rowPageBreak: 'avoid',
      margin: { left: marginX, right: marginX, top: 24, bottom: 18 },
      willDrawPage: (data) => {
        if (data.pageNumber > 1) {
          helpers.syncCurrentPageNum(doc.getNumberOfPages());
          helpers.applyBlankFrameToCurrentPage(kickerSection);
        }
      },
      headStyles: {
        fillColor: [19, 41, 73],
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'center',
        valign: 'middle',
        fontSize: 7.2,
        cellPadding: 1.4,
        lineColor: [203, 213, 225],
        lineWidth: 0.25
      },
      bodyStyles: {
        font: 'helvetica',
        fontSize: 7.0,
        textColor: [22, 30, 46],
        fillColor: [255, 255, 255],
        valign: 'middle',
        cellPadding: 1.2,
        lineColor: [203, 213, 225],
        lineWidth: 0.25
      },
      columnStyles: {
        0: { cellWidth: 50, fontStyle: 'bold', textColor: [19, 41, 73] },
        1: { cellWidth: 34, halign: 'center' },
        2: { cellWidth: 32, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: contentW - 116 }
      }
    });

    y = ((doc as any).lastAutoTable?.finalY || y + 30) + 3;

    // Si este grupo tiene fotografías reales distintas, mostrarlas vinculadas a su No. de botiquín
    if (grp.photos.length > 0 && !(gIdx === 0 && grp.photos.length === 1 && firstReal?.id === records[0]?.id)) {
      if (y + 42 > pageH - 22) {
        helpers.addFramedPage(kickerSection);
        y = 24;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(19, 41, 73);
      doc.text('Evidencia fotográfica del equipo:', marginX, y);
      y += 3;

      let px = marginX;
      for (const ph of grp.photos) {
        if (px + 44 > pageW - marginX) {
          px = marginX;
          y += 38;
          if (y + 36 > pageH - 22) {
            helpers.addFramedPage(kickerSection);
            y = 24;
          }
        }
        try {
          const dims = await getImgDims(ph.dataUrl);
          const boxW = 42;
          const boxH = 30;
          let dw = boxW - 4;
          let dh = (dims.height / dims.width) * dw;
          if (dh > boxH - 4) {
            dh = boxH - 4;
            dw = (dims.width / dims.height) * dh;
          }
          doc.setFillColor(239, 244, 248);
          doc.rect(px, y, boxW, boxH + 5, 'F');
          const fmt = ph.dataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
          doc.addImage(ph.dataUrl, fmt, px + (boxW - dw) / 2, y + (boxH - dh) / 2, dw, dh, undefined, 'FAST');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(6.8);
          doc.setTextColor(19, 41, 73);
          doc.text(`Botiquín ${ph.numStr}`, px + boxW / 2, y + boxH + 3.2, { align: 'center' });
        } catch {
          // ignore
        }
        px += 46;
      }
      y += 38;
    }
  }

  // Nota técnica normativa al pie del bloque
  if (y + 14 > pageH - 16) {
    helpers.addFramedPage(kickerSection);
    y = 24;
  }
  doc.setFillColor(239, 244, 248);
  doc.rect(marginX, y, contentW, 13.5, 'F');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(51, 65, 85);
  doc.text(
    'Registrar únicamente los materiales y cantidades comprobados durante la inspección. Identificar faltantes, insuficiencias, caducidades y deterioro; distinguirlos de los insumos pendientes de verificar. La UIPC deberá revisar la integridad y vigencia de los insumos, y gestionar su reposición después de cada uso.',
    marginX + 3.5,
    y + 4.2,
    { maxWidth: contentW - 7, lineHeightFactor: 1.2 }
  );

  return firstPageNo;
}

/**
 * Renderiza el apartado completo de INVENTARIO Y CONTENIDO DE BOTIQUINES DE PRIMEROS AUXILIOS
 * dentro del Subprograma de Prevención / Recursos y Seguridad.
 */
export async function renderBotiquinesSectionVector(
  doc: jsPDF,
  helpers: InstitutionalVectorPageHelpers,
  data: BotiquinesSectionData | undefined,
  defaultSignDataUrl: string | null
): Promise<number | undefined> {
  const kickerSection = 'SUBPROGRAMA DE PREVENCIÓN / RECURSOS Y SEGURIDAD';
  const items = data?.items || [];
  const confirmedFijos = items.filter((b) => b.category === 'fijo' && b.confirmed);
  const confirmedPortatiles = items.filter((b) => b.category === 'portatil' && b.confirmed);
  const unconfirmedCount = items.filter((b) => !b.confirmed).length;

  let firstSectionPage: number | undefined;

  if (confirmedFijos.length > 0) {
    firstSectionPage = await renderCategoryBlock(
      doc,
      helpers,
      'fijo',
      confirmedFijos,
      defaultSignDataUrl,
      kickerSection
    );
  }

  if (confirmedPortatiles.length > 0) {
    const pPortatil = await renderCategoryBlock(
      doc,
      helpers,
      'portatil',
      confirmedPortatiles,
      defaultSignDataUrl,
      kickerSection
    );
    if (!firstSectionPage) firstSectionPage = pPortatil;
  }

  // Generación condicional si no hay unidades confirmadas
  if (!firstSectionPage) {
    if (data?.noBotiquinesConfirmed || unconfirmedCount > 0 || !data) {
      firstSectionPage = helpers.addFramedPage(kickerSection);
      const pageW = doc.internal.pageSize.getWidth();
      const marginX = 14;
      const contentW = pageW - marginX * 2;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(168, 31, 43);
      doc.text('EQUIPAMIENTO DE EMERGENCIA', marginX, 24.5);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(17);
      doc.setTextColor(19, 41, 73);
      doc.text('Inventario y contenido de botiquines', marginX, 31.8);
      doc.setDrawColor(203, 213, 225);
      doc.line(marginX, 34.8, pageW - marginX, 34.8);

      doc.setFillColor(239, 244, 248);
      doc.rect(marginX, 42, contentW, 34, 'F');
      doc.setFillColor(168, 31, 43);
      doc.rect(marginX, 42, 2, 34, 'F');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(168, 31, 43);
      const warnTitle = data?.noBotiquinesConfirmed
        ? 'ADVERTENCIA DE REVISIÓN: SIN BOTIQUINES FÍSICOS CONFIRMADOS'
        : 'PENDIENTE DE VERIFICACIÓN FÍSICA DE BOTIQUINES';
      doc.text(warnTitle, marginX + 6, 51);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(30, 41, 59);
      const warnBody = data?.noBotiquinesConfirmed
        ? 'Se registró la ausencia de botiquines físicos confirmados en el establecimiento durante la captura del programa. Se recomienda a la Unidad Interna de Protección Civil dotar al inmueble con al menos un botiquín de primeros auxilios equipado y realizar la inspección correspondiente antes de declarar cumplimiento.'
        : `Existen ${unconfirmedCount > 0 ? `${unconfirmedCount} registro(s) de señalización o equipo pendientes de confirmación física` : 'registros de botiquines pendientes de verificación física'}. No se declara inexistencia ni cumplimiento hasta concluir la inspección en sitio.`;
      doc.text(warnBody, marginX + 6, 58, { maxWidth: contentW - 12, lineHeightFactor: 1.35 });
    }
  }

  return firstSectionPage;
}
