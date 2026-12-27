import { PDFDocument } from 'pdf-lib';
import JSZip from 'jszip';
import { encryptPDF } from '@pdfsmaller/pdf-encrypt-lite';
import { BANK_PROFILES, BankPIPCData } from './pipcBankTypes';
import { savePdf } from './savePdf';

export interface BankSplitSectionDef {
  id: string;
  label: string;
  filePrefix: string;
  v15Pages: number[];
  category: 'Organización' | 'Cronogramas' | 'Croquis' | 'Inventarios y riesgos' | 'Simulacros' | 'Emergencia y recuperación';
}

export const BANK_SPLIT_SECTIONS: BankSplitSectionDef[] = [
  // Organización
  { id: 'acta_constitutiva', label: 'Acta constitutiva', filePrefix: 'ACTA CONSTITUTIVA', v15Pages: [23], category: 'Organización' },
  { id: 'organigrama', label: 'Organigrama', filePrefix: 'ORGANIGRAMA', v15Pages: [24], category: 'Organización' },
  { id: 'designacion_responsables', label: 'Designación de responsables', filePrefix: 'DESIGNACION DE RESPONSABLES', v15Pages: [26, 27, 28, 29, 30, 31, 32], category: 'Organización' },
  { id: 'designacion_responsables_uipc', label: 'Designación de responsables (personalizada UIPC)', filePrefix: 'DESIGNACION DE RESPONSABLES UIPC', v15Pages: [3201], category: 'Organización' },
  { id: 'directorio_brigadas', label: 'Directorio de brigadas', filePrefix: 'DIRECTORIO BRIGADAS', v15Pages: [36], category: 'Organización' },

  // Cronogramas
  { id: 'cronograma_actividades', label: 'Cronograma de actividades', filePrefix: 'CRONOGRAMA ACTIVIDADES', v15Pages: [34], category: 'Cronogramas' },
  { id: 'cronograma_mantenimiento', label: 'Cronograma de mantenimiento', filePrefix: 'CRONOGRAMA MANTENIMIENTO', v15Pages: [68], category: 'Cronogramas' },
  { id: 'cronograma_capacitacion', label: 'Cronograma de capacitación', filePrefix: 'CRONOGRAMA CAPACITACION', v15Pages: [86, 87], category: 'Cronogramas' },
  { id: 'cronograma_difusion', label: 'Cronograma y medios de difusión', filePrefix: 'CRONOGRAMA DIFUSION', v15Pages: [9101, 9102], category: 'Cronogramas' },
  { id: 'difusion_programa', label: 'Difusión del programa interno', filePrefix: 'DIFUSION PROGRAMA INTERNO', v15Pages: [91, 9101, 9102], category: 'Cronogramas' },
  { id: 'cronograma_simulacros', label: 'Cronograma de simulacros', filePrefix: 'CRONOGRAMA SIMULACROS', v15Pages: [9201, 93], category: 'Cronogramas' },

  // Croquis
  { id: 'croquis_riesgos_circundantes', label: 'Croquis de riesgos circundantes', filePrefix: 'CROQUIS RIESGOS CIRCUNDANTES', v15Pages: [56], category: 'Croquis' },
  { id: 'croquis_riesgos_internos', label: 'Croquis de riesgos internos', filePrefix: 'CROQUIS RIESGOS INTERNOS', v15Pages: [60], category: 'Croquis' },
  { id: 'croquis_senaletica', label: 'Croquis distribución de señalética', filePrefix: 'CROQUIS DISTRIBUCION SENALETICA', v15Pages: [66], category: 'Croquis' },
  { id: 'croquis_equipos', label: 'Croquis equipos de emergencia', filePrefix: 'CROQUIS EQUIPOS DE EMERGENCIA', v15Pages: [71], category: 'Croquis' },

  // Inventarios y riesgos
  { id: 'inventario_recursos', label: 'Inventario de recursos totales', filePrefix: 'INVENTARIO RECURSOS TOTALES', v15Pages: [37, 38], category: 'Inventarios y riesgos' },
  { id: 'inventario_equipos', label: 'Inventario de señalización y equipos', filePrefix: 'INVENTARIO EQUIPOS Y SENALIZACION', v15Pages: [65, 72, 76, 79, 7901], category: 'Inventarios y riesgos' },
  { id: 'verificacion_equipos', label: 'Verificación de equipos y daños', filePrefix: 'VERIFICACION EQUIPOS', v15Pages: [11801], category: 'Inventarios y riesgos' },
  { id: 'riesgos_externos', label: 'Riesgos externos (análisis completo)', filePrefix: 'RIESGOS EXTERNOS', v15Pages: [40, 41, 4801, 42, 43, 44, 45, 47, 48, 49, 50], category: 'Inventarios y riesgos' },
  { id: 'listado_riesgos_externos', label: 'Listado de riesgos externos (perturbadores y matrices)', filePrefix: 'LISTADO RIESGOS EXTERNOS', v15Pages: [40, 41, 4801, 47, 48, 49, 50], category: 'Inventarios y riesgos' },
  { id: 'listado_riesgos_internos', label: 'Listado de riesgos internos', filePrefix: 'LISTADO RIESGOS INTERNOS', v15Pages: [5101, 51, 52, 53, 60], category: 'Inventarios y riesgos' },

  // Simulacros
  { id: 'cedula_simulacro', label: 'Cédula de simulacro', filePrefix: 'CEDULA SIMULACRO', v15Pages: [94, 95], category: 'Simulacros' },
  { id: 'evidencia_simulacro', label: 'Evidencia de simulacro', filePrefix: 'EVIDENCIA SIMULACRO', v15Pages: [96], category: 'Simulacros' },

  // Emergencia y recuperación
  { id: 'descripcion_alertamiento', label: 'Descripción de alertamiento', filePrefix: 'DESCRIPCION ALERTAMIENTO', v15Pages: [9901, 99], category: 'Emergencia y recuperación' },
  { id: 'plan_emergencia', label: 'Plan de emergencia y evacuación', filePrefix: 'PLAN EMERGENCIA', v15Pages: [100, 1005], category: 'Emergencia y recuperación' },
  { id: 'reestablecimiento_servicios', label: 'Reestablecimiento de servicios y continuidad', filePrefix: 'REESTABLECIMIENTO SERVICIOS', v15Pages: [117, 11701, 119, 125], category: 'Emergencia y recuperación' },
  { id: 'retorno_instalaciones', label: 'Retorno a las instalaciones', filePrefix: 'RETORNO A LAS INSTALACIONES', v15Pages: [119], category: 'Emergencia y recuperación' }
];

export function formatSplitSectionFileName(section: BankSplitSectionDef, data: BankPIPCData): string {
  const profile = BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex;
  const codeLabel = profile.branchCodeLabel || 'SIRH';
  const bankUpper = profile.name.toUpperCase();
  const code = (data.sirh || '').trim();
  const raw = `${section.filePrefix} ${bankUpper}${code ? ` ${codeLabel} ${code}` : ''}`;
  return `${raw.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()}.pdf`;
}

export function resolveSectionPageIndices(
  section: BankSplitSectionDef,
  v15PageGroups: Record<number, number[]>
): number[] {
  const out = new Set<number>();
  for (const num of section.v15Pages) {
    const arr = v15PageGroups[num];
    if (arr) {
      for (const idx of arr) out.add(idx);
    }
  }
  return Array.from(out).sort((a, b) => a - b);
}

export async function extractSplitSectionBytes(
  masterDoc: PDFDocument,
  indices: number[],
  protect = true
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(masterDoc, indices);
  for (const pg of copied) outDoc.addPage(pg);
  const raw = await outDoc.save({ useObjectStreams: true });
  if (!protect) return raw;
  try {
    return await encryptPDF(raw, '', {
      ownerPassword: 'Meyersound1##',
      allowPrinting: true,
      allowHighQualityPrint: true,
      allowModifying: false,
      allowCopying: false,
      allowAnnotating: false,
      allowFillingForms: false,
      allowAssembly: false
    });
  } catch {
    return raw;
  }
}

export async function downloadSingleSplitSection(
  masterBytes: Uint8Array,
  v15PageGroups: Record<number, number[]>,
  section: BankSplitSectionDef,
  data: BankPIPCData
): Promise<number> {
  const indices = resolveSectionPageIndices(section, v15PageGroups);
  if (indices.length === 0) return 0;
  const masterDoc = await PDFDocument.load(masterBytes);
  const pdfBytes = await extractSplitSectionBytes(masterDoc, indices, true);
  const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
  await savePdf(blob, formatSplitSectionFileName(section, data));
  return indices.length;
}

export async function downloadAllSplitSectionsZip(
  masterBytes: Uint8Array,
  v15PageGroups: Record<number, number[]>,
  data: BankPIPCData,
  onProgress?: (label: string, pct: number) => void
): Promise<number> {
  const masterDoc = await PDFDocument.load(masterBytes);
  const zip = new JSZip();
  let included = 0;

  for (let i = 0; i < BANK_SPLIT_SECTIONS.length; i++) {
    const sec = BANK_SPLIT_SECTIONS[i];
    const indices = resolveSectionPageIndices(sec, v15PageGroups);
    if (indices.length === 0) continue;
    onProgress?.(sec.label, Math.round(((i + 1) / BANK_SPLIT_SECTIONS.length) * 100));
    const pdfBytes = await extractSplitSectionBytes(masterDoc, indices, true);
    zip.file(formatSplitSectionFileName(sec, data), pdfBytes);
    included++;
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const profile = BANK_PROFILES[data.bankId] || BANK_PROFILES.banamex;
  const codeLabel = profile.branchCodeLabel || 'SIRH';
  const name = `PIPC POR PARTES ${profile.name.toUpperCase()} ${(data.sucursal || '').toUpperCase()} ${codeLabel} ${data.sirh || ''}`
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  await savePdf(zipBlob, `${name}.zip`);
  return included;
}
