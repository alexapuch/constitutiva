import type { BankMunicipalityId } from './pipcBankTypes';

export interface BankMunicipalityContent {
  id: BankMunicipalityId;
  displayName: string;
  legalMunicipality: string;
  state: string;
  addresseeLines: string[];
  stateAuthorityUpper: string;
  legalFrameworkShort: string;
  legalFrameworkUpper: string;
  normativeReference: string;
  regionalTitle: string;
  regionalSummary: string;
  regionalConclusion: string;
  emergencyDirectoryNote: string;
  defaultLat: number;
  defaultLng: number;
}

export const BANK_MUNICIPALITY_CONTENT: Record<BankMunicipalityId, BankMunicipalityContent> = {
  merida: {
    id: 'merida',
    displayName: 'Mérida',
    legalMunicipality: 'Mérida',
    state: 'Yucatán',
    addresseeLines: [
      'MIGUEL DARÍO SOTO HERRERA',
      'TITULAR DE LA COORDINACIÓN MUNICIPAL DE PROTECCIÓN CIVIL',
      'PRESENTE'
    ],
    stateAuthorityUpper: 'SISTEMA ESTATAL DE PROTECCIÓN CIVIL DEL ESTADO DE YUCATÁN',
    legalFrameworkShort:
      'la Ley de Protección Civil del Estado de Yucatán y el Reglamento de Protección Civil del Municipio de Mérida',
    legalFrameworkUpper:
      'REGLAMENTO DE LA UNIDAD MUNICIPAL DE PROTECCIÓN CIVIL. INSTITUCIÓN QUE REQUIERE EL ESTUDIO: SISTEMA ESTATAL DE PROTECCIÓN CIVIL DEL ESTADO DE YUCATÁN.',
    normativeReference:
      'Se toma como referencia el esquema municipal para el registro del PIPC, actualizado el 23 de octubre de 2026.',
    regionalTitle: 'ANÁLISIS REGIONAL DE RIESGOS — MÉRIDA, YUCATÁN',
    regionalSummary:
      'El municipio de Mérida presenta exposición predominante a fenómenos hidrometeorológicos (ciclones tropicales, lluvias intensas, vientos fuertes y ondas de calor), así como condiciones geológicas de suelo kárstico de baja sismicidad.',
    regionalConclusion:
      'Por su ubicación en la península de Yucatán, la sucursal requiere mantener protocolos preventivos reforzados durante la temporada de ciclones tropicales (junio a noviembre) y medidas de mitigación ante altas temperaturas.',
    emergencyDirectoryNote: '911 · Protección Civil Mérida · Bomberos Yucatán',
    defaultLat: 20.96737,
    defaultLng: -89.592586
  },
  playa_del_carmen: {
    id: 'playa_del_carmen',
    displayName: 'Playa del Carmen',
    legalMunicipality: 'Solidaridad',
    state: 'Quintana Roo',
    addresseeLines: [
      'TITULAR DE LA SECRETARÍA DE PROTECCIÓN CIVIL,',
      'PREVENCIÓN DE RIESGOS Y BOMBEROS',
      'MUNICIPIO DE SOLIDARIDAD, QUINTANA ROO',
      'PRESENTE'
    ],
    stateAuthorityUpper: 'COORDINACIÓN ESTATAL DE PROTECCIÓN CIVIL DE QUINTANA ROO',
    legalFrameworkShort:
      'la Ley de Protección Civil del Estado de Quintana Roo y el Reglamento de Protección Civil del Municipio de Solidaridad',
    legalFrameworkUpper:
      'LEY DE PROTECCIÓN CIVIL DEL ESTADO DE QUINTANA ROO Y EL REGLAMENTO DE PROTECCIÓN CIVIL DEL MUNICIPIO DE SOLIDARIDAD. INSTITUCIÓN QUE REQUIERE EL ESTUDIO: COORDINACIÓN ESTATAL DE PROTECCIÓN CIVIL DE QUINTANA ROO.',
    normativeReference:
      'Elaborado conforme a los lineamientos de Protección Civil del Estado de Quintana Roo y del Municipio de Solidaridad (Playa del Carmen).',
    regionalTitle: 'ANÁLISIS REGIONAL DE RIESGOS — PLAYA DEL CARMEN, QUINTANA ROO',
    regionalSummary:
      'El municipio de Solidaridad (Playa del Carmen), ubicado en la costa oriental de la península de Yucatán frente al mar Caribe, presenta alta exposición a fenómenos hidrometeorológicos como ciclones tropicales, tormentas severas, vientos intensos, lluvias extraordinarias, marejada ciclónica y ondas de calor, así como características de suelo kárstico con baja sismicidad.',
    regionalConclusion:
      'Dada su condición costera en Quintana Roo, la sucursal deberá reforzar las medidas preventivas durante la temporada de ciclones tropicales, incluyendo protección de fachadas y cristales, respaldo energético y comunicación oportuna con Protección Civil de Solidaridad.',
    emergencyDirectoryNote: '911 · Protección Civil Solidaridad (984) 877 3050 · Bomberos Playa del Carmen (984) 879 3770',
    defaultLat: 20.6296,
    defaultLng: -87.0739
  },
  cancun: {
    id: 'cancun',
    displayName: 'Cancún',
    legalMunicipality: 'Benito Juárez',
    state: 'Quintana Roo',
    addresseeLines: [
      'C. JOHAN ALEJANDRO HENDRICKS INTERIÁN',
      'TITULAR DE LA DIRECCIÓN GENERAL DE PROTECCIÓN CIVIL',
      'MUNICIPIO DE BENITO JUÁREZ, QUINTANA ROO',
      'PRESENTE'
    ],
    stateAuthorityUpper: 'COORDINACIÓN ESTATAL DE PROTECCIÓN CIVIL DE QUINTANA ROO',
    legalFrameworkShort:
      'la Ley de Protección Civil del Estado de Quintana Roo y el Reglamento de Protección Civil del Municipio de Benito Juárez',
    legalFrameworkUpper:
      'LEY DE PROTECCIÓN CIVIL DEL ESTADO DE QUINTANA ROO Y EL REGLAMENTO DE PROTECCIÓN CIVIL DEL MUNICIPIO DE BENITO JUÁREZ. INSTITUCIÓN QUE REQUIERE EL ESTUDIO: COORDINACIÓN ESTATAL DE PROTECCIÓN CIVIL DE QUINTANA ROO.',
    normativeReference:
      'Elaborado conforme a los lineamientos de Protección Civil del Estado de Quintana Roo y del Municipio de Benito Juárez (Cancún).',
    regionalTitle: 'ANÁLISIS REGIONAL DE RIESGOS — CANCÚN, QUINTANA ROO',
    regionalSummary:
      'El municipio de Benito Juárez (Cancún), localizado en el noreste de Quintana Roo, presenta exposición prioritaria a fenómenos hidrometeorológicos propios del Caribe mexicano: ciclones tropicales, vientos fuertes, lluvias intensas, inundaciones pluviales y costeras, marejada ciclónica y ondas de calor, sobre terreno kárstico de baja sismicidad.',
    regionalConclusion:
      'Por su ubicación en la zona norte de Quintana Roo, la sucursal requiere mantener protocolos activos de preparación ante huracanes, resguardo de instalaciones, protección de cristales y coordinación directa con la Dirección General de Protección Civil de Benito Juárez.',
    emergencyDirectoryNote: '911 · Protección Civil Benito Juárez (998) 881 2800 · Bomberos Cancún (998) 884 1202',
    defaultLat: 21.1619,
    defaultLng: -86.8515
  },
  tulum: {
    id: 'tulum',
    displayName: 'Tulum',
    legalMunicipality: 'Tulum',
    state: 'Quintana Roo',
    addresseeLines: [
      'TITULAR DE LA DIRECCIÓN GENERAL DE PROTECCIÓN CIVIL',
      'MUNICIPIO DE TULUM, QUINTANA ROO',
      'PRESENTE'
    ],
    stateAuthorityUpper: 'COORDINACIÓN ESTATAL DE PROTECCIÓN CIVIL DE QUINTANA ROO',
    legalFrameworkShort:
      'la Ley de Protección Civil del Estado de Quintana Roo y el Reglamento de Protección Civil del Municipio de Tulum',
    legalFrameworkUpper:
      'LEY DE PROTECCIÓN CIVIL DEL ESTADO DE QUINTANA ROO Y EL REGLAMENTO DE PROTECCIÓN CIVIL DEL MUNICIPIO DE TULUM. INSTITUCIÓN QUE REQUIERE EL ESTUDIO: COORDINACIÓN ESTATAL DE PROTECCIÓN CIVIL DE QUINTANA ROO.',
    normativeReference:
      'Elaborado conforme a los lineamientos de Protección Civil del Estado de Quintana Roo y del Municipio de Tulum.',
    regionalTitle: 'ANÁLISIS REGIONAL DE RIESGOS — TULUM, QUINTANA ROO',
    regionalSummary:
      'El municipio de Tulum, en la costa de Quintana Roo, presenta exposición a fenómenos hidrometeorológicos (ciclones tropicales, lluvias intensas, vientos fuertes y ondas de calor) sobre suelo kárstico.',
    regionalConclusion:
      'La sucursal deberá mantener protocolos de prevención durante la temporada de ciclones tropicales y coordinación directa con Protección Civil de Tulum.',
    emergencyDirectoryNote: '911 · Protección Civil Tulum',
    defaultLat: 20.2114,
    defaultLng: -87.4654
  }
};

export interface MunicipalityResolutionResult {
  id: BankMunicipalityId | null;
  reason?: 'missing' | 'unsupported' | 'conflict';
  message?: string;
}

function detectMunicipalityFromText(municipio?: string): BankMunicipalityId | null {
  const mText = (municipio || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!mText) return null;
  if (mText.includes('cancun') || mText.includes('benito juarez')) return 'cancun';
  if (mText.includes('playa del carmen') || mText.includes('solidaridad')) return 'playa_del_carmen';
  if (mText.includes('tulum')) return 'tulum';
  if (mText.includes('merida')) return 'merida';
  return null;
}

/**
 * Resuelve el municipio de manera estricta:
 * - No asigna todo Yucatán a Mérida ni todo Quintana Roo a Cancún.
 * - Detecta conflictos entre municipalityId y el texto de municipio.
 * - Nunca cae silenciosamente a Mérida cuando el municipio es desconocido o no está configurado.
 */
export function validateMunicipalityResolution(input?: {
  municipalityId?: BankMunicipalityId;
  municipio?: string;
  estado?: string;
}): MunicipalityResolutionResult {
  const explicitId =
    input?.municipalityId && BANK_MUNICIPALITY_CONTENT[input.municipalityId]
      ? input.municipalityId
      : null;
  const textId = detectMunicipalityFromText(input?.municipio);

  if (explicitId && textId && explicitId !== textId) {
    return {
      id: null,
      reason: 'conflict',
      message: `Información territorial contradictoria: el perfil seleccionado (${BANK_MUNICIPALITY_CONTENT[explicitId].displayName}) no coincide con el municipio capturado ("${input?.municipio || ''}"). Confirma el municipio antes de generar el PIPC.`
    };
  }

  if (explicitId) return { id: explicitId };
  if (textId) return { id: textId };

  const rawMun = (input?.municipio || '').trim();
  if (rawMun) {
    return {
      id: null,
      reason: 'unsupported',
      message: `El municipio "${rawMun}" aún no cuenta con un perfil territorial configurado. Selecciona o confirma un municipio con perfil disponible antes de generar el PIPC (no se aplicará Mérida ni Cancún automáticamente).`
    };
  }

  return {
    id: null,
    reason: 'missing',
    message:
      'No se ha seleccionado ni identificado de manera inequívoca el municipio de la sucursal. Confirma el municipio antes de generar el PIPC.'
  };
}

export function resolveMunicipalityId(input?: {
  municipalityId?: BankMunicipalityId;
  municipio?: string;
  estado?: string;
}): BankMunicipalityId {
  const res = validateMunicipalityResolution(input);
  if (res.id) return res.id;
  throw new Error(res.message || 'Municipio no identificado.');
}

function normCmp(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Comprueba si el domicilio ya incluye un término (ciudad/municipio/estado) como componente final
 * o separado por comas/espacios (evita falsos positivos con calles o colonias como "Calle Mérida").
 */
function hasTrailingPlaceToken(domicilio: string, token: string): boolean {
  const d = normCmp(domicilio);
  const t = normCmp(token);
  if (!d || !t) return false;
  // Revisar únicamente la parte final (después del último C.P. o los últimos 2 segmentos separados por coma)
  const segments = d.split(',').map((s) => s.trim()).filter(Boolean);
  const tail = segments.length >= 2 ? segments.slice(-3).join(', ') : d;
  const re = new RegExp(`(?:^|[,\\s])${escapeRegExp(t)}(?:$|[,\\s])`, 'i');
  return re.test(tail);
}

/**
 * Normaliza el domicilio completo evitando duplicar ciudad, municipio o estado cuando el usuario
 * ya los capturó dentro de `domicilio`. No modifica los registros almacenados en Supabase.
 */
export function normalizeFullAddress(domicilio?: string, municipio?: string, estado?: string): string {
  const rawDom = (domicilio || '')
    .replace(/\s+/g, ' ')
    .replace(/\s*,\s*/g, ', ')
    .replace(/(,\s*)+$/g, '')
    .trim();
  const mun = (municipio || '').replace(/\s+/g, ' ').trim();
  const est = (estado || '').replace(/\s+/g, ' ').trim();

  const parts: string[] = [];
  if (rawDom) parts.push(rawDom);

  if (mun) {
    const munAlready =
      hasTrailingPlaceToken(rawDom, mun) ||
      (normCmp(mun) === 'benito juarez' && hasTrailingPlaceToken(rawDom, 'cancun')) ||
      (normCmp(mun) === 'solidaridad' && hasTrailingPlaceToken(rawDom, 'playa del carmen'));
    if (!munAlready) parts.push(mun);
  }

  if (est) {
    const estAlready = hasTrailingPlaceToken(rawDom, est);
    if (!estAlready) parts.push(est);
  }

  return parts.join(', ').replace(/\s*,\s*/g, ', ').replace(/(,\s*)+/g, ', ').trim();
}

export function getMunicipalityContent(id?: BankMunicipalityId): BankMunicipalityContent {
  return BANK_MUNICIPALITY_CONTENT[id || 'merida'] || BANK_MUNICIPALITY_CONTENT.merida;
}
