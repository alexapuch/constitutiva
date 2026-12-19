import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Camera,
  Copy,
  Layers,
  Upload,
  X
} from 'lucide-react';
import Swal from 'sweetalert2';
import {
  BOTIQUIN_STATUS_LABELS,
  BotiquinCategory,
  BotiquinMaterialItem,
  BotiquinMaterialStatus,
  BotiquinRecord,
  BotiquinesSectionData,
  createEmptyBotiquinRecord,
  createInitialBotiquinMaterials,
  getBotiquinReviewSummary,
  isLegacyBotiquinCatalog,
  migrateLegacyBotiquinRecord
} from '../../utils/pipcBotiquines';

interface PIPCBotiquinesPanelProps {
  data: BotiquinesSectionData;
  onChange: (next: BotiquinesSectionData) => void;
  onSyncFromInventory: () => void;
  onCompressImageFile: (file: File) => Promise<string>;
}

const OBSERVATION_PRESETS = [
  'Requiere reposición',
  'Envase abierto',
  'Próximo a caducar',
  'Material deteriorado',
  'Cantidad insuficiente'
];

export default function PIPCBotiquinesPanel({
  data,
  onChange,
  onSyncFromInventory,
  onCompressImageFile
}: PIPCBotiquinesPanelProps) {
  const [subTab, setSubTab] = useState<BotiquinCategory>('fijo');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [copySourceId, setCopySourceId] = useState<string>('');
  const [showApplyMulti, setShowApplyMulti] = useState(false);
  const [applyTargetIds, setApplyTargetIds] = useState<string[]>([]);
  const [newMatName, setNewMatName] = useState('');
  const [newMatUnit, setNewMatUnit] = useState('Piezas');
  const [newMatUse, setNewMatUse] = useState('Atención de primeros auxilios');

  const items = data.items || [];

  // Migrar automáticamente botiquines guardados con el catálogo viejo al nuevo listado R-42
  useEffect(() => {
    if (items.some((b) => isLegacyBotiquinCatalog(b.materials))) {
      onChange({
        ...data,
        items: items.map((b) => migrateLegacyBotiquinRecord(b))
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);
  const fijos = useMemo(() => items.filter((b) => b.category === 'fijo'), [items]);
  const portatiles = useMemo(() => items.filter((b) => b.category === 'portatil'), [items]);
  const confirmedFijos = fijos.filter((b) => b.confirmed).length;
  const confirmedPortatiles = portatiles.filter((b) => b.confirmed).length;
  const totalConfirmed = confirmedFijos + confirmedPortatiles;

  const activeList = subTab === 'fijo' ? fijos : portatiles;
  const selectedRecord =
    activeList.find((b) => b.id === selectedId) || activeList[0] || null;

  const updateItem = (id: string, patch: Partial<BotiquinRecord>) => {
    onChange({
      ...data,
      noBotiquinesConfirmed: false,
      items: items.map((b) => (b.id === id ? { ...b, ...patch } : b))
    });
  };

  const handleAddBotiquin = () => {
    const rec = createEmptyBotiquinRecord(subTab, '', true);
    onChange({
      ...data,
      noBotiquinesConfirmed: false,
      items: [...items, rec]
    });
    setSelectedId(rec.id);
  };

  const handleDeleteBotiquin = (id: string) => {
    const next = items.filter((b) => b.id !== id);
    onChange({ ...data, items: next });
    if (selectedId === id) setSelectedId(null);
  };

  const handleMaterialChange = (
    botId: string,
    matId: string,
    patch: Partial<BotiquinMaterialItem>
  ) => {
    const target = items.find((b) => b.id === botId);
    if (!target) return;
    const nextMats = target.materials.map((m) => {
      if (m.id !== matId) return m;
      const merged = { ...m, ...patch };
      // Si se cambia el estado a "No aplica" -> cantidad en 0 automáticamente
      if (patch.status === 'no_aplica') {
        merged.quantity = '0';
      } else if (patch.quantity !== undefined) {
        // Si se escribe una cantidad positiva -> Disponible; si queda vacío o 0 -> No aplica
        const q = patch.quantity.trim();
        merged.status = q === '' || q === '0' ? 'no_aplica' : 'disponible';
      }
      return merged;
    });
    updateItem(botId, { materials: nextMats });
  };

  const handleClearAllMaterials = () => {
    if (!selectedRecord) return;
    const cleared = selectedRecord.materials.map((m) => ({
      ...m,
      quantity: '',
      status: 'no_aplica' as BotiquinMaterialStatus,
      observations: ''
    }));
    updateItem(selectedRecord.id, { materials: cleared });
  };

  const handlePrefillStandardMaterials = () => {
    if (!selectedRecord) return;
    updateItem(selectedRecord.id, {
      materials: createInitialBotiquinMaterials(selectedRecord.category)
    });
  };

  const handleAddCustomMaterial = () => {
    if (!selectedRecord || !newMatName.trim()) return;
    const customMat: BotiquinMaterialItem = {
      id: `mat-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: newMatName.trim(),
      quantity: '',
      unit: newMatUnit.trim() || 'Piezas',
      status: 'no_aplica',
      mainUse: newMatUse.trim() || 'Atención de primeros auxilios',
      observations: '',
      isCustom: true
    };
    updateItem(selectedRecord.id, {
      materials: [...selectedRecord.materials, customMat]
    });
    setNewMatName('');
  };

  const handleCopyFromOther = () => {
    if (!selectedRecord || !copySourceId) return;
    const src = items.find((b) => b.id === copySourceId);
    if (!src) return;
    // Copiar como base de captura y dejar pendiente de verificación hasta confirmación
    const copiedMats = src.materials.map((m) => ({
      ...m,
      id: `mat-cp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      status: 'pendiente' as BotiquinMaterialStatus
    }));
    updateItem(selectedRecord.id, { materials: copiedMats });
    setCopySourceId('');
    Swal.fire({
      icon: 'info',
      title: 'Contenido copiado',
      text: 'Los materiales se copiaron en estado "Pendiente de verificar" para su confirmación.',
      timer: 1800,
      showConfirmButton: false
    });
  };

  const handleApplyToMultiple = async () => {
    if (!selectedRecord || applyTargetIds.length === 0) return;
    const res = await Swal.fire({
      icon: 'warning',
      title: '¿Sobrescribir contenido?',
      text: `Se aplicará exactamente el contenido de este botiquín a ${applyTargetIds.length} unidad(es) seleccionada(s).`,
      showCancelButton: true,
      confirmButtonText: 'Sí, aplicar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#132949'
    });
    if (!res.isConfirmed) return;

    const templateMats = selectedRecord.materials;
    onChange({
      ...data,
      items: items.map((b) => {
        if (!applyTargetIds.includes(b.id)) return b;
        return {
          ...b,
          materials: templateMats.map((m) => ({
            ...m,
            id: `mat-ap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
          }))
        };
      })
    });
    setShowApplyMulti(false);
    setApplyTargetIds([]);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedRecord) return;
    const dataUrl = await onCompressImageFile(file);
    updateItem(selectedRecord.id, { photoDataUrl: dataUrl });
    e.target.value = '';
  };

  const summary = selectedRecord ? getBotiquinReviewSummary(selectedRecord.materials) : null;
  const effectivePreviewPhoto = selectedRecord
    ? selectedRecord.photoDataUrl || selectedRecord.recoveredPhotoDataUrl || ''
    : '';

  return (
    <div className="space-y-4">
      {/* Encabezado y Resumen */}
      <div className="bg-slate-50 dark:bg-gray-800/70 border border-slate-200 dark:border-gray-700 rounded-xl p-3.5 sm:p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm sm:text-base font-extrabold text-[#132949] dark:text-blue-200">
              BOTIQUINES DE PRIMEROS AUXILIOS
            </h4>
            <p className="text-xs text-slate-600 dark:text-gray-300 mt-0.5">
              Registra existencias reales verificadas de botiquines fijos y portátiles. Se recuperan automáticamente ubicaciones y fotos desde Señaléticas/Equipos.
            </p>
          </div>
          <button
            type="button"
            onClick={onSyncFromInventory}
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#132949] hover:bg-[#1e3d6b] text-white text-xs font-bold shadow-xs transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Sincronizar del inventario</span>
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5 mt-3">
          <div className="bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-lg p-2.5 text-center">
            <div className="text-lg font-black text-[#132949] dark:text-blue-300">{confirmedFijos}</div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-gray-400">Fijos confirmados</div>
          </div>
          <div className="bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-lg p-2.5 text-center">
            <div className="text-lg font-black text-[#132949] dark:text-blue-300">{confirmedPortatiles}</div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-gray-400">Portátiles confirmados</div>
          </div>
          <div className="bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 rounded-lg p-2.5 text-center">
            <div className="text-lg font-black text-[#A81F2B] dark:text-red-400">{totalConfirmed}</div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-gray-400">Total general</div>
          </div>
        </div>

        {totalConfirmed === 0 && (
          <label className="mt-3 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-lg px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={!!data.noBotiquinesConfirmed}
              onChange={(e) => onChange({ ...data, noBotiquinesConfirmed: e.target.checked })}
              className="rounded border-amber-400"
            />
            <span className="font-semibold">
              Confirmar ausencia física de botiquines en el establecimiento (mostrará advertencia de revisión en el PDF).
            </span>
          </label>
        )}
      </div>

      {/* Pestañas Fijos / Portátiles */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-gray-700 pb-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => {
              setSubTab('fijo');
              setSelectedId(null);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
              subTab === 'fijo'
                ? 'bg-[#132949] text-white shadow-xs'
                : 'bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 hover:bg-slate-200'
            }`}
          >
            Botiquines fijos ({fijos.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSubTab('portatil');
              setSelectedId(null);
            }}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors ${
              subTab === 'portatil'
                ? 'bg-[#132949] text-white shadow-xs'
                : 'bg-slate-100 dark:bg-gray-800 text-slate-700 dark:text-gray-300 hover:bg-slate-200'
            }`}
          >
            Botiquines portátiles ({portatiles.length})
          </button>
        </div>

        <button
          type="button"
          onClick={handleAddBotiquin}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Agregar {subTab === 'fijo' ? 'fijo' : 'portátil'}</span>
        </button>
      </div>

      {/* Tabla editable de ubicaciones */}
      <div className="border border-slate-200 dark:border-gray-700 rounded-xl overflow-hidden bg-white dark:bg-gray-900">
        {activeList.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-gray-400">
            No hay botiquines {subTab === 'fijo' ? 'fijos' : 'portátiles'} registrados. Haz clic en{' '}
            <strong>Agregar</strong> o en <strong>Sincronizar del inventario</strong>.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-[#132949] text-white">
                <tr>
                  <th className="px-2.5 py-2 text-center w-14">No.</th>
                  <th className="px-2.5 py-2 text-left">Ubicación</th>
                  <th className="px-2.5 py-2 text-center w-28">Tipo</th>
                  <th className="px-2.5 py-2 text-center w-32">Existencia física</th>
                  <th className="px-2.5 py-2 text-center w-28">Revisión</th>
                  <th className="px-2.5 py-2 text-center w-24">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-gray-800">
                {activeList.map((rec, idx) => {
                  const isSel = selectedRecord?.id === rec.id;
                  return (
                    <tr
                      key={rec.id}
                      onClick={() => setSelectedId(rec.id)}
                      className={`cursor-pointer transition-colors ${
                        isSel ? 'bg-blue-50/70 dark:bg-blue-900/20' : 'hover:bg-slate-50 dark:hover:bg-gray-800/50'
                      }`}
                    >
                      <td className="px-2.5 py-2 text-center font-extrabold text-[#132949] dark:text-blue-300">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="px-2.5 py-2">
                        <input
                          type="text"
                          value={rec.ubicacion}
                          onChange={(e) => updateItem(rec.id, { ubicacion: e.target.value })}
                          placeholder="Ej. Recepción, Cocina, Bodega..."
                          className="w-full px-2 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
                        />
                        {rec.sourceType === 'senaletica' && !rec.confirmed && (
                          <span className="inline-block mt-1 text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                            Detectado de señalética — confirmar si existe equipo físico
                          </span>
                        )}
                      </td>
                      <td className="px-2.5 py-2 text-center">
                        <select
                          value={rec.category}
                          onChange={(e) =>
                            updateItem(rec.id, { category: e.target.value as BotiquinCategory })
                          }
                          className="px-1.5 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-semibold"
                        >
                          <option value="fijo">Fijo</option>
                          <option value="portatil">Portátil</option>
                        </select>
                      </td>
                      <td className="px-2.5 py-2 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            updateItem(rec.id, { confirmed: !rec.confirmed });
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-bold ${
                            rec.confirmed
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {rec.confirmed ? (
                            <>
                              <CheckCircle2 className="w-3 h-3" /> Confirmado
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="w-3 h-3" /> Pendiente
                            </>
                          )}
                        </button>
                      </td>
                      <td className="px-2.5 py-2 text-center">
                        <input
                          type="date"
                          value={rec.reviewDate}
                          onChange={(e) => updateItem(rec.id, { reviewDate: e.target.value })}
                          className="px-1.5 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px]"
                        />
                      </td>
                      <td className="px-2.5 py-2 text-center">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteBotiquin(rec.id);
                          }}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                          title="Eliminar botiquín"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Editor individual de contenido y fotografía */}
      {selectedRecord && (
        <div className="border border-slate-200 dark:border-gray-700 rounded-xl p-3.5 sm:p-4 bg-white dark:bg-gray-900 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 dark:border-gray-800 pb-3">
            <div>
              <h5 className="text-sm font-extrabold text-[#132949] dark:text-blue-200">
                Contenido real — Botiquín {selectedRecord.category === 'fijo' ? 'Fijo' : 'Portátil'}{' '}
                #{String(activeList.findIndex((b) => b.id === selectedRecord.id) + 1).padStart(2, '0')}
              </h5>
              <p className="text-[11px] text-slate-500">
                {selectedRecord.ubicacion || 'Sin ubicación especificada'}
              </p>
            </div>

            {summary && (
              <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                  Disp: {summary.disponible}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800">
                  Falt: {summary.faltante}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                  Insuf: {summary.insuficiente}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800">
                  Cad/Det: {summary.caducado + summary.deteriorado}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                  N/A: {summary.no_aplica}
                </span>
              </div>
            )}
          </div>

          {/* Botones rápidos de limpieza y prellenado */}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={handlePrefillStandardMaterials}
              className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-[#132949] dark:text-blue-200 text-xs font-bold transition-colors"
            >
              Prellenar estándar
            </button>
            <button
              type="button"
              onClick={handleClearAllMaterials}
              className="px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 dark:bg-red-900/30 dark:hover:bg-red-900/50 text-[#A81F2B] dark:text-red-300 border border-red-200 dark:border-red-800 text-xs font-bold transition-colors"
            >
              Limpiar todo
            </button>
          </div>

          {/* Fotografía (subir o pegar Ctrl+V) + Medidas + Copiar / Aplicar */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div
              tabIndex={0}
              onPaste={async (e) => {
                const items = Array.from(e.clipboardData?.items || []);
                for (const item of items) {
                  if (item.type.startsWith('image/')) {
                    const file = item.getAsFile();
                    if (file && selectedRecord) {
                      e.preventDefault();
                      const dataUrl = await onCompressImageFile(file);
                      updateItem(selectedRecord.id, { photoDataUrl: dataUrl });
                      break;
                    }
                  }
                }
              }}
              className="p-3 rounded-lg bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700 focus:border-[#0f294a] focus:outline-none space-y-2.5"
            >
              <div className="flex items-center gap-3">
                {effectivePreviewPhoto ? (
                  <div className="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-300 shrink-0 bg-white">
                    <img
                      src={effectivePreviewPhoto}
                      alt="Foto botiquín"
                      className="w-full h-full object-contain"
                    />
                    {selectedRecord.photoDataUrl && (
                      <button
                        type="button"
                        onClick={() => updateItem(selectedRecord.id, { photoDataUrl: undefined })}
                        className="absolute top-0.5 right-0.5 bg-red-600 text-white rounded-full p-0.5"
                        title="Quitar foto cargada"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="w-16 h-16 rounded-lg border border-dashed border-slate-300 flex flex-col items-center justify-center text-slate-400 shrink-0 bg-white">
                    <Camera className="w-5 h-5" />
                    <span className="text-[9px] mt-0.5">Señal ref.</span>
                  </div>
                )}

                <div className="flex-1 min-w-0 space-y-1.5">
                  <div className="text-xs font-bold text-[#132949] dark:text-blue-200">
                    Fotografía del botiquín (subir o Ctrl+V)
                  </div>
                  <p className="text-[11px] text-slate-500 leading-tight">
                    {selectedRecord.photoDataUrl
                      ? 'Fotografía cargada manualmente.'
                      : selectedRecord.recoveredPhotoDataUrl
                        ? 'Fotografía recuperada automáticamente del inventario.'
                        : 'Haz clic en este recuadro y pega con Ctrl+V / Cmd+V o sube la foto.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-900 border border-slate-300 dark:border-gray-600 text-[11px] font-bold cursor-pointer hover:bg-slate-100">
                      <Upload className="w-3 h-3" />
                      <span>{selectedRecord.photoDataUrl ? 'Sustituir foto' : 'Subir fotografía'}</span>
                      <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
                    </label>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const clipItems = await navigator.clipboard.read();
                          for (const ci of clipItems) {
                            const imgType = ci.types.find((t) => t.startsWith('image/'));
                            if (imgType) {
                              const blob = await ci.getType(imgType);
                              const file = new File([blob], `botiquin-${Date.now()}.png`, { type: imgType });
                              const dataUrl = await onCompressImageFile(file);
                              updateItem(selectedRecord.id, { photoDataUrl: dataUrl });
                              return;
                            }
                          }
                        } catch {
                          // fallback: usuario puede usar Ctrl+V directamente en el recuadro enfocado
                        }
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#132949] text-white text-[11px] font-bold hover:bg-[#1e3d6b]"
                      title="Pegar imagen desde el portapapeles"
                    >
                      <span>Pegar foto</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="pt-1 border-t border-slate-200 dark:border-gray-700">
                <label className="block text-[11px] font-bold text-[#132949] dark:text-blue-200 mb-1">
                  Medidas del botiquín (Alto × Ancho)
                </label>
                <input
                  type="text"
                  value={
                    selectedRecord.dimensions !== undefined
                      ? selectedRecord.dimensions
                      : selectedRecord.category === 'fijo'
                        ? '37 cm de alto × 30 cm de largo × 8 cm de ancho'
                        : ''
                  }
                  onChange={(e) => updateItem(selectedRecord.id, { dimensions: e.target.value })}
                  placeholder="Ej. 37 cm de alto × 30 cm de largo × 8 cm de ancho"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                />
              </div>
            </div>

            <div className="p-3 rounded-lg bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700 space-y-2">
              <div className="text-xs font-bold text-[#132949] dark:text-blue-200">
                Agilizar captura
              </div>
              <div className="flex gap-1.5">
                <select
                  value={copySourceId}
                  onChange={(e) => setCopySourceId(e.target.value)}
                  className="flex-1 px-2 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
                >
                  <option value="">Copiar contenido de otro botiquín...</option>
                  {items
                    .filter((b) => b.id !== selectedRecord.id)
                    .map((b, i) => (
                      <option key={b.id} value={b.id}>
                        {b.category === 'fijo' ? 'Fijo' : 'Portátil'} ({b.ubicacion || `#${i + 1}`})
                      </option>
                    ))}
                </select>
                <button
                  type="button"
                  onClick={handleCopyFromOther}
                  disabled={!copySourceId}
                  className="px-2.5 py-1.5 rounded-lg bg-[#132949] text-white text-xs font-bold disabled:opacity-40 inline-flex items-center gap-1"
                >
                  <Copy className="w-3 h-3" /> Copiar
                </button>
              </div>

              {items.length > 1 && (
                <div>
                  <button
                    type="button"
                    onClick={() => setShowApplyMulti((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#132949] dark:text-blue-300 hover:underline"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Aplicar este contenido a varios botiquines</span>
                  </button>
                  {showApplyMulti && (
                    <div className="mt-2 p-2 rounded border border-slate-200 bg-white dark:bg-gray-900 space-y-1.5">
                      {items
                        .filter((b) => b.id !== selectedRecord.id)
                        .map((b, i) => (
                          <label key={b.id} className="flex items-center gap-2 text-[11px]">
                            <input
                              type="checkbox"
                              checked={applyTargetIds.includes(b.id)}
                              onChange={(e) =>
                                setApplyTargetIds((prev) =>
                                  e.target.checked ? [...prev, b.id] : prev.filter((x) => x !== b.id)
                                )
                              }
                            />
                            <span>
                              {b.category === 'fijo' ? 'Fijo' : 'Portátil'} — {b.ubicacion || `Unidad ${i + 1}`}
                            </span>
                          </label>
                        ))}
                      <button
                        type="button"
                        onClick={handleApplyToMultiple}
                        disabled={applyTargetIds.length === 0}
                        className="px-2.5 py-1 rounded bg-[#A81F2B] text-white text-[11px] font-bold disabled:opacity-40"
                      >
                        Confirmar y aplicar
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Tabla editable de materiales */}
          <div className="overflow-x-auto border border-slate-200 dark:border-gray-700 rounded-lg">
            <table className="w-full text-xs">
              <thead className="bg-slate-100 dark:bg-gray-800 text-[#132949] dark:text-gray-200 font-bold">
                <tr>
                  <th className="px-2 py-2 text-left min-w-[240px]">Material o insumo</th>
                  <th className="px-2 py-2 text-center w-28">Cantidad</th>
                  <th className="px-2 py-2 text-center w-24">Unidad</th>
                  <th className="px-2 py-2 text-center w-44">Estado</th>
                  <th className="px-2 py-2 w-8"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-gray-800">
                {selectedRecord.materials.map((mat) => {
                  const isNA = mat.status === 'no_aplica' || String(mat.quantity).trim() === '0';
                  const numQty = Math.max(0, Number(String(mat.quantity).replace(/[^\d.]/g, '')) || 0);
                  return (
                  <tr
                    key={mat.id}
                    className={`hover:bg-slate-50/70 dark:hover:bg-gray-800/40 transition-opacity ${
                      isNA ? 'opacity-60 bg-slate-50/40 dark:bg-gray-900/30' : ''
                    }`}
                  >
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={mat.name}
                        onChange={(e) =>
                          handleMaterialChange(selectedRecord.id, mat.id, { name: e.target.value })
                        }
                        className="w-full px-1.5 py-1 rounded border border-transparent hover:border-slate-300 focus:border-blue-500 bg-transparent font-semibold"
                      />
                    </td>
                    <td className="px-1.5 py-1.5">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            const next = Math.max(0, numQty - 1);
                            handleMaterialChange(selectedRecord.id, mat.id, {
                              quantity: String(next)
                            });
                          }}
                          className="w-6 h-6 rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-slate-100 font-bold text-slate-700 dark:text-gray-200 leading-none touch-manipulation"
                          title="Restar 1"
                        >
                          −
                        </button>
                        <input
                          type="text"
                          inputMode="numeric"
                          value={mat.quantity}
                          onChange={(e) =>
                            handleMaterialChange(selectedRecord.id, mat.id, { quantity: e.target.value })
                          }
                          placeholder="0"
                          className="w-10 px-1 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-center font-semibold"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            handleMaterialChange(selectedRecord.id, mat.id, {
                              quantity: String(numQty + 1)
                            })
                          }
                          className="w-6 h-6 rounded border border-slate-300 dark:border-gray-600 bg-white dark:bg-gray-800 hover:bg-slate-100 font-bold text-slate-700 dark:text-gray-200 leading-none touch-manipulation"
                          title="Sumar 1"
                        >
                          +
                        </button>
                      </div>
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={mat.unit}
                        onChange={(e) =>
                          handleMaterialChange(selectedRecord.id, mat.id, { unit: e.target.value })
                        }
                        className="w-full px-1.5 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-center"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="inline-flex items-center gap-1 w-full">
                        <select
                          value={mat.status}
                          onChange={(e) =>
                            handleMaterialChange(selectedRecord.id, mat.id, {
                              status: e.target.value as BotiquinMaterialStatus
                            })
                          }
                          className="flex-1 min-w-0 px-1.5 py-1 rounded border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-[11px] font-semibold"
                        >
                          {(Object.keys(BOTIQUIN_STATUS_LABELS) as BotiquinMaterialStatus[]).map((st) => (
                            <option key={st} value={st}>
                              {BOTIQUIN_STATUS_LABELS[st]}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            if (isNA) {
                              handleMaterialChange(selectedRecord.id, mat.id, {
                                status: 'disponible',
                                quantity: numQty > 0 ? String(numQty) : '1'
                              });
                            } else {
                              handleMaterialChange(selectedRecord.id, mat.id, {
                                status: 'no_aplica',
                                quantity: '0'
                              });
                            }
                          }}
                          className={`shrink-0 px-1.5 py-1 rounded border text-[10px] font-extrabold touch-manipulation ${
                            isNA
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                              : 'border-slate-300 bg-slate-100 text-slate-600 hover:bg-amber-50 hover:text-amber-700 hover:border-amber-300'
                          }`}
                          title={isNA ? 'Volver a activar como Disponible' : 'Marcar como No aplica (0)'}
                        >
                          {isNA ? 'Activar' : 'N/A'}
                        </button>
                      </div>
                    </td>
                    <td className="px-2 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() =>
                          updateItem(selectedRecord.id, {
                            materials: selectedRecord.materials.filter((m) => m.id !== mat.id)
                          })
                        }
                        className="text-slate-400 hover:text-red-600 p-1"
                        title="Retirar material"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Observaciones generales del botiquín */}
          <div className="p-3 rounded-lg bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700 space-y-1.5">
            <label className="block text-xs font-bold text-[#132949] dark:text-blue-200">
              Observaciones generales del botiquín
            </label>
            <textarea
              rows={2}
              value={selectedRecord.generalObservations || ''}
              onChange={(e) =>
                updateItem(selectedRecord.id, { generalObservations: e.target.value })
              }
              placeholder="Notas generales sobre el estado del gabinete, ubicación o caducidad de los insumos..."
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs resize-y"
            />
          </div>

          {/* Agregar material personalizado */}
          <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-gray-800/60 border border-slate-200 dark:border-gray-700 flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
            <input
              type="text"
              value={newMatName}
              onChange={(e) => setNewMatName(e.target.value)}
              placeholder="Nuevo material personalizado..."
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
            />
            <input
              type="text"
              value={newMatUnit}
              onChange={(e) => setNewMatUnit(e.target.value)}
              placeholder="Unidad"
              className="w-full sm:w-28 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
            />
            <input
              type="text"
              value={newMatUse}
              onChange={(e) => setNewMatUse(e.target.value)}
              placeholder="Uso principal"
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 text-xs"
            />
            <button
              type="button"
              onClick={handleAddCustomMaterial}
              disabled={!newMatName.trim()}
              className="px-3 py-1.5 rounded-lg bg-[#132949] text-white text-xs font-bold disabled:opacity-40 inline-flex items-center justify-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Agregar material
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
