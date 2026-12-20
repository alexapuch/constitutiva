import { PDFDocument, PDFPage, rgb } from 'pdf-lib';
import { BankFonts, cleanPdfText } from './bankPdfPrimitives';

const CREAM_BG = rgb(0.996, 0.949, 0.78); // #FEF2C7
const ALERT_BG = rgb(0.988, 0.878, 0.608); // #FCE09B
const NAVY = rgb(0.043, 0.235, 0.365); // #0B3C5D
const RED = rgb(0.72, 0.11, 0.11); // #B81C1C
const DARK = rgb(0.11, 0.14, 0.18);
const LINE_COL = rgb(0.18, 0.29, 0.38);

function drawCheckItem(page: PDFPage, fonts: BankFonts, label: string, x: number, y: number, size = 9) {
  page.drawRectangle({
    x,
    y: y - 1,
    width: 8.5,
    height: 8.5,
    color: rgb(1, 1, 1),
    borderColor: NAVY,
    borderWidth: 0.75
  });
  page.drawText(cleanPdfText(label), {
    x: x + 13,
    y,
    size,
    font: fonts.regular,
    color: DARK
  });
}

function drawNavyBar(page: PDFPage, fonts: BankFonts, text: string, x: number, y: number, w: number, h = 19) {
  page.drawRectangle({ x, y: y - h, width: w, height: h, color: NAVY });
  page.drawText(cleanPdfText(text), {
    x: x + 8,
    y: y - h + 6,
    size: 8.8,
    font: fonts.bold,
    color: rgb(1, 1, 1)
  });
  return y - h;
}

function drawLabeledLine(
  page: PDFPage,
  fonts: BankFonts,
  label: string,
  x: number,
  y: number,
  endX: number,
  prefill?: string
) {
  page.drawText(cleanPdfText(label), {
    x,
    y,
    size: 9.2,
    font: fonts.bold,
    color: DARK
  });
  const lw = fonts.bold.widthOfTextAtSize(cleanPdfText(label), 9.2);
  const lx = x + lw + 6;
  page.drawLine({ start: { x: lx, y: y - 2 }, end: { x: endX, y: y - 2 }, thickness: 0.75, color: LINE_COL });
  if (prefill) {
    page.drawText(cleanPdfText(prefill).slice(0, 42), {
      x: lx + 3,
      y: y + 0.5,
      size: 8.5,
      font: fonts.regular,
      color: NAVY
    });
  }
}

/**
 * Genera las 2 páginas completas (fondo amarillo crema, sin pie de página para poder arrancarlas y colocarlas bajo el teléfono)
 * correspondientes al protocolo de Amenaza de Bomba por Teléfono (anverso y reverso).
 */
export function renderBombThreatCardPages(
  outDoc: PDFDocument,
  fonts: BankFonts,
  sucursalClean: string,
  sirhClean: string
): PDFPage[] {
  // ───────────────────────── PÁGINA 1: ANVERSO ─────────────────────────
  const p1 = outDoc.addPage([612, 792]);
  p1.drawRectangle({ x: 0, y: 0, width: 612, height: 792, color: CREAM_BG });

  const mx = 36;
  const cw = 612 - mx * 2; // 540
  let y = 744;

  p1.drawText('Amenaza de bomba por teléfono', {
    x: mx,
    y,
    size: 24,
    font: fonts.bold,
    color: NAVY
  });
  y -= 18;
  p1.drawText('COLOQUE ESTA TARJETA BAJO SU TELÉFONO', {
    x: mx,
    y,
    size: 9.2,
    font: fonts.bold,
    color: NAVY
  });
  y -= 16;

  // Recuadro de alerta superior
  const alertH = 74;
  p1.drawRectangle({ x: mx, y: y - alertH, width: cw, height: alertH, color: ALERT_BG });
  p1.drawRectangle({ x: mx, y: y - alertH, width: 6, height: alertH, color: RED });
  p1.drawText('Mantenga la calma. Retenga la llamada y no cuelgue.', {
    x: mx + 16,
    y: y - 20,
    size: 12,
    font: fonts.bold,
    color: RED
  });
  const aLines = [
    'Si es posible, haga una señal a un compañero para que llame al 911 desde otra línea',
    'y avise a seguridad de la sucursal. Si está solo, llame al 911 en cuanto pueda hacerlo',
    'de forma segura. No espere a completar el reporte.'
  ];
  aLines.forEach((ln, idx) => {
    p1.drawText(ln, {
      x: mx + 16,
      y: y - 37 - idx * 14,
      size: 9.5,
      font: fonts.regular,
      color: DARK
    });
  });
  y -= alertH + 24;

  // Datos de la sucursal y de la llamada
  drawLabeledLine(p1, fonts, 'Sucursal', mx, y, 420, sucursalClean);
  drawLabeledLine(p1, fonts, 'SIRH', 436, y, mx + cw, sirhClean);
  y -= 28;
  drawLabeledLine(p1, fonts, 'Fecha', mx, y, 198);
  drawLabeledLine(p1, fonts, 'Inicio', 212, y, 326);
  drawLabeledLine(p1, fonts, 'Fin', 340, y, 444);
  drawLabeledLine(p1, fonts, 'Duración', 458, y, mx + cw);
  y -= 28;
  drawLabeledLine(p1, fonts, 'Núm. entrante', mx, y, 250);
  drawLabeledLine(p1, fonts, 'Teléfono receptor', 266, y, 470);
  drawLabeledLine(p1, fonts, 'Ext.', 484, y, mx + cw);
  y -= 28;

  // Palabras exactas de la amenaza
  y = drawNavyBar(p1, fonts, 'ANOTE LAS PALABRAS EXACTAS DE LA AMENAZA', mx, y, cw);
  for (let i = 0; i < 5; i++) {
    y -= 26;
    p1.drawLine({ start: { x: mx, y }, end: { x: mx + cw, y }, thickness: 0.75, color: LINE_COL });
  }
  y -= 28;

  // 8 preguntas
  y = drawNavyBar(p1, fonts, 'PROLONGUE LA CONVERSACIÓN HACIENDO LAS SIGUIENTES PREGUNTAS', mx, y, cw);
  y -= 24;
  const questions = [
    '1.  ¿Dónde está la bomba?',
    '2.  ¿A qué hora va a explotar?',
    '3.  ¿Cómo es? ¿Qué aspecto tiene?',
    '4.  ¿Qué clase de bomba es?',
    '5.  ¿Qué hará que explote?',
    '6.  ¿Usted colocó la bomba?',
    '7.  ¿Por qué puso la bomba?',
    '8.  ¿Cómo se llama usted?'
  ];
  for (const q of questions) {
    p1.drawText(q, { x: mx + 4, y, size: 10, font: fonts.bold, color: DARK });
    p1.drawLine({ start: { x: mx + 206, y: y - 2 }, end: { x: mx + cw, y: y - 2 }, thickness: 0.75, color: LINE_COL });
    y -= 27;
  }

  y -= 10;
  p1.drawLine({ start: { x: mx, y }, end: { x: mx + cw, y }, thickness: 2.2, color: RED });
  y -= 18;
  p1.drawText('AVISO INTERNO INMEDIATO', {
    x: mx,
    y,
    size: 9.8,
    font: fonts.bold,
    color: RED
  });
  y -= 16;
  const footerNotes = [
    'Avise inmediatamente a su superior jerárquico y al jefe de piso de la Brigada Interna de',
    'Protección Civil. El jefe de piso informará a su vez al coordinador del inmueble que corresponda.',
    'Siga el protocolo de emergencia de la sucursal. Registre los avisos al reverso.'
  ];
  footerNotes.forEach((ln) => {
    p1.drawText(ln, { x: mx, y, size: 9.3, font: fonts.regular, color: DARK });
    y -= 14;
  });

  // ───────────────────────── PÁGINA 2: REVERSO ─────────────────────────
  const p2 = outDoc.addPage([612, 792]);
  p2.drawRectangle({ x: 0, y: 0, width: 612, height: 792, color: CREAM_BG });

  let y2 = 746;
  p2.drawText('Reporte complementario de amenaza de bomba', {
    x: mx,
    y: y2,
    size: 21,
    font: fonts.bold,
    color: NAVY
  });
  y2 -= 16;
  p2.drawText('Marque solo lo que pudo percibir. Si desconoce algún dato, deje el espacio en blanco.', {
    x: mx,
    y: y2,
    size: 9.3,
    font: fonts.regular,
    color: NAVY
  });
  y2 -= 24;

  drawLabeledLine(p2, fonts, 'Nombre de quien recibe la llamada', mx, y2, 412);
  drawLabeledLine(p2, fonts, 'Extensión', 428, y2, mx + cw);
  y2 -= 22;

  // Fila 1: Origen de la llamada (196 pt) | Características de la voz (330 pt)
  const col1W = 196;
  const gap1 = 14;
  const col2X = mx + col1W + gap1;
  const col2W = cw - col1W - gap1;
  const r1Top = y2;
  let r1yL = drawNavyBar(p2, fonts, 'ORIGEN DE LA LLAMADA', mx, r1Top, col1W, 18) - 14;
  ['Teléfono público', 'Larga distancia', 'Llamada local', 'Red oficial', 'Red interna', 'Hombre', 'Mujer'].forEach((lbl) => {
    drawCheckItem(p2, fonts, lbl, mx + 6, r1yL, 9);
    r1yL -= 16;
  });

  let r1yR = drawNavyBar(p2, fonts, 'CARACTERÍSTICAS DE LA VOZ', col2X, r1Top, col2W, 18) - 14;
  const voicePairs: [string, string][] = [
    ['Fuerte', 'Suave'],
    ['Grave', 'Aguda'],
    ['Profunda', 'Superficial'],
    ['Sin acento', 'Con acento'],
    ['Placentera', 'Triste'],
    ['Joven', 'Vieja']
  ];
  voicePairs.forEach(([a, b]) => {
    drawCheckItem(p2, fonts, a, col2X + 8, r1yR, 9);
    drawCheckItem(p2, fonts, b, col2X + 165, r1yR, 9);
    r1yR -= 17;
  });

  y2 = Math.min(r1yL, r1yR) - 12;

  // Fila 2: Forma de hablar (200 pt) | Manejo del lenguaje (168 pt) | Acento (148 pt)
  const f1W = 200;
  const f2W = 168;
  const f3W = cw - f1W - f2W - 24;
  const f2X = mx + f1W + 12;
  const f3X = f2X + f2W + 12;
  const r2Top = y2;

  let yF1 = drawNavyBar(p2, fonts, 'FORMA DE HABLAR', mx, r2Top, f1W, 18) - 14;
  const speakPairs: [string, string | null][] = [
    ['Rápido', 'Lento'],
    ['Normal', 'Espaciado'],
    ['Tartamuda', 'Gangosa'],
    ['Enferma', 'Cantada'],
    ['Confusa', null]
  ];
  speakPairs.forEach(([a, b]) => {
    drawCheckItem(p2, fonts, a, mx + 6, yF1, 9);
    if (b) drawCheckItem(p2, fonts, b, mx + 104, yF1, 9);
    yF1 -= 16;
  });

  let yF2 = drawNavyBar(p2, fonts, 'MANEJO DEL LENGUAJE', f2X, r2Top, f2W, 18) - 14;
  ['Excelente', 'Bueno', 'Pobre', 'Justo', 'Otro'].forEach((lbl) => {
    drawCheckItem(p2, fonts, lbl, f2X + 6, yF2, 9);
    yF2 -= 16;
  });

  let yF3 = drawNavyBar(p2, fonts, 'ACENTO', f3X, r2Top, f3W, 18) - 14;
  ['Local', 'No local', 'Extranjero', 'Regional', 'Coloquial'].forEach((lbl) => {
    drawCheckItem(p2, fonts, lbl, f3X + 6, yF3, 9);
    yF3 -= 16;
  });

  y2 = Math.min(yF1, yF2, yF3) - 12;

  // Fila 3: Comportamiento (152 pt) | Ruido de fondo (156 pt) | Seguimiento de la llamada (208 pt)
  const c1W = 152;
  const c2W = 156;
  const c3W = cw - c1W - c2W - 24;
  const c2X = mx + c1W + 12;
  const c3X = c2X + c2W + 12;
  const r3Top = y2;

  let yC1 = drawNavyBar(p2, fonts, 'COMPORTAMIENTO', mx, r3Top, c1W, 18) - 14;
  [
    'Calmado',
    'Coherente',
    'Incoherente',
    'Cortante',
    'Técnico',
    'Enojado',
    'Nervioso',
    'Emotivo',
    'Risa nerviosa',
    'Familiar',
    'Directo al tema'
  ].forEach((lbl) => {
    drawCheckItem(p2, fonts, lbl, mx + 6, yC1, 8.8);
    yC1 -= 16;
  });

  let yC2 = drawNavyBar(p2, fonts, 'RUIDO DE FONDO', c2X, r3Top, c2W, 18) - 14;
  [
    'Bullicio',
    'Restaurante',
    'Oficina',
    'Animales',
    'Aeropuerto',
    'Voces',
    'Tráfico',
    'Trenes',
    'Música',
    'Silencio',
    'Automóvil',
    'Maquinaria'
  ].forEach((lbl) => {
    drawCheckItem(p2, fonts, lbl, c2X + 6, yC2, 8.8);
    yC2 -= 16;
  });

  let yC3 = drawNavyBar(p2, fonts, 'SEGUIMIENTO DE LA LLAMADA', c3X, r3Top, c3W, 18) - 14;
  p2.drawText('¿A quién se le informó de la llamada?', { x: c3X + 4, y: yC3, size: 8.6, font: fonts.regular, color: DARK });
  yC3 -= 15;
  p2.drawLine({ start: { x: c3X + 4, y: yC3 }, end: { x: c3X + c3W - 4, y: yC3 }, thickness: 0.7, color: LINE_COL });
  yC3 -= 18;
  drawLabeledLine(p2, fonts, '¿A qué hora?', c3X + 4, yC3, c3X + c3W - 4);
  yC3 -= 18;
  p2.drawText('Tiempo transcurrido desde la llamada', { x: c3X + 4, y: yC3, size: 8.5, font: fonts.regular, color: DARK });
  yC3 -= 12;
  p2.drawText('hasta dar parte', { x: c3X + 4, y: yC3, size: 8.5, font: fonts.regular, color: DARK });
  p2.drawLine({ start: { x: c3X + 74, y: yC3 - 2 }, end: { x: c3X + c3W - 4, y: yC3 - 2 }, thickness: 0.7, color: LINE_COL });
  yC3 -= 18;
  p2.drawText('¿Cuánto tiempo alargó la llamada?', { x: c3X + 4, y: yC3, size: 8.5, font: fonts.regular, color: DARK });
  yC3 -= 14;
  p2.drawLine({ start: { x: c3X + 4, y: yC3 - 2 }, end: { x: c3X + c3W - 30, y: yC3 - 2 }, thickness: 0.7, color: LINE_COL });
  p2.drawText('min.', { x: c3X + c3W - 24, y: yC3, size: 8.6, font: fonts.regular, color: DARK });
  yC3 -= 20;
  drawLabeledLine(p2, fonts, 'Hora del aviso al 911', c3X + 4, yC3, c3X + c3W - 4);
  yC3 -= 18;
  ['Logró hacer tiempo', 'Vio su reloj', 'Se despidió'].forEach((lbl) => {
    drawCheckItem(p2, fonts, lbl, c3X + 6, yC3, 8.8);
    yC3 -= 16;
  });

  y2 = Math.min(yC1, yC2, yC3) - 18;

  // Mensaje y cierre de la llamada
  y2 = drawNavyBar(p2, fonts, 'MENSAJE Y CIERRE DE LA LLAMADA', mx, y2, cw, 18) - 15;
  const closeOpts = ['Colgó', 'Amenazó', 'Insultó', 'Mensaje leído', 'Mensaje grabado'];
  closeOpts.forEach((lbl, idx) => {
    drawCheckItem(p2, fonts, lbl, mx + 8 + idx * 106, y2, 9);
  });
  y2 -= 26;

  drawLabeledLine(p2, fonts, 'Observaciones adicionales', mx, y2, mx + cw);
  y2 -= 24;
  p2.drawLine({ start: { x: mx, y: y2 }, end: { x: mx + cw, y: y2 }, thickness: 0.75, color: LINE_COL });
  y2 -= 30;

  drawLabeledLine(p2, fonts, 'Folio del 911, si se proporcionó', mx, y2, 316);
  drawLabeledLine(p2, fonts, 'Firma de quien recibió la llamada', 330, y2, mx + cw);

  return [p1, p2];
}
