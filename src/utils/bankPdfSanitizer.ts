import { PDFDict, PDFDocument, PDFName, PDFRawStream, decodePDFRawStream } from 'pdf-lib';

export interface SanitizeStats {
  streamsScanned: number;
  streamsModified: number;
  markersRemoved: number;
  wordResidualRemoved: number;
}

const LITERAL_PLACEHOLDER_PATTERNS: RegExp[] = [
  /\[Sucursal\]\s*\/\s*\[Ejercicio\]/gi,
  /\[NOMBRE DE LA SUCURSAL\]/gi,
  /\[Nombre de la sucursal\]/gi,
  /\[Domicilio completo\]/gi,
  /\[Municipio\]/gi,
  /\[Estado\]/gi,
  /SIRH\s*\[IDENTIFICADOR\]/gi,
  /\[Identificador\]/gi,
  /\[Sucursal\]/gi,
  /\[Ejercicio\]/gi
];

const RESIDUAL_WORD_PATTERNS: RegExp[] = [
  /Valoraci.n base de planificaci.n,?\s*retomada de las matrices del Word original\.?\s*Debe ratificarse seg.n las/gi,
  /tareas y condiciones reales de la sucursal\.?\s*Las actividades de mantenimiento especializado/gi,
  /corresponden a personal autorizado\./gi,
  /matrices del Word original/gi,
  /Word original/gi
];

function decodeHexToLatin1(hex: string): string | null {
  const cleaned = hex.replace(/\s+/g, '');
  if (cleaned.length < 4 || cleaned.length % 2 !== 0) return null;
  let out = '';
  for (let i = 0; i < cleaned.length; i += 2) {
    const byte = parseInt(cleaned.slice(i, i + 2), 16);
    if (Number.isNaN(byte)) return null;
    out += String.fromCharCode(byte);
  }
  return out;
}

function encodeLatin1ToHex(str: string): string {
  let out = '';
  for (let i = 0; i < str.length; i++) {
    out += (str.charCodeAt(i) & 0xff).toString(16).padStart(2, '0');
  }
  return out;
}

async function compressFlateIfAvailable(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof CompressionStream === 'undefined') return null;
  try {
    const cs = new CompressionStream('deflate');
    const writer = cs.writable.getWriter();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    writer.write(copy).catch(() => {});
    writer.close().catch(() => {});
    const buf = await new Response(cs.readable).arrayBuffer();
    return new Uint8Array(buf);
  } catch {
    return null;
  }
}

function latin1ToBytes(str: string): Uint8Array {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i++) out[i] = str.charCodeAt(i) & 0xff;
  return out;
}

function bytesToLatin1(bytes: Uint8Array): string {
  const CHUNK = 0x8000;
  let out = '';
  for (let i = 0; i < bytes.length; i += CHUNK) {
    out += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return out;
}

/**
 * Limpia marcadores residuales de plantilla y el texto oculto "Word original" dentro de
 * un flujo de contenido PDF (tanto cadenas literales (...) como hexadecimales <...>),
 * preservando intactos vectores, logotipos, imágenes, fuentes e hipervínculos.
 */
function sanitizeContentText(
  txt: string,
  removeWordResidualBox: boolean
): { out: string; markers: number; wordResidual: number } {
  let markers = 0;
  let wordResidual = 0;

  // 1) Cadenas literales PDF (...) — solo se reemplaza si coincide con un marcador exacto
  let out = txt.replace(/\((?:\\.|[^\\()])*\)/g, (match) => {
    const inner = match.slice(1, -1);
    let updated = inner;
    for (const re of LITERAL_PLACEHOLDER_PATTERNS) {
      updated = updated.replace(re, () => {
        markers++;
        return '';
      });
    }
    if (removeWordResidualBox) {
      for (const re of RESIDUAL_WORD_PATTERNS) {
        updated = updated.replace(re, () => {
          wordResidual++;
          return '';
        });
      }
    }
    return updated === inner ? match : `(${updated})`;
  });

  // 2) Cadenas hexadecimales PDF <...> (usadas por V15 cuando hay acentos con índices CID/WinAnsi)
  out = out.replace(/<([0-9A-Fa-f\s]+)>/g, (match, hexBody) => {
    const decoded = decodeHexToLatin1(hexBody);
    if (!decoded) return match;
    let updated = decoded;
    for (const re of LITERAL_PLACEHOLDER_PATTERNS) {
      updated = updated.replace(re, () => {
        markers++;
        return '';
      });
    }
    if (removeWordResidualBox) {
      if (
        /Valoraci.n base de planificaci.n/i.test(updated) ||
        /matrices del Word/i.test(updated) ||
        /Word original/i.test(updated)
      ) {
        wordResidual++;
        return '<>';
      }
    }
    return updated === decoded ? match : `<${encodeLatin1ToHex(updated)}>`;
  });

  return { out, markers, wordResidual };
}

async function sanitizeRawStream(
  stream: PDFRawStream,
  removeWordResidualBox: boolean,
  stats: SanitizeStats
): Promise<void> {
  stats.streamsScanned++;
  let decoded: Uint8Array;
  try {
    decoded = decodePDFRawStream(stream).decode();
  } catch {
    return;
  }
  const txt = bytesToLatin1(decoded);
  const hasAnyCandidate =
    txt.includes('[') ||
    (removeWordResidualBox && (txt.includes('56616c6f72') || /word|valorac|autorizado/i.test(txt)));
  if (!hasAnyCandidate) return;

  const { out, markers, wordResidual } = sanitizeContentText(txt, removeWordResidualBox);
  if (markers === 0 && wordResidual === 0) return;

  const newBytes = latin1ToBytes(out);
  const compressed = await compressFlateIfAvailable(newBytes);
  if (compressed) {
    (stream as any).contents = compressed;
    stream.dict.set(PDFName.of('Filter'), PDFName.of('FlateDecode'));
    stream.dict.set(PDFName.of('Length'), stream.dict.context.obj(compressed.length));
  } else {
    (stream as any).contents = newBytes;
    stream.dict.delete(PDFName.of('Filter'));
    stream.dict.set(PDFName.of('Length'), stream.dict.context.obj(newBytes.length));
  }
  stats.streamsModified++;
  stats.markersRemoved += markers;
  stats.wordResidualRemoved += wordResidual;
}

/**
 * Recorre únicamente las páginas estáticas provenientes del machote V15 (y el encabezado
 * incrustado v15HeaderEmbed) junto con sus Form XObjects anidados, eliminando marcadores
 * de plantilla ([Sucursal], [Ejercicio], [Identificador], [Nombre de la sucursal]) y el
 * texto residual oculto "Word original" de la página de Control de Riesgos (V15 P122).
 * NO toca anexos externos, firmas, fotografías ni páginas dinámicas nuevas.
 */
export async function sanitizeV15ResidualText(
  outDoc: PDFDocument,
  targets: Array<{ node: any; removeWordResidual?: boolean }>,
  extraFormStreamRefs: any[] = []
): Promise<SanitizeStats> {
  const stats: SanitizeStats = {
    streamsScanned: 0,
    streamsModified: 0,
    markersRemoved: 0,
    wordResidualRemoved: 0
  };
  const visited = new Set<any>();

  const walkResources = async (dict: any, removeWordResidual: boolean) => {
    if (!dict || visited.has(dict)) return;
    visited.add(dict);
    const resObj = dict.get ? outDoc.context.lookup(dict.get(PDFName.of('Resources'))) : null;
    if (!(resObj instanceof PDFDict)) return;
    const xobjDict = outDoc.context.lookup(resObj.get(PDFName.of('XObject')));
    if (!(xobjDict instanceof PDFDict)) return;

    for (const [, val] of xobjDict.entries()) {
      const s = outDoc.context.lookup(val);
      if (!(s instanceof PDFRawStream) || visited.has(s)) continue;
      const subtype = String(s.dict.get(PDFName.of('Subtype')) || '');
      if (subtype !== '/Form') continue;
      visited.add(s);
      await sanitizeRawStream(s, removeWordResidual, stats);
      await walkResources(s.dict, removeWordResidual);
    }
  };

  for (const t of targets) {
    const contents = t.node?.Contents?.();
    if (contents) {
      const refs = contents.array ? contents.array : [contents];
      for (const ref of refs) {
        const s = outDoc.context.lookup(ref);
        if (!(s instanceof PDFRawStream) || visited.has(s)) continue;
        visited.add(s);
        await sanitizeRawStream(s, Boolean(t.removeWordResidual), stats);
      }
    }
    await walkResources(t.node, Boolean(t.removeWordResidual));
  }

  for (const ref of extraFormStreamRefs) {
    const s = outDoc.context.lookup(ref);
    if (!(s instanceof PDFRawStream) || visited.has(s)) continue;
    visited.add(s);
    await sanitizeRawStream(s, false, stats);
    await walkResources(s.dict, false);
  }

  return stats;
}
