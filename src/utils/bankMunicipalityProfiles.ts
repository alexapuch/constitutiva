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

export function getMunicipalityContent(id?: BankMunicipalityId): BankMunicipalityContent {
  return BANK_MUNICIPALITY_CONTENT[id || 'merida'] || BANK_MUNICIPALITY_CONTENT.merida;
}
