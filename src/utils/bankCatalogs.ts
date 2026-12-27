import { BANK_PROFILES, type BankPIPCData, type BankPersonnelMember } from './pipcBankTypes';

export interface BankAreaCatalogEntry {
  id: string;
  code: string;
  name: string;
  description: string;
  matchRegex: RegExp;
  excludeRegex?: RegExp;
}

export const BANK_ACTIVITIES_INSTITUTIONAL_TEXT =
  'El establecimiento desarrolla actividades correspondientes a la prestación de servicios financieros y bancarios, incluyendo la atención y orientación de clientes, apertura y administración de cuentas, recepción de depósitos, retiros de efectivo, transferencias, recepción de pagos, asesoría financiera y contratación de productos y servicios bancarios.\n\nDe manera complementaria se desarrollan actividades administrativas, operativas, de gestión documental, resguardo de información y mantenimiento de instalaciones necesarias para la continuidad de los servicios prestados por la institución.';

export const BANK_AREA_CATALOG: BankAreaCatalogEntry[] = [
  {
    id: 'cajeros_atm',
    code: '01',
    name: 'CAJEROS AUTOMÁTICOS',
    description:
      'Área destinada a la prestación de servicios bancarios de autoservicio mediante equipos electrónicos que permiten a los usuarios realizar operaciones de disposición de efectivo, consultas, depósitos, transferencias, pagos y demás operaciones habilitadas por la institución.\nEn esta zona se concentran equipos electrónicos, instalaciones eléctricas, dispositivos de comunicación y espacios destinados a la circulación y permanencia temporal de usuarios.',
    matchRegex: /cajeros?\s*autom[aá]tico|\batm\b|practicaja|autoservicio/i
  },
  {
    id: 'ejecutivos',
    code: '02',
    name: 'ÁREA DE EJECUTIVOS',
    description:
      'Espacio destinado a la atención personalizada de clientes, asesoría financiera, contratación de productos y servicios bancarios, actualización de información y gestión de operaciones administrativas y comerciales.\nSe encuentra conformado por estaciones de trabajo, mobiliario de atención al público, equipos de cómputo, dispositivos electrónicos y materiales documentales necesarios para el desarrollo de sus actividades.',
    matchRegex: /ejecutivo|asesor|atenci[oó]n\s*personalizada|atenci[oó]n\s*al\s*cliente/i
  },
  {
    id: 'sala_espera',
    code: '03',
    name: 'SALA DE ESPERA',
    description:
      'Área destinada a la permanencia temporal de clientes y usuarios durante el proceso de atención bancaria.\nComprende mobiliario para el descanso, espacios de circulación, accesos a las áreas de servicio y elementos de orientación para los usuarios, constituyendo una de las principales zonas de concentración de población flotante del establecimiento.',
    matchRegex: /sala\s*de\s*espera|\bespera\b|vest[ií]bulo|recepci[oó]n/i
  },
  {
    id: 'cajas_ventanillas',
    code: '04',
    name: 'ÁREA DE CAJAS Y VENTANILLAS',
    description:
      'Área destinada a la atención directa de usuarios para la realización de operaciones financieras, recepción y entrega de efectivo, depósitos, retiros, pagos y otras transacciones autorizadas por la institución bancaria. Comprende estaciones de trabajo, equipos electrónicos y mobiliario necesario para el desarrollo de las actividades operativas.',
    matchRegex: /\bcajas\b|\bcajeros\b|ventanilla|l[ií]nea\s*de\s*cajas|mostrador/i,
    excludeRegex: /cajeros?\s*autom[aá]tico|\batm\b|practicaja/i
  },
  {
    id: 'papeleria_archivo',
    code: '05',
    name: 'PAPELERÍA Y ARCHIVO',
    description:
      'Espacio destinado al almacenamiento, clasificación, organización y resguardo de documentación administrativa, expedientes, formatos impresos, materiales de oficina e insumos necesarios para la operación de la sucursal.\nPor las características de los materiales almacenados, esta área requiere condiciones adecuadas de orden, limpieza y control de materiales combustibles.',
    matchRegex: /papeler[ií]a|archivo|almac[eé]n\s*documental|documentaci[oó]n/i
  },
  {
    id: 'comunicaciones',
    code: '06',
    name: 'ZONA DE COMUNICACIONES',
    description:
      'Área de acceso restringido destinada al alojamiento de equipos de telecomunicaciones, infraestructura de red, dispositivos electrónicos y sistemas auxiliares necesarios para la operación de los servicios bancarios.\nSu funcionamiento requiere condiciones adecuadas de ventilación, mantenimiento, suministro eléctrico y control de acceso, conforme a las características de los equipos instalados.',
    matchRegex: /comunicaci[oó]n|\bsite\b|telecom|servidores|seguridad\/comunic/i
  },
  {
    id: 'sanitarios',
    code: '07',
    name: 'SANITARIOS',
    description:
      'Instalaciones destinadas a satisfacer las necesidades de higiene y servicios sanitarios del personal y demás usuarios autorizados del establecimiento.\nComprenden instalaciones hidráulicas, sanitarias y eléctricas, así como los accesorios necesarios para su funcionamiento y conservación.',
    matchRegex: /ba[ñn]o|sanitario|\bwc\b/i
  },
  {
    id: 'comedor',
    code: '08',
    name: 'COMEDOR',
    description:
      'Área destinada al descanso temporal y consumo de alimentos del personal durante la jornada laboral.\nComprende mobiliario y, cuando corresponda, equipos electrodomésticos destinados a la conservación y calentamiento de alimentos, así como utensilios e insumos de uso cotidiano.',
    matchRegex: /comedor|cocineta|descanso/i
  },
  {
    id: 'tableros_electricos',
    code: '09',
    name: 'TABLEROS ELÉCTRICOS',
    description:
      'Espacio destinado al alojamiento de los dispositivos de distribución, protección y control de los circuitos eléctricos que suministran energía a las instalaciones, equipos y servicios del establecimiento.\nComprende interruptores, dispositivos de protección, conductores y demás componentes eléctricos, cuyo acceso y mantenimiento corresponde al personal autorizado.',
    matchRegex: /tablero|cuarto\s*el[eé]ctrico|el[eé]ctric|subestaci[oó]n/i
  },
  {
    id: 'gerencia',
    code: '10',
    name: 'GERENCIA',
    description:
      'Área destinada a la dirección, supervisión, administración y coordinación de las actividades operativas y comerciales de la sucursal bancaria, así como a la atención de asuntos administrativos y gestión del personal.',
    matchRegex: /gerencia|despacho|oficina\s*administrativa|direcci[oó]n/i
  },
  {
    id: 'anteboveda',
    code: '11',
    name: 'ANTEBÓVEDA',
    description:
      'Área de acceso restringido destinada al desarrollo de actividades operativas relacionadas con el manejo, control y administración institucional de valores.',
    matchRegex: /anteb[oó]veda/i
  },
  {
    id: 'boveda',
    code: '12',
    name: 'BÓVEDA',
    description:
      'Espacio de acceso restringido destinado al resguardo de valores y documentación bajo los procedimientos y controles institucionales correspondientes.',
    matchRegex: /\bb[oó]veda\b/i,
    excludeRegex: /anteb[oó]veda/i
  },
  {
    id: 'pasillos_internos',
    code: '13',
    name: 'PASILLOS INTERNOS',
    description:
      'Espacios destinados a la comunicación y desplazamiento de los ocupantes entre las diferentes áreas operativas, administrativas y de servicio del establecimiento.\nForman parte de las circulaciones internas y, cuando corresponda, de las rutas de evacuación hacia las salidas del inmueble.',
    matchRegex: /pasillo|circulaci[oó]n|corredor/i
  },
  {
    id: 'estacionamiento',
    code: '14',
    name: 'ESTACIONAMIENTO',
    description:
      'Área exterior destinada al acceso, circulación y permanencia temporal de vehículos.\nCuando se encuentre establecido dentro de esta zona, podrá comprender el espacio destinado a la concentración y contabilización de los ocupantes después de una evacuación.',
    matchRegex: /estacionamiento|cochera|aparcamiento/i
  },
  {
    id: 'limpieza',
    code: '15',
    name: 'ÁREA DE LIMPIEZA',
    description:
      'Espacio destinado al almacenamiento de materiales, utensilios, herramientas menores y productos utilizados para la limpieza, higiene y conservación de las instalaciones del establecimiento.',
    matchRegex: /\baseo\b|limpieza|intendencia/i
  },
  {
    id: 'bodega_materiales',
    code: '16',
    name: 'BODEGA DE MATERIALES',
    description:
      'Área destinada al almacenamiento temporal de materiales, mobiliario, equipos e insumos necesarios para el funcionamiento y mantenimiento de la sucursal.',
    matchRegex: /bodega|almac[eé]n/i,
    excludeRegex: /documental|archivo|papeler[ií]a/i
  },
  {
    id: 'oficinas_admin',
    code: '17',
    name: 'OFICINAS ADMINISTRATIVAS',
    description:
      'Espacios destinados al desarrollo de actividades de gestión documental, supervisión, administración, procesamiento de información y coordinación de los servicios bancarios.',
    matchRegex: /oficinas?\s*administrativas?/i
  },
  {
    id: 'sala_juntas',
    code: '18',
    name: 'SALA DE JUNTAS O REUNIONES',
    description:
      'Espacio destinado a la celebración de reuniones de trabajo, coordinación administrativa, capacitación interna y atención de asuntos institucionales.',
    matchRegex: /sala\s*de\s*juntas|reuniones/i
  },
  {
    id: 'entrada_principal',
    code: '19',
    name: 'ENTRADA PRINCIPAL',
    description:
      'Acceso destinado al ingreso y salida habitual de clientes, visitantes y personal autorizado, mediante el cual se establece la comunicación entre el exterior del inmueble y las áreas de atención al público.',
    matchRegex: /entrada\s*principal/i
  },
  {
    id: 'entrada_trasera',
    code: '20',
    name: 'ENTRADA TRASERA',
    description:
      'Acceso secundario que permite la comunicación entre las áreas interiores y exteriores del establecimiento, conforme a las condiciones de operación y circulación del inmueble.',
    matchRegex: /entrada\s*trasera|acceso\s*trasero/i
  },
  {
    id: 'acceso_fachada',
    code: '21',
    name: 'ACCESO PRINCIPAL Y FACHADA',
    description:
      'Zona exterior de aproximación al establecimiento que comprende los elementos de acceso, identificación institucional y comunicación con la vía pública.',
    matchRegex: /acceso\s*principal|fachada/i
  }
];

export const COLINDANCIA_TYPES = [
  'Vialidad pública',
  'Calle',
  'Avenida',
  'Establecimiento comercial',
  'Local comercial',
  'Institución bancaria',
  'Oficinas',
  'Inmueble habitacional',
  'Estacionamiento',
  'Edificación de uso mixto',
  'Predio sin construcción',
  'Área verde',
  'Construcción en proceso',
  'Otro'
] as const;

export const COLINDANCIA_TYPE_DESCRIPTIONS: Record<string, string> = {
  'Vialidad pública':
    'El inmueble colinda con una vialidad destinada a la circulación vehicular y peatonal, cuya dinámica deberá considerarse durante las maniobras de evacuación y el acceso de unidades de emergencia.',
  'Calle':
    'El inmueble colinda con una calle destinada a la circulación vehicular y peatonal, cuya dinámica deberá considerarse durante las maniobras de evacuación y el acceso de unidades de emergencia.',
  'Avenida':
    'El inmueble colinda con una avenida de tránsito vehicular y peatonal, cuya dinámica deberá considerarse durante las maniobras de evacuación y el acceso de unidades de emergencia.',
  'Establecimiento comercial':
    'El inmueble colinda con un establecimiento destinado al desarrollo de actividades comerciales, que genera movimiento de personas, mercancías y servicios propios de su operación.',
  'Local comercial':
    'El inmueble colinda con un local destinado al desarrollo de actividades comerciales, con flujo habitual de usuarios y servicios propios de su operación.',
  'Institución bancaria':
    'El inmueble colinda con un establecimiento destinado a la prestación de servicios financieros, con presencia de personal administrativo, operativo y usuarios durante los horarios de atención.',
  'Oficinas':
    'El inmueble colinda con espacios destinados al desarrollo de actividades administrativas y de atención a usuarios, con presencia de personal y población visitante durante sus horarios de operación.',
  'Inmueble habitacional':
    'El inmueble colinda con una edificación destinada a uso habitacional, cuyas condiciones de ocupación e instalaciones deberán considerarse en la evaluación del entorno inmediato.',
  'Estacionamiento':
    'El inmueble colinda con un espacio destinado al estacionamiento y circulación de vehículos, por lo que deberán considerarse los movimientos vehiculares y las condiciones de desplazamiento peatonal durante una emergencia.',
  'Edificación de uso mixto':
    'El inmueble colinda con una edificación destinada al desarrollo de distintas actividades, cuyas características de ocupación, instalaciones y funcionamiento deberán considerarse en la identificación de riesgos externos.',
  'Predio sin construcción':
    'El inmueble colinda con un predio sin construcción, cuyas condiciones de mantenimiento, vegetación y posible acumulación de materiales deberán considerarse dentro de la evaluación del entorno inmediato.',
  'Área verde':
    'El inmueble colinda con un área verde o espacio arbolado, cuyas condiciones de mantenimiento, caída de ramas y accesibilidad deberán considerarse durante fenómenos meteorológicos.',
  'Construcción en proceso':
    'El inmueble colinda con un predio con construcción en proceso, donde deberán considerarse posibles riesgos por caída de materiales, maquinaria y tránsito de vehículos de carga.',
  'Otro':
    'Colindancia inmediata identificada en el entorno del inmueble, cuyas características deberán verificarse físicamente.'
};

export interface ResolvedBankArea {
  number: string;
  name: string;
  description: string;
}

/**
 * Relaciona automáticamente las áreas disponibles del levantamiento (areas activas,
 * etiquetas del croquis de zonas, ubicaciones de elementos y áreas adicionales) con el
 * catálogo institucional Banamex, evitando duplicidades y preservando áreas personalizadas.
 */
export function resolveBankAreasForBranch(data: BankPIPCData): ResolvedBankArea[] {
  // Si el usuario depuró manualmente el catálogo de áreas para esta sucursal, respetar su selección y orden
  if (Array.isArray(data.customAreasConfig) && data.customAreasConfig.length > 0) {
    return data.customAreasConfig
      .filter((a) => a.included && a.name?.trim())
      .map((a, idx) => ({
        number: String(idx + 1).padStart(2, '0'),
        name: a.name.trim().toUpperCase(),
        description: a.description?.trim() || 'Espacio funcional registrado en el establecimiento.'
      }));
  }

  const candidates: Array<{ name: string; fallbackDesc?: string }> = [];

  const rawAreas =
    Array.isArray(data.areas) && data.areas.length > 0
      ? data.areas
      : (BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex).areasBase;
  for (const a of rawAreas) {
    if (a.active && a.name?.trim()) {
      candidates.push({ name: a.name.trim(), fallbackDesc: a.description?.trim() });
    }
  }
  for (const el of data.planElements || []) {
    if (el.layer === 'zonas_principales' && el.kind === 'label' && el.label?.trim()) {
      candidates.push({ name: el.label.trim() });
    }
    if (el.area?.trim()) {
      candidates.push({ name: el.area.trim() });
    }
  }
  if (data.meetingPointLocation?.trim() && /estacionamiento/i.test(data.meetingPointLocation)) {
    candidates.push({ name: 'Estacionamiento' });
  }
  if (data.areasAdicionales?.trim()) {
    const parts = data.areasAdicionales
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter((s) => s.length >= 3);
    for (const part of parts) {
      candidates.push({ name: part });
    }
  }

  const matchedIds = new Set<string>();
  const customAreas: ResolvedBankArea[] = [];
  const customSeen = new Set<string>();

  for (const cand of candidates) {
    const raw = cand.name;
    // Ignorar etiquetas genéricas de entrada/exterior
    if (/^(entrada|acceso|exterior|sin\s*asignar|general|otro)$/i.test(raw)) continue;

    let hit = false;
    for (const entry of BANK_AREA_CATALOG) {
      if (entry.excludeRegex?.test(raw)) continue;
      if (entry.matchRegex.test(raw)) {
        matchedIds.add(entry.id);
        hit = true;
        break;
      }
    }

    if (!hit) {
      const norm = raw.toUpperCase();
      if (!customSeen.has(norm) && norm.length <= 60) {
        customSeen.add(norm);
        customAreas.push({
          number: '',
          name: norm,
          description:
            cand.fallbackDesc ||
            'Espacio funcional identificado durante el levantamiento para la operación, atención o resguardo de servicios de la sucursal.'
        });
      }
    }
  }

  const orderedCatalog: ResolvedBankArea[] = BANK_AREA_CATALOG.filter((e) => matchedIds.has(e.id)).map(
    (e) => ({ number: '', name: e.name, description: e.description })
  );

  const combined = [...orderedCatalog, ...customAreas];
  return combined.map((item, idx) => ({
    ...item,
    number: String(idx + 1).padStart(2, '0')
  }));
}

/** Lógica centralizada para determinar si el punto de reunión cuenta con señalización física. */
export function resolveMeetingPointHasSignage(data: BankPIPCData): boolean {
  if (typeof data.meetingPointHasSignage === 'boolean') {
    return data.meetingPointHasSignage;
  }
  // Casa de Montejo SIRH 235: punto de reunión establecido SIN señalización física
  const isCasaMontejo =
    String(data.sirh || '').trim() === '235' || /casa\s*de\s*montejo/i.test(data.sucursal || '');
  if (isCasaMontejo) return false;
  return true;
}

export function getMeetingPointCharacteristicsText(data: BankPIPCData): string {
  const hasSignage = resolveMeetingPointHasSignage(data);
  const custom = (data.meetingPointCharacteristics || '').trim();
  // Si el usuario no personalizó o el texto anterior afirmaba erróneamente que está señalizado
  if (!custom || (!hasSignage && /\bseñalizado\b/i.test(custom))) {
    return hasSignage
      ? 'El establecimiento cuenta con un punto de reunión previamente definido y señalizado, destinado a la concentración, organización y contabilización de los ocupantes durante una evacuación, conforme a los procedimientos establecidos en el presente programa.'
      : 'El establecimiento cuenta con un punto de reunión designado para la concentración y contabilización de los ocupantes después de una evacuación. Durante el levantamiento se identificó que dicha ubicación carece de señalización física, por lo que se recomienda su instalación para facilitar su identificación por parte del personal, clientes y visitantes.';
  }
  return custom;
}

/** Detecta si el nombre de sede alterna corresponde únicamente a un cajero automático / ATM / otra institución. */
export function isAtmOnlyOrInvalidAlternateBranch(
  name?: string,
  originName?: string,
  bankId?: string
): boolean {
  const n = String(name || '').trim();
  if (!n) return true;
  // Si es ATM / cajero / practicaja sin indicar sucursal presencial
  const isAtmOnly =
    /\b(cajero|atm|practicaja|corresponsal|kiosko|m[oó]dulo)\b/i.test(n) &&
    !/\b(sucursal|suc\.)\b/i.test(n);
  if (isAtmOnly) return true;
  // Si corresponde a otro banco distinto al banco activo
  const active = String(bankId || 'banamex').toLowerCase();
  const otherBanks: string[] = [];
  if (active !== 'banamex') otherBanks.push('banamex', 'citibanamex');
  if (active !== 'bbva') otherBanks.push('bbva', 'bancomer');
  if (active !== 'hsbc') otherBanks.push('hsbc');
  otherBanks.push('santander', 'scotiabank', 'banorte', 'inbursa', 'azteca', 'bancoppel', 'afirme', 'banbajio', 'banregio');
  const otherBanksRegex = new RegExp(`\\b(${otherBanks.join('|')})\\b`, 'i');
  if (otherBanksRegex.test(n)) {
    return true;
  }
  // Si es la misma sucursal de origen
  if (originName && n.toUpperCase().includes(originName.trim().toUpperCase()) && originName.trim().length > 4) {
    return true;
  }
  return false;
}

export interface JobRiskBlockARow {
  actividad: string;
  peligro: string;
  riesgo: string;
  consecuencia: string;
  probabilidad: 'Baja' | 'Media' | 'Alta';
  severidad: 'Leve' | 'Moderada' | 'Grave';
  nivel: 'Bajo' | 'Medio' | 'Alto';
}

export interface JobRiskBlockBRow {
  riesgo: string;
  medidas: string;
  autoproteccion: string;
  responsable: string;
}

export interface BankJobRiskProfile {
  id: string;
  title: string;
  area: string;
  activities: string[];
  matchRegex: RegExp;
  excludeRegex?: RegExp;
  blockA: JobRiskBlockARow[];
  blockB: JobRiskBlockBRow[];
  recommendations: string[];
}

export const BANK_JOB_RISK_PROFILES: BankJobRiskProfile[] = [
  {
    id: 'gerente',
    title: 'GERENTE DE SUCURSAL',
    area: 'Gerencia / Dirección de sucursal',
    activities: [
      'Dirección y supervisión general del establecimiento.',
      'Coordinación operativa y gestión del personal.',
      'Atención de incidencias y situaciones de emergencia.',
      'Gestión administrativa y atención de clientes.'
    ],
    matchRegex: /\bgerente\b|\btitular\b/i,
    excludeRegex: /subgerente/i,
    blockA: [
      { actividad: 'Atención de incidencias y clientes', peligro: 'Conflictos o violencia externa', riesgo: 'Agresión verbal o física', consecuencia: 'Estrés agudo o lesiones', probabilidad: 'Media', severidad: 'Grave', nivel: 'Alto' },
      { actividad: 'Gestión administrativa en equipo', peligro: 'Posturas prolongadas y pantalla', riesgo: 'Ergonómico y fatiga visual', consecuencia: 'Molestias musculoesqueléticas', probabilidad: 'Media', severidad: 'Moderada', nivel: 'Medio' },
      { actividad: 'Supervisión y recorridos internos', peligro: 'Superficies irregulares o cables', riesgo: 'Caídas al mismo nivel', consecuencia: 'Golpes o torceduras', probabilidad: 'Baja', severidad: 'Moderada', nivel: 'Bajo' },
      { actividad: 'Uso de equipos de oficina', peligro: 'Energía eléctrica en contactos', riesgo: 'Contacto eléctrico indirecto', consecuencia: 'Descarga leve o quemadura', probabilidad: 'Baja', severidad: 'Grave', nivel: 'Medio' },
      { actividad: 'Coordinación de emergencias', peligro: 'Sismo, incendio o evacuación', riesgo: 'Exposición a contingencias', consecuencia: 'Lesiones durante la respuesta', probabilidad: 'Baja', severidad: 'Grave', nivel: 'Medio' }
    ],
    blockB: [
      { riesgo: 'Violencia externa / estrés laboral', medidas: 'Aplicar protocolos bancarios de seguridad y botones de auxilio; pausas activas.', autoproteccion: 'Mantener la calma, no confrontar agresores y seguir indicaciones de seguridad.', responsable: 'Gerencia / Seguridad' },
      { riesgo: 'Ergonómico y fatiga visual', medidas: 'Ajuste adecuado de silla, monitor a la altura de los ojos y pausas visuales.', autoproteccion: 'Alternar posturas y realizar estiramientos breves cada hora.', responsable: 'Titular / RH' },
      { riesgo: 'Caídas al mismo nivel', medidas: 'Mantener pasillos libres de obstáculos y señalización en pisos húmedos.', autoproteccion: 'Transitar por zonas despejadas y usar calzado antiderrapante.', responsable: 'Mantenimiento' },
      { riesgo: 'Riesgos eléctricos y emergencias', medidas: 'Revisión periódica de instalaciones, extintores y rutas de evacuación.', autoproteccion: 'Activar la alarma y liderar la evacuación hacia el punto de reunión.', responsable: 'UIPC / Brigadas' }
    ],
    recommendations: [
      'Mantener actualizado el directorio de emergencias y la cadena de mando de la sucursal.',
      'Verificar periódicamente que el personal conozca las rutas de evacuación y el punto de reunión.',
      'Coordinar la realización de simulacros conforme al calendario anual del programa.'
    ]
  },
  {
    id: 'subgerente',
    title: 'SUBGERENTE O RESPONSABLE OPERATIVO',
    area: 'Operación y supervisión interna',
    activities: [
      'Supervisión diaria de operaciones bancarias.',
      'Coordinación de actividades internas y soporte a cajas.',
      'Atención de requerimientos administrativos.',
      'Desplazamiento continuo entre áreas operativas.'
    ],
    matchRegex: /subgerente|responsable\s*operativo|supervisor|coordinador/i,
    blockA: [
      { actividad: 'Desplazamiento entre áreas', peligro: 'Obstáculos o pisos húmedos', riesgo: 'Caídas al mismo nivel', consecuencia: 'Golpes o esguinces', probabilidad: 'Media', severidad: 'Moderada', nivel: 'Medio' },
      { actividad: 'Supervisión administrativa', peligro: 'Posturas prolongadas y presión', riesgo: 'Ergonómico y estrés operativo', consecuencia: 'Fatiga muscular y mental', probabilidad: 'Media', severidad: 'Moderada', nivel: 'Medio' },
      { actividad: 'Atención de clientes', peligro: 'Incidentes con usuarios', riesgo: 'Agresión verbal o física', consecuencia: 'Alteración emocional o lesión', probabilidad: 'Baja', severidad: 'Grave', nivel: 'Medio' },
      { actividad: 'Apoyo en contingencias', peligro: 'Eventos internos o externos', riesgo: 'Exposición a emergencias', consecuencia: 'Lesiones o desorientación', probabilidad: 'Baja', severidad: 'Grave', nivel: 'Medio' }
    ],
    blockB: [
      { riesgo: 'Caídas al mismo nivel', medidas: 'Orden y limpieza en pasillos y accesos operativos.', autoproteccion: 'Usar calzado adecuado y evitar correr durante desplazamientos.', responsable: 'Subgerencia' },
      { riesgo: 'Posturas y presión operativa', medidas: 'Distribución equilibrada de cargas de trabajo y ergonomía en estación.', autoproteccion: 'Realizar pausas breves y organizar prioridades operativas.', responsable: 'Gerencia / RH' },
      { riesgo: 'Incidentes con usuarios / emergencias', medidas: 'Capacitación en manejo de crisis y evacuación.', autoproteccion: 'Asumir la suplencia del Titular UIPC en caso de ausencia.', responsable: 'UIPC' }
    ],
    recommendations: [
      'Conocer la ubicación exacta de tableros eléctricos, extintores y botiquines.',
      'Mantener coordinación permanente con la gerencia para la toma de decisiones durante emergencias.'
    ]
  },
  {
    id: 'ejecutivo',
    title: 'EJECUTIVO DE VENTAS Y EJECUTIVO BANCARIO',
    area: 'Área de ejecutivos / Atención personalizada',
    activities: [
      'Atención directa al público y asesoría financiera.',
      'Gestión de cuentas y contratación de productos.',
      'Uso continuo de equipos de cómputo.',
      'Procesamiento y resguardo documental.'
    ],
    matchRegex: /ejecutivo|asesor|banquero|priority|promotor/i,
    excludeRegex: /ejecutivo\s+de\s+caja/i,
    blockA: [
      { actividad: 'Trabajo en escritorio y PC', peligro: 'Posturas prolongadas y teclado', riesgo: 'Ergonómico y fatiga visual', consecuencia: 'Lumbalgia, tendinitis o cansancio', probabilidad: 'Media', severidad: 'Moderada', nivel: 'Medio' },
      { actividad: 'Uso de equipos electrónicos', peligro: 'Cableado bajo escritorio', riesgo: 'Riesgo eléctrico y tropiezo', consecuencia: 'Descarga o caída', probabilidad: 'Baja', severidad: 'Moderada', nivel: 'Bajo' },
      { actividad: 'Atención presencial a clientes', peligro: 'Trato directo con público', riesgo: 'Agresiones y agentes biológicos', consecuencia: 'Lesión o enfermedad transmisible', probabilidad: 'Media', severidad: 'Moderada', nivel: 'Medio' },
      { actividad: 'Cumplimiento de metas', peligro: 'Alta carga operativa', riesgo: 'Estrés laboral', consecuencia: 'Desgaste y disminución de atención', probabilidad: 'Media', severidad: 'Leve', nivel: 'Bajo' }
    ],
    blockB: [
      { riesgo: 'Ergonómico y fatiga visual', medidas: 'Estación de trabajo ergonómica e iluminación adecuada.', autoproteccion: 'Ajustar silla/pantalla y aplicar la regla visual 20-20-20.', responsable: 'Gerencia' },
      { riesgo: 'Agresiones y agentes biológicos', medidas: 'Ventilación adecuada, higiene de manos y protocolos de atención.', autoproteccion: 'Mantener distancia prudente y reportar conductas agresivas.', responsable: 'Gerencia / Seguridad' },
      { riesgo: 'Riesgos eléctricos y tropiezos', medidas: 'Canalización ordenada de cables y revisión de multicontactos.', autoproteccion: 'No sobrecargar contactos ni usar equipos dañados.', responsable: 'Mantenimiento' }
    ],
    recommendations: [
      'Separar las actividades propias de su puesto de las funciones complementarias como brigadista.',
      'Orientar con calma a los clientes ubicados en su escritorio ante cualquier señal de evacuación.'
    ]
  },
  {
    id: 'cajero',
    title: 'OPERADOR CAJERO',
    area: 'Área de cajas y ventanillas / Atención y operaciones bancarias',
    activities: [
      'Atención directa a clientes y usuarios en ventanilla, recepción y entrega de efectivo, procesamiento de depósitos y retiros, cobro de servicios y verificación documental.',
      'Utilización de equipos de cómputo y dispositivos electrónicos, clasificación y conteo de efectivo, elaboración de cortes y actividades administrativas de caja.'
    ],
    matchRegex:
      /operador\s*cajero|operador\s*de\s*caja|ejecutivo\s*de\s*caja|personal\s*de\s*ventanilla|cajero\s*(bancario|de\s*sucursal|de\s*ventanilla|principal)|\bcajer[oa]\b|\bventanilla\b/i,
    blockA: [
      {
        actividad: 'Manejo de efectivo y valores',
        peligro: 'Actos de violencia, amenazas o intentos de asalto',
        riesgo: 'Agresión física, intimidación y afectación psicológica',
        consecuencia: 'Lesiones, crisis emocional o afectación grave',
        probabilidad: 'Media',
        severidad: 'Grave',
        nivel: 'Alto'
      },
      {
        actividad: 'Atención directa en ventanilla',
        peligro: 'Usuarios inconformes y situaciones de tensión',
        riesgo: 'Agresiones verbales, conflictos y estrés',
        consecuencia: 'Alteraciones emocionales y ansiedad',
        probabilidad: 'Media',
        severidad: 'Moderada',
        nivel: 'Medio'
      },
      {
        actividad: 'Conteo y clasificación de efectivo',
        peligro: 'Movimientos repetitivos de manos, dedos y muñecas',
        riesgo: 'Sobrecarga musculoesquelética',
        consecuencia: 'Fatiga muscular, molestias articulares y tendinitis',
        probabilidad: 'Alta',
        severidad: 'Moderada',
        nivel: 'Medio'
      },
      {
        actividad: 'Permanencia prolongada en el puesto',
        peligro: 'Posturas estáticas prolongadas',
        riesgo: 'Sobrecarga postural',
        consecuencia: 'Lumbalgia, cervicalgia y molestias musculares',
        probabilidad: 'Media',
        severidad: 'Moderada',
        nivel: 'Medio'
      },
      {
        actividad: 'Uso de equipos de cómputo y pantallas',
        peligro: 'Exposición prolongada y demanda visual continua',
        riesgo: 'Fatiga visual y mental',
        consecuencia: 'Cefalea, cansancio visual y menor concentración',
        probabilidad: 'Media',
        severidad: 'Leve',
        nivel: 'Bajo'
      },
      {
        actividad: 'Operación de equipos eléctricos',
        peligro: 'Equipos energizados y posibles fallas',
        riesgo: 'Contacto eléctrico, cortocircuito o conato',
        consecuencia: 'Descarga eléctrica, quemaduras o humo',
        probabilidad: 'Baja',
        severidad: 'Grave',
        nivel: 'Medio'
      },
      {
        actividad: 'Manejo de papelería y combustibles',
        peligro: 'Acumulación junto a equipos eléctricos',
        riesgo: 'Inicio y propagación de incendio',
        consecuencia: 'Quemaduras e inhalación de humo',
        probabilidad: 'Baja',
        severidad: 'Grave',
        nivel: 'Medio'
      },
      {
        actividad: 'Evacuación desde cajas y ventanillas',
        peligro: 'Accesos controlados, obstáculos o mobiliario',
        riesgo: 'Retraso en desalojo o caídas',
        consecuencia: 'Golpes, lesiones y mayor exposición',
        probabilidad: 'Baja',
        severidad: 'Grave',
        nivel: 'Medio'
      },
      {
        actividad: 'Corte y cierre de operaciones',
        peligro: 'Exigencia de precisión y presión de tiempo',
        riesgo: 'Fatiga mental y estrés laboral',
        consecuencia: 'Agotamiento y disminución de la atención',
        probabilidad: 'Media',
        severidad: 'Leve',
        nivel: 'Bajo'
      }
    ],
    blockB: [
      {
        riesgo: 'Violencia externa y conflictos',
        medidas: 'Cumplir protocolos institucionales de seguridad bancaria y canales de alerta.',
        autoproteccion: 'Mantener la calma, evitar confrontaciones y priorizar la integridad física.',
        responsable: 'Seguridad / Gerencia'
      },
      {
        riesgo: 'Ergonomía y movimientos repetitivos',
        medidas: 'Organización ergonómica del puesto, ajuste de silla y pausas de recuperación.',
        autoproteccion: 'Alternar posturas y realizar estiramientos breves de manos, muñecas y espalda.',
        responsable: 'Gerencia / RH'
      },
      {
        riesgo: 'Riesgo eléctrico e incendio',
        medidas: 'Uso adecuado de equipos, control de papelería y revisión de conexiones.',
        autoproteccion: 'Mantener orden y limpieza, evitar líquidos cerca de equipos y reportar fallas.',
        responsable: 'Mantenimiento'
      },
      {
        riesgo: 'Evacuación y emergencias',
        medidas: 'Conservar rutas libres de obstáculos y participar en capacitación y simulacros.',
        autoproteccion: 'Identificar salidas y medios de alertamiento; evacuar con orden.',
        responsable: 'UIPC / Brigadas'
      }
    ],
    recommendations: [
      'Ante incendio o humo, emergencia médica, evacuación, falla eléctrica, violencia o fenómeno hidrometeorológico, activar los protocolos institucionales de emergencia.',
      'La protección de la vida y la integridad física de las personas tiene prioridad absoluta sobre la continuidad de operaciones, documentos y bienes materiales.'
    ]
  },
  {
    id: 'atencion_cliente',
    title: 'PERSONAL DE ATENCIÓN Y ORIENTACIÓN AL CLIENTE',
    area: 'Sala de espera / Acceso principal',
    activities: [
      'Recepción y orientación inicial de usuarios.',
      'Canalización a cajas, ejecutivos o cajeros automáticos.',
      'Apoyo en flujo de fila y control de afluencia.'
    ],
    matchRegex: /orientaci[oó]n|anfitri[oó]n|recepci[oó]n|atenci[oó]n\s*al\s*cliente/i,
    blockA: [
      { actividad: 'Orientación en piso de ventas', peligro: 'Bipedestación prolongada', riesgo: 'Fatiga física y circulatoria', consecuencia: 'Dolor en piernas o espalda', probabilidad: 'Media', severidad: 'Moderada', nivel: 'Medio' },
      { actividad: 'Control de filas', peligro: 'Aglomeraciones o pisos húmedos', riesgo: 'Caídas o conflictos', consecuencia: 'Golpes o estrés', probabilidad: 'Media', severidad: 'Moderada', nivel: 'Medio' },
      { actividad: 'Asistencia a usuarios', peligro: 'Emergencias médicas de clientes', riesgo: 'Exposición biológica / estrés', consecuencia: 'Contagio o sobrecarga emocional', probabilidad: 'Baja', severidad: 'Moderada', nivel: 'Bajo' }
    ],
    blockB: [
      { riesgo: 'Bipedestación y caídas', medidas: 'Rotación periódica de posiciones y señalización de pisos.', autoproteccion: 'Usar calzado ergonómico antiderrapante y alternar apoyos.', responsable: 'Gerencia' },
      { riesgo: 'Aglomeraciones y conflictos', medidas: 'Organización de filas respetando rutas de evacuación.', autoproteccion: 'Mantener tono respetuoso y solicitar apoyo de seguridad si escala.', responsable: 'Seguridad / Gerencia' }
    ],
    recommendations: [
      'Identificar discretamente a clientes con movilidad reducida o que requieran asistencia en emergencias.',
      'Mantener despejados los accesos y salidas del área de espera.'
    ]
  },
  {
    id: 'seguridad',
    title: 'PERSONAL DE SEGURIDAD',
    area: 'Acceso principal y áreas perimetrales',
    activities: [
      'Control de acceso y vigilancia preventiva.',
      'Rondines de supervisión en zonas autorizadas.',
      'Apoyo en contención y atención de emergencias.'
    ],
    matchRegex: /seguridad|vigilante|guardia/i,
    blockA: [
      { actividad: 'Control de acceso', peligro: 'Agresiones externas', riesgo: 'Violencia física o verbal', consecuencia: 'Lesiones graves', probabilidad: 'Media', severidad: 'Grave', nivel: 'Alto' },
      { actividad: 'Vigilancia de pie', peligro: 'Permanencia prolongada de pie', riesgo: 'Fatiga y lesiones osteomusculares', consecuencia: 'Inflamación o dolor crónico', probabilidad: 'Media', severidad: 'Moderada', nivel: 'Medio' },
      { actividad: 'Rondines e intervención', peligro: 'Emergencias o desplazamientos', riesgo: 'Caídas, golpes o exposición', consecuencia: 'Lesiones diversas', probabilidad: 'Baja', severidad: 'Grave', nivel: 'Medio' }
    ],
    blockB: [
      { riesgo: 'Violencia externa', medidas: 'Protocolos de vigilancia, comunicación directa y respaldo policial.', autoproteccion: 'Privilegiar disuasión preventiva y protección de ocupantes.', responsable: 'Empresa de seguridad / Gerencia' },
      { riesgo: 'Fatiga física y caídas', medidas: 'Relevos periódicos y rutas seguras de rondín.', autoproteccion: 'Mantener atención en desniveles y usar equipo autorizado.', responsable: 'Supervisor de seguridad' }
    ],
    recommendations: [
      'Facilitar el libre acceso de cuerpos de emergencia (Bomberos, Cruz Roja, Protección Civil).',
      'Mantener despejada la puerta principal durante evacuaciones.'
    ]
  },
  {
    id: 'limpieza',
    title: 'PERSONAL DE LIMPIEZA',
    area: 'Instalaciones generales y sanitarios',
    activities: [
      'Limpieza y desinfección de pisos, mobiliario y sanitarios.',
      'Manejo de residuos y reposición de insumos.'
    ],
    matchRegex: /limpieza|intendencia|aseo/i,
    blockA: [
      { actividad: 'Uso de productos de limpieza', peligro: 'Sustancias químicas', riesgo: 'Contacto dérmico o inhalación', consecuencia: 'Irritación o intoxicación leve', probabilidad: 'Media', severidad: 'Moderada', nivel: 'Medio' },
      { actividad: 'Lavado de pisos', peligro: 'Superficies húmedas', riesgo: 'Resbalones y caídas', consecuencia: 'Golpes o fracturas', probabilidad: 'Media', severidad: 'Moderada', nivel: 'Medio' },
      { actividad: 'Manejo de residuos y equipos', peligro: 'Sobreesfuerzo y contacto eléctrico', riesgo: 'Lesión lumbar o descarga', consecuencia: 'Distensión o quemadura', probabilidad: 'Baja', severidad: 'Moderada', nivel: 'Bajo' }
    ],
    blockB: [
      { riesgo: 'Sustancias químicas', medidas: 'Envases etiquetados, HDS disponibles y equipo de protección personal.', autoproteccion: 'Usar guantes, nunca mezclar cloro con otros químicos y ventilar el área.', responsable: 'Proveedor / Gerencia' },
      { riesgo: 'Resbalones y caídas', medidas: 'Colocar conos de piso mojado y secar de inmediato.', autoproteccion: 'Usar calzado antiderrapante y trabajar por secciones.', responsable: 'Personal de limpieza' }
    ],
    recommendations: [
      'Mantener el cuarto de limpieza ordenado y los productos alejados de fuentes de calor.'
    ]
  },
  {
    id: 'mantenimiento',
    title: 'PERSONAL DE MANTENIMIENTO',
    area: 'Instalaciones eléctricas y generales',
    activities: [
      'Mantenimiento preventivo y correctivo de instalaciones.',
      'Uso de herramientas y revisión de equipos auxiliares.'
    ],
    matchRegex: /mantenimiento|t[eé]cnico|electricista/i,
    blockA: [
      { actividad: 'Revisión de instalaciones', peligro: 'Energía eléctrica', riesgo: 'Contacto eléctrico o arco', consecuencia: 'Quemaduras o descarga grave', probabilidad: 'Baja', severidad: 'Grave', nivel: 'Medio' },
      { actividad: 'Uso de herramientas', peligro: 'Herramientas manuales o eléctricas', riesgo: 'Golpes y cortes', consecuencia: 'Heridas o contusiones', probabilidad: 'Media', severidad: 'Moderada', nivel: 'Medio' },
      { actividad: 'Trabajos en altura o carga', peligro: 'Escaleras y químicos', riesgo: 'Caídas o exposición', consecuencia: 'Lesiones moderadas a graves', probabilidad: 'Baja', severidad: 'Grave', nivel: 'Medio' }
    ],
    blockB: [
      { riesgo: 'Riesgo eléctrico', medidas: 'Desenergización previa, bloqueo y etiquetado, herramienta aislada.', autoproteccion: 'Utilizar EPP dieléctrico y verificar ausencia de tensión.', responsable: 'Mantenimiento / Gerencia' },
      { riesgo: 'Golpes, cortes y caídas', medidas: 'Permisos de trabajo y revisión de escaleras antes de usar.', autoproteccion: 'Mantener tres puntos de apoyo y área delimitada.', responsable: 'Mantenimiento' }
    ],
    recommendations: [
      'Comunicar previamente a la gerencia cualquier corte temporal de energía o acceso.'
    ]
  },
  {
    id: 'archivo_admin',
    title: 'PERSONAL DE ARCHIVO Y ADMINISTRACIÓN',
    area: 'Papelería, archivo y oficinas administrativas',
    activities: [
      'Clasificación y resguardo documental.',
      'Manejo de insumos de oficina y archivo.'
    ],
    matchRegex: /archivo|administrativ|papeler[ií]a|auxiliar/i,
    blockA: [
      { actividad: 'Manejo de cajas y expedientes', peligro: 'Manipulación manual de cargas', riesgo: 'Sobreesfuerzo y ergonómico', consecuencia: 'Lumbalgia o fatiga', probabilidad: 'Media', severidad: 'Moderada', nivel: 'Medio' },
      { actividad: 'Estanterías con papel', peligro: 'Acumulación combustible / altura', riesgo: 'Caída de objetos o incendio', consecuencia: 'Golpes o propagación de fuego', probabilidad: 'Baja', severidad: 'Grave', nivel: 'Medio' },
      { actividad: 'Circulación en bodega/archivo', peligro: 'Cajas en pasillos', riesgo: 'Obstrucción y tropiezos', consecuencia: 'Caídas o bloqueo de ruta', probabilidad: 'Baja', severidad: 'Moderada', nivel: 'Bajo' }
    ],
    blockB: [
      { riesgo: 'Sobreesfuerzos y caída de objetos', medidas: 'Almacenar cargas pesadas en niveles bajos y asegurar estanterías.', autoproteccion: 'Flexionar rodillas al levantar cajas y no exceder peso seguro.', responsable: 'Administración' },
      { riesgo: 'Carga combustible', medidas: 'Control de inventarios, cero fuentes de ignición y extintor cercano.', autoproteccion: 'Mantener pasillos libres y orden documental.', responsable: 'Gerencia' }
    ],
    recommendations: [
      'Evitar apilar cajas a menos de 45 cm de luminarias o detectores de humo.'
    ]
  }
];

export interface ResolvedJobRiskProfile {
  profile: BankJobRiskProfile;
  employees: string[];
}

/**
 * Agrupa automáticamente los puestos laborales reales registrados en la sucursal
 * (sin confundirlos con las funciones de brigada y sin inventar empleados).
 */
export function resolveBranchJobRiskProfiles(data: BankPIPCData): ResolvedJobRiskProfile[] {
  const allEntries: Array<{ name: string; puesto: string }> = [];
  if (data.titularNombre?.trim()) {
    allEntries.push({
      name: data.titularNombre.trim(),
      puesto: data.titularPuesto?.trim() || 'GERENTE DE SUCURSAL'
    });
  }
  if (data.suplenteNombre?.trim()) {
    allEntries.push({
      name: data.suplenteNombre.trim(),
      puesto: data.suplentePuesto?.trim() || 'SUBGERENTE / RESPONSABLE OPERATIVO'
    });
  }
  for (const p of (data.personnel || []) as BankPersonnelMember[]) {
    if (!p.name?.trim()) continue;
    allEntries.push({ name: p.name.trim(), puesto: p.puesto?.trim() || 'EJECUTIVO' });
  }

  const normalizeRole = (s: string) =>
    String(s || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const map = new Map<string, { profile: BankJobRiskProfile; employees: Set<string> }>();
  for (const entry of allEntries) {
    const normPuesto = normalizeRole(entry.puesto);
    let matched: BankJobRiskProfile | undefined;
    // Evaluar primero operador cajero si el puesto laboral coincide explícitamente (incluso si es suplente UIPC)
    const cajeroProf = BANK_JOB_RISK_PROFILES.find((p) => p.id === 'cajero');
    if (cajeroProf && cajeroProf.matchRegex.test(normPuesto)) {
      matched = cajeroProf;
    } else {
      for (const prof of BANK_JOB_RISK_PROFILES) {
        if (prof.excludeRegex?.test(normPuesto)) continue;
        if (prof.matchRegex.test(normPuesto)) {
          matched = prof;
          break;
        }
      }
    }
    if (!matched) {
      // Perfil por defecto para puestos operativos bancarios no catalogados
      matched = BANK_JOB_RISK_PROFILES.find((p) => p.id === 'ejecutivo')!;
    }
    const existing = map.get(matched.id);
    if (existing) {
      existing.employees.add(entry.name);
    } else {
      map.set(matched.id, { profile: matched, employees: new Set([entry.name]) });
    }
  }

  // Preservar orden lógico del catálogo
  return BANK_JOB_RISK_PROFILES.filter((p) => map.has(p.id)).map((p) => ({
    profile: p,
    employees: Array.from(map.get(p.id)!.employees)
  }));
}
