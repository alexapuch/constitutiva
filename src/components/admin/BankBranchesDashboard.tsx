import React, { useMemo, useState } from 'react';
import {
  Landmark,
  Plus,
  Search,
  MoreVertical,
  Pencil,
  CopyPlus,
  Archive,
  ArchiveRestore,
  Trash2,
  RotateCcw,
  RefreshCw,
  X
} from 'lucide-react';
import Swal from 'sweetalert2';
import {
  BANK_PROFILES,
  BankInstitutionId,
  BankMunicipalityId,
  MUNICIPALITY_PROFILES
} from '../../utils/pipcBankTypes';
import {
  BankBranchRecord,
  TRASH_RETENTION_DAYS,
  getTrashDaysRemaining,
  isBranchInTrash
} from '../../utils/bankBranchStore';

interface BankBranchesDashboardProps {
  branches: BankBranchRecord[];
  loadingCloud?: boolean;
  onRefresh?: () => void;
  onOpenBranch: (branch: BankBranchRecord) => void;
  onCreateBranch: (params: {
    bankId: BankInstitutionId;
    municipalityId: BankMunicipalityId;
    sucursal: string;
    sirh: string;
    ejercicio: string;
  }) => void;
  onDuplicateBranch: (branch: BankBranchRecord, nextEjercicio: string) => void;
  onToggleArchive: (branch: BankBranchRecord) => void;
  onDeleteBranch: (branch: BankBranchRecord) => void;
  onRestoreBranch: (branch: BankBranchRecord) => void;
  onPermanentDeleteBranch: (branch: BankBranchRecord) => void;
}

export default function BankBranchesDashboard({
  branches,
  loadingCloud,
  onRefresh,
  onOpenBranch,
  onCreateBranch,
  onDuplicateBranch,
  onToggleArchive,
  onDeleteBranch,
  onRestoreBranch,
  onPermanentDeleteBranch
}: BankBranchesDashboardProps) {
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState<'active' | 'archived' | 'trash'>('active');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Estado formulario nueva sucursal
  const [newBankId, setNewBankId] = useState<BankInstitutionId>('banamex');
  const [newMunId, setNewMunId] = useState<BankMunicipalityId>('merida');
  const [newSucursal, setNewSucursal] = useState('');
  const [newSirh, setNewSirh] = useState('');
  const [newEjercicio, setNewEjercicio] = useState(String(new Date().getFullYear()));

  const trashBranches = useMemo(
    () => branches.filter((b) => isBranchInTrash(b)),
    [branches]
  );
  const nonTrashBranches = useMemo(
    () => branches.filter((b) => !isBranchInTrash(b)),
    [branches]
  );
  const activeBranches = useMemo(
    () => nonTrashBranches.filter((b) => !b.archived),
    [nonTrashBranches]
  );
  const archivedCount = nonTrashBranches.length - activeBranches.length;
  const completedCount = useMemo(
    () => activeBranches.filter((b) => b.progressPercent >= 100).length,
    [activeBranches]
  );
  const inProgressCount = activeBranches.length - completedCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter((b) => {
      const inTrash = isBranchInTrash(b);
      if (tab === 'trash' && !inTrash) return false;
      if (tab === 'active' && (inTrash || b.archived)) return false;
      if (tab === 'archived' && (inTrash || !b.archived)) return false;
      if (!q) return true;
      const bankName = BANK_PROFILES[b.data.bankId]?.name || '';
      const haystack = `${b.commercialName} ${b.data.sucursal} ${b.data.sirh} ${bankName} ${b.data.municipio} ${b.data.ejercicio}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [branches, search, tab]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSucursal.trim()) {
      Swal.fire('Nombre requerido', 'Ingresa el nombre de la sucursal.', 'warning');
      return;
    }
    onCreateBranch({
      bankId: newBankId,
      municipalityId: newMunId,
      sucursal: newSucursal.trim(),
      sirh: newSirh.trim(),
      ejercicio: newEjercicio.trim() || String(new Date().getFullYear())
    });
    setNewSucursal('');
    setNewSirh('');
    setShowCreateForm(false);
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleDateString('es-MX', {
        day: '2-digit',
        month: 'short',
        year: 'numeric'
      });
    } catch {
      return '—';
    }
  };

  return (
    <div className="max-w-4xl mx-auto w-full p-4 sm:p-6 space-y-5">
      {/* Cabecera estilo Linear/Notion */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            PIPC bancarios
          </h2>
          <p className="text-xs text-slate-500 dark:text-gray-400">
            Administra tus programas internos de forma independiente
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loadingCloud}
              title="Actualizar lista desde la nube"
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-900 hover:bg-slate-50 dark:hover:bg-gray-800 text-slate-700 dark:text-gray-200 text-xs font-bold transition-colors touch-manipulation disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingCloud ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualizar</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCreateForm(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#004650] hover:bg-[#005a67] text-white text-xs font-bold shadow-xs transition-colors touch-manipulation"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva sucursal</span>
          </button>
        </div>
      </div>

      {/* Buscador + filtro Activas / Archivadas */}
      <div className="flex flex-col sm:flex-row gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar sucursal, SIRH/CR/CC, banco o municipio..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-gray-800 bg-white dark:bg-gray-900 text-xs text-slate-800 dark:text-gray-100 focus:outline-none focus:ring-2 focus:ring-[#004650]/25"
          />
        </div>
        <div className="flex items-center gap-1 bg-slate-100 dark:bg-gray-800 p-1 rounded-xl shrink-0">
          <button
            type="button"
            onClick={() => setTab('active')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'active'
                ? 'bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Activas ({activeBranches.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('archived')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'archived'
                ? 'bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Archivadas ({archivedCount})
          </button>
          <button
            type="button"
            onClick={() => setTab('trash')}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              tab === 'trash'
                ? 'bg-white dark:bg-gray-900 text-red-600 shadow-2xs'
                : trashBranches.length > 0
                  ? 'text-red-500 hover:text-red-700'
                  : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Papelera ({trashBranches.length})</span>
          </button>
        </div>
      </div>

      {tab === 'trash' && (
        <div className="flex items-start gap-2 px-3.5 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 text-[11.5px] text-amber-800 dark:text-amber-200">
          <Trash2 className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
          <span>
            Las sucursales enviadas a la papelera se conservan por máximo <strong>{TRASH_RETENTION_DAYS} días</strong>.
            Si no las recuperas antes de ese plazo, se eliminarán automáticamente de forma permanente.
          </span>
        </div>
      )}

      {/* Contadores */}
      <div className="grid grid-cols-3 gap-4 px-1">
        <div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white">
            {activeBranches.length}
          </div>
          <div className="text-xs text-slate-500">Sucursales</div>
        </div>
        <div>
          <div className="text-xl font-extrabold text-slate-900 dark:text-white">
            {inProgressCount}
          </div>
          <div className="text-xs text-slate-500">En elaboración</div>
        </div>
        <div>
          <div className="text-xl font-extrabold text-[#004650] dark:text-teal-300">
            {completedCount}
          </div>
          <div className="text-xs text-slate-500">Completas</div>
        </div>
      </div>

      {/* Formulario rápido "+ Nueva sucursal" */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="p-4 rounded-2xl bg-white dark:bg-gray-900 border-2 border-[#004650]/30 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Registrar nueva sucursal bancaria
            </h3>
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Institución</label>
              <select
                value={newBankId}
                onChange={(e) => setNewBankId(e.target.value as BankInstitutionId)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-semibold"
              >
                {Object.values(BANK_PROFILES).map((bp) => (
                  <option key={bp.id} value={bp.id} disabled={!bp.available}>
                    {bp.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Municipio</label>
              <select
                value={newMunId}
                onChange={(e) => setNewMunId(e.target.value as BankMunicipalityId)}
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs font-semibold"
              >
                {Object.values(MUNICIPALITY_PROFILES).map((mp) => (
                  <option key={mp.id} value={mp.id} disabled={!mp.available}>
                    {mp.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-bold text-slate-600 mb-1">Nombre de la sucursal *</label>
              <input
                type="text"
                value={newSucursal}
                onChange={(e) => setNewSucursal(e.target.value)}
                placeholder="Ej. Paseo de Montejo"
                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 mb-1">
                {BANK_PROFILES[newBankId]?.branchCodeLabel || 'SIRH'} / Ejercicio
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="text"
                  value={newSirh}
                  onChange={(e) => setNewSirh(e.target.value)}
                  placeholder={BANK_PROFILES[newBankId]?.branchCodeLabel || 'SIRH'}
                  className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
                />
                <input
                  type="text"
                  value={newEjercicio}
                  onChange={(e) => setNewEjercicio(e.target.value)}
                  placeholder="2026"
                  className="w-full px-2 py-2 rounded-lg border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-xs"
                />
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 rounded-lg bg-[#004650] text-white text-xs font-bold"
            >
              Crear y empezar a editar
            </button>
          </div>
        </form>
      )}

      {/* Lista de tarjetas de sucursales */}
      {loadingCloud && branches.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-500">
          Sincronizando sucursales...
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-8 rounded-2xl border-2 border-dashed border-slate-200 dark:border-gray-800 text-center space-y-2">
          <p className="text-xs font-semibold text-slate-500">
            {tab === 'trash'
              ? 'La papelera está vacía.'
              : tab === 'archived'
                ? 'No hay sucursales archivadas.'
                : search
                  ? 'No se encontraron sucursales con ese criterio.'
                  : 'Aún no tienes sucursales bancarias registradas.'}
          </p>
          {tab === 'active' && !search && (
            <button
              type="button"
              onClick={() => setShowCreateForm(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#004650] text-white text-xs font-bold"
            >
              <Plus className="w-4 h-4" /> Crear primera sucursal
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((branch) => {
            const bankName = BANK_PROFILES[branch.data.bankId]?.name || 'Banamex';
            const codeLabel = BANK_PROFILES[branch.data.bankId]?.branchCodeLabel || 'SIRH';
            const isComplete = branch.progressPercent >= 100;
            const isMenuOpen = openMenuId === branch.id;

            const inTrash = isBranchInTrash(branch);
            const daysLeft = inTrash ? getTrashDaysRemaining(branch) : TRASH_RETENTION_DAYS;

            return (
              <div
                key={branch.id}
                className={`relative p-4 rounded-2xl bg-white dark:bg-gray-900 border shadow-2xs space-y-3 transition-colors ${
                  inTrash
                    ? 'border-red-200 dark:border-red-900/50 bg-red-50/20'
                    : 'border-slate-200 dark:border-gray-800 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      inTrash
                        ? 'bg-red-50 dark:bg-red-950/40 text-red-500'
                        : 'bg-[#eef4f4] dark:bg-teal-950/40 text-[#004650] dark:text-teal-300'
                    }`}>
                      {inTrash ? <Trash2 className="w-5 h-5" /> : <Landmark className="w-5 h-5" />}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {branch.data.sucursal || branch.commercialName}
                      </h3>
                      <div className="text-xs text-slate-500 dark:text-gray-400">
                        {bankName} · {codeLabel} {branch.data.sirh || '---'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {branch.data.municipio || 'Mérida'} · Ejercicio {branch.data.ejercicio || '2026'} · Act. {formatDate(branch.updatedAt)}
                      </div>
                    </div>
                  </div>

                  {/* Acciones rápidas + Menú ⋮ */}
                  {!inTrash ? (
                  <div className="flex items-center gap-0.5 relative">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await Swal.fire({
                          title: '¿Mover a la papelera?',
                          text: `"${branch.commercialName}" se guardará en la Papelera durante ${TRASH_RETENTION_DAYS} días antes de borrarse definitivamente.`,
                          icon: 'warning',
                          showCancelButton: true,
                          confirmButtonText: 'Mover a papelera',
                          cancelButtonText: 'Cancelar',
                          confirmButtonColor: '#dc2626'
                        });
                        if (res.isConfirmed) onDeleteBranch(branch);
                      }}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 dark:hover:bg-red-950/30 hover:text-red-600 transition-colors"
                      title="Mover a la papelera (15 días)"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setOpenMenuId(isMenuOpen ? null : branch.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-gray-800 hover:text-slate-700"
                      title="Más opciones"
                    >
                      <MoreVertical className="w-4 h-4" />
                    </button>
                    {isMenuOpen && (
                      <div
                        className="absolute right-0 top-8 mt-1 w-52 rounded-xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 shadow-xl z-20 py-1 text-xs"
                        onMouseLeave={() => setOpenMenuId(null)}
                      >
                        <button
                          type="button"
                          onClick={async () => {
                            setOpenMenuId(null);
                            const nextYear = String(Number(branch.data.ejercicio || 2026) + 1);
                            const res = await Swal.fire({
                              title: `Duplicar para ${nextYear}`,
                              text: 'Se creará un nuevo programa independiente con las vigencias marcadas para revisión.',
                              icon: 'question',
                              showCancelButton: true,
                              confirmButtonText: 'Duplicar',
                              cancelButtonText: 'Cancelar',
                              confirmButtonColor: '#004650'
                            });
                            if (res.isConfirmed) onDuplicateBranch(branch, nextYear);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-gray-800 flex items-center gap-2 font-semibold text-slate-700 dark:text-gray-200"
                        >
                          <CopyPlus className="w-3.5 h-3.5" /> Duplicar nuevo ejercicio
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOpenMenuId(null);
                            onToggleArchive(branch);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-gray-800 flex items-center gap-2 font-semibold text-slate-700 dark:text-gray-200"
                        >
                          {branch.archived ? (
                            <>
                              <ArchiveRestore className="w-3.5 h-3.5" /> Restaurar sucursal
                            </>
                          ) : (
                            <>
                              <Archive className="w-3.5 h-3.5" /> Archivar sucursal
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            setOpenMenuId(null);
                            const res = await Swal.fire({
                              title: '¿Mover a la papelera?',
                              text: `"${branch.commercialName}" se guardará en la Papelera durante ${TRASH_RETENTION_DAYS} días antes de borrarse definitivamente.`,
                              icon: 'warning',
                              showCancelButton: true,
                              confirmButtonText: 'Mover a papelera',
                              cancelButtonText: 'Cancelar',
                              confirmButtonColor: '#dc2626'
                            });
                            if (res.isConfirmed) onDeleteBranch(branch);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2 font-semibold text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Mover a papelera
                        </button>
                      </div>
                    )}
                  </div>
                  ) : (
                    <span className="px-2 py-1 rounded-lg bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 text-[10.5px] font-bold shrink-0">
                      {daysLeft <= 0 ? 'Se elimina hoy' : `Se elimina en ${daysLeft} día${daysLeft === 1 ? '' : 's'}`}
                    </span>
                  )}
                </div>

                {/* Barra de progreso real */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className={inTrash ? 'font-medium text-red-500' : isComplete ? 'font-bold text-emerald-600' : 'font-medium text-slate-500'}>
                      {inTrash ? 'En papelera' : isComplete ? 'Completo' : 'En elaboración'}
                    </span>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {branch.progressPercent}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${inTrash ? 'bg-red-400' : 'bg-[#004650]'}`}
                      style={{ width: `${branch.progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Pie de tarjeta */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-slate-400">
                    {inTrash ? 'Eliminación automática tras 15 días' : 'Programa interno'}
                  </span>
                  {inTrash ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRestoreBranch(branch)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#004650] hover:bg-[#005a67] text-white text-xs font-bold shadow-2xs touch-manipulation"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Recuperar</span>
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await Swal.fire({
                            title: '¿Eliminar definitivamente?',
                            text: `"${branch.commercialName}" se borrará para siempre y no se podrá recuperar.`,
                            icon: 'warning',
                            showCancelButton: true,
                            confirmButtonText: 'Sí, borrar para siempre',
                            cancelButtonText: 'Cancelar',
                            confirmButtonColor: '#dc2626'
                          });
                          if (res.isConfirmed) onPermanentDeleteBranch(branch);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-red-200 dark:border-red-800 bg-white dark:bg-gray-800 hover:bg-red-50 text-xs font-bold text-red-600 shadow-2xs touch-manipulation"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Borrar</span>
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onOpenBranch(branch)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-slate-50 text-xs font-bold text-slate-800 dark:text-gray-100 shadow-2xs touch-manipulation"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Continuar edición</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
