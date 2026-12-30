import {
  BankPIPCData,
  PlanLayerId,
  PlanPlacedElement,
  getEffectiveLayerElements
} from './pipcBankTypes';
import { loadCrossOriginImage } from './generateCroquis250mImage';

export const BANK_SIGNAL_PALETTE: {
  type: string;
  label: string;
  imgUrl?: string;
  badgeColor?: string;
}[] = [
  { type: 'extintor', label: 'Extintor', imgUrl: '/senales/extintor.png' },
  { type: 'detector_humo', label: 'Detector de humo', imgUrl: '/senales/detector_humo.png' },
  { type: 'lampara_emergencia', label: 'Lámpara de emergencia', imgUrl: '/senales/lampara_emergencia.png' },
  { type: 'botiquin', label: 'Botiquín', imgUrl: '/senales/botiquin.png' },
  { type: 'ruta_evacuacion', label: 'Ruta de evacuación (der.)', imgUrl: '/senales/ruta_evacuacion.png' },
  { type: 'ruta_evacuacion_izq', label: 'Ruta de evacuación (izq.)', imgUrl: '/senales/ruta_evacuacion_izq.png' },
  { type: 'salida_emergencia', label: 'Salida de emergencia', imgUrl: '/senales/salida_emergencia.png' },
  { type: 'no_fumar', label: 'No fumar', imgUrl: '/senales/no_fumar.png' },
  { type: 'no_pasar', label: 'No pasar', imgUrl: '/senales/no_pasar.png' },
  { type: 'que_hacer_emergencia', label: 'Qué hacer en caso de sismo / incendio', imgUrl: '/senales/que_hacer_emergencia.jpg' },
  { type: 'riesgo_electrico', label: 'Riesgo eléctrico', imgUrl: '/senales/riesgo_electrico.png' },
  { type: 'punto_reunion', label: 'Punto de reunión', imgUrl: '/senales/punto_reunion.png' },
  { type: 'zona_segura', label: 'Zona segura', imgUrl: '/senales/zona_segura.png' }
];

async function drawElementsOnCanvas(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  els: PlanPlacedElement[]
) {
  const sigImgs: Record<string, HTMLImageElement> = {};
  for (const el of els) {
    if (el.kind === 'signal' && el.signalType) {
      const pal = BANK_SIGNAL_PALETTE.find((s) => s.type === el.signalType);
      if (pal?.imgUrl && !sigImgs[el.signalType]) {
        const im = await loadCrossOriginImage(pal.imgUrl);
        if (im) sigImgs[el.signalType] = im;
      }
    }
  }

  for (const el of els) {
    const cx = (el.xPct / 100) * W;
    const cy = (el.yPct / 100) * H;
    const sc = el.scale || 1;
    ctx.save();
    ctx.translate(cx, cy);
    if (el.rotation) ctx.rotate((el.rotation * Math.PI) / 180);

    if (el.kind === 'label') {
      const text = (el.label || '').toUpperCase();
      // Escalar dinámicamente las etiquetas según la dimensión mayor del plano (clave en planos verticales/altos)
      const portraitBoost = Math.max(1, Math.max(W, H) / 1400);
      const lFont = Math.round(28 * sc * portraitBoost);
      ctx.font = `bold ${lFont}px Arial, sans-serif`;
      const tw = ctx.measureText(text).width;
      const bw = tw + Math.round(28 * sc * portraitBoost);
      const bh = Math.round(lFont * 1.55);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#1d4ed8';
      ctx.lineWidth = Math.max(2.5, 3.5 * sc * portraitBoost);
      ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
      ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
      ctx.fillStyle = '#0f294a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 0, 1);
    } else if (el.kind === 'arrow') {
      const len = 54 * sc;
      ctx.fillStyle = el.color || '#dc2626';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-len / 2, -8 * sc);
      ctx.lineTo(len / 6, -8 * sc);
      ctx.lineTo(len / 6, -18 * sc);
      ctx.lineTo(len / 2, 0);
      ctx.lineTo(len / 6, 18 * sc);
      ctx.lineTo(len / 6, 8 * sc);
      ctx.lineTo(-len / 2, 8 * sc);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (el.kind === 'highlight') {
      const bw = 96 * sc;
      const bh = 54 * sc;
      const col = el.color || '#16a34a';
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = col;
      ctx.fillRect(-bw / 2, -bh / 2, bw, bh);
      ctx.globalAlpha = 0.95;
      ctx.strokeStyle = col;
      ctx.lineWidth = 4 * sc;
      ctx.strokeRect(-bw / 2, -bh / 2, bw, bh);
      if (el.label) {
        const txt = el.label.toUpperCase();
        ctx.font = `bold ${Math.round(13 * sc)}px Arial, sans-serif`;
        const tw = ctx.measureText(txt).width + 14 * sc;
        const th = 22 * sc;
        ctx.fillStyle = col;
        ctx.fillRect(-tw / 2, -bh / 2 - th - 2, tw, th);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(txt, 0, -bh / 2 - th / 2 - 2);
      }
      ctx.restore();
    } else if (el.kind === 'signal') {
      const sz = 46 * sc;
      const im = el.signalType ? sigImgs[el.signalType] : null;
      if (im) {
        const nw = im.naturalWidth || im.width || sz;
        const nh = im.naturalHeight || im.height || sz;
        const ratio = Math.min(sz / nw, sz / nh);
        const dw = nw * ratio;
        const dh = nh * ratio;
        ctx.drawImage(im, -dw / 2, -dh / 2, dw, dh);
      } else {
        const pal = BANK_SIGNAL_PALETTE.find((s) => s.type === el.signalType);
        ctx.fillStyle = pal?.badgeColor || '#16a34a';
        ctx.beginPath();
        ctx.arc(0, 0, 18 * sc, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3 * sc;
        ctx.stroke();
        ctx.fillStyle = el.signalType === 'lampara_emergencia' ? '#1f2937' : '#ffffff';
        ctx.font = `bold ${Math.round(13 * sc)}px Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          el.signalType === 'detector_humo'
            ? 'DH'
            : el.signalType === 'lampara_emergencia'
              ? 'LE'
              : 'PR',
          0,
          1
        );
      }
    }

    ctx.restore();
  }
}

/**
 * Renderiza una capa específica del plano en vivo directamente desde planLevels + planElements,
 * sin depender de que el usuario haya exportado manualmente cada pestaña ni de caché en Supabase.
 */
export async function renderPlanLayerToDataUrl(
  data: BankPIPCData,
  layerId: PlanLayerId,
  levelIndex = 0
): Promise<string | null> {
  const level = data.planLevels?.[levelIndex] || data.planLevels?.[0];
  if (!level?.imageDataUrl) {
    return data.exportedLayerImages?.[layerId] || null;
  }

  const baseImg = await loadCrossOriginImage(level.imageDataUrl);
  if (!baseImg) {
    return data.exportedLayerImages?.[layerId] || level.imageDataUrl || null;
  }

  const W = 1400;
  const H = Math.round((baseImg.naturalHeight / (baseImg.naturalWidth || 1)) * W) || 950;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return data.exportedLayerImages?.[layerId] || level.imageDataUrl || null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(baseImg, 0, 0, W, H);

  const targetLevelIdx = data.planLevels?.[levelIndex] ? levelIndex : 0;
  const els = getEffectiveLayerElements(data.planElements || [], layerId, targetLevelIdx);
  await drawElementsOnCanvas(ctx, W, H, els);

  return c.toDataURL('image/jpeg', 0.92);
}

/**
 * Renderiza el croquis con todos los botiquines colocados en el plano y encierra en un
 * CÍRCULO ROJO únicamente el botiquín indicado (para distinguirlo cuando hay 2 o más).
 * Solo se usa al generar el PDF.
 */
export async function renderBotiquinHighlightedCroquis(
  data: BankPIPCData,
  botiquinIndex: number,
  sourceItemId?: string
): Promise<string | null> {
  const level = data.planLevels?.[0];
  if (!level?.imageDataUrl) return null;

  // Reunir todos los íconos de botiquín en nivel 0 sin duplicar si están en dos capas
  const rawBots = (data.planElements || []).filter(
    (el) => el.levelIndex === 0 && el.kind === 'signal' && el.signalType === 'botiquin'
  );
  const botEls: PlanPlacedElement[] = [];
  for (const el of rawBots) {
    const dup = botEls.some(
      (b) => Math.abs(b.xPct - el.xPct) < 2 && Math.abs(b.yPct - el.yPct) < 2
    );
    if (!dup) botEls.push(el);
  }
  if (botEls.length === 0) return null;

  const baseImg = await loadCrossOriginImage(level.imageDataUrl);
  if (!baseImg) return null;

  const W = 1400;
  const H = Math.round((baseImg.naturalHeight / (baseImg.naturalWidth || 1)) * W) || 950;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(baseImg, 0, 0, W, H);

  await drawElementsOnCanvas(ctx, W, H, botEls);

  // Ubicar cuál botiquín corresponde destacar
  const target =
    (sourceItemId ? botEls.find((el) => el.id === sourceItemId) : undefined) ||
    botEls[botiquinIndex] ||
    botEls[0];

  if (target) {
    const cx = (target.xPct / 100) * W;
    const cy = (target.yPct / 100) * H;
    const radius = Math.max(44, 48 * (target.scale || 1));

    ctx.save();
    // Halo translúcido rojo
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 6, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.16)';
    ctx.fill();

    // Círculo rojo principal
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 8;
    ctx.stroke();

    // Etiqueta pequeña con el número del botiquín
    const badge = `#${String(botiquinIndex + 1).padStart(2, '0')}`;
    const bx = cx + radius * 0.72;
    const by = cy - radius * 0.72;
    ctx.beginPath();
    ctx.arc(bx, by, 18, 0, Math.PI * 2);
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, bx, by + 1);
    ctx.restore();
  }

  return c.toDataURL('image/jpeg', 0.92);
}
