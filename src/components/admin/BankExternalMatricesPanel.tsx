import React, { useState } from 'react';
import type { BankPIPCData } from '../../utils/pipcBankTypes';
import { detectGasStationInSurroundingRisks } from '../../utils/pipcBankTypes';
import {
  P48_SURROUNDING_ROWS,
  P48RiskLevel,
  P49_STRUCTURAL_ROWS,
  P50_RESOURCES_ROWS
} from '../../utils/bankExternalMatrices';

interface Props {
  data: BankPIPCData;
  patch: (partial: Partial<BankPIPCData>) => void;
}

const P48_LEVEL_OPTIONS: Array<{ value: P48RiskLevel; label: string; activeCls: string }> = [
  { value: 'ninguno', label: 'Ninguno', activeCls: 'bg-emerald-600 text-white border-emerald-600' },
  { value: 'bajo', label: 'Bajo', activeCls: 'bg-amber-400 text-slate-900 border-amber-500' },
  { value: 'intermedio', label: 'Intermedio', activeCls: 'bg-orange-500 text-white border-orange-500' },
  { value: 'alto', label: 'Alto', activeCls: 'bg-[#C8102E] text-white border-[#C8102E]' }
];

export default function BankExternalMatricesPanel({ data, patch }: Props) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<'p48' | 'p49' | 'p50'>('p48');

  const autoGas = detectGasStationInSurroundingRisks(data);
  const p48Edits = Object.keys(data.extP48SurroundingLevels || {}).length;
  const p49Edits = Object.keys(data.extP49StructuralFlags || {}).length;
  const p50Edits = Object.keys(data.extP50ResourcesFlags || {}).length;
  const totalEdits = p48Edits + p49Edits + p50Edits;

  return (
    <div className="rounded-xl border border-slate-200 dark:border-gray-700 bg-slate-50/70 dark:bg-gray-800/40 overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100 dark:hover:bg-gray-800 transition-colors"
      >
        <div>
          <div className="text-xs font-bold text-[#0f294a] dark:text-blue-200">
            Evaluación de riesgos y recursos externos del inmueble (Págs. 48–50)
          </div>
          <div className="text-[11px] text-slate-500 dark:text-gray-400">
            Edita cada fila de Riesgos circundantes, Riesgos estructurales al exterior y Recursos externos.
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {totalEdits > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-teal-100 dark:bg-teal-900/40 text-[#004650] dark:text-teal-200 text-[10px] font-bold">
              {totalEdits} cambio{totalEdits === 1 ? '' : 's'}
            </span>
          )}
          <span className="text-xs font-bold text-slate-500">{open ? '▲' : '▼'}</span>
        </div>
      </button>

      {open && (
        <div className="p-3 pt-2 border-t border-slate-200 dark:border-gray-700 space-y-2.5 bg-white dark:bg-gray-900">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setTab('p48')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                tab === 'p48'
                  ? 'bg-[#004650] text-white border-[#004650]'
                  : 'bg-slate-50 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border-slate-200 dark:border-gray-700'
              }`}
            >
              Riesgos circundantes ({P48_SURROUNDING_ROWS.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('p49')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                tab === 'p49'
                  ? 'bg-[#004650] text-white border-[#004650]'
                  : 'bg-slate-50 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border-slate-200 dark:border-gray-700'
              }`}
            >
              Riesgos estructurales ({P49_STRUCTURAL_ROWS.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('p50')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                tab === 'p50'
                  ? 'bg-[#004650] text-white border-[#004650]'
                  : 'bg-slate-50 dark:bg-gray-800 text-slate-700 dark:text-gray-300 border-slate-200 dark:border-gray-700'
              }`}
            >
              Recursos externos ({P50_RESOURCES_ROWS.length})
            </button>
          </div>

          {tab === 'p48' && (
            <div className="space-y-1.5">
              {P48_SURROUNDING_ROWS.map((row) => {
                const val: P48RiskLevel =
                  data.extP48SurroundingLevels?.[row.id] || row.defaultLevel || 'ninguno';
                return (
                  <div
                    key={row.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5 p-1.5 rounded bg-slate-50 dark:bg-gray-800/70 text-[11px]"
                  >
                    <span className="font-medium text-slate-800 dark:text-gray-200 leading-snug">
                      {row.label}
                    </span>
                    <div className="inline-flex flex-wrap items-center gap-1 shrink-0">
                      {P48_LEVEL_OPTIONS.map((opt) => (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() =>
                            patch({
                              extP48SurroundingLevels: {
                                ...(data.extP48SurroundingLevels || {}),
                                [row.id]: opt.value
                              }
                            })
                          }
                          className={`px-2 py-0.5 rounded border text-[10px] font-bold transition-colors ${
                            val === opt.value
                              ? opt.activeCls
                              : 'bg-white dark:bg-gray-900 text-slate-600 dark:text-gray-300 border-slate-300 dark:border-gray-600 hover:bg-slate-100'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'p49' && (
            <div className="space-y-1.5">
              {P49_STRUCTURAL_ROWS.map((row) => {
                const current =
                  row.id === 'gasolineras'
                    ? typeof data.extP49StructuralFlags?.gasolineras === 'boolean'
                      ? data.extP49StructuralFlags.gasolineras
                      : typeof data.hasGasStationRisk === 'boolean'
                        ? data.hasGasStationRisk
                        : autoGas
                    : typeof data.extP49StructuralFlags?.[row.id] === 'boolean'
                      ? data.extP49StructuralFlags[row.id]
                      : Boolean(row.defaultFlag);

                const setFlag = (nextVal: boolean) => {
                  const nextMap = {
                    ...(data.extP49StructuralFlags || {}),
                    [row.id]: nextVal
                  };
                  if (row.id === 'gasolineras') {
                    patch({ extP49StructuralFlags: nextMap, hasGasStationRisk: nextVal });
                  } else {
                    patch({ extP49StructuralFlags: nextMap });
                  }
                };

                return (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-2 p-1.5 rounded bg-slate-50 dark:bg-gray-800/70 text-[11px]"
                  >
                    <span className="font-medium text-slate-800 dark:text-gray-200 leading-snug">
                      {row.label}
                    </span>
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setFlag(true)}
                        className={`px-2.5 py-0.5 rounded border text-[10px] font-bold transition-colors ${
                          current
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-gray-900 text-slate-600 dark:text-gray-300 border-slate-300 dark:border-gray-600 hover:bg-slate-100'
                        }`}
                      >
                        Sí
                      </button>
                      <button
                        type="button"
                        onClick={() => setFlag(false)}
                        className={`px-2.5 py-0.5 rounded border text-[10px] font-bold transition-colors ${
                          !current
                            ? 'bg-[#C8102E] text-white border-[#C8102E]'
                            : 'bg-white dark:bg-gray-900 text-slate-600 dark:text-gray-300 border-slate-300 dark:border-gray-600 hover:bg-slate-100'
                        }`}
                      >
                        No
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'p50' && (
            <div className="space-y-1.5">
              {P50_RESOURCES_ROWS.map((row) => {
                const current =
                  typeof data.extP50ResourcesFlags?.[row.id] === 'boolean'
                    ? data.extP50ResourcesFlags[row.id]
                    : Boolean(row.defaultFlag);
                return (
                  <div
                    key={row.id}
                    className="flex items-center justify-between gap-2 p-1.5 rounded bg-slate-50 dark:bg-gray-800/70 text-[11px]"
                  >
                    <span className="font-medium text-slate-800 dark:text-gray-200 leading-snug">
                      {row.label}
                    </span>
                    <div className="inline-flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          patch({
                            extP50ResourcesFlags: {
                              ...(data.extP50ResourcesFlags || {}),
                              [row.id]: true
                            }
                          })
                        }
                        className={`px-2.5 py-0.5 rounded border text-[10px] font-bold transition-colors ${
                          current
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white dark:bg-gray-900 text-slate-600 dark:text-gray-300 border-slate-300 dark:border-gray-600 hover:bg-slate-100'
                        }`}
                      >
                        Sí
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          patch({
                            extP50ResourcesFlags: {
                              ...(data.extP50ResourcesFlags || {}),
                              [row.id]: false
                            }
                          })
                        }
                        className={`px-2.5 py-0.5 rounded border text-[10px] font-bold transition-colors ${
                          !current
                            ? 'bg-[#C8102E] text-white border-[#C8102E]'
                            : 'bg-white dark:bg-gray-900 text-slate-600 dark:text-gray-300 border-slate-300 dark:border-gray-600 hover:bg-slate-100'
                        }`}
                      >
                        No hay
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
