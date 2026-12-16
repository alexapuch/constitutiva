import { DocumentInfo, Employee, RiskData } from '../types';
import { BotiquinesSectionData } from './pipcBotiquines';

export type BankInstitutionId = 'banamex' | 'bbva';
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
  responsableElaboracionDefault: string;
  commercialNameFormat: (sucursal: string, sirh: string) => string;
  areasBase: { id: string; name: string; description: string; active: boolean }[];
  zoneLabels: string[];
  alarmasP12Default: string;
  alarmasP16Default: string;
  emergencyAccessNoteDefault: string;
  surroundingsCaptionDefault: string;
}

export interface MunicipalityProfile {
  id: BankMunicipalityId;
  name: string;
  state: string;
  available: boolean;
  templateAssetUrl?: string;
  normativeNote: string;
}

export const PIPC_BANAMEX_MERIDA_V15_URL =
  '/api/protected-assets/MACHOTE_PIPC_BANAMEX_MERIDA_V15.pdf';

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
    responsableElaboracionDefault: 'Jorge Humberto Meza Contreras',
    commercialNameFormat: (sucursal: string, sirh: string) => {
      const s = (sucursal || '').trim().toUpperCase() || '[NOMBRE DE LA SUCURSAL]';
      const id = (sirh || '').trim().toUpperCase() || '[IDENTIFICADOR]';
      return `BANAMEX SUC. ${s} SIRH ${id}`;
    },
    areasBase: [
      {
        id: 'atencion_cliente',
        name: 'Área de atención al cliente',
        description: 'Generalmente incluye mostradores, salas de espera y cajeros automáticos.',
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
        description: 'Área destinada a los cajeros automáticos de autoservicio.',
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
        name: 'Área de seguridad / comunicaciones',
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
        description: 'Área para guardar suministros o documentos.',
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
    ],
    zoneLabels: [
      'CAJEROS AUTOMÁTICOS',
      'EJECUTIVOS',
      'SALA DE ESPERA',
      'CAJEROS',
      'PAPELERÍA',
      'ZONA COMUNICACIÓN',
      'BAÑOS',
      'COMEDOR',
      'TABLEROS ELÉCTRICOS'
    ],
    alarmasP12Default:
      'Una alarma que se encuentra en la zona de comunicaciones, manejada con sistema de seguridad de manera interna y controlada y, de igual manera, dos alarmas en la sala de atención a clientes del banco.',
    alarmasP16Default:
      'Se cuenta con 2 alarmas ubicadas en el interior de cajas y en la sala de espera de la sucursal y de igual forma cuenta con el sistema de alarmas integrado de la sucursal que es monitoreado remotamente.',
    emergencyAccessNoteDefault:
      'El inmueble no cuenta con acceso para vehículos de emergencia, por lo que tendrán que permanecer en la puerta de acceso.',
    surroundingsCaptionDefault: 'Vista desde las afueras de la sucursal.'
  },
  bbva: {
    id: 'bbva',
    name: 'BBVA (Próximamente)',
    available: false,
    razonSocial: 'BBVA México, S.A., Institución de Banca Múltiple, Grupo Financiero BBVA México',
    giro: 'Servicios públicos de banca y crédito',
    descripcionActividades: 'Institución financiera de banca múltiple.',
    telefonoInstitucional: '55 5226 2663',
    horario: 'Lunes a viernes, de 8:30 a.m. a 4:00 p.m.',
    representanteLegalDefault: '',
    responsableElaboracionDefault: 'Jorge Humberto Meza Contreras',
    commercialNameFormat: (sucursal, sirh) => `BBVA SUC. ${sucursal || ''} CR ${sirh || ''}`.trim(),
    areasBase: [],
    zoneLabels: ['CAJEROS AUTOMÁTICOS', 'EJECUTIVOS', 'SALA DE ESPERA', 'CAJEROS', 'BAÑOS'],
    alarmasP12Default: '',
    alarmasP16Default: '',
    emergencyAccessNoteDefault: '',
    surroundingsCaptionDefault: 'Vista desde las afueras de la sucursal.'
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
      'Ley de Protección Civil del Estado de Yucatán y Reglamento de Protección Civil del Municipio de Mérida.'
  },
  playa_del_carmen: {
    id: 'playa_del_carmen',
    name: 'Playa del Carmen (Próximamente)',
    state: 'Quintana Roo',
    available: false,
    normativeNote: 'Reglamento Municipal de Protección Civil de Solidaridad.'
  },
  cancun: {
    id: 'cancun',
    name: 'Cancún (Próximamente)',
    state: 'Quintana Roo',
    available: false,
    normativeNote: 'Reglamento Municipal de Protección Civil de Benito Juárez.'
  },
  tulum: {
    id: 'tulum',
    name: 'Tulum (Próximamente)',
    state: 'Quintana Roo',
    available: false,
    normativeNote: 'Reglamento Municipal de Protección Civil de Tulum.'
  }
};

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
  | 'punto_reunion'
  | 'detectores_humo';

export const PLAN_LAYERS: { id: PlanLayerId; label: string; refPage: string }[] = [
  { id: 'salidas_exterior', label: 'Salidas al exterior', refPage: 'Pág. 16' },
  { id: 'zonas_principales', label: 'Zonas principales', refPage: 'Pág. 17' },
  { id: 'riesgos_internos', label: 'Riesgos internos', refPage: 'Pág. 60' },
  { id: 'senalizacion', label: 'Señalización', refPage: 'Pág. 66' },
  { id: 'equipos_emergencia', label: 'Equipos de emergencia', refPage: 'Pág. 71' },
  { id: 'evacuacion', label: 'Salidas y rutas de evacuación', refPage: 'Pág. 74' },
  { id: 'punto_reunion', label: 'Punto de reunión', refPage: 'Pág. 78' },
  { id: 'detectores_humo', label: 'Detectores de humo', refPage: 'Pág. 79' }
];

export type PlanElementKind = 'label' | 'arrow' | 'signal';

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
  | 'documentacion_fiscal'
  | 'planos_arquitectonicos'
  | 'poliza_seguro'
  | 'reporte_fotografico';

export const BANK_DOCUMENT_SLOTS: {
  id: BankDocSlotId;
  label: string;
  refPage: string;
  hasExpiry?: boolean;
  insertMode: 'replace_marker' | 'after_cover';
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
  { id: 'documentacion_fiscal', label: 'Documentación fiscal', refPage: 'Después de 132', insertMode: 'after_cover' },
  { id: 'planos_arquitectonicos', label: 'Planos arquitectónicos', refPage: '133', insertMode: 'replace_marker' },
  { id: 'poliza_seguro', label: 'Póliza de seguro', refPage: '134', hasExpiry: true, insertMode: 'replace_marker' },
  { id: 'reporte_fotografico', label: 'Reporte fotográfico', refPage: '135', insertMode: 'replace_marker' }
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
  razonSocial: string;
  giro: string;
  descripcionActividades: string;
  telefonoInstitucional: string;
  horario: string;

  // Areas P9
  areas: { id: string; name: string; description: string; active: boolean }[];
  areasAdicionales: string;

  // Inmueble P8, P11, P12, P16
  capacidadMaxima: string;
  capacidadHabitual: string;
  poblacionFija: string;
  poblacionFlotante: string;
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
  surroundingDescription: string;
  colindanciasNote: string;
  croquis200mDataUrl?: string;
  alternateBranchName: string;
  alternateBranchDistance: string;
  alternateBranchAuthorized: boolean;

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
  stairsList: BankStairItem[];
  meetingPointLocation: string;
  meetingPointCharacteristics: string;
  meetingPointDimensions: string;
  smokeDetectors: BankSmokeDetectorItem[];
  idEquipmentLocation: string;
  idEquipmentPhotos: PastedEvidenceImage[];

  // Matrices y riesgo incendio (P45-46, P54-55, P60)
  naturalMatrices: BankRiskMatrixRow[];
  anthropogenicMatrices: BankRiskMatrixRow[];
  fireGasLiters: string;
  fireFlammableLiqLiters: string;
  fireCombustibleLiqLiters: string;
  fireSolidsKg: string;
  firePyrophoricKg: string;
  fireRiskGrade: 'Ordinario' | 'Alto';
  internalRisks: BankInternalRiskItem[];

  // Simulacro interno P96
  internalDrillPhotos: PastedEvidenceImage[];

  // Documentos y anexos
  documents: BankUploadedDocument[];
}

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
  if (/csf|fiscal|constancia.*sit|rfc/.test(n)) return 'documentacion_fiscal';
  if (/plano/.test(n)) return 'planos_arquitectonicos';
  if (/p[oó]liza|seguro/.test(n)) return 'poliza_seguro';
  if (/reporte.*foto|fotogr/.test(n)) return 'reporte_fotografico';
  return 'documentacion_fiscal';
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
    exitDoors: [],
    stairsList: [],
    meetingPointLocation: '',
    meetingPointCharacteristics: '',
    meetingPointDimensions: '',
    smokeDetectors: [],
    idEquipmentLocation: '',
    idEquipmentPhotos: [],

    naturalMatrices: DEFAULT_NATURAL_MATRICES.map((r) => ({ ...r })),
    anthropogenicMatrices: DEFAULT_ANTHROPOGENIC_MATRICES.map((r) => ({ ...r })),
    fireGasLiters: '0',
    fireFlammableLiqLiters: '0',
    fireCombustibleLiqLiters: '0',
    fireSolidsKg: '350',
    firePyrophoricKg: '0',
    fireRiskGrade: 'Ordinario',
    internalRisks: [],

    internalDrillPhotos: [],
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
