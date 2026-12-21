import { PDFFont, PDFPage, rgb } from 'pdf-lib';

export type P48RiskLevel = 'ninguno' | 'bajo' | 'intermedio' | 'alto';

export interface MatrixRowDef {
  id: string;
  label: string;
  /** Altura exacta de la fila en pt dentro del machote V15 */
  h: number;
  /** Coordenada Y inferior exacta dentro del PDF V15 */
  yBot: number;
  /** Valor por defecto fiel al machote V15 */
  defaultLevel?: P48RiskLevel;
  defaultFlag?: boolean;
}

const WHITE = rgb(1, 1, 1);
const ROW_ALT = rgb(0.917647, 0.945098, 0.94902);
const GREEN_FILL = rgb(0.862745, 0.909804, 0.886275);
const YELLOW_FILL = rgb(0.956863, 0.909804, 0.72549);
const ORANGE_FILL = rgb(0.945098, 0.827451, 0.729412);
const ROSE_FILL = rgb(0.917647, 0.72549, 0.74902);
const CELL_BORDER = rgb(0.835294, 0.878431, 0.886275);
const DARK_TEXT = rgb(0.082353, 0.176471, 0.247059);

function buildRowsWithY<T extends { h: number }>(originY: number, defs: Array<Omit<T, 'yBot'> & { yTopRel: number }>): T[] {
  return defs.map((d) => {
    const { yTopRel, ...rest } = d as any;
    return {
      ...rest,
      yBot: originY + yTopRel - d.h
    } as T;
  });
}

/**
 * V15 P48 — Riesgos circundantes del inmueble (17 filas)
 * Origen tabla: x=44, y=220.7
 * Columnas: Ninguno x=298 (w=64), Bajo x=362 (w=64), Intermedio x=426 (w=78), Alto x=504 (w=64)
 */
export const P48_SURROUNDING_ROWS: MatrixRowDef[] = buildRowsWithY<MatrixRowDef>(220.7, [
  { id: 'tanques_elevados', label: 'Tanques elevados', yTopRel: 376.35, h: 20.65, defaultLevel: 'intermedio' },
  { id: 'torres_alta_tension', label: 'Torres con cables de alta tensión', yTopRel: 355.7, h: 20.65, defaultLevel: 'bajo' },
  { id: 'postes_energia', label: 'Postes de energía eléctrica', yTopRel: 335.05, h: 20.65, defaultLevel: 'bajo' },
  { id: 'transformadores', label: 'Transformadores de electricidad', yTopRel: 314.4, h: 20.65, defaultLevel: 'bajo' },
  { id: 'alcantarillas', label: 'Alcantarillas y registros abiertos', yTopRel: 293.75, h: 20.65, defaultLevel: 'ninguno' },
  { id: 'barras_mallas', label: 'Barras, mallas, cercas, etc., para delimitación territorial o contra robos', yTopRel: 273.1, h: 33.3, defaultLevel: 'ninguno' },
  { id: 'banquetas_desniveladas', label: 'Banquetas desniveladas', yTopRel: 239.8, h: 20.65, defaultLevel: 'ninguno' },
  { id: 'postes_telefonicos', label: 'Postes telefónicos', yTopRel: 219.15, h: 20.65, defaultLevel: 'ninguno' },
  { id: 'arboles_viejos', label: 'Árboles viejos o grandes y ramas que puedan desgajarse', yTopRel: 198.5, h: 33.3, defaultLevel: 'bajo' },
  { id: 'rampas_autos', label: 'Rampas para autos', yTopRel: 165.2, h: 20.65, defaultLevel: 'ninguno' },
  { id: 'vias_ferrocarril', label: 'Vías de ferrocarril', yTopRel: 144.55, h: 20.65, defaultLevel: 'ninguno' },
  { id: 'calles_excesiva_circ', label: 'Calles con excesiva circulación vehicular', yTopRel: 123.9, h: 20.65, defaultLevel: 'bajo' },
  { id: 'calles_sin_pavimentar', label: 'Calles sin pavimentar', yTopRel: 103.25, h: 20.65, defaultLevel: 'ninguno' },
  { id: 'calles_inclinacion', label: 'Calles con inclinación pronunciada', yTopRel: 82.6, h: 20.65, defaultLevel: 'ninguno' },
  { id: 'calles_cerradas', label: 'Calles cerradas al tráfico', yTopRel: 61.95, h: 20.65, defaultLevel: 'ninguno' },
  { id: 'calles_estrechas', label: 'Calles estrechas', yTopRel: 41.3, h: 20.65, defaultLevel: 'bajo' },
  { id: 'carreteras', label: 'Carreteras', yTopRel: 20.65, h: 20.65, defaultLevel: 'ninguno' }
]);

/**
 * V15 P49 — Riesgos estructurales al exterior del inmueble (18 filas)
 * Origen tabla: x=44, y=200.05
 * Columnas: Sí x=416 (w=76), No x=492 (w=76)
 */
export const P49_STRUCTURAL_ROWS: MatrixRowDef[] = buildRowsWithY<MatrixRowDef>(200.05, [
  { id: 'terrenos_baldios', label: 'Terrenos baldíos', yTopRel: 397, h: 20.65, defaultFlag: true },
  { id: 'construcciones_danadas', label: 'Construcciones vecinas dañadas', yTopRel: 376.35, h: 20.65, defaultFlag: false },
  { id: 'construcciones_altas', label: 'Construcciones vecinas muy altas', yTopRel: 355.7, h: 20.65, defaultFlag: false },
  { id: 'terminales', label: 'Terminales aéreas, terrestres, marítimas, fluviales', yTopRel: 335.05, h: 20.65, defaultFlag: false },
  { id: 'gasolineras', label: 'Gasolineras', yTopRel: 314.4, h: 20.65, defaultFlag: false },
  { id: 'puentes_peatones', label: 'Puentes para peatones', yTopRel: 293.75, h: 20.65, defaultFlag: false },
  { id: 'pasos_desnivel', label: 'Pasos a desnivel para vehículos', yTopRel: 273.1, h: 20.65, defaultFlag: false },
  { id: 'sustancias_via_publica', label: 'Establecimientos que manejen sustancias tóxicas, explosivas o inflamables en la vía pública', yTopRel: 252.45, h: 33.3, defaultFlag: false },
  { id: 'fabricas_toxicas', label: 'Fábricas, depósitos, almacenes, etc., de sustancias tóxicas, inflamables y explosivas', yTopRel: 219.15, h: 33.3, defaultFlag: false },
  { id: 'danos_muros', label: 'Daños graves en muros', yTopRel: 185.85, h: 20.65, defaultFlag: false },
  { id: 'danos_columnas', label: 'Daños en columnas exteriores', yTopRel: 165.2, h: 20.65, defaultFlag: false },
  { id: 'dano_cimentacion', label: 'Daño de cimentación', yTopRel: 144.55, h: 20.65, defaultFlag: false },
  { id: 'inclinacion_inmueble', label: 'Inclinación notoria del inmueble', yTopRel: 123.9, h: 20.65, defaultFlag: false },
  { id: 'pretiles_balcones', label: 'Pretiles de balcones que puedan desprenderse', yTopRel: 103.25, h: 20.65, defaultFlag: false },
  { id: 'anuncios_marquesinas', label: 'Anuncios y marquesinas que puedan caer', yTopRel: 82.6, h: 20.65, defaultFlag: false },
  { id: 'acabados_fachadas', label: 'Acabados de fachadas', yTopRel: 61.95, h: 20.65, defaultFlag: false },
  { id: 'anuncios_volados', label: 'Anuncios volados', yTopRel: 41.3, h: 20.65, defaultFlag: false },
  { id: 'desprendimiento_vidrios', label: 'Desprendimiento de vidrios de ventanas', yTopRel: 20.65, h: 20.65, defaultFlag: true }
]);

/**
 * V15 P50 — Recursos externos del inmueble (15 filas)
 * Origen tabla: x=44, y=287.3
 * Columnas: Sí x=416 (w=76), No hay x=492 (w=76)
 */
export const P50_RESOURCES_ROWS: MatrixRowDef[] = buildRowsWithY<MatrixRowDef>(287.3, [
  { id: 'parques', label: 'Parques', yTopRel: 322.4, h: 20.65, defaultFlag: false },
  { id: 'helipuertos', label: 'Helipuertos', yTopRel: 301.75, h: 20.65, defaultFlag: false },
  { id: 'calles_poco_trafico', label: 'Calles con poco tráfico', yTopRel: 281.1, h: 20.65, defaultFlag: false },
  { id: 'hospitales', label: 'Hospitales, clínicas o sanatorios', yTopRel: 260.45, h: 20.65, defaultFlag: false },
  { id: 'fabricas_bebidas', label: 'Fábricas o almacenes de bebidas o productos alimenticios', yTopRel: 239.8, h: 20.65, defaultFlag: false },
  { id: 'deposito_alimentos', label: 'Depósito de alimentos en general', yTopRel: 219.15, h: 20.65, defaultFlag: false },
  { id: 'estaciones_bomberos', label: 'Estaciones de bomberos', yTopRel: 198.5, h: 20.65, defaultFlag: false },
  { id: 'centrales_rescate', label: 'Centrales de rescate o ambulancias', yTopRel: 177.85, h: 20.65, defaultFlag: false },
  { id: 'fabricas_incendio', label: 'Fábricas o talleres con equipo para control de incendios', yTopRel: 157.2, h: 20.65, defaultFlag: false },
  { id: 'fabricas_heridos', label: 'Fábricas o talleres con personal capacitado para manejo de heridos', yTopRel: 136.55, h: 20.65, defaultFlag: false },
  { id: 'estaciones_radio', label: 'Estaciones de radio y radioaficionados', yTopRel: 115.9, h: 20.65, defaultFlag: false },
  { id: 'gimnasios', label: 'Gimnasios y otros grandes espacios para protegerse de la intemperie', yTopRel: 95.25, h: 20.65, defaultFlag: false },
  { id: 'maquinaria_pesada', label: 'Depósitos de maquinaria pesada (palas mecánicas, grúas, etc.)', yTopRel: 74.6, h: 20.65, defaultFlag: false },
  { id: 'lugares_confianza', label: 'Todos aquellos lugares que despierten confianza como recursos potenciales (aficionados al campismo, alpinistas, etc.)', yTopRel: 53.95, h: 33.3, defaultFlag: false },
  { id: 'anuncios_marquesinas_rec', label: 'Anuncios y marquesinas que puedan caer', yTopRel: 20.65, h: 20.65, defaultFlag: false }
]);

const P48_COLS: Array<{ level: P48RiskLevel; x: number; w: number; color: ReturnType<typeof rgb> }> = [
  { level: 'ninguno', x: 298, w: 64, color: GREEN_FILL },
  { level: 'bajo', x: 362, w: 64, color: YELLOW_FILL },
  { level: 'intermedio', x: 426, w: 78, color: ORANGE_FILL },
  { level: 'alto', x: 504, w: 64, color: ROSE_FILL }
];

function drawCenteredX(page: PDFPage, x: number, w: number, yBot: number, h: number, fontBold: PDFFont) {
  const xSize = 9.5;
  const xW = fontBold.widthOfTextAtSize('X', xSize);
  page.drawText('X', {
    x: x + (w - xW) / 2,
    y: yBot + (h - xSize) / 2 + 1.1,
    size: xSize,
    font: fontBold,
    color: DARK_TEXT
  });
}

/** Aplica los valores editados de V15 P48 (Riesgos circundantes) respetando colores y bordes exactos del machote */
export function applyP48SurroundingMatrix(
  page: PDFPage,
  fontBold: PDFFont,
  overrides?: Record<string, P48RiskLevel>
): void {
  if (!overrides || Object.keys(overrides).length === 0) return;
  P48_SURROUNDING_ROWS.forEach((row, idx) => {
    const chosen = overrides[row.id];
    if (!chosen || chosen === row.defaultLevel) return;
    const baseBg = idx % 2 === 0 ? WHITE : ROW_ALT;
    for (const col of P48_COLS) {
      const isActive = col.level === chosen;
      page.drawRectangle({
        x: col.x,
        y: row.yBot,
        width: col.w,
        height: row.h,
        color: isActive ? col.color : baseBg,
        borderColor: CELL_BORDER,
        borderWidth: 0.45
      });
      if (isActive) {
        drawCenteredX(page, col.x, col.w, row.yBot, row.h, fontBold);
      }
    }
  });
}

/** Aplica los valores editados de V15 P49 (Riesgos estructurales al exterior) */
export function applyP49StructuralMatrix(
  page: PDFPage,
  fontBold: PDFFont,
  overrides: Record<string, boolean> | undefined,
  gasYesEffective: boolean
): void {
  P49_STRUCTURAL_ROWS.forEach((row, idx) => {
    let target: boolean | undefined;
    if (row.id === 'gasolineras') {
      target = gasYesEffective;
    } else if (overrides && typeof overrides[row.id] === 'boolean') {
      target = overrides[row.id];
    }
    if (typeof target !== 'boolean') return;
    const baseBg = idx % 2 === 0 ? WHITE : ROW_ALT;
    // Celda Sí (x=416, w=76)
    page.drawRectangle({
      x: 416,
      y: row.yBot,
      width: 76,
      height: row.h,
      color: target ? GREEN_FILL : baseBg,
      borderColor: CELL_BORDER,
      borderWidth: 0.45
    });
    // Celda No (x=492, w=76)
    page.drawRectangle({
      x: 492,
      y: row.yBot,
      width: 76,
      height: row.h,
      color: target ? baseBg : ROSE_FILL,
      borderColor: CELL_BORDER,
      borderWidth: 0.45
    });
    drawCenteredX(page, target ? 416 : 492, 76, row.yBot, row.h, fontBold);
  });
}

/** Aplica los valores editados de V15 P50 (Recursos externos del inmueble) */
export function applyP50ResourcesMatrix(
  page: PDFPage,
  fontBold: PDFFont,
  overrides?: Record<string, boolean>
): void {
  if (!overrides || Object.keys(overrides).length === 0) return;
  P50_RESOURCES_ROWS.forEach((row, idx) => {
    const target = overrides[row.id];
    if (typeof target !== 'boolean' || target === row.defaultFlag) return;
    const baseBg = idx % 2 === 0 ? WHITE : ROW_ALT;
    // Celda Sí (x=416, w=76)
    page.drawRectangle({
      x: 416,
      y: row.yBot,
      width: 76,
      height: row.h,
      color: target ? GREEN_FILL : baseBg,
      borderColor: CELL_BORDER,
      borderWidth: 0.45
    });
    // Celda No hay (x=492, w=76)
    page.drawRectangle({
      x: 492,
      y: row.yBot,
      width: 76,
      height: row.h,
      color: target ? baseBg : ROSE_FILL,
      borderColor: CELL_BORDER,
      borderWidth: 0.45
    });
    drawCenteredX(page, target ? 416 : 492, 76, row.yBot, row.h, fontBold);
  });
}

function paintFourColCellPair(
  page: PDFPage,
  fontBold: PDFFont,
  yBot: number,
  h: number,
  isAltRow: boolean,
  activeLevel: P48RiskLevel
) {
  const baseBg = isAltRow ? ROW_ALT : WHITE;
  for (const col of P48_COLS) {
    const isActive = col.level === activeLevel;
    page.drawRectangle({
      x: col.x,
      y: yBot,
      width: col.w,
      height: h,
      color: isActive ? col.color : baseBg,
      borderColor: CELL_BORDER,
      borderWidth: 0.45
    });
    if (isActive) {
      drawCenteredX(page, col.x, col.w, yBot, h, fontBold);
    }
  }
}

/**
 * V15 P51 — Evaluación de elementos no estructurales (ajustes fijos solicitados)
 *   Objetos que pueden caer (origen y=343.95, h=18.65):
 *     - Techos o plafones (idx 6) -> Bajo riesgo
 *     - Plafones (idx 7) -> Bajo riesgo
 *     - Líquidos tóxicos (idx 11) -> Ninguno
 *   Objetos que pueden volcarse (origen y=170.1, h=18.65):
 *     - Archiveros (idx 3) -> Bajo riesgo
 *     - Estantes no anclados en los muros o en el techo (idx 4) -> Bajo riesgo
 */
export function applyP51NonStructuralDefaults(page: PDFPage, fontBold: PDFFont): void {
  paintFourColCellPair(page, fontBold, 343.95 + 167.85 - 18.65, 18.65, false, 'bajo');   // Techos o plafones
  paintFourColCellPair(page, fontBold, 343.95 + 149.2 - 18.65, 18.65, true, 'bajo');     // Plafones
  paintFourColCellPair(page, fontBold, 343.95 + 74.6 - 18.65, 18.65, true, 'ninguno');   // Líquidos tóxicos
  paintFourColCellPair(page, fontBold, 170.1 + 74.6 - 18.65, 18.65, true, 'bajo');       // Archiveros
  paintFourColCellPair(page, fontBold, 170.1 + 55.95 - 18.65, 18.65, false, 'bajo');     // Estantes no anclados
}

/**
 * V15 P52 — Objetos y sustancias que pueden inflamarse y/o explotar (origen y=388.5, h=28.65)
 *   - Almacenes de papel (idx 0) -> Bajo riesgo
 *   - Almacenes de cartón (idx 1) -> Bajo riesgo
 *   (los demás permanecen en Ninguno)
 */
export function applyP52NonStructuralDefaults(page: PDFPage, fontBold: PDFFont): void {
  paintFourColCellPair(page, fontBold, 388.5 + 200.55 - 28.65, 28.65, false, 'bajo');    // Almacenes de papel
  paintFourColCellPair(page, fontBold, 388.5 + 171.9 - 28.65, 28.65, true, 'bajo');      // Almacenes de cartón
}

/**
 * V15 P53 — Objetos que pueden iniciar un incendio (origen y=471.15, h=22.65)
 *           y Obstáculos para el tránsito cotidiano y evacuación (origen y=220, h=22.65):
 *   - Cafeteras vacías conectadas o sobrecalentadas (idx 3) -> Bajo riesgo
 *   - Contactos, clavijas y cables en mal estado (idx 4) -> Bajo riesgo
 *   - Archiveros (tabla 2, idx 6) -> Bajo riesgo
 */
export function applyP53NonStructuralDefaults(page: PDFPage, fontBold: PDFFont): void {
  paintFourColCellPair(page, fontBold, 471.15 + 80.6 - 22.65, 22.65, true, 'bajo');   // Cafeteras vacías
  paintFourColCellPair(page, fontBold, 471.15 + 57.95 - 22.65, 22.65, false, 'bajo'); // Contactos, clavijas y cables
  paintFourColCellPair(page, fontBold, 220 + 67.95 - 22.65, 22.65, false, 'bajo');    // Archiveros
}
