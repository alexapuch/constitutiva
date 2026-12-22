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
  X
} from 'lucide-react';
import Swal from 'sweetalert2';
import {
  BANK_PROFILES,
  BankInstitutionId,
  BankMunicipalityId,
  MUNICIPALITY_PROFILES
} from '../../utils/pipcBankTypes';
import { BankBranchRecord } from '../../utils/bankBranchStore';

interface BankBranchesDashboardProps {
  branches: BankBranchRecord[];
  loadingCloud?: boolean;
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
}

export default function BankBranchesDashboard({
  branches,
  loadingCloud,
  onOpenBranch,
  onCreateBranch,
  onDuplicateBranch,
  onToggleArchive,
  onDeleteBranch
}: BankBranchesDashboardProps) {
  const [search, setSearch] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Estado formulario nueva sucursal
  const [newBankId, setNewBankId] = useState<BankInstitutionId>('banamex');
  const [newMunId, setNewMunId] = useState<BankMunicipalityId>('merida');
  const [newSucursal, setNewSucursal] = useState('');
  const [newSirh, setNewSirh] = useState('');
  const [newEjercicio, setNewEjercicio] = useState(String(new Date().getFullYear()));

  const activeBranches = useMemo(
    () => branches.filter((b) => !b.archived),
    [branches]
  );
  const completedCount = useMemo(
    () => activeBranches.filter((b) => b.progressPercent >= 100).length,
    [activeBranches]
  );
  const inProgressCount = activeBranches.length - completedCount;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter((b) => {
      if (Boolean(b.archived) !== showArchived) return false;
      if (!q) return true;
      const bankName = BANK_PROFILES[b.data.bankId]?.name || '';
      const haystack = `${b.commercialName} ${b.data.sucursal} ${b.data.sirh} ${bankName} ${b.data.municipio} ${b.data.ejercicio}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [branches, search, showArchived]);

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
        <button
          type="button"
          onClick={() => setShowCreateForm(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#004650] hover:bg-[#005a67] text-white text-xs font-bold shadow-xs transition-colors touch-manipulation"
        >
          <Plus className="w-4 h-4" />
          <span>Nueva sucursal</span>
        </button>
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
            onClick={() => setShowArchived(false)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              !showArchived
                ? 'bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Activas ({activeBranches.length})
          </button>
          <button
            type="button"
            onClick={() => setShowArchived(true)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
              showArchived
                ? 'bg-white dark:bg-gray-900 text-slate-900 dark:text-white shadow-2xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Archivadas ({branches.length - activeBranches.length})
          </button>
        </div>
      </div>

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
            {showArchived
              ? 'No hay sucursales archivadas.'
              : search
                ? 'No se encontraron sucursales con ese criterio.'
                : 'Aún no tienes sucursales bancarias registradas.'}
          </p>
          {!showArchived && !search && (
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

            return (
              <div
                key={branch.id}
                className="relative p-4 rounded-2xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-800 shadow-2xs space-y-3 hover:border-slate-300 transition-colors"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-[#eef4f4] dark:bg-teal-950/40 text-[#004650] dark:text-teal-300 flex items-center justify-center shrink-0">
                      <Landmark className="w-5 h-5" />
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

                  {/* Menú ⋮ */}
                  <div className="relative">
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
                        className="absolute right-0 mt-1 w-52 rounded-xl bg-white dark:bg-gray-900 border border-slate-200 dark:border-gray-700 shadow-xl z-20 py-1 text-xs"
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
                              title: '¿Eliminar sucursal?',
                              text: `Se eliminará "${branch.commercialName}" de forma permanente.`,
                              icon: 'warning',
                              showCancelButton: true,
                              confirmButtonText: 'Sí, eliminar',
                              cancelButtonText: 'Cancelar',
                              confirmButtonColor: '#dc2626'
                            });
                            if (res.isConfirmed) onDeleteBranch(branch);
                          }}
                          className="w-full px-3 py-2 text-left hover:bg-red-50 dark:hover:bg-red-950/30 flex items-center gap-2 font-semibold text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Eliminar sucursal
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Barra de progreso real */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className={isComplete ? 'font-bold text-emerald-600' : 'font-medium text-slate-500'}>
                      {isComplete ? 'Completo' : 'En elaboración'}
                    </span>
                    <span className="font-extrabold text-slate-900 dark:text-white">
                      {branch.progressPercent}%
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-gray-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#004650] transition-all duration-300"
                      style={{ width: `${branch.progressPercent}%` }}
                    />
                  </div>
                </div>

                {/* Pie de tarjeta */}
                <div className="flex items-center justify-between pt-1">
                  <span className="text-[11px] text-slate-400">Programa interno</span>
                  <button
                    type="button"
                    onClick={() => onOpenBranch(branch)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-gray-700 bg-white dark:bg-gray-800 hover:bg-slate-50 text-xs font-bold text-slate-800 dark:text-gray-100 shadow-2xs touch-manipulation"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    <span>Continuar edición</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
