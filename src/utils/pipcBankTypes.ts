import { DocumentInfo, Employee, RiskData } from '../types';
import {
  BotiquinRecord,
  BotiquinesSectionData,
  createEmptyBotiquinRecord,
  createInitialBotiquinMaterials
} from './pipcBotiquines';

export type BankInstitutionId = 'banamex' | 'bbva' | 'hsbc';
export type BankMunicipalityId = 'merida' | 'playa_del_carmen' | 'cancun' | 'tulum';

export interface BankInstitutionProfile {
  id: BankInstitutionId;
  name: string;
  available: boolean;
  razonSocial: string;
  giro: string;
  descripcionActividades: string;
  telefonoInstitucional: string;
  horario: string;
  representanteLegalDefault: string;
  representantesLegales: string[];
  branchCodeLabel: 'SIRH' | 'CR' | 'CC';
  logoUrl?: string;
  primaryHex: string;
  accentHex: string;
  primaryRgb: [number, number, number];
  accentRgb: [number, number, number];
  responsableElaboracionDefault: string;
  commercialNameFormat: (sucursal: string, sirh: string) => string;
  areasBase: { id: string; name: string; description: string; active: boolean }[];
  zoneLabels: string[];
  alarmasP12Default: string;
  alarmasP16Default: string;
  emergencyAccessNoteDefault: string;
  surroundingsCaptionDefault: string;
  ocupacionHabitualFactor: number;
}

export interface MunicipalityProfile {
  id: BankMunicipalityId;
  name: string;
  state: string;
  available: boolean;
  templateAssetUrl?: string;
  normativeNote: string;
  ocupacionM2PorPersona: number;
}

export const PIPC_BANAMEX_MERIDA_V15_URL =
  '/api/protected-assets/MACHOTE_PIPC_BANAMEX_MERIDA_V15.pdf';

export const PIPC_BBVA_V1_URL =
  '/api/protected-assets/MACHOTE_PIPC_BBVA_V1.pdf';

export const PIPC_HSBC_V1_URL =
  '/api/protected-assets/MACHOTE_PIPC_HSBC_V1.pdf';

export function getBankTemplateAssetUrl(bankId?: BankInstitutionId): string {
  if (bankId === 'bbva') return PIPC_BBVA_V1_URL;
  if (bankId === 'hsbc') return PIPC_HSBC_V1_URL;
  return PIPC_BANAMEX_MERIDA_V15_URL;
}

const SHARED_BANK_AREAS_BASE: { id: string; name: string; description: string; active: boolean }[] = [
  {
    id: 'atencion_cliente',
    name: 'Área de atención al cliente',
    description: 'Generalmente incluye mostradores, salas de espera, y cajeros automáticos.',
    active: true
  },
  {
    id: 'oficinas',
    name: 'Oficinas administrativas',
    description:
      'Espacios donde se realizan tareas administrativas, incluyendo despachos de gerentes y personal.',
    active: true
  },
  {
    id: 'cajeros_atm',
    name: 'Cajeros automáticos',
    description: 'Área destinada para los cajeros automáticos de autoservicio.',
    active: true
  },
  {
    id: 'sala_juntas',
    name: 'Sala de juntas o reuniones',
    description: 'Lugar donde se llevan a cabo reuniones internas.',
    active: true
  },
  {
    id: 'seguridad_com',
    name: 'Área de seguridad/comunicaciones',
    description:
      'Espacio reservado para el control, monitoreo de seguridad y comunicaciones.',
    active: true
  },
  {
    id: 'banos',
    name: 'Baños',
    description: 'Áreas de servicios sanitarios para empleados.',
    active: true
  },
  {
    id: 'almacen',
    name: 'Almacén',
    description: 'Pequeña área para guardar suministros o documentos.',
    active: true
  },
  {
    id: 'boveda',
    name: 'Bóveda',
    description:
      'Área de alta seguridad destinada al resguardo de efectivo, documentos valiosos y otros bienes importantes.',
    active: true
  },
  {
    id: 'tableros',
    name: 'Área de tableros eléctricos',
    description:
      'Espacio donde se encuentran los tableros de distribución eléctrica, esenciales para el control y funcionamiento de la energía en el establecimiento.',
    active: true
  }
];

const SHARED_BANK_ZONE_LABELS: string[] = [
  'CAJEROS AUTOMÁTICOS',
  'EJECUTIVOS',
  'SALA DE ESPERA',
  'CAJEROS',
  'PAPELERÍA',
  'ZONA COMUNICACIÓN',
  'BAÑOS',
  'COMEDOR',
  'TABLEROS ELÉCTRICOS',
  'ZONA ASEO',
  'PASILLOS INTERNOS'
];

export const BANK_PROFILES: Record<BankInstitutionId, BankInstitutionProfile> = {
  banamex: {
    id: 'banamex',
    name: 'Banamex',
    available: true,
    razonSocial: 'Banco Nacional de México, S.A., integrante del Grupo Financiero Banamex',
    giro: 'Servicios públicos de banca y crédito',
    descripcionActividades:
      'Institución financiera que ofrece servicios bancarios como recepción de depósitos, concesión de créditos, gestión de cuentas, emisión de tarjetas, banca en línea, compra y venta de divisas, inversión, asesoría financiera, transferencias internacionales, seguros y planes de pensiones.',
    telefonoInstitucional: '800 021 2345',
    horario: 'Lunes a viernes, de 9:00 a.m. a 4:00 p.m. Sábado y domingo cerrado.',
    representanteLegalDefault: 'DAVID ALONSO FLORES MARES',
    representantesLegales: ['DAVID ALONSO FLORES MARES'],
    branchCodeLabel: 'SIRH',
    primaryHex: '#004650',
    accentHex: '#d71946',
    primaryRgb: [0, 70 / 255, 80 / 255],
    accentRgb: [215 / 255, 25 / 255, 70 / 255],
    responsableElaboracionDefault: 'Jorge Humberto Meza Contreras',
    commercialNameFormat: (sucursal: string, sirh: string) => {
      const s = (sucursal || '').trim().toUpperCase() || '[NOMBRE DE LA SUCURSAL]';
      const id = (sirh || '').trim().toUpperCase() || '[IDENTIFICADOR]';
      return `BANAMEX SUC. ${s} SIRH ${id}`;
    },
    areasBase: SHARED_BANK_AREAS_BASE,
    zoneLabels: SHARED_BANK_ZONE_LABELS,
    alarmasP12Default:
      'Una alarma que se encuentra en la zona de comunicaciones, manejada con sistema de seguridad de manera interna y controlada y, de igual manera, dos alarmas en la sala de atención a clientes del banco.',
    alarmasP16Default:
      'Se cuenta con 2 alarmas ubicadas en el interior de cajas y en la sala de espera de la sucursal y de igual forma cuenta con el sistema de alarmas integrado de la sucursal que es monitoreado remotamente.',
    emergencyAccessNoteDefault:
      'El inmueble no cuenta con acceso para vehículos de emergencia, por lo que tendrán que permanecer en la puerta de acceso.',
    surroundingsCaptionDefault: 'Vista desde las afueras de la sucursal.',
    ocupacionHabitualFactor: 0.70
  },
  bbva: {
    id: 'bbva',
    name: 'BBVA',
    available: true,
    razonSocial: 'BBVA MÉXICO, S.A., INSTITUCIÓN DE BANCA MÚLTIPLE, GRUPO FINANCIERO BBVA MÉXICO',
    giro: 'Servicios públicos de banca y crédito',
    descripcionActividades:
      'El establecimiento desarrolla actividades correspondientes a la prestación de servicios financieros y bancarios, incluyendo la atención y orientación de clientes, apertura y administración de cuentas, recepción de depósitos, retiros de efectivo, transferencias, recepción de pagos, asesoría financiera y contratación de productos y servicios bancarios.',
    telefonoInstitucional: '55 5226 2663',
    horario: 'Lunes a viernes, de 8:30 a.m. a 4:00 p.m. Sábado y domingo cerrado.',
    representanteLegalDefault: 'RAUL OCTAVIO FLORES MARES',
    representantesLegales: ['RAUL OCTAVIO FLORES MARES', 'DAVID ALONSO FLORES MARES'],
    branchCodeLabel: 'CR',
    logoUrl: '/bancos/bbva.png',
    primaryHex: '#004481',
    accentHex: '#1464A5',
    primaryRgb: [0, 68 / 255, 129 / 255],
    accentRgb: [20 / 255, 100 / 255, 165 / 255],
    responsableElaboracionDefault: 'Jorge Humberto Meza Contreras',
    commercialNameFormat: (sucursal, sirh) => {
      const s = (sucursal || '').trim().toUpperCase() || '[NOMBRE DE LA SUCURSAL]';
      const id = (sirh || '').trim().toUpperCase() || '[IDENTIFICADOR]';
      return `BBVA SUC. ${s} CR ${id}`;
    },
    areasBase: SHARED_BANK_AREAS_BASE,
    zoneLabels: SHARED_BANK_ZONE_LABELS,
    alarmasP12Default:
      'Una alarma que se encuentra en la zona de comunicaciones, manejada con sistema de seguridad de manera interna y controlada y, de igual manera, dos alarmas en la sala de atención a clientes del banco.',
    alarmasP16Default:
      'Se cuenta con 2 alarmas ubicadas en el interior de cajas y en la sala de espera de la sucursal y de igual forma cuenta con el sistema de alarmas integrado de la sucursal que es monitoreado remotamente.',
    emergencyAccessNoteDefault:
      'El inmueble no cuenta con acceso para vehículos de emergencia, por lo que tendrán que permanecer en la puerta de acceso.',
    surroundingsCaptionDefault: 'Vista desde las afueras de la sucursal.',
    ocupacionHabitualFactor: 0.70
  },
  hsbc: {
    id: 'hsbc',
    name: 'HSBC',
    available: true,
    razonSocial: 'HSBC MÉXICO, S.A., INSTITUCIÓN DE BANCA MÚLTIPLE, GRUPO FINANCIERO HSBC',
    giro: 'Servicios públicos de banca y crédito',
    descripcionActividades:
      'El establecimiento desarrolla actividades correspondientes a la prestación de servicios financieros y bancarios, incluyendo la atención y orientación de clientes, apertura y administración de cuentas, recepción de depósitos, retiros de efectivo, transferencias, recepción de pagos, asesoría financiera y contratación de productos y servicios bancarios.',
    telefonoInstitucional: '55 5721 3390',
    horario: 'Lunes a viernes, de 9:00 a.m. a 4:00 p.m. Sábado y domingo cerrado.',
    representanteLegalDefault: 'RAUL OCTAVIO FLORES MARES',
    representantesLegales: ['RAUL OCTAVIO FLORES MARES'],
    branchCodeLabel: 'CC',
    logoUrl: '/bancos/hsbc.png',
    primaryHex: '#1F2937',
    accentHex: '#DB0011',
    primaryRgb: [31 / 255, 41 / 255, 55 / 255],
    accentRgb: [219 / 255, 0, 17 / 255],
    responsableElaboracionDefault: 'Jorge Humberto Meza Contreras',
    commercialNameFormat: (sucursal, sirh) => {
      const s = (sucursal || '').trim().toUpperCase() || '[NOMBRE DE LA SUCURSAL]';
      const id = (sirh || '').trim().toUpperCase() || '[IDENTIFICADOR]';
      return `HSBC SUC. ${s} CC ${id}`;
    },
    areasBase: SHARED_BANK_AREAS_BASE,
    zoneLabels: SHARED_BANK_ZONE_LABELS,
    alarmasP12Default:
      'Una alarma que se encuentra en la zona de comunicaciones, manejada con sistema de seguridad de manera interna y controlada y, de igual manera, dos alarmas en la sala de atención a clientes del banco.',
    alarmasP16Default:
      'Se cuenta con 2 alarmas ubicadas en el interior de cajas y en la sala de espera de la sucursal y de igual forma cuenta con el sistema de alarmas integrado de la sucursal que es monitoreado remotamente.',
    emergencyAccessNoteDefault:
      'El inmueble no cuenta con acceso para vehículos de emergencia, por lo que tendrán que permanecer en la puerta de acceso.',
    surroundingsCaptionDefault: 'Vista desde las afueras de la sucursal.',
    ocupacionHabitualFactor: 0.70
  }
};

export const MUNICIPALITY_PROFILES: Record<BankMunicipalityId, MunicipalityProfile> = {
  merida: {
    id: 'merida',
    name: 'Mérida',
    state: 'Yucatán',
    available: true,
    templateAssetUrl: PIPC_BANAMEX_MERIDA_V15_URL,
    normativeNote:
      'Ley de Protección Civil del Estado de Yucatán y Reglamento de Protección Civil del Municipio de Mérida.',
    ocupacionM2PorPersona: 9.3
  },
  playa_del_carmen: {
    id: 'playa_del_carmen',
    name: 'Playa del Carmen',
    state: 'Quintana Roo',
    available: true,
    templateAssetUrl: PIPC_BANAMEX_MERIDA_V15_URL,
    normativeNote:
      'Ley de Protección Civil del Estado de Quintana Roo y Reglamento Municipal de Protección Civil de Solidaridad.',
    ocupacionM2PorPersona: 9.3
  },
  cancun: {
    id: 'cancun',
    name: 'Cancún',
    state: 'Quintana Roo',
    available: true,
    templateAssetUrl: PIPC_BANAMEX_MERIDA_V15_URL,
    normativeNote:
      'Ley de Protección Civil del Estado de Quintana Roo y Reglamento Municipal de Protección Civil de Benito Juárez.',
    ocupacionM2PorPersona: 9.3
  },
  tulum: {
    id: 'tulum',
    name: 'Tulum (Próximamente)',
    state: 'Quintana Roo',
    available: false,
    normativeNote: 'Reglamento Municipal de Protección Civil de Tulum.',
    ocupacionM2PorPersona: 9.3
  }
};

export type ExternalHazardType =
  | 'pin_sucursal'
  | 'riesgo_electrico'
  | 'manifestaciones'
  | 'gas_lp'
  | 'colision';

export interface ExternalHazardMarker {
  id: string;
  type: ExternalHazardType;
  xPct: number; // 0-100
  yPct: number; // 0-100
  label?: string;
}

export interface SatelliteArrow {
  id: string;
  x1Pct: number;
  y1Pct: number;
  x2Pct: number;
  y2Pct: number;
  strokeWidth?: number;
}

export type PlanLayerId =
  | 'salidas_exterior'
  | 'zonas_principales'
  | 'riesgos_internos'
  | 'senalizacion'
  | 'equipos_emergencia'
  | 'evacuacion'
  | 'salidas_emergencia'
  | 'punto_reunion'
  | 'detectores_humo'
  | 'lamparas_emergencia';

export const PLAN_LAYERS: { id: PlanLayerId; label: string; refPage: string }[] = [
  { id: 'salidas_exterior', label: 'Salidas al exterior', refPage: 'Pág. 16' },
  { id: 'zonas_principales', label: 'Zonas principales', refPage: 'Pág. 17' },
  { id: 'riesgos_internos', label: 'Riesgos internos', refPage: 'Pág. 60' },
  { id: 'senalizacion', label: 'Señalización', refPage: 'Pág. 66' },
  { id: 'equipos_emergencia', label: 'Equipos de emergencia', refPage: 'Pág. 71' },
  { id: 'evacuacion', label: 'Rutas de evacuación', refPage: 'Pág. 74' },
  { id: 'salidas_emergencia', label: 'Resaltar salidas de emergencia', refPage: 'Pág. 74–75' },
  { id: 'punto_reunion', label: 'Punto de reunión', refPage: 'Pág. 78' },
  { id: 'detectores_humo', label: 'Detectores de humo', refPage: 'Pág. 79' },
  { id: 'lamparas_emergencia', label: 'Lámparas de emergencia', refPage: 'Pág. 79 bis' }
];

export type PlanElementKind = 'label' | 'arrow' | 'signal' | 'highlight';

export interface PlanPlacedElement {
  id: string;
  layer: PlanLayerId;
  levelIndex: number;
  kind: PlanElementKind;
  xPct: number;
  yPct: number;
  x2Pct?: number;
  y2Pct?: number;
  label?: string;
  area?: string;
  signalType?: string;
  rotation?: number;
  scale?: number;
  linkedInventoryId?: string;
  color?: string;
}

export interface BankPlanLevel {
  id: string;
  name: string;
  imageDataUrl: string;
  width: number;
  height: number;
}

export interface PastedEvidenceImage {
  id: string;
  dataUrl: string;
  label?: string;
  area?: string;
  description?: string;
}

export type BankDocSlotId =
  | 'acta_constitutiva'
  | 'dictamen_electrico'
  | 'dictamen_estructural'
  | 'constancias_capacitacion'
  | 'registro_estatal'
  | 'cedula_simulacro_autoridad'
  | 'cedula_simulacro_interno'
  | 'evidencias_simulacro_interno'
  | 'constancia_simulacro_nacional'
  | 'recarga_extintores'
  | 'planos_arquitectonicos'
  | 'poliza_seguro'
  | 'reporte_fotografico'
  | 'nom_154'
  | 'mantenimiento'
  | 'evidencia_capacitacion';

export const BANK_DOCUMENT_SLOTS: {
  id: BankDocSlotId;
  label: string;
  refPage: string;
  hasExpiry?: boolean;
  insertMode: 'replace_marker' | 'after_cover' | 'append';
}[] = [
  { id: 'acta_constitutiva', label: 'Acta constitutiva', refPage: '23', insertMode: 'replace_marker' },
  { id: 'dictamen_electrico', label: 'Dictamen eléctrico', refPage: '80', hasExpiry: true, insertMode: 'replace_marker' },
  { id: 'dictamen_estructural', label: 'Dictamen estructural', refPage: '81', hasExpiry: true, insertMode: 'replace_marker' },
  { id: 'constancias_capacitacion', label: 'Constancias de capacitación', refPage: '88', hasExpiry: true, insertMode: 'replace_marker' },
  { id: 'registro_estatal', label: 'Registro estatal', refPage: '89', hasExpiry: true, insertMode: 'replace_marker' },
  { id: 'cedula_simulacro_autoridad', label: 'Cédula de simulacro ante la autoridad', refPage: '94', hasExpiry: true, insertMode: 'replace_marker' },
  { id: 'cedula_simulacro_interno', label: 'Cédula de simulacro interno', refPage: '95', hasExpiry: true, insertMode: 'replace_marker' },
  { id: 'evidencias_simulacro_interno', label: 'Evidencias de simulacro interno', refPage: '96', insertMode: 'replace_marker' },
  { id: 'constancia_simulacro_nacional', label: 'Constancia de simulacro nacional', refPage: '97', hasExpiry: true, insertMode: 'replace_marker' },
  { id: 'recarga_extintores', label: 'Recarga de extintores', refPage: '131', hasExpiry: true, insertMode: 'replace_marker' },
  { id: 'planos_arquitectonicos', label: 'Planos arquitectónicos', refPage: '133', insertMode: 'replace_marker' },
  { id: 'poliza_seguro', label: 'Póliza de seguro', refPage: '134', hasExpiry: true, insertMode: 'replace_marker' },
  { id: 'reporte_fotografico', label: 'Reporte fotográfico', refPage: '135', insertMode: 'replace_marker' },
  { id: 'nom_154', label: 'NOM-154', refPage: 'Anexo', insertMode: 'append' },
  { id: 'mantenimiento', label: 'Mantenimiento', refPage: 'Anexo', insertMode: 'append' },
  { id: 'evidencia_capacitacion', label: 'Evidencia capacitación', refPage: 'Anexo', insertMode: 'append' }
];

export interface BankUploadedDocument {
  id: string;
  slotId: BankDocSlotId;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  pageCount?: number;
  needsReview?: boolean;
  // Stored in memory / IndexedDB, optionally referenced by ID
  dataUrl?: string;
}

export interface BankPersonnelMember {
  id: string;
  name: string;
  puesto: string;
  brigadeRole: 'titular' | 'suplente' | 'evacuacion' | 'primeros_auxilios' | 'incendios' | 'multifuncional' | 'complementaria';
  specialtyBrigade?: 'ninguna' | 'evacuacion' | 'busqueda_rescate' | 'primeros_auxilios' | 'incendios';
  officePhone: string;
  authorizedPhone: string;
  sourceEmployeeId?: number;
}

export interface BankExtinguisherItem {
  id: string;
  code: string;
  area: string;
  provider: string;
  agentType: string;
  capacityKg: string;
  rechargeDate: string;
  hydrostaticDate: string;
  status: string;
  photoDataUrl?: string;
  linkedPlanElementId?: string;
}

export interface BankExitDoorItem {
  id: string;
  name: string;
  dimensions: string;
  swingAndType: string;
  signalAndStatus: string;
  photoDataUrl?: string;
}

export interface BankStairItem {
  id: string;
  name: string;
  dimensions: string;
  description: string;
  photoDataUrl?: string;
}

export interface BankSmokeDetectorItem {
  id: string;
  area: string;
  detectorType: string;
  installOrCheckDate: string;
  status: string;
  photoDataUrl?: string;
  linkedPlanElementId?: string;
}

export interface BankSignalInventoryRow {
  id: string;
  typeOrNum: string;
  area: string;
  color: string;
  dimensionsCm: string;
  quantity: string;
  photoDataUrl?: string;
}

export interface BankRiskMatrixRow {
  id: string;
  category: string;
  phenomenon: string;
  selectedValue: string; // e.g. 'Muy bajo' | 'Bajo' | 'Moderado' | 'Alto' | 'Muy alto' OR 'Sí' | 'No'
  preloadedValue: string;
  verifiedByInspector?: boolean;
}

export interface BankInternalRiskItem {
  id: string;
  area: string;
  riskType: string;
  level: string;
  description: string;
}

export interface SimulacroScheduleEntry {
  id: string;
  /** Mes (0 = Enero .. 11 = Diciembre) */
  month: number;
  /** Fecha exacta opcional (YYYY-MM-DD) */
  date?: string;
  /** Tipo de simulacro */
  type: 'interno' | 'autoridad';
  /** Modalidad del ejercicio */
  modality: 'gabinete' | 'general';
  /** Etiqueta o hipótesis opcional */
  label?: string;
}

export interface SimulacroScheduleConfig {
  brigadasMonths: number[];
  gabineteMonths: number[];
  generalMonths: number[];
  entries?: SimulacroScheduleEntry[];
}

export interface EffectiveSimulacroSchedule {
  brigadasMonths: number[];
  gabineteMonths: number[];
  generalMonths: number[];
  /** Unión sin duplicados de simulacros de gabinete y generales (para filas agrupadas en Cronograma de actividades). */
  unionSimulacroMonths: number[];
  entries: SimulacroScheduleEntry[];
  isCustom: boolean;
}

const DEFAULT_SIMULACRO_MONTHS = [2, 5, 8, 11]; // Mar, Jun, Sep, Dic (referencia inicial editable)

function normalizeMonthList(arr?: number[]): number[] {
  if (!Array.isArray(arr)) return [];
  return Array.from(
    new Set(arr.filter((n) => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 11))
  ).sort((a, b) => a - b);
}

/**
 * Fuente única de verdad para la programación manual de simulacros.
 * Nunca lee fechas de cédulas, constancias ni fotografías anexadas.
 */
export function getEffectiveSimulacroSchedule(data: {
  simulacroSchedule?: SimulacroScheduleConfig;
}): EffectiveSimulacroSchedule {
  const cfg = data.simulacroSchedule;
  if (!cfg) {
    return {
      brigadasMonths: [...DEFAULT_SIMULACRO_MONTHS],
      gabineteMonths: [...DEFAULT_SIMULACRO_MONTHS],
      generalMonths: [...DEFAULT_SIMULACRO_MONTHS],
      unionSimulacroMonths: [...DEFAULT_SIMULACRO_MONTHS],
      entries: [],
      isCustom: false
    };
  }
  const entries = Array.isArray(cfg.entries) ? cfg.entries : [];
  const entryGabinete = entries.filter((e) => e.modality === 'gabinete').map((e) => e.month);
  const entryGeneral = entries.filter((e) => e.modality === 'general').map((e) => e.month);

  const brigadasMonths = normalizeMonthList(cfg.brigadasMonths);
  const gabineteMonths = normalizeMonthList([...(cfg.gabineteMonths || []), ...entryGabinete]);
  const generalMonths = normalizeMonthList([...(cfg.generalMonths || []), ...entryGeneral]);
  const unionSimulacroMonths = normalizeMonthList([...gabineteMonths, ...generalMonths]);

  return {
    brigadasMonths,
    gabineteMonths,
    generalMonths,
    unionSimulacroMonths,
    entries,
    isCustom: true
  };
}

export interface BankPIPCData {
  bankId: BankInstitutionId;
  municipalityId: BankMunicipalityId;
  sucursal: string;
  sirh: string;
  ejercicio: string;
  fechaElaboracion: string;
  domicilio: string;
  municipio: string;
  estado: string;
  propietario: string;
  representanteLegal: string;
  responsableElaboracion: string;
  incluirResponsableElaboracion?: boolean;
  razonSocial: string;
  giro: string;
  descripcionActividades: string;
  telefonoInstitucional: string;
  horario: string;
  /** Mes programado para capacitación (0 = Enero .. 11 = Diciembre; por defecto 4 = Mayo). */
  capacitacionMonth?: number;
  /** Programación manual de simulacros (fuente única de verdad para P34 y P93, independiente de evidencias anexas). */
  simulacroSchedule?: SimulacroScheduleConfig;

  // Areas P9
  areas: { id: string; name: string; description: string; active: boolean }[];
  areasAdicionales: string;

  // Inmueble P8, P11, P12, P16
  capacidadMaxima: string;
  capacidadHabitual: string;
  poblacionFija: string;
  poblacionFlotante: string;
  manualCapacidadMaxima?: boolean;
  manualCapacidadHabitual?: boolean;
  manualPoblacionFlotante?: boolean;
  superficieTotal: string;
  superficieConstruida: string;
  numNiveles: string;
  numSalidas: string;
  salidasDescripcion: string;
  escalerasResumen: string;
  escalerasDescripcion: string;
  alarmasP12: string;
  alarmasP16: string;

  // Coordenadas y Maps
  coordsInput: string;
  lat: number;
  lng: number;
  sateliteZoom: number;
  sateliteCenterLat?: number;
  sateliteCenterLng?: number;
  sateliteMapDataUrl?: string;
  nearbySixPlaces: { name: string; category: string }[];
  surroundingRisks: RiskData[];
  /** Override manual sobre la existencia de gasolineras en el entorno (V15 P49); undefined = detección automática */
  hasGasStationRisk?: boolean;
  /** Overrides editables por fila para Riesgos circundantes (V15 P48) */
  extP48SurroundingLevels?: Record<string, 'ninguno' | 'bajo' | 'intermedio' | 'alto'>;
  /** Overrides editables por fila para Riesgos estructurales al exterior (V15 P49) */
  extP49StructuralFlags?: Record<string, boolean>;
  /** Overrides editables por fila para Recursos externos del inmueble (V15 P50) */
  extP50ResourcesFlags?: Record<string, boolean>;
  externalHazardMarkers?: ExternalHazardMarker[];
  surroundingDescription: string;
  colindanciasNote: string;
  croquis200mDataUrl?: string;
  alternateBranchName: string;
  alternateBranchDistance: string;
  alternateBranchAuthorized: boolean;
  alternateBranchAddress?: string;
  alternateBranchPhone?: string;
  alternateBranchTravelTime?: string;
  alternateBranchLat?: number;
  alternateBranchLng?: number;
  alternateBranchPlaceId?: string;
  alternateBranchIsManual?: boolean;
  customAreasConfig?: Array<{ id: string; name: string; description: string; included: boolean }>;
  colindancias?: {
    norte: { tipo?: string; predio: string; giro: string; descripcion: string; riesgo: string };
    sur: { tipo?: string; predio: string; giro: string; descripcion: string; riesgo: string };
    este: { tipo?: string; predio: string; giro: string; descripcion: string; riesgo: string };
    oeste: { tipo?: string; predio: string; giro: string; descripcion: string; riesgo: string };
  };

  // P15 Accesibilidad y P14 Fachada y P10 Evidencia general
  accessibilityArrows: SatelliteArrow[];
  accessibilitySateliteExportUrl?: string;
  calleAcceso1: string;
  calleAcceso2: string;
  calleAcceso1Confirmed: boolean;
  calleAcceso2Confirmed: boolean;
  emergencyAccessNote: string;
  facadeHeading: number;
  facadePitch: number;
  facadePhotoDataUrl?: string;
  surroundingsHeading: number;
  surroundingsLat?: number;
  surroundingsLng?: number;
  surroundingsPhotoDataUrl?: string;
  surroundingsCaption: string;
  generalEvidenceImages: PastedEvidenceImage[];

  // Personal y brigadas (P24, P36, P126)
  brigadeMode: 'multifuncional' | 'independientes';
  titularNombre?: string;
  titularPuesto?: string;
  suplenteNombre?: string;
  suplentePuesto?: string;
  personnel: BankPersonnelMember[];

  // Editor de planos (P16, P17, P60, P66, P71, P74, P78, P79)
  planLevels: BankPlanLevel[];
  planElements: PlanPlacedElement[];
  exportedLayerImages: Partial<Record<PlanLayerId, string>>;

  // Inventarios y fichas (P37, P38, P65, P72-79, P83)
  resourceInventoryRows: { id: string; cantidad: string; equipo: string; ubicacion: string; medida: string; foto?: string }[];
  pastedEvidenceP38: PastedEvidenceImage[];
  signalInventoryRows: BankSignalInventoryRow[];
  instructivosImages: PastedEvidenceImage[];
  extinguishers: BankExtinguisherItem[];
  botiquines: BotiquinesSectionData;
  exitDoors: BankExitDoorItem[];
  exitPhotos?: PastedEvidenceImage[];
  stairsList: BankStairItem[];
  meetingPointLocation: string;
  meetingPointCharacteristics: string;
  meetingPointDimensions: string;
  meetingPointHasSignage?: boolean;
  meetingPointPhotos?: PastedEvidenceImage[];
  hasEmergencyLamps?: boolean;
  emergencyLamps?: Array<{
    id: string;
    code: string;
    area: string;
    lampType: string;
    physicalState: string;
    functioning: string;
    autonomy?: string;
    reviewDate?: string;
    photoDataUrl?: string;
  }>;
  smokeDetectors: BankSmokeDetectorItem[];
  smokeDetectorPhotos?: PastedEvidenceImage[];
  extinguisherPhotos?: PastedEvidenceImage[];
  extinguisherProvider?: string;
  idEquipmentLocation: string;
  idEquipmentItems?: { id: string; item: string; quantity: string; status?: string }[];
  idEquipmentPhotos: PastedEvidenceImage[];
  /** Permite omitir la evidencia fotográfica del equipo de identificación en el PDF conservando la ubicación de resguardo. */
  includeIdEquipmentPhotos?: boolean;

  // Matrices y riesgo incendio (P45-46, P54-55, P60)
  naturalMatrices: BankRiskMatrixRow[];
  anthropogenicMatrices: BankRiskMatrixRow[];
  fireGasLiters: string;
  fireFlammableLiqLiters: string;
  fireCombustibleLiqLiters: string;
  fireSolidsKg: string;
  firePyrophoricKg: string;
  fireRiskGrade: 'Ordinario' | 'Alto';
  fireSolidsBreakdown?: FireSolidsBreakdown;
  fireSolidsIsEstimate?: boolean;
  fireSolidsMethod?: 'global_20kg_m2' | 'desglose_personal' | 'confirmado';
  fireLiquidsConfirmed?: boolean;
  fireConstructiveNote?: string;
  firePreventiveNotes?: string;
  polizaSeguroVencimiento?: string;
  internalRisks: BankInternalRiskItem[];

  // Simulacro interno P96
  internalDrillPhotos: PastedEvidenceImage[];
  includeInternalDrillPhotos?: boolean;

  // Documentos y anexos
  documents: BankUploadedDocument[];
  disabledDocumentSlots?: BankDocSlotId[];
}

export const DEFAULT_BANK_EXIT_DOORS: BankExitDoorItem[] = [
  {
    id: 'exit-principal',
    name: 'Salida Principal',
    dimensions: '2.20 m de alto × 1.80 m de ancho',
    swingAndType: 'Acceso principal / Fachada de la sucursal',
    signalAndStatus: 'Puerta principal de acceso y evacuación hacia el exterior, debidamente señalizada.'
  },
  {
    id: 'exit-pasillos',
    name: 'Salida Pasillos Internos',
    dimensions: '2.10 m de alto × 0.90 m (90 cm) de ancho',
    swingAndType: 'Pasillos internos',
    signalAndStatus: 'Puerta interior ubicada en pasillos internos sobre ruta de evacuación.'
  }
];

export const DEFAULT_BANK_INTERNAL_RISKS: BankInternalRiskItem[] = [
  {
    id: 'int-comedor',
    area: 'Comedor',
    riskType: 'Eléctrico / Incendio (electrodomésticos)',
    level: 'Medio',
    description:
      'Uso de horno de microondas, cafetera y refrigerador; revisar clavijas y contactos, evitar multicontactos sobrecargados, desconectar equipos al cierre y mantener extintor accesible.'
  },
  {
    id: 'int-site',
    area: 'Site (Zona de Comunicaciones)',
    riskType: 'Eléctrico / Incendio por sobrecalentamiento',
    level: 'Alto',
    description:
      'Concentración de racks, servidores, UPS y cableado energizado; mantener climatización continua, orden de cableado, libre de papelería o combustibles y cobertura con detector de humo y extintor.'
  },
  {
    id: 'int-tableros',
    area: 'Tableros Eléctricos',
    riskType: 'Eléctrico / Cortocircuito o arco eléctrico',
    level: 'Alto',
    description:
      'Concentración de interruptores termomagnéticos y acometida; conservar tapas cerradas, señalética de riesgo eléctrico visible, área despejada (mín. 1 m) y prohibido almacenar materiales combustibles.'
  }
];

export const DEFAULT_NATURAL_MATRICES: BankRiskMatrixRow[] = [
  { id: 'nat-1', category: 'Origen geológico', phenomenon: 'Sismos / inestabilidad de suelos', selectedValue: 'Muy bajo', preloadedValue: 'Muy bajo' },
  { id: 'nat-2', category: 'Origen geológico', phenomenon: 'Hundimientos o kársticos', selectedValue: 'Bajo', preloadedValue: 'Bajo' },
  { id: 'nat-3', category: 'Origen hidrometeorológico', phenomenon: 'Ciclones tropicales y huracanes', selectedValue: 'Alto', preloadedValue: 'Alto' },
  { id: 'nat-4', category: 'Origen hidrometeorológico', phenomenon: 'Lluvias intensas e inundaciones pluviales', selectedValue: 'Moderado', preloadedValue: 'Moderado' },
  { id: 'nat-5', category: 'Origen hidrometeorológico', phenomenon: 'Vientos fuertes y tormentas eléctricas', selectedValue: 'Moderado', preloadedValue: 'Moderado' },
  { id: 'nat-6', category: 'Origen hidrometeorológico', phenomenon: 'Olas de calor', selectedValue: 'Alto', preloadedValue: 'Alto' },
  { id: 'nat-7', category: 'Origen hidrometeorológico', phenomenon: 'Sequías', selectedValue: 'Moderado', preloadedValue: 'Moderado' }
];

export const DEFAULT_ANTHROPOGENIC_MATRICES: BankRiskMatrixRow[] = [
  { id: 'ant-1', category: 'Origen químico-tecnológico', phenomenon: 'Incendios', selectedValue: 'Sí', preloadedValue: 'Sí' },
  { id: 'ant-2', category: 'Origen químico-tecnológico', phenomenon: 'Explosiones', selectedValue: 'Sí', preloadedValue: 'Sí' },
  { id: 'ant-3', category: 'Origen químico-tecnológico', phenomenon: 'Materiales peligrosos almacenados en el banco', selectedValue: 'No', preloadedValue: 'No' },
  { id: 'ant-4', category: 'Origen químico-tecnológico', phenomenon: 'Electrocución', selectedValue: 'Sí', preloadedValue: 'Sí' },
  { id: 'ant-5', category: 'Origen sanitario-ecológico', phenomenon: 'Epidemias', selectedValue: 'Sí', preloadedValue: 'Sí' },
  { id: 'ant-6', category: 'Origen sanitario-ecológico', phenomenon: 'Urgencias médicas', selectedValue: 'Sí', preloadedValue: 'Sí' },
  { id: 'ant-7', category: 'Origen socio-organizativo', phenomenon: 'Robo, asalto o amenaza', selectedValue: 'Sí', preloadedValue: 'Sí' },
  { id: 'ant-8', category: 'Origen socio-organizativo', phenomenon: 'Concentración masiva / disturbios', selectedValue: 'Sí', preloadedValue: 'Sí' },
  { id: 'ant-9', category: 'Origen socio-organizativo', phenomenon: 'Interrupción de servicios básicos / fallas TI', selectedValue: 'Sí', preloadedValue: 'Sí' }
];

export function classifyUploadedBankDocument(fileName: string): BankDocSlotId {
  const n = fileName.toLowerCase();
  if (/acta/.test(n)) return 'acta_constitutiva';
  if (/el[eé]ctric/.test(n)) return 'dictamen_electrico';
  if (/estructural/.test(n)) return 'dictamen_estructural';
  if (/constancia.*cap|dc3|capacit/.test(n)) return 'constancias_capacitacion';
  if (/registro/.test(n)) return 'registro_estatal';
  if (/simulacro.*autorid|autorid.*simulacro/.test(n)) return 'cedula_simulacro_autoridad';
  if (/simulacro.*nacional|nacional.*simulacro/.test(n)) return 'constancia_simulacro_nacional';
  if (/evidencia.*simulacro|simulacro.*foto/.test(n)) return 'evidencias_simulacro_interno';
  if (/simulacro/.test(n)) return 'cedula_simulacro_interno';
  if (/extintor|recarga/.test(n)) return 'recarga_extintores';
  if (/nom[-_\s]*154/.test(n)) return 'nom_154';
  if (/mantenimiento/.test(n)) return 'mantenimiento';
  if (/evidencia.*capacitaci/.test(n)) return 'evidencia_capacitacion';
  if (/plano/.test(n)) return 'planos_arquitectonicos';
  if (/p[oó]liza|seguro/.test(n)) return 'poliza_seguro';
  if (/reporte.*foto|fotogr/.test(n)) return 'reporte_fotografico';
  return 'reporte_fotografico';
}

export function createDefaultBankPIPCData(
  docInfo?: DocumentInfo | null,
  employees: Employee[] = []
): BankPIPCData {
  const profile = BANK_PROFILES.banamex;
  const munProfile = MUNICIPALITY_PROFILES.merida;
  const rawName = (docInfo?.commercial_name || '').trim();
  const sirhMatch = rawName.match(/SIRH\s*([A-Z0-9-]+)/i);
  const sirh = sirhMatch ? sirhMatch[1] : '';
  const sucursalClean = rawName
    .replace(/^BANAMEX\s*/i, '')
    .replace(/^SUC\.?\s*/i, '')
    .replace(/SIRH\s*[A-Z0-9-]+/i, '')
    .trim();

  const addrBase = (docInfo?.address || '').split(/\s*\|\s*/)[0]?.trim() || '';
  const todayStr = new Date().toLocaleDateString('es-MX', {
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  });

  const personnel: BankPersonnelMember[] = (employees || []).map((emp, idx) => ({
    id: `pers-${emp.id || idx}-${Date.now()}`,
    name: emp.name || '',
    puesto: emp.role || 'EMPLEADO',
    brigadeRole:
      idx === 0
        ? 'titular'
        : idx === 1
          ? 'suplente'
          : /evac/i.test(emp.brigade || '')
            ? 'evacuacion'
            : /aux/i.test(emp.brigade || '')
              ? 'primeros_auxilios'
              : /incen/i.test(emp.brigade || '')
                ? 'incendios'
                : 'multifuncional',
    officePhone: profile.telefonoInstitucional,
    authorizedPhone: profile.telefonoInstitucional,
    sourceEmployeeId: emp.id
  }));

  return {
    bankId: 'banamex',
    municipalityId: 'merida',
    sucursal: sucursalClean,
    sirh,
    ejercicio: String(new Date().getFullYear() >= 2026 ? new Date().getFullYear() : 2026),
    fechaElaboracion: todayStr,
    domicilio: addrBase,
    municipio: munProfile.name,
    estado: munProfile.state,
    propietario: '',
    representanteLegal: profile.representanteLegalDefault,
    responsableElaboracion: profile.responsableElaboracionDefault,
    incluirResponsableElaboracion: false,
    razonSocial: profile.razonSocial,
    giro: profile.giro,
    descripcionActividades: profile.descripcionActividades,
    telefonoInstitucional: profile.telefonoInstitucional,
    horario: profile.horario,

    areas: profile.areasBase.map((a) => ({ ...a })),
    areasAdicionales: '',

    capacidadMaxima: String(Number(docInfo?.usuarios || 10) + Number(docInfo?.visitantes || 20)),
    capacidadHabitual: String(Number(docInfo?.usuarios || 10) + Math.round(Number(docInfo?.visitantes || 20) * 0.6)),
    poblacionFija: String(docInfo?.usuarios || employees.length || 8),
    poblacionFlotante: String(docInfo?.visitantes || 20),
    superficieTotal: '',
    superficieConstruida: '',
    numNiveles: String(docInfo?.superiores || '1'),
    numSalidas: '1',
    salidasDescripcion: '1 puerta principal abatible hacia el exterior sobre fachada principal.',
    escalerasResumen: 'No aplica (inmueble de un nivel)',
    escalerasDescripcion: 'No aplica; la sucursal opera en planta baja sin desniveles operativos.',
    alarmasP12: profile.alarmasP12Default,
    alarmasP16: profile.alarmasP16Default,

    coordsInput: '',
    lat: 20.96737,
    lng: -89.592586,
    sateliteZoom: 18,
    nearbySixPlaces: [],
    surroundingRisks: [],
    externalHazardMarkers: [],
    surroundingDescription: '',
    colindanciasNote: '',
    alternateBranchName: '',
    alternateBranchDistance: '',
    alternateBranchAuthorized: false,

    accessibilityArrows: [],
    calleAcceso1: '',
    calleAcceso2: '',
    calleAcceso1Confirmed: false,
    calleAcceso2Confirmed: false,
    emergencyAccessNote: profile.emergencyAccessNoteDefault,
    facadeHeading: 0,
    facadePitch: 0,
    surroundingsHeading: 90,
    surroundingsCaption: profile.surroundingsCaptionDefault,
    generalEvidenceImages: [],

    brigadeMode: 'multifuncional',
    personnel,

    planLevels: [],
    planElements: [],
    exportedLayerImages: {},

    resourceInventoryRows: [],
    pastedEvidenceP38: [],
    signalInventoryRows: [],
    instructivosImages: [],
    extinguishers: [],
    botiquines: { items: [] },
    exitDoors: DEFAULT_BANK_EXIT_DOORS.map((d) => ({ ...d })),
    exitPhotos: [],
    stairsList: [],
    meetingPointLocation: '',
    meetingPointCharacteristics: '',
    meetingPointDimensions: '',
    meetingPointPhotos: [],
    smokeDetectors: [],
    smokeDetectorPhotos: [],
    extinguisherPhotos: [],
    extinguisherProvider: '',
    idEquipmentLocation: '',
    idEquipmentItems: [],
    idEquipmentPhotos: [],

    naturalMatrices: DEFAULT_NATURAL_MATRICES.map((r) => ({ ...r })),
    anthropogenicMatrices: DEFAULT_ANTHROPOGENIC_MATRICES.map((r) => ({ ...r })),
    fireGasLiters: '0',
    fireFlammableLiqLiters: '10',
    fireCombustibleLiqLiters: '250',
    fireSolidsKg: '350',
    firePyrophoricKg: '0',
    fireRiskGrade: 'Ordinario',
    internalRisks: DEFAULT_BANK_INTERNAL_RISKS.map((r) => ({ ...r })),

    internalDrillPhotos: [],
    includeInternalDrillPhotos: true,
    documents: []
  };
}

export interface BankValidationIssue {
  severity: 'error' | 'warning';
  section: string;
  message: string;
}

export function validateBankPIPCData(data: BankPIPCData): BankValidationIssue[] {
  const issues: BankValidationIssue[] = [];

  if (!data.sucursal.trim()) {
    issues.push({ severity: 'error', section: '1. Datos generales', message: 'Falta el nombre de la sucursal.' });
  }
  if (!data.sirh.trim()) {
    issues.push({ severity: 'error', section: '1. Datos generales', message: 'Falta el identificador SIRH.' });
  }
  if (!data.domicilio.trim()) {
    issues.push({ severity: 'error', section: '1. Datos generales', message: 'Falta el domicilio completo.' });
  }
  if (!data.propietario.trim()) {
    issues.push({ severity: 'warning', section: '1. Datos generales', message: 'Falta el propietario del inmueble.' });
  }

  const supTotal = parseFloat(data.superficieTotal);
  const supConst = parseFloat(data.superficieConstruida);
  if (!supTotal || !supConst) {
    issues.push({ severity: 'error', section: '2. Inmueble', message: 'Captura superficie total y construida.' });
  } else if (supConst > supTotal) {
    issues.push({
      severity: 'warning',
      section: '2. Inmueble',
      message: 'La superficie construida supera la superficie total; verifica los metros cuadrados.'
    });
  }

  const capMax = parseInt(data.capacidadMaxima, 10) || 0;
  const popSum = (parseInt(data.poblacionFija, 10) || 0) + (parseInt(data.poblacionFlotante, 10) || 0);
  if (capMax > 0 && popSum > capMax) {
    issues.push({
      severity: 'warning',
      section: '2. Inmueble',
      message: 'La suma de población fija + flotante excede la capacidad máxima registrada.'
    });
  }

  if (!data.alarmasP12.trim() || !data.alarmasP16.trim()) {
    issues.push({
      severity: 'warning',
      section: '2. Inmueble',
      message: 'Revisa las descripciones de alarmas (Pág. 12 y Pág. 16).'
    });
  }

  if (data.nearbySixPlaces.length === 0 || data.surroundingRisks.length === 0) {
    issues.push({
      severity: 'warning',
      section: '3. Maps y riesgos',
      message: 'Consulta los 6 establecimientos cercanos y riesgos circundantes (>=200 m) con las coordenadas.'
    });
  }

  if (!data.calleAcceso1Confirmed) {
    issues.push({
      severity: 'warning',
      section: '4. Accesibilidad',
      message: 'Confirma al menos la calle de acceso principal y exporta el mapa con flechas rojas.'
    });
  }
  if (!data.facadePhotoDataUrl) {
    issues.push({ severity: 'warning', section: '4. Accesibilidad', message: 'Falta la fotografía exterior (fachada).' });
  }
  if (data.personnel.length === 0) {
    issues.push({ severity: 'error', section: '5. Personal y brigadas', message: 'No hay personal ni brigadistas registrados.' });
  }
  if (data.planLevels.length === 0) {
    issues.push({ severity: 'warning', section: '6. Planos y croquis', message: 'No se ha cargado el plano arquitectónico de la sucursal.' });
  }

  const exitArrowsCount = data.planElements.filter(
    (el) => el.layer === 'salidas_exterior' && el.kind === 'arrow'
  ).length;
  const declaredExits = parseInt(data.numSalidas, 10) || 0;
  if (declaredExits > 0 && exitArrowsCount > 0 && exitArrowsCount !== declaredExits) {
    issues.push({
      severity: 'warning',
      section: '6. Planos y croquis',
      message: `Declaraste ${declaredExits} salida(s), pero colocaste ${exitArrowsCount} flecha(s) en la capa de salidas.`
    });
  }

  const reviewDocs = data.documents.filter((d) => d.needsReview);
  if (reviewDocs.length > 0) {
    issues.push({
      severity: 'warning',
      section: '10. Documentos y anexos',
      message: `Hay ${reviewDocs.length} documento(s) marcados para revisión de vigencia.`
    });
  }

  // Verificar si algún archivo cargado menciona otro SIRH distinto al actual
  if (data.sirh.trim()) {
    const cleanSirh = data.sirh.trim().toLowerCase();
    for (const docItem of data.documents) {
      const m = docItem.fileName.match(/sirh[\s_-]*([a-z0-9-]+)/i);
      if (m && m[1].toLowerCase() !== cleanSirh) {
        issues.push({
          severity: 'warning',
          section: '10. Documentos y anexos',
          message: `El archivo "${docItem.fileName}" parece corresponder a otro SIRH (${m[1]}).`
        });
      }
    }
  }

  return issues;
}

export function duplicateBankPIPCForNewYear(
  source: BankPIPCData,
  nextEjercicio: string
): BankPIPCData {
  const expirySlots = new Set(
    BANK_DOCUMENT_SLOTS.filter((s) => s.hasExpiry).map((s) => s.id)
  );
  return {
    ...source,
    ejercicio: nextEjercicio,
    fechaElaboracion: new Date().toLocaleDateString('es-MX', {
      day: 'numeric',
      month: 'long',
      year: 'numeric'
    }),
    documents: source.documents.map((d) => ({
      ...d,
      needsReview: expirySlots.has(d.slotId) ? true : d.needsReview
    }))
  };
}

const BANK_STORAGE_PREFIX = 'pipc_bank_v1_';

export function loadBankPIPCFromLocal(docId?: number | string | null): BankPIPCData | null {
  if (!docId) return null;
  try {
    const raw = localStorage.getItem(`${BANK_STORAGE_PREFIX}${docId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.bankId) return parsed as BankPIPCData;
  } catch {
    // ignore
  }
  return null;
}

/**
 * Guarda metadatos estructurados localmente (omitiendo binarios pesados de PDFs para no saturar localStorage).
 */
export function saveBankPIPCToLocal(
  docId: number | string | null | undefined,
  data: BankPIPCData
): void {
  if (!docId) return;
  try {
    const slim: BankPIPCData = {
      ...data,
      documents: (data.documents || []).map((d) => ({
        ...d,
        dataUrl: undefined
      }))
    };
    localStorage.setItem(`${BANK_STORAGE_PREFIX}${docId}`, JSON.stringify(slim));
  } catch {
    // ignore quota errors
  }
  scheduleSaveBankPIPCToServer(docId, data);
}

const bankSaveTimers = new Map<string, ReturnType<typeof setTimeout>>();

export function scheduleSaveBankPIPCToServer(
  docId: number | string,
  data: BankPIPCData
): void {
  if (typeof window === 'undefined') return;
  const key = String(docId);
  const prev = bankSaveTimers.get(key);
  if (prev) clearTimeout(prev);
  const timer = setTimeout(async () => {
    bankSaveTimers.delete(key);
    try {
      const slim: BankPIPCData = {
        ...data,
        documents: (data.documents || []).map((d) => ({ ...d, dataUrl: undefined }))
      };
      await fetch(`/api/documents/${encodeURIComponent(key)}/bank-pipc`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: slim })
      });
    } catch {
      // ignore offline errors
    }
  }, 1000);
  bankSaveTimers.set(key, timer);
}

export async function fetchBankPIPCFromServer(
  docId: number | string | null | undefined
): Promise<BankPIPCData | null> {
  if (!docId || typeof window === 'undefined') return null;
  try {
    const res = await fetch(`/api/documents/${encodeURIComponent(String(docId))}/bank-pipc`);
    if (!res.ok) return null;
    const json = await res.json();
    if (json?.data && json.data.bankId) {
      return json.data as BankPIPCData;
    }
  } catch {
    // ignore
  }
  return null;
}

const GOOGLE_TYPE_ES: Record<string, string> = {
  restaurant: 'Restaurante — Establecimiento de preparación y venta de alimentos.',
  fast_food_restaurant: 'Restaurante de comida rápida — Preparación de alimentos con equipos térmicos.',
  cafe: 'Cafetería — Expendio de bebidas y alimentos ligeros.',
  coffee_shop: 'Cafetería — Expendio de bebidas y alimentos ligeros.',
  ice_cream_shop: 'Nevería / Heladería — Venta de postres y bebidas frías.',
  meal_takeaway: 'Comida para llevar — Preparación y despacho de alimentos.',
  bakery: 'Panadería — Elaboración y venta de pan y repostería.',
  bar: 'Bar / Cantina — Expendio de bebidas con servicio al público.',
  bank: 'Institución bancaria — Servicios financieros y atención a clientes.',
  atm: 'Cajero automático — Terminal de autoservicio bancario.',
  pharmacy: 'Farmacia — Venta de medicamentos y productos de salud.',
  hospital: 'Hospital / Clínica — Atención médica y servicios de urgencias.',
  doctor: 'Consultorio médico — Atención clínica ambulatoria.',
  dentist: 'Consultorio dental — Servicios odontológicos.',
  veterinary_care: 'Veterinaria — Atención clínica para mascotas.',
  gas_station: 'Gasolinera — Estación de servicio y despacho de combustibles.',
  convenience_store: 'Tienda de conveniencia — Venta minorista de abarrotes.',
  supermarket: 'Supermercado — Tienda de autoservicio y víveres.',
  grocery_or_supermarket: 'Tienda de abarrotes / Supermercado — Venta de víveres.',
  shopping_mall: 'Centro comercial — Plaza con locales comerciales y afluencia pública.',
  department_store: 'Tienda departamental — Comercio de artículos variados.',
  clothing_store: 'Tienda de ropa — Venta minorista de prendas de vestir.',
  shoe_store: 'Zapatería — Venta de calzado al público.',
  jewelry_store: 'Joyería — Comercio minorista de joyería y relojería.',
  book_store: 'Librería / Papelería — Venta de libros y artículos de oficina.',
  pet_store: 'Tienda de mascotas — Venta de alimento y accesorios para mascotas.',
  liquor_store: 'Vinatería / Licorería — Expendio de bebidas alcohólicas.',
  hardware_store: 'Ferretería — Venta de herramientas y materiales.',
  electronics_store: 'Tienda de electrónica — Venta de equipos electrónicos.',
  furniture_store: 'Mueblería — Exhibición y venta de mobiliario.',
  home_goods_store: 'Artículos para el hogar — Comercio minorista.',
  store: 'Comercio / Local comercial — Venta de productos al público.',
  lodging: 'Hotel / Hospedaje — Alojamiento temporal de huéspedes.',
  school: 'Escuela / Centro educativo — Impartición de enseñanza.',
  university: 'Universidad — Institución de educación superior.',
  church: 'Templo / Centro religioso — Reunión de feligreses.',
  gym: 'Gimnasio — Centro de acondicionamiento físico.',
  beauty_salon: 'Salón de belleza — Servicios de estética personal.',
  hair_care: 'Estética / Peluquería — Servicios de cuidado personal.',
  car_repair: 'Taller mecánico — Mantenimiento y reparación automotriz.',
  car_wash: 'Autolavado — Servicio de limpieza vehicular.',
  parking: 'Estacionamiento — Resguardo temporal de vehículos.',
  office: 'Oficinas — Actividades administrativas y atención corporativa.',
  local_government_office: 'Oficina gubernamental — Atención ciudadana y trámites.',
  post_office: 'Oficina postal — Servicios de mensajería y paquetería.',
  police: 'Seguridad pública — Estación o módulo policial.',
  fire_station: 'Estación de bomberos — Atención a emergencias contra incendio.',
  park: 'Parque / Área verde — Espacio público recreativo.',
  real_estate_agency: 'Inmobiliaria — Gestión y venta de bienes raíces.',
  insurance_agency: 'Aseguradora — Venta y gestión de pólizas de seguro.',
  accounting: 'Despacho contable — Servicios administrativos y fiscales.',
  lawyer: 'Despacho jurídico — Servicios legales y asesoría.',
  travel_agency: 'Agencia de viajes — Servicios turísticos y reservaciones.',
  laundry: 'Lavandería — Servicio de lavado y planchado de ropa.'
};

export function translatePlaceToSpanishCategory(
  types?: string[],
  fallbackType?: string,
  placeName?: string
): string {
  const candidates = [...(types || []), ...(fallbackType ? [fallbackType] : [])]
    .map((t) => String(t || '').toLowerCase().trim())
    .filter((t) => t && t !== 'point_of_interest' && t !== 'establishment');

  for (const c of candidates) {
    if (GOOGLE_TYPE_ES[c]) return GOOGLE_TYPE_ES[c];
  }
  const combined = `${candidates.join(' ')} ${(placeName || '').toLowerCase()}`;
  if (/oxxo|7-eleven|extra|super|abarr|mini/.test(combined)) {
    return 'Tienda de conveniencia — Comercio minorista de abarrotes y bebidas.';
  }
  if (/farmac|similares|del ahorro|benavides|yza/.test(combined)) {
    return 'Farmacia — Venta de medicamentos y productos de salud.';
  }
  if (/banamex|bbva|santander|hsbc|scotiabank|banorte|banco/.test(combined)) {
    return 'Institución bancaria — Servicios financieros y atención al público.';
  }
  if (/restaur|taquer|caf|pizza|burger|comida|cocina/.test(combined)) {
    return 'Restaurante / Alimentos — Preparación y venta de alimentos.';
  }
  if (/gasolin|pemex|bp|shell|mobil/.test(combined)) {
    return 'Gasolinera — Estación de servicio y despacho de combustibles.';
  }
  if (/hotel|posada|hostal/.test(combined)) {
    return 'Hotel / Hospedaje — Alojamiento temporal de huéspedes.';
  }
  return 'Comercio / Servicio — Establecimiento comercial o de atención al público.';
}

/**
 * Parámetros internos de referencia para la estimación automática del riesgo de incendio
 * en sucursales bancarias (sin constituir inventario físicamente verificado ni coeficiente normativo).
 * - Superficie construida: capturada por el usuario.
 * - Gases inflamables: 0 L (perfil bancario sin instalaciones ni almacenamiento de gases inflamables).
 * - Líquidos inflamables: 10 L (insumos de limpieza, desinfección y mantenimiento).
 * - Líquidos combustibles: 250 L (combustible de referencia para planta de emergencia diésel).
 * - Sólidos combustibles: 12 kg/m² (mobiliario administrativo y de atención, archivo, papelería,
 *   cartón, plásticos, textiles, equipos electrónicos, cableado, almacenamiento y comedor).
 * - Materiales pirofóricos y explosivos: 0 kg.
 */
export const BANK_SOLIDS_PRELIMINARY_KG_PER_M2 = 12;
export const BANK_DEFAULT_GAS_LITERS = 0;
export const BANK_DEFAULT_FLAMMABLE_LIQ_LITERS = 10;
export const BANK_DEFAULT_COMBUSTIBLE_LIQ_LITERS = 250;
export const BANK_DEFAULT_PYROPHORIC_KG = 0;

/**
 * Estima de forma determinística los litros de líquidos inflamables de referencia
 * (limpieza, desinfección y mantenimiento) según la superficie construida (m²).
 * Ej.: <250 m² → 6 L, 250–449 → 8 L, 450–649 → 10 L, 650–849 → 12 L, 850–1,099 → 14 L, >=1,100 → 16 L.
 */
export function computeDefaultFlammableLiqLiters(m2Input: string | number): number {
  const m2 = Math.max(0, parseFloat(String(m2Input || '0').replace(/,/g, '')) || 0);
  if (m2 <= 0) return BANK_DEFAULT_FLAMMABLE_LIQ_LITERS;
  if (m2 < 250) return 6;
  if (m2 < 450) return 8;
  if (m2 < 650) return 10;
  if (m2 < 850) return 12;
  if (m2 < 1100) return 14;
  return 16;
}

export type FireSolidsMethod = 'global_20kg_m2' | 'desglose_personal' | 'confirmado';

export interface FireSolidsBreakdown {
  personalMobiliarioKg: number; // 60 kg por trabajador (ref. NOM-002-STPS-2010 oficinas)
  atencionYSalaEsperaKg: number; // Mobiliario atención a clientes, sillones y sillas de espera
  archivosYPapeleriaKg: number; // Archivos, expedientes y papelería bancaria
  cartonEquiposCableadoKg: number; // Cartón, embalajes, equipos electrónicos y cableado
  divisionesAcabadosTextilesKg: number; // Divisiones, acabados combustibles, plásticos y textiles
}

export interface BankFireRiskEvaluation {
  status: 'Ordinario' | 'Alto' | 'Pendiente';
  m2: number;
  gas: number;
  flamm: number;
  comb: number;
  solids: number;
  pyro: number;
  ratioGas: number;
  ratioFlamm: number;
  ratioComb: number;
  ratioSolids: number;
  formulaResult: number; // Sin redondear antes de comparar >= 1
  densidadCombustibles: number; // solidosCombustibles / superficieConstruida (kg/m²)
  preventiveWarning80: boolean; // true cuando formulaResult >= 0.80 (advertencia preventiva independiente)
  reasons: string[];
  missingFields: string[];
  isEstimateSolids: boolean;
  solidsMethod: FireSolidsMethod;
  liquidsConfirmed: boolean;
}

export function computeBankSolidsGlobalEstimate(
  m2Input: string | number,
  kgPerM2 = BANK_SOLIDS_PRELIMINARY_KG_PER_M2
): number {
  const m2 = Math.max(0, parseFloat(String(m2Input || '0').replace(/,/g, '')) || 0);
  return m2 > 0 ? m2 * kgPerM2 : 0;
}

export function computeBankSolidsEstimate(
  m2Input: string | number,
  workersCount: number
): { breakdown: FireSolidsBreakdown; totalKg: number } {
  const m2 = Math.max(0, parseFloat(String(m2Input || '0').replace(/,/g, '')) || 0);
  const w = Math.max(0, Math.floor(workersCount || 0));
  const personalMobiliarioKg = w * 60;
  const atencionYSalaEsperaKg = m2 > 0 ? Math.round(m2 * 1.8) : 0;
  const archivosYPapeleriaKg = m2 > 0 ? Math.round(m2 * 2.2) : 0;
  const cartonEquiposCableadoKg = m2 > 0 ? Math.round(m2 * 1.2) : 0;
  const divisionesAcabadosTextilesKg = m2 > 0 ? Math.round(m2 * 1.0) : 0;
  const totalKg =
    personalMobiliarioKg +
    atencionYSalaEsperaKg +
    archivosYPapeleriaKg +
    cartonEquiposCableadoKg +
    divisionesAcabadosTextilesKg;
  return {
    breakdown: {
      personalMobiliarioKg,
      atencionYSalaEsperaKg,
      archivosYPapeleriaKg,
      cartonEquiposCableadoKg,
      divisionesAcabadosTextilesKg
    },
    totalKg
  };
}

function parseOptionalNonNeg(val: unknown): number | null {
  const s = String(val ?? '').trim();
  if (s === '') return null;
  const n = parseFloat(s.replace(/,/g, ''));
  if (isNaN(n) || n < 0) return null;
  return n;
}

/**
 * Evaluación normativa exacta NOM-002-STPS-2010, Apéndice A (Tabla A.1, A.1.3 y A.1.4).
 * No redondea el resultado antes de determinar la clasificación.
 */
export function computeBankFireRiskEvaluation(params: {
  superficieConstruida: string | number;
  fireGasLiters: string | number;
  fireFlammableLiqLiters: string | number;
  fireCombustibleLiqLiters: string | number;
  fireSolidsKg: string | number;
  firePyrophoricKg: string | number;
  fireSolidsIsEstimate?: boolean;
  fireSolidsMethod?: FireSolidsMethod;
  fireLiquidsConfirmed?: boolean;
}): BankFireRiskEvaluation {
  const m2 = parseOptionalNonNeg(params.superficieConstruida) ?? 0;
  const gasOpt = parseOptionalNonNeg(params.fireGasLiters);
  const flammOpt = parseOptionalNonNeg(params.fireFlammableLiqLiters);
  const combOpt = parseOptionalNonNeg(params.fireCombustibleLiqLiters);
  const solidsOpt = parseOptionalNonNeg(params.fireSolidsKg);
  const pyroOpt = parseOptionalNonNeg(params.firePyrophoricKg);

  const missingFields: string[] = [];
  if (m2 <= 0) missingFields.push('Superficie construida');
  if (gasOpt === null) missingFields.push('Gases inflamables');
  if (pyroOpt === null) missingFields.push('Materiales pirofóricos y explosivos');

  const isEstimateSolids =
    params.fireSolidsMethod === 'confirmado'
      ? false
      : params.fireSolidsIsEstimate !== false;
  const solidsMethod: FireSolidsMethod =
    params.fireSolidsMethod || (isEstimateSolids ? 'global_20kg_m2' : 'confirmado');
  const liquidsConfirmed = Boolean(params.fireLiquidsConfirmed);

  // Priorizar inventarios documentados; si no están confirmados y el campo está vacío o en 0,
  // aplicar automáticamente los parámetros internos de referencia del perfil bancario.
  const gas = gasOpt ?? BANK_DEFAULT_GAS_LITERS;
  const autoFlamm = computeDefaultFlammableLiqLiters(m2);
  const flamm = flammOpt !== null && flammOpt > 0 ? flammOpt : autoFlamm;
  const comb =
    combOpt !== null && combOpt > 0
      ? combOpt
      : BANK_DEFAULT_COMBUSTIBLE_LIQ_LITERS;
  const solids =
    solidsMethod === 'confirmado' && solidsOpt !== null
      ? solidsOpt
      : solidsMethod === 'desglose_personal' && solidsOpt !== null
      ? solidsOpt
      : m2 > 0
      ? m2 * BANK_SOLIDS_PRELIMINARY_KG_PER_M2
      : solidsOpt ?? 0;
  const pyro = pyroOpt ?? BANK_DEFAULT_PYROPHORIC_KG;

  if (solidsMethod === 'confirmado' && solidsOpt === null) {
    missingFields.push('Sólidos combustibles');
  }

  const ratioGas = gas / 3000;
  const ratioFlamm = flamm / 1400;
  const ratioComb = comb / 2000;
  const ratioSolids = solids / 15000;
  const formulaResult = ratioGas + ratioFlamm + ratioComb + ratioSolids;
  const densidadCombustibles = m2 > 0 ? solids / m2 : 0;
  const preventiveWarning80 = formulaResult >= 0.8;

  if (missingFields.length > 0) {
    return {
      status: 'Pendiente',
      m2,
      gas,
      flamm,
      comb,
      solids,
      pyro,
      ratioGas,
      ratioFlamm,
      ratioComb,
      ratioSolids,
      formulaResult,
      densidadCombustibles,
      preventiveWarning80,
      reasons: [],
      missingFields,
      isEstimateSolids,
      solidsMethod,
      liquidsConfirmed
    };
  }

  const reasons: string[] = [];
  if (m2 >= 3000) reasons.push(`Superficie construida (${m2.toLocaleString('es-MX')} m²) >= 3,000 m²`);
  if (formulaResult >= 1) reasons.push(`Resultado de la fórmula (${formulaResult.toFixed(4)}) >= 1`);
  if (pyro > 0) reasons.push(`Presencia de materiales pirofóricos o explosivos (${pyro} kg > 0)`);

  const status: 'Ordinario' | 'Alto' = reasons.length > 0 ? 'Alto' : 'Ordinario';

  return {
    status,
    m2,
    gas,
    flamm,
    comb,
    solids,
    pyro,
    ratioGas,
    ratioFlamm,
    ratioComb,
    ratioSolids,
    formulaResult,
    densidadCombustibles,
    preventiveWarning80,
    reasons,
    missingFields: [],
    isEstimateSolids,
    solidsMethod,
    liquidsConfirmed
  };
}

/**
 * Calcula automáticamente los parámetros de riesgo de incendio conforme a NOM-002-STPS-2010
 * para una sucursal bancaria con base en su superficie construida (m²).
 * Por defecto usa el escenario de estimación global de 12 kg/m² (sin duplicar mobiliario por trabajador)
 * y valores de referencia bancarios: 0 L gases, 10 L líq. inflamables, 250 L líq. combustibles, 0 kg pirofóricos.
 */
export function computeBankFireRiskFromM2(
  m2Input: string | number,
  workersCount = 0,
  method: FireSolidsMethod = 'global_20kg_m2'
): {
  fireGasLiters: string;
  fireFlammableLiqLiters: string;
  fireCombustibleLiqLiters: string;
  fireSolidsKg: string;
  firePyrophoricKg: string;
  fireRiskGrade: 'Ordinario' | 'Alto';
  fireSolidsBreakdown: FireSolidsBreakdown;
  fireSolidsIsEstimate: boolean;
  fireSolidsMethod: FireSolidsMethod;
} {
  const { breakdown, totalKg: breakdownTotal } = computeBankSolidsEstimate(m2Input, workersCount);
  const globalTotal = computeBankSolidsGlobalEstimate(m2Input);
  const activeMethod: FireSolidsMethod = method === 'desglose_personal' ? 'desglose_personal' : 'global_20kg_m2';
  const totalKg = activeMethod === 'desglose_personal' ? breakdownTotal : globalTotal;
  const totalKgFormatted = activeMethod === 'desglose_personal'
    ? String(totalKg)
    : String(Math.round(totalKg * 100) / 100);
  const autoFlamm = computeDefaultFlammableLiqLiters(m2Input);
  const evalRes = computeBankFireRiskEvaluation({
    superficieConstruida: m2Input,
    fireGasLiters: String(BANK_DEFAULT_GAS_LITERS),
    fireFlammableLiqLiters: String(autoFlamm),
    fireCombustibleLiqLiters: String(BANK_DEFAULT_COMBUSTIBLE_LIQ_LITERS),
    fireSolidsKg: String(totalKg),
    firePyrophoricKg: String(BANK_DEFAULT_PYROPHORIC_KG),
    fireSolidsIsEstimate: true,
    fireSolidsMethod: activeMethod
  });
  return {
    fireGasLiters: String(BANK_DEFAULT_GAS_LITERS),
    fireFlammableLiqLiters: String(autoFlamm),
    fireCombustibleLiqLiters: String(BANK_DEFAULT_COMBUSTIBLE_LIQ_LITERS),
    fireSolidsKg: totalKgFormatted,
    firePyrophoricKg: String(BANK_DEFAULT_PYROPHORIC_KG),
    fireRiskGrade: evalRes.status === 'Alto' ? 'Alto' : 'Ordinario',
    fireSolidsBreakdown: breakdown,
    fireSolidsIsEstimate: true,
    fireSolidsMethod: activeMethod
  };
}

export const BANK_SIGNAL_STANDARDS: Record<
  string,
  { label: string; resourceLabel: string; dimensionsCm: string; color: string }
> = {
  extintor: {
    label: 'Extintor',
    resourceLabel: 'Extintor portátil / Señalización de extintor',
    dimensionsCm: '20 x 25 cm',
    color: 'Rojo / Blanco'
  },
  detector_humo: {
    label: 'Detector de humo',
    resourceLabel: 'Detector de humo / Señalización',
    dimensionsCm: '15 x 15 cm',
    color: 'Rojo / Blanco'
  },
  lampara_emergencia: {
    label: 'Lámpara de emergencia',
    resourceLabel: 'Lámpara de emergencia',
    dimensionsCm: 'Según equipo',
    color: 'Amarillo / Blanco'
  },
  zona_segura: {
    label: 'Zona segura',
    resourceLabel: 'Señalética Zona segura',
    dimensionsCm: '20 x 25 cm',
    color: 'Verde / Blanco'
  },
  botiquin: {
    label: 'Botiquín de primeros auxilios',
    resourceLabel: 'Botiquín de primeros auxilios',
    dimensionsCm: '20 x 25 cm',
    color: 'Verde / Blanco'
  },
  ruta_evacuacion: {
    label: 'Ruta de evacuación',
    resourceLabel: 'Señalética Ruta de evacuación',
    dimensionsCm: '20 x 40 cm',
    color: 'Verde / Blanco'
  },
  ruta_evacuacion_izq: {
    label: 'Ruta de evacuación (izquierda)',
    resourceLabel: 'Señalética Ruta de evacuación (izquierda)',
    dimensionsCm: '20 x 40 cm',
    color: 'Verde / Blanco'
  },
  salida_emergencia: {
    label: 'Salida de emergencia',
    resourceLabel: 'Señalética Salida de emergencia',
    dimensionsCm: '20 x 40 cm',
    color: 'Verde / Blanco'
  },
  no_fumar: {
    label: 'Prohibido fumar',
    resourceLabel: 'Señalética Prohibido fumar',
    dimensionsCm: '20 x 25 cm',
    color: 'Rojo / Blanco / Negro'
  },
  no_pasar: {
    label: 'Prohibido el paso (No pasar)',
    resourceLabel: 'Señalética Prohibido el paso',
    dimensionsCm: '20 x 25 cm',
    color: 'Rojo / Blanco / Negro'
  },
  que_hacer_emergencia: {
    label: 'Qué hacer en caso de sismo / incendio',
    resourceLabel: 'Cartel Qué hacer en caso de sismo e incendio',
    dimensionsCm: '28 x 43 cm',
    color: 'Azul / Blanco'
  },
  riesgo_electrico: {
    label: 'Riesgo eléctrico',
    resourceLabel: 'Señalética Riesgo eléctrico',
    dimensionsCm: '20 x 25 cm',
    color: 'Amarillo / Negro'
  },
  punto_reunion: {
    label: 'Punto de reunión',
    resourceLabel: 'Señalética Punto de reunión',
    dimensionsCm: '30 x 40 cm',
    color: 'Verde / Blanco'
  }
};

/**
 * Sincroniza automáticamente las cantidades y ubicaciones de recursos materiales (Pág. 37),
 * inventario de señalización (Pág. 65), extintores (Pág. 72) y detectores de humo (Pág. 79)
 * a partir de los elementos colocados en el Editor de Planos / Croquis.
 */
/**
 * Devuelve los elementos visibles/exportables de una capa, heredando automáticamente
 * señaléticas/equipos ya colocados en otras capas (por ejemplo, detectores colocados en
 * Equipos de emergencia aparecen en Detectores de humo, y rutas/salidas de Señalización
 * aparecen en Rutas de evacuación) sin necesidad de volver a pegarlos.
 */
export function getEffectiveLayerElements(
  allElements: PlanPlacedElement[],
  layer: PlanLayerId,
  levelIndex: number
): PlanPlacedElement[] {
  const sameLevel = allElements.filter((el) => el.levelIndex === levelIndex);
  const direct = sameLevel.filter((el) => el.layer === layer);

  const hasNear = (candidate: PlanPlacedElement, list: PlanPlacedElement[]) =>
    list.some(
      (d) =>
        d.kind === candidate.kind &&
        d.signalType === candidate.signalType &&
        Math.abs(d.xPct - candidate.xPct) < 2 &&
        Math.abs(d.yPct - candidate.yPct) < 2
    );

  const inherited: PlanPlacedElement[] = [];
  const tryInherit = (sourceLayers: PlanLayerId[], predicate: (el: PlanPlacedElement) => boolean) => {
    for (const el of sameLevel) {
      if (!sourceLayers.includes(el.layer)) continue;
      if (!predicate(el)) continue;
      if (!hasNear(el, direct) && !hasNear(el, inherited)) {
        inherited.push(el);
      }
    }
  };

  if (layer === 'detectores_humo') {
    tryInherit(['equipos_emergencia', 'senalizacion'], (el) => el.kind === 'signal' && el.signalType === 'detector_humo');
  } else if (layer === 'lamparas_emergencia') {
    tryInherit(['equipos_emergencia', 'senalizacion'], (el) => el.kind === 'signal' && el.signalType === 'lampara_emergencia');
  } else if (layer === 'evacuacion') {
    tryInherit(['senalizacion', 'salidas_exterior'], (el) =>
      (el.kind === 'signal' &&
        (el.signalType === 'ruta_evacuacion' ||
          el.signalType === 'ruta_evacuacion_izq' ||
          el.signalType === 'salida_emergencia')) ||
      (el.kind === 'arrow' && (!el.color || el.color === '#16a34a'))
    );
  } else if (layer === 'salidas_emergencia') {
    tryInherit(['salidas_exterior', 'senalizacion', 'evacuacion'], (el) =>
      el.kind === 'highlight' ||
      (el.kind === 'signal' && el.signalType === 'salida_emergencia') ||
      (el.kind === 'arrow' && (!el.color || el.color === '#16a34a' || el.color === '#dc2626'))
    );
  } else if (layer === 'equipos_emergencia') {
    tryInherit(['senalizacion', 'detectores_humo', 'lamparas_emergencia'], (el) =>
      el.kind === 'signal' &&
      (el.signalType === 'extintor' ||
        el.signalType === 'botiquin' ||
        el.signalType === 'detector_humo' ||
        el.signalType === 'lampara_emergencia')
    );
  } else if (layer === 'senalizacion') {
    tryInherit(['equipos_emergencia'], (el) =>
      el.kind === 'signal' &&
      (el.signalType === 'extintor' || el.signalType === 'botiquin')
    );
  } else if (layer === 'riesgos_internos') {
    tryInherit(['senalizacion', 'equipos_emergencia'], (el) => el.kind === 'signal' && el.signalType === 'riesgo_electrico');
  } else if (layer === 'punto_reunion') {
    tryInherit(['senalizacion'], (el) => el.kind === 'signal' && el.signalType === 'punto_reunion');
  }

  return [...direct, ...inherited];
}

export function syncInventoriesFromPlanElements(
  elements: PlanPlacedElement[],
  existingData: BankPIPCData
): Partial<BankPIPCData> {
  const rawSignalEls = elements.filter((el) => el.kind === 'signal' && el.signalType);
  // Evitar contar doble si el mismo equipo/señalética está en la misma coordenada en dos capas
  const signalEls: PlanPlacedElement[] = [];
  for (const el of rawSignalEls) {
    const dup = signalEls.some(
      (s) =>
        s.levelIndex === el.levelIndex &&
        s.signalType === el.signalType &&
        Math.abs(s.xPct - el.xPct) < 2 &&
        Math.abs(s.yPct - el.yPct) < 2
    );
    if (!dup) signalEls.push(el);
  }

  // Agrupar por tipo + área para Pág. 65 (Señalización) y Pág. 37 (Recursos materiales)
  const byTypeAndArea = new Map<string, { type: string; area: string; count: number }>();
  const byTypeTotal = new Map<string, { count: number; areas: Set<string> }>();

  for (const el of signalEls) {
    const t = el.signalType!;
    const area = (el.area || '').trim() || 'Por asignar en sucursal';
    const key = `${t}__${area}`;
    const prev = byTypeAndArea.get(key) || { type: t, area, count: 0 };
    prev.count += 1;
    byTypeAndArea.set(key, prev);

    const tot = byTypeTotal.get(t) || { count: 0, areas: new Set<string>() };
    tot.count += 1;
    if (el.area?.trim()) tot.areas.add(el.area.trim());
    byTypeTotal.set(t, tot);
  }

  // Si hay botiquines confirmados en Sección 7 y no se colocaron señales de botiquín en el croquis,
  // reflejar su cantidad y ubicaciones en Pág. 37 y Pág. 65
  const confirmedBots = (existingData.botiquines?.items || []).filter((b) => b.confirmed !== false);
  if (!byTypeTotal.has('botiquin') && confirmedBots.length > 0) {
    const botAreas = confirmedBots.map((b) => (b.ubicacion || '').trim()).filter(Boolean);
    byTypeTotal.set('botiquin', { count: confirmedBots.length, areas: new Set(botAreas) });
    for (const b of confirmedBots) {
      const area = (b.ubicacion || '').trim() || 'Por asignar en sucursal';
      const key = `botiquin__${area}`;
      const prev = byTypeAndArea.get(key) || { type: 'botiquin', area, count: 0 };
      prev.count += 1;
      byTypeAndArea.set(key, prev);
    }
  }

  const signalInventoryRows: BankSignalInventoryRow[] = Array.from(byTypeAndArea.values()).map(
    (entry, idx) => {
      const std = BANK_SIGNAL_STANDARDS[entry.type];
      return {
        id: `sig-plan-${idx + 1}`,
        quantity: String(entry.count),
        typeOrNum: std?.label || entry.type,
        area: entry.area,
        color: std?.color || 'Verde / Blanco',
        dimensionsCm: std?.dimensionsCm || '20 x 25 cm'
      };
    }
  );

  const resourceInventoryRows = Array.from(byTypeTotal.entries()).map(([type, info], idx) => {
    const std = BANK_SIGNAL_STANDARDS[type];
    const areasList = Array.from(info.areas);
    return {
      id: `res-plan-${idx + 1}`,
      cantidad: String(info.count),
      equipo: std?.resourceLabel || type,
      ubicacion: areasList.length > 0 ? areasList.join(', ') : 'Según croquis de sucursal',
      medida: std?.dimensionsCm || '20 x 25 cm'
    };
  });

  // Sincronizar extintores colocados en el croquis (ya deduplicados por coordenada en signalEls entre todas las capas)
  // Cada extintor existente solo puede emparejarse UNA vez (usedExtIds) para evitar IDs/códigos duplicados (EXT-01 x3).
  const extUniqueEls = signalEls.filter((el) => el.signalType === 'extintor');

  let nextExtinguishers = existingData.extinguishers;
  if (extUniqueEls.length > 0) {
    const extElIds = new Set(extUniqueEls.map((el) => el.id));
    const usedExtIds = new Set<string>();
    const usedExtCodes = new Set<string>();
    const preMatchedExt = new Map<string, (typeof existingData.extinguishers)[number]>();

    // Paso 1: emparejamiento exacto por linkedPlanElementId
    for (const el of extUniqueEls) {
      const exact = existingData.extinguishers.find(
        (x) => x.linkedPlanElementId === el.id && !usedExtIds.has(x.id)
      );
      if (exact) {
        preMatchedExt.set(el.id, exact);
        usedExtIds.add(exact.id);
      }
    }

    nextExtinguishers = extUniqueEls.map((el, idx) => {
      let cur = preMatchedExt.get(el.id);
      // Paso 2: si no hubo coincidencia exacta, usar solo un registro existente no usado y no enlazado a otro punto del croquis
      if (!cur) {
        const free = existingData.extinguishers.find(
          (x) =>
            !usedExtIds.has(x.id) &&
            (!x.linkedPlanElementId || !extElIds.has(x.linkedPlanElementId))
        );
        if (free) {
          cur = free;
          usedExtIds.add(free.id);
        }
      }
      const uniqueId =
        cur?.id && !usedExtIds.has(`out:${cur.id}`)
          ? cur.id
          : `ext-plan-${el.id}`;
      usedExtIds.add(`out:${uniqueId}`);
      // Renumerar siempre de forma consecutiva (EXT-01, EXT-02, EXT-03...) para evitar saltos tras eliminar alguno
      const nextCode = `EXT-${String(idx + 1).padStart(2, '0')}`;
      usedExtCodes.add(nextCode);
      return {
        id: uniqueId,
        code: nextCode,
        provider: cur?.provider || '',
        agentType: cur?.agentType ?? 'PQS',
        capacityKg: cur?.capacityKg ?? '4.5 kg',
        area: (el.area || '').trim() || cur?.area || 'Por asignar',
        rechargeDate: cur?.rechargeDate || '',
        hydrostaticDate: cur?.hydrostaticDate || '',
        status: cur?.status || 'Vigente',
        linkedPlanElementId: el.id
      };
    });
    // Agrupar extintores de la misma zona juntos y renumerar consecutivamente (EXT-01, EXT-02...)
    nextExtinguishers.sort((a, b) =>
      (a.area || '').localeCompare(b.area || '', 'es', { sensitivity: 'base' })
    );
    nextExtinguishers = nextExtinguishers.map((x, idx) => ({
      ...x,
      code: `EXT-${String(idx + 1).padStart(2, '0')}`
    }));
  }

  // Sincronizar detectores de humo colocados en el croquis (ya deduplicados por coordenada en signalEls entre todas las capas)
  const detUniqueEls = signalEls.filter((el) => el.signalType === 'detector_humo');

  let nextDetectors = existingData.smokeDetectors;
  if (detUniqueEls.length > 0) {
    const detElIds = new Set(detUniqueEls.map((el) => el.id));
    const usedDetIds = new Set<string>();
    const preMatchedDet = new Map<string, (typeof existingData.smokeDetectors)[number]>();

    for (const el of detUniqueEls) {
      const exact = existingData.smokeDetectors.find(
        (x) => x.linkedPlanElementId === el.id && !usedDetIds.has(x.id)
      );
      if (exact) {
        preMatchedDet.set(el.id, exact);
        usedDetIds.add(exact.id);
      }
    }

    nextDetectors = detUniqueEls.map((el, idx) => {
      let cur = preMatchedDet.get(el.id);
      if (!cur) {
        const free = existingData.smokeDetectors.find(
          (x) =>
            !usedDetIds.has(x.id) &&
            (!x.linkedPlanElementId || !detElIds.has(x.linkedPlanElementId))
        );
        if (free) {
          cur = free;
          usedDetIds.add(free.id);
        }
      }
      const uniqueId =
        cur?.id && !usedDetIds.has(`out:${cur.id}`)
          ? cur.id
          : `det-plan-${el.id}`;
      usedDetIds.add(`out:${uniqueId}`);
      return {
        id: uniqueId,
        area: (el.area || '').trim() || cur?.area || 'Por asignar',
        detectorType: cur?.detectorType || 'Fotoeléctrico',
        installOrCheckDate: cur?.installOrCheckDate || '',
        status: cur?.status || 'Operativo',
        linkedPlanElementId: el.id
      };
    });
  }

  // Sincronizar botiquines desde el croquis (creando registros prellenados como Fijo si faltan)
  const botEls = signalEls.filter((el) => el.signalType === 'botiquin');
  let nextBotiquines = existingData.botiquines;
  if (botEls.length > 0) {
    const existingItems = existingData.botiquines?.items || [];
    const syncedItems: BotiquinRecord[] = botEls.map((el, idx) => {
      const found =
        existingItems.find((b) => b.sourceItemId === el.id) || existingItems[idx];
      const elArea = (el.area || '').trim();
      const areaTxt = elArea || found?.ubicacion || 'Por asignar';
      if (found) {
        const cat = found.category || 'fijo';
        return {
          ...found,
          sourceItemId: found.sourceItemId || el.id,
          ubicacion: elArea || found.ubicacion || 'Por asignar',
          materials:
            found.materials && found.materials.length > 0
              ? found.materials
              : createInitialBotiquinMaterials(cat)
        };
      }
      return { ...createEmptyBotiquinRecord('fijo', areaTxt, true), sourceItemId: el.id };
    });
    // Conservar botiquines manuales extra si el usuario agregó más que los del croquis
    for (let i = botEls.length; i < existingItems.length; i++) {
      if (!existingItems[i].sourceItemId) {
        const extra = existingItems[i];
        syncedItems.push({
          ...extra,
          materials:
            extra.materials && extra.materials.length > 0
              ? extra.materials
              : createInitialBotiquinMaterials(extra.category || 'fijo')
        });
      }
    }
    nextBotiquines = {
      ...existingData.botiquines,
      noBotiquinesConfirmed: false,
      items: syncedItems
    };
  } else {
    // Respaldo: si no hay íconos en el croquis, revisar inventario de señaléticas o prellenar insumos vacíos
    const existingItems = existingData.botiquines?.items || [];
    if (existingItems.length > 0) {
      nextBotiquines = {
        ...existingData.botiquines,
        noBotiquinesConfirmed: false,
        items: existingItems.map((b) => ({
          ...b,
          materials:
            b.materials && b.materials.length > 0
              ? b.materials
              : createInitialBotiquinMaterials(b.category || 'fijo')
        }))
      };
    } else {
      const botInvRow = signalInventoryRows.find((r) => /botiqu/i.test(r.typeOrNum || ''));
      const qty = Math.max(0, Number(botInvRow?.quantity || 0));
      if (qty > 0) {
        const areaTxt = botInvRow?.area || 'Área operativa';
        nextBotiquines = {
          ...existingData.botiquines,
          noBotiquinesConfirmed: false,
          items: Array.from({ length: qty }, () =>
            createEmptyBotiquinRecord('fijo', areaTxt, true)
          )
        };
      }
    }
  }

  return {
    signalInventoryRows,
    resourceInventoryRows,
    extinguishers: nextExtinguishers,
    smokeDetectors: nextDetectors,
    botiquines: nextBotiquines
  };
}

/**
 * Sincronización inversa: cuando el usuario agrega, edita o elimina equipos (extintores,
 * detectores de humo, botiquines) desde el formulario de Inventarios (Sección 7),
 * refleja automáticamente las cantidades y zonas en el Croquis (planElements), Pág. 37 y Pág. 65.
 */
export function syncPlanFromInventoryEdits(
  patchInput: Partial<BankPIPCData>,
  currentData: BankPIPCData
): Partial<BankPIPCData> {
  const merged: BankPIPCData = { ...currentData, ...patchInput };
  let nextPlanElements = [...(merged.planElements || [])];

  // 1. Sincronizar extintores -> planElements (capa equipos_emergencia)
  if (patchInput.extinguishers) {
    const extList = patchInput.extinguishers;
    const validLinkedIds = new Set(extList.map((e) => e.linkedPlanElementId).filter(Boolean));

    // Eliminar elementos del croquis que correspondían a extintores eliminados
    nextPlanElements = nextPlanElements.filter(
      (el) =>
        !(
          el.kind === 'signal' &&
          el.signalType === 'extintor' &&
          el.layer === 'equipos_emergencia' &&
          !validLinkedIds.has(el.id)
        )
    );

    const updatedExts = extList.map((ext, idx) => {
      if (ext.linkedPlanElementId) {
        nextPlanElements = nextPlanElements.map((el) =>
          el.id === ext.linkedPlanElementId ? { ...el, area: ext.area } : el
        );
        return ext;
      }
      const newElId = `el-ext-${Date.now()}-${idx}`;
      nextPlanElements.push({
        id: newElId,
        layer: 'equipos_emergencia',
        levelIndex: 0,
        kind: 'signal',
        xPct: Math.min(85, 25 + idx * 12),
        yPct: 50,
        signalType: 'extintor',
        area: ext.area,
        scale: 1,
        rotation: 0
      });
      return { ...ext, linkedPlanElementId: newElId };
    });
    patchInput = { ...patchInput, extinguishers: updatedExts };
  }

  // 2. Sincronizar detectores de humo -> planElements (capa detectores_humo)
  if (patchInput.smokeDetectors) {
    const detList = patchInput.smokeDetectors;
    const validLinkedIds = new Set(detList.map((d) => d.linkedPlanElementId).filter(Boolean));

    nextPlanElements = nextPlanElements.filter(
      (el) =>
        !(
          el.kind === 'signal' &&
          el.signalType === 'detector_humo' &&
          el.layer === 'detectores_humo' &&
          !validLinkedIds.has(el.id)
        )
    );

    const updatedDets = detList.map((det, idx) => {
      if (det.linkedPlanElementId) {
        nextPlanElements = nextPlanElements.map((el) =>
          el.id === det.linkedPlanElementId ? { ...el, area: det.area } : el
        );
        return det;
      }
      const newElId = `el-det-${Date.now()}-${idx}`;
      nextPlanElements.push({
        id: newElId,
        layer: 'detectores_humo',
        levelIndex: 0,
        kind: 'signal',
        xPct: Math.min(85, 30 + idx * 12),
        yPct: 45,
        signalType: 'detector_humo',
        area: det.area,
        scale: 1,
        rotation: 0
      });
      return { ...det, linkedPlanElementId: newElId };
    });
    patchInput = { ...patchInput, smokeDetectors: updatedDets };
  }

  // 3. Reconstruir tablas de Pág. 37 y Pág. 65 con las cantidades y zonas unificadas
  const syncedFromPlan = syncInventoriesFromPlanElements(nextPlanElements, {
    ...merged,
    ...patchInput,
    planElements: nextPlanElements
  });

  return {
    ...patchInput,
    planElements: nextPlanElements,
    signalInventoryRows: syncedFromPlan.signalInventoryRows,
    resourceInventoryRows: syncedFromPlan.resourceInventoryRows
  };
}

export function getRegisteredFixedPopulation(data: BankPIPCData): number {
  const uniqueNames = new Set<string>();
  if (data.titularNombre?.trim()) uniqueNames.add(data.titularNombre.trim().toUpperCase());
  if (data.suplenteNombre?.trim()) uniqueNames.add(data.suplenteNombre.trim().toUpperCase());
  for (const p of data.personnel || []) {
    if (p.name?.trim()) uniqueNames.add(p.name.trim().toUpperCase());
  }
  return uniqueNames.size;
}

export function computeBankCapacities(params: {
  superficieConstruida: string | number;
  poblacionFija: string | number;
  m2PerPerson?: number;
  habitualFactor?: number;
  usableAreaFactor?: number;
}): {
  capacidadMaxima: string;
  capacidadHabitual: string;
  poblacionFija: string;
  poblacionFlotante: string;
  manualCapacidadMaxima?: boolean;
  manualCapacidadHabitual?: boolean;
  manualPoblacionFlotante?: boolean;
} {
  const m2 = Math.max(0, parseFloat(String(params.superficieConstruida || '0').replace(/,/g, '')) || 0);
  const factorM2 = params.m2PerPerson && params.m2PerPerson > 0 ? params.m2PerPerson : 9.3;
  // En una sucursal bancaria ~60% es área útil ocupable (se descuenta bóveda, esclusas, muros, cuarto eléctrico/site, bodegas, etc.)
  const factorUsable =
    params.usableAreaFactor && params.usableAreaFactor > 0 && params.usableAreaFactor <= 1
      ? params.usableAreaFactor
      : 0.6;
  const factorHab =
    params.habitualFactor && params.habitualFactor > 0 && params.habitualFactor <= 1
      ? params.habitualFactor
      : 0.7;
  const usableM2 = m2 * factorUsable;
  const maxCap = m2 > 0 ? Math.max(0, Math.ceil(usableM2 / factorM2)) : 0;
  const habCap = Math.max(0, Math.floor(maxCap * factorHab));
  const fixed = Math.max(0, parseInt(String(params.poblacionFija || '0'), 10) || 0);
  const floating = Math.max(0, habCap - fixed);
  return {
    capacidadMaxima: String(maxCap),
    capacidadHabitual: String(habCap),
    poblacionFija: String(fixed),
    poblacionFlotante: String(floating)
  };
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Busca la sucursal bancaria alterna más cercana en un radio de 15 km mediante Google Places API (New),
 * excluyendo la ubicación actual (< 80 m) y calculando la distancia en kilómetros.
 */
export async function findNearestAlternateBankBranch(
  lat: number,
  lng: number,
  mapsApiKey: string,
  bankQueryName = 'Banamex'
): Promise<{
  name: string;
  distanceKm: string;
  address?: string;
  phone?: string;
  lat?: number;
  lng?: number;
  placeId?: string;
} | null> {
  if (!mapsApiKey || isNaN(lat) || isNaN(lng)) return null;
  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': mapsApiKey,
        'X-Goog-FieldMask': 'places.id,places.displayName,places.formattedAddress,places.nationalPhoneNumber,places.location,places.types'
      },
      body: JSON.stringify({
        textQuery: `${bankQueryName} sucursal`,
        languageCode: 'es',
        locationBias: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: 15000
          }
        },
        maxResultCount: 12
      })
    });
    if (!res.ok) return null;
    const json = await res.json();
    const places: any[] = Array.isArray(json?.places) ? json.places : [];
    const candidates = places
      .map((p) => {
        const pLat = p?.location?.latitude;
        const pLng = p?.location?.longitude;
        if (typeof pLat !== 'number' || typeof pLng !== 'number') return null;
        const distM = haversineMeters(lat, lng, pLat, pLng);
        const name = String(p?.displayName?.text || '').trim();
        const types: string[] = Array.isArray(p?.types) ? p.types : [];
        const hasAtmKeyword = /cajero|atm|practicaja/i.test(name);
        const isAtmOnlyType = types.includes('atm') && !types.includes('bank') && !/sucursal/i.test(name);
        if (hasAtmKeyword || isAtmOnlyType) return null;
        return {
          name,
          distM,
          types,
          address: String(p?.formattedAddress || '').trim() || undefined,
          phone: String(p?.nationalPhoneNumber || '').trim() || undefined,
          lat: pLat,
          lng: pLng,
          placeId: String(p?.id || '').trim() || undefined
        };
      })
      .filter((c): c is NonNullable<typeof c> => Boolean(c && c.name && c.distM >= 80))
      .sort((a, b) => a.distM - b.distM);

    if (candidates.length === 0) return null;
    const best = candidates[0];
    const km = best.distM / 1000;
    const distStr = km < 1 ? `${km.toFixed(2)} km` : `${km.toFixed(1)} km`;
    return {
      name: best.name,
      distanceKm: distStr,
      address: best.address,
      phone: best.phone,
      lat: best.lat,
      lng: best.lng,
      placeId: best.placeId
    };
  } catch {
    return null;
  }
}

/**
 * Obtiene un catálogo amplio (hasta 20) de establecimientos reales cercanos alrededor de (lat, lng)
 * usando Google Places Nearby Search (New), para poder hacer reroll real o elegir desde lista.
 */
export async function discoverNearbyPoolForPicker(
  lat: number,
  lng: number,
  mapsApiKey: string
): Promise<RiskData[]> {
  if (!mapsApiKey || isNaN(lat) || isNaN(lng)) return [];
  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': mapsApiKey,
        'X-Goog-FieldMask': 'places.displayName,places.location,places.types,places.photos'
      },
      body: JSON.stringify({
        languageCode: 'es',
        maxResultCount: 20,
        locationRestriction: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: 350
          }
        },
        includedTypes: [
          'restaurant',
          'cafe',
          'coffee_shop',
          'bakery',
          'bank',
          'pharmacy',
          'supermarket',
          'convenience_store',
          'shopping_mall',
          'department_store',
          'clothing_store',
          'shoe_store',
          'gas_station',
          'hotel',
          'school',
          'hospital',
          'church',
          'parking',
          'hardware_store',
          'store'
        ]
      })
    });
    if (!res.ok) return [];
    const json = await res.json();
    const places: any[] = Array.isArray(json?.places) ? json.places : [];
    const seen = new Set<string>();
    const results: RiskData[] = [];
    for (const p of places) {
      const pLat = p?.location?.latitude;
      const pLng = p?.location?.longitude;
      const name = String(p?.displayName?.text || '').trim();
      if (!name || typeof pLat !== 'number' || typeof pLng !== 'number') continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const distM = Math.round(haversineMeters(lat, lng, pLat, pLng));
      if (distM < 8) continue;
      const types: string[] = Array.isArray(p?.types) ? p.types : [];
      const photoName = p?.photos?.[0]?.name;
      const photoUri = photoName
        ? `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=640&key=${mapsApiKey}`
        : undefined;
      const combined = `${types.join(' ')} ${key}`;
      const isHigh = /gas_station|gasolin|pemex|combustible|gas\s*l\.?p|taller|car_repair|hardware/.test(combined);
      const isMed =
        !isHigh &&
        /restaurant|cafe|coffee|bakery|fast_food|supermarket|shopping_mall|department_store|school|hospital|convenience|oxxo|bar/.test(
          combined
        );
      const riskLevel: 'Alto' | 'Medio' | 'Bajo' = isHigh ? 'Alto' : isMed ? 'Medio' : 'Bajo';
      const catEs = translatePlaceToSpanishCategory(types, undefined, name).split('—')[0].trim().toLowerCase();
      const riskDescription = isHigh
        ? `Riesgo químico-tecnológico o de incendio a ${distM} metros por presencia de ${catEs} con combustibles o materiales inflamables.`
        : isMed
          ? `Riesgo socio-organizativo y/o de incendio a ${distM} metros por operación de ${catEs} con afluencia de personas o equipos térmicos.`
          : `Establecimiento tipo ${catEs} ubicado a ${distM} metros; riesgo bajo de afectación directa.`;
      results.push({
        name,
        distance: `${distM} MTS`,
        types,
        lat: pLat,
        lng: pLng,
        photoUri,
        riskLevel,
        riskDescription
      } as RiskData);
    }
    return results.sort(
      (a, b) => parseInt(String(a.distance), 10) - parseInt(String(b.distance), 10)
    );
  } catch {
    return [];
  }
}

/**
 * Busca establecimientos cercanos por nombre o giro alrededor de (lat, lng)
 * usando Google Places Text Search (New) para que el usuario pueda elegir
 * exactamente qué riesgos circundantes o establecimientos cercanos incluir.
 */
export async function searchCustomSurroundingPlace(
  lat: number,
  lng: number,
  query: string,
  mapsApiKey: string
): Promise<RiskData[]> {
  if (!mapsApiKey || !query.trim() || isNaN(lat) || isNaN(lng)) return [];
  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchText', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': mapsApiKey,
        'X-Goog-FieldMask': 'places.displayName,places.location,places.types,places.photos'
      },
      body: JSON.stringify({
        textQuery: query.trim(),
        languageCode: 'es',
        locationBias: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: 600
          }
        },
        maxResultCount: 10
      })
    });
    if (!res.ok) return [];
    const json = await res.json();
    const places: any[] = Array.isArray(json?.places) ? json.places : [];
    return places
      .map((p) => {
        const pLat = p?.location?.latitude;
        const pLng = p?.location?.longitude;
        if (typeof pLat !== 'number' || typeof pLng !== 'number') return null;
        const distM = Math.round(haversineMeters(lat, lng, pLat, pLng));
        const name = String(p?.displayName?.text || '').trim();
        if (!name) return null;
        const types: string[] = Array.isArray(p?.types) ? p.types : [];
        const photoName = p?.photos?.[0]?.name;
        const photoUri = photoName
          ? `https://places.googleapis.com/v1/${photoName}/media?maxWidthPx=640&key=${mapsApiKey}`
          : undefined;
        const combined = `${types.join(' ')} ${name.toLowerCase()}`;
        const isHigh = /gas_station|gasolin|pemex|combustible|gas\s*l\.?p|taller|car_repair|hardware/.test(combined);
        const isMed =
          !isHigh &&
          /restaurant|cafe|coffee|bakery|fast_food|supermarket|shopping_mall|department_store|school|hospital|convenience|oxxo|bar/.test(
            combined
          );
        const riskLevel: 'Alto' | 'Medio' | 'Bajo' = isHigh ? 'Alto' : isMed ? 'Medio' : 'Bajo';
        const catEs = translatePlaceToSpanishCategory(types, undefined, name).split('—')[0].trim().toLowerCase();
        const riskDescription = isHigh
          ? `Riesgo químico-tecnológico o de incendio a ${distM} metros por presencia de ${catEs} con combustibles o materiales inflamables.`
          : isMed
            ? `Riesgo socio-organizativo y/o de incendio a ${distM} metros por operación de ${catEs} con afluencia de personas o equipos térmicos.`
            : `Establecimiento tipo ${catEs} ubicado a ${distM} metros; riesgo bajo de afectación directa.`;
        return {
          name,
          distance: `${distM} MTS`,
          types,
          lat: pLat,
          lng: pLng,
          photoUri,
          riskLevel,
          riskDescription
        } as RiskData;
      })
      .filter((x): x is RiskData => Boolean(x))
      .sort((a, b) => parseInt(String(a.distance), 10) - parseInt(String(b.distance), 10));
  } catch {
    return [];
  }
}

export interface BankColindanciaItem {
  predio: string;
  giro: string;
  descripcion: string;
  riesgo: string;
}

export interface BankColindancias {
  norte: BankColindanciaItem;
  sur: BankColindanciaItem;
  este: BankColindanciaItem;
  oeste: BankColindanciaItem;
}

function compassBearingDeg(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const toDeg = (r: number) => (r * 180) / Math.PI;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function inferColindanciaRisk(types: string[], name: string, giroHint = ''): string {
  const joined = `${(types || []).join(' ')} ${name || ''} ${giroHint || ''}`.toLowerCase();
  if (/gas_station|gasolin|pemex|combustible|gas\s*l\.?p|taller|car_repair|subestaci|el[eé]ctric|industrial|tanque|ferreter|hardware/.test(joined)) {
    return 'Alto';
  }
  if (/restaurant|restaurante|cafe|café|cafeter|coffee|bakery|panader|fast_food|bar|night_club|shopping_mall|centro\s*comercial|plaza|market|mercado|supermarket|supermercado|convenience|conveniencia|oxxo|hotel|school|escuela|hospital|church|iglesia|parque|department_store|departamental|del\s*sol/.test(joined)) {
    return 'Medio';
  }
  return 'Bajo';
}

function normalizeRiskLevel(raw?: string): 'Alto' | 'Medio' | 'Bajo' | '' {
  const s = String(raw || '').trim().toLowerCase();
  if (s.includes('alto') || s.includes('high')) return 'Alto';
  if (s.includes('medio') || s.includes('med') || s.includes('moder')) return 'Medio';
  if (s.includes('bajo') || s.includes('low')) return 'Bajo';
  return '';
}

export function buildColindanciaDescription(params: {
  label: string;
  predio: string;
  giro: string;
  riesgo: string;
  distM?: number;
}): string {
  const label = params.label || 'entorno';
  const predio = (params.predio || '').trim();
  const giro = (params.giro || '').trim();
  const giroLower = giro.toLowerCase();
  const riesgo = normalizeRiskLevel(params.riesgo) || 'Bajo';
  const distTxt = typeof params.distM === 'number' && params.distM > 0 ? ` a aprox. ${params.distM} m` : '';

  if (/vialidad|tr[aá]nsito/i.test(giroLower) || /^(c\.|calle|av\.|avenida|blvd|boulevard|paseo|cerrada|privada)\b/i.test(predio)) {
    const streetRef = predio && !/^\d+$/.test(predio) ? ` (${predio})` : '';
    return `Colinda al ${label} con vialidad pública${streetRef} de circulación vehicular y peatonal; permite el acceso de unidades de emergencia y requiere precaución durante evacuaciones.`;
  }
  if (/centro\s*comercial|plaza/i.test(giroLower) || /\bplaza\b/i.test(predio)) {
    return `Colinda al ${label} con centro comercial (${predio})${distTxt}, con locales y afluencia constante de público; puede incrementar el flujo peatonal y vehicular ante una evacuación.`;
  }
  if (/bancar|banco/i.test(giroLower)) {
    return `Colinda al ${label} con inmueble de servicios financieros (${predio})${distTxt}, con afluencia moderada de usuarios y controles internos de seguridad; riesgo ${riesgo.toLowerCase()} de afectación directa.`;
  }
  if (/farmac/i.test(giroLower)) {
    return `Colinda al ${label} con farmacia (${predio})${distTxt}, de operación comercial continua y atención al público; nivel de exposición ${riesgo.toLowerCase()} respecto al inmueble.`;
  }
  if (/gasolin|pemex|combustible|gas\s*l\.?p|taller|subestaci|industrial/i.test(`${giroLower} ${predio.toLowerCase()}`)) {
    return `Colinda al ${label} con ${giroLower || 'establecimiento de riesgo'} (${predio})${distTxt}; representa riesgo químico-tecnológico o de incendio que requiere vigilancia preventiva.`;
  }
  if (riesgo === 'Alto') {
    return `Colinda al ${label} con ${giroLower || 'establecimiento'} (${predio})${distTxt}; presenta condiciones operativas con potencial de afectación alta en caso de emergencia.`;
  }
  if (riesgo === 'Medio') {
    return `Colinda al ${label} con ${giroLower || 'establecimiento comercial'} (${predio})${distTxt}, con afluencia de personas y actividad continua; riesgo moderado de afectación indirecta.`;
  }
  return `Colinda al ${label} con ${giroLower || 'predio o comercio'} (${predio})${distTxt}, de actividad habitual y bajo potencial de afectación directa al establecimiento.`;
}

/**
 * Detecta automáticamente las colindancias inmediatas (Norte, Sur, Este, Oeste)
 * a partir de las coordenadas de la sucursal usando Google Places Nearby Search (radio corto 95 m)
 * y Geocoding API como respaldo de vialidad cuando no hay establecimiento inmediato.
 * No requiere que el establecimiento pertenezca a la lista de riesgos circundantes.
 */
export async function detectImmediateColindancias(
  lat: number,
  lng: number,
  mapsApiKey: string,
  originName = '',
  prioritizedRisks: Array<{
    name?: string;
    types?: string[];
    lat?: number;
    lng?: number;
    distance?: string;
    riskLevel?: string;
    riskDescription?: string;
  }> = []
): Promise<BankColindancias | null> {
  if (!mapsApiKey || isNaN(lat) || isNaN(lng)) return null;
  const originLower = originName.trim().toLowerCase();
  const pickBest = (
    label: string,
    priorityList: Array<{ name: string; types: string[]; distM: number; addr: string; riskLevel?: string; riskDescription?: string }>,
    nearbyList: Array<{ name: string; types: string[]; distM: number; addr: string }>,
    streetFallback: string
  ): BankColindanciaItem => {
    if (priorityList.length > 0) {
      const best = priorityList[0];
      const giroRaw = translatePlaceToSpanishCategory(best.types, undefined, best.name);
      const giroShort = giroRaw.split('—')[0].trim() || 'Comercio / Servicio';
      const normRisk = normalizeRiskLevel(best.riskLevel);
      const inferredRisk = inferColindanciaRisk(best.types, best.name, giroShort);
      const finalRisk = normRisk && normRisk !== 'Bajo' ? normRisk : inferredRisk !== 'Bajo' ? inferredRisk : normRisk || 'Bajo';
      return {
        predio: best.name,
        giro: giroShort,
        descripcion: buildColindanciaDescription({
          label,
          predio: best.name,
          giro: giroShort,
          riesgo: finalRisk,
          distM: best.distM
        }),
        riesgo: finalRisk
      };
    }
    if (nearbyList.length > 0) {
      const best = nearbyList[0];
      const giroRaw = translatePlaceToSpanishCategory(best.types, undefined, best.name);
      const giroShort = giroRaw.split('—')[0].trim() || 'Comercio / Servicio';
      const finalRisk = inferColindanciaRisk(best.types, best.name, giroShort);
      return {
        predio: best.name,
        giro: giroShort,
        descripcion: buildColindanciaDescription({
          label,
          predio: best.name,
          giro: giroShort,
          riesgo: finalRisk,
          distM: best.distM
        }),
        riesgo: finalRisk
      };
    }
    return {
      predio: streetFallback || `Vialidad o predio al ${label}`,
      giro: streetFallback ? 'Vialidad / Tránsito' : 'Por verificar en sitio',
      descripcion: streetFallback
        ? buildColindanciaDescription({
            label,
            predio: streetFallback,
            giro: 'Vialidad / Tránsito',
            riesgo: 'Bajo'
          })
        : `Sin establecimiento registrado de forma inmediata al ${label}; verificar físicamente el predio o vialidad colindante.`,
      riesgo: 'Bajo'
    };
  };

  try {
    // 1. Consultar SIEMPRE Google Places Nearby con radio corto (65 m, ordenado por DISTANCIA)
    //    y Geocoding (nombre de vialidad) para encontrar los vecinos REALMENTE colindantes.
    const [nearbyRes, geoRes] = await Promise.all([
      fetch('https://places.googleapis.com/v1/places:searchNearby', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': mapsApiKey,
          'X-Goog-FieldMask': 'places.displayName,places.location,places.types,places.formattedAddress,places.businessStatus'
        },
        body: JSON.stringify({
          languageCode: 'es',
          rankPreference: 'DISTANCE',
          maxResultCount: 20,
          locationRestriction: {
            circle: {
              center: { latitude: lat, longitude: lng },
              radius: 65
            }
          }
        })
      }).catch(() => null),
      fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&language=es&result_type=route&key=${encodeURIComponent(mapsApiKey)}`
      ).catch(() => null)
    ]);

    let streetFallback = '';
    if (geoRes && geoRes.ok) {
      const geoJson = await geoRes.json().catch(() => null);
      const firstRoute = geoJson?.results?.[0];
      const routeComp = Array.isArray(firstRoute?.address_components)
        ? firstRoute.address_components.find((c: any) => Array.isArray(c?.types) && c.types.includes('route'))
        : null;
      if (routeComp?.long_name && !/^\d+$/.test(String(routeComp.long_name).trim())) {
        streetFallback = String(routeComp.long_name).trim();
      }
    }

    const buckets: Record<keyof BankColindancias, Array<{ name: string; types: string[]; distM: number; addr: string }>> = {
      norte: [],
      sur: [],
      este: [],
      oeste: []
    };

    if (nearbyRes && nearbyRes.ok) {
      const json = await nearbyRes.json().catch(() => null);
      const places: any[] = Array.isArray(json?.places) ? json.places : [];
      for (const p of places) {
        const pLat = p?.location?.latitude;
        const pLng = p?.location?.longitude;
        if (typeof pLat !== 'number' || typeof pLng !== 'number') continue;
        if (p?.businessStatus === 'CLOSED_PERMANENTLY') continue;
        const name = String(p?.displayName?.text || '').trim();
        if (!name) continue;
        const distM = Math.round(haversineMeters(lat, lng, pLat, pLng));
        if (distM < 6) continue;
        const lower = name.toLowerCase();
        if (originLower && originLower.length > 3 && lower.includes(originLower) && distM < 30) continue;
        if (/banamex|citibanamex/i.test(name) && distM < 30) continue;
        const types: string[] = Array.isArray(p?.types) ? p.types : [];
        const addr = String(p?.formattedAddress || '').trim();
        const b = compassBearingDeg(lat, lng, pLat, pLng);
        const dir: keyof BankColindancias =
          b >= 315 || b < 45 ? 'norte' : b < 135 ? 'este' : b < 225 ? 'sur' : 'oeste';
        buckets[dir].push({ name, types, distM, addr });
      }
      (['norte', 'sur', 'este', 'oeste'] as const).forEach((d) =>
        buckets[d].sort((a, b) => a.distM - b.distM)
      );
    }

    // 2. Solo priorizar un riesgo circundante si REALMENTE está inmediato (<= 45 m)
    //    y no hay otro establecimiento mucho más cerca en ese rumbo cardinal.
    const priorityBuckets: Record<
      keyof BankColindancias,
      Array<{ name: string; types: string[]; distM: number; addr: string; riskLevel?: string; riskDescription?: string }>
    > = {
      norte: [],
      sur: [],
      este: [],
      oeste: []
    };

    for (const r of prioritizedRisks || []) {
      const rLat = r?.lat;
      const rLng = r?.lng;
      const name = String(r?.name || '').trim();
      if (!name || typeof rLat !== 'number' || typeof rLng !== 'number') continue;
      const distM = Math.round(haversineMeters(lat, lng, rLat, rLng));
      if (distM < 6 || distM > 45) continue;
      const lower = name.toLowerCase();
      if (originLower && originLower.length > 3 && lower.includes(originLower) && distM < 30) continue;
      if (/banamex|citibanamex/i.test(name) && distM < 30) continue;
      const b = compassBearingDeg(lat, lng, rLat, rLng);
      const dir: keyof BankColindancias =
        b >= 315 || b < 45 ? 'norte' : b < 135 ? 'este' : b < 225 ? 'sur' : 'oeste';
      const nearestOther = buckets[dir][0];
      if (!nearestOther || distM <= nearestOther.distM + 10) {
        priorityBuckets[dir].push({
          name,
          types: Array.isArray(r?.types) ? r.types : [],
          distM,
          addr: '',
          riskLevel: r?.riskLevel,
          riskDescription: r?.riskDescription
        });
      }
    }
    (['norte', 'sur', 'este', 'oeste'] as const).forEach((d) =>
      priorityBuckets[d].sort((a, b) => a.distM - b.distM)
    );

    return {
      norte: pickBest('Norte', priorityBuckets.norte, buckets.norte, streetFallback),
      sur: pickBest('Sur', priorityBuckets.sur, buckets.sur, streetFallback),
      este: pickBest('Este', priorityBuckets.este, buckets.este, streetFallback),
      oeste: pickBest('Oeste', priorityBuckets.oeste, buckets.oeste, streetFallback)
    };
  } catch {
    return null;
  }
}

const GAS_STATION_REGEX =
  /gasoliner|estaci[oó]n\s+de\s+(servicio|combustible)|despacho\s+de\s+combustible|pemex|combustibles/i;

/**
 * Detecta si dentro de los riesgos circundantes registrados existe alguna gasolinera
 * o estación de servicio/despacho de combustible.
 */
export function detectGasStationInSurroundingRisks(data: BankPIPCData): boolean {
  const list = data.surroundingRisks || [];
  for (const r of list) {
    const typesStr = Array.isArray((r as any).types) ? (r as any).types.join(' ') : '';
    const hay = `${r.name || ''} ${typesStr} ${r.riskDescription || ''} ${(r as any).category || ''}`;
    if (GAS_STATION_REGEX.test(hay)) return true;
  }
  const six = data.nearbySixPlaces || [];
  for (const p of six) {
    const hay = `${p.name || ''} ${p.category || ''}`;
    if (GAS_STATION_REGEX.test(hay)) return true;
  }
  return false;
}
