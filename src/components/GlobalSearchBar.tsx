import React, { useMemo, useRef, useState } from 'react';
import { AlertOctagon, AlertTriangle, ChevronRight, Search, X } from 'lucide-react';
import type { PlayerWithMeta } from '@/src/types/models';
import { searchPlayersFuzzy } from '@/src/utils/fuzzySearch';
import { calculateAge, getInitials, isValidSafeDataUrl } from '@/src/utils/helpers';

interface GlobalSearchBarProps {
  items: PlayerWithMeta[];
  scopeLabel?: string;
  onSelectPlayer: (clubId: string, playerId: string) => void;
  placeholder?: string;
}

export const GlobalSearchBar: React.FC<GlobalSearchBarProps> = ({
  items,
  scopeLabel,
  onSelectPlayer,
  placeholder = 'Buscar jugadora, apellido, DNI, alergia, dieta o sangre…',
}) => {
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    if (!query.trim()) return [];
    return searchPlayersFuzzy(items, query).slice(0, 20);
  }, [items, query]);

  const showPanel = focused && query.trim().length > 0;

  return (
    <div className="relative w-full">
      <div
        className={`flex items-center gap-3 rounded-2xl border bg-[#0E182B] px-4 transition ${
          focused
            ? 'border-[#7DD3FC] ring-2 ring-[#7DD3FC]/20'
            : 'border-[#223554] hover:border-[#324D78]'
        }`}
      >
        <Search className="w-5 h-5 text-[#93C5FD] shrink-0" aria-hidden="true" />
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 180)}
          placeholder={placeholder}
          aria-label="Buscador general de jugadoras y datos médicos"
          className="w-full min-h-[50px] bg-transparent text-sm sm:text-base text-[#F1F6FC] placeholder:text-[#6D84A5] focus:outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              inputRef.current?.focus();
            }}
            aria-label="Limpiar búsqueda"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-[#9FB4D0] hover:bg-[#182740] hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {showPanel && (
        <div className="absolute left-0 right-0 top-[calc(100%+8px)] z-40 max-h-[68vh] overflow-y-auto rounded-2xl border border-[#2A4268] bg-[#0D1628] shadow-2xl shadow-black/60">
          <div className="sticky top-0 flex items-center justify-between border-b border-[#1A2A45] bg-[#0D1628]/95 backdrop-blur-md px-4 py-2.5 text-xs text-[#8BA3C4]">
            <span>
              {results.length === 0
                ? 'Sin coincidencias'
                : `${results.length} ${results.length === 1 ? 'resultado' : 'resultados'}`}
              {scopeLabel ? ` · ${scopeLabel}` : ''}
            </span>
            <span>Búsqueda tolerante a acentos y errores</span>
          </div>

          {results.length === 0 ? (
            <div className="px-4 py-8 text-center">
              <p className="text-sm text-[#9FB4D0]">
                No encontramos jugadoras que coincidan con “{query}”.
              </p>
              <p className="mt-1 text-xs text-[#6D84A5]">
                Probá buscar por apellido aproximado (ej. Gonzales / González), DNI, grupo sanguíneo (O-), dieta (celíaca) o medicación.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#17253D]">
              {results.map(({ player, clubName, categoryName, reasons }) => {
                const age = calculateAge(player.birthDate);
                return (
                  <li key={`${player.clubId}-${player.id}`}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onSelectPlayer(player.clubId, player.id);
                        setFocused(false);
                        setQuery('');
                      }}
                      className="w-full flex items-center gap-3.5 px-4 py-3 text-left transition hover:bg-[#16243B] active:bg-[#1C2F4C] min-h-[64px]"
                    >
                      <div className="h-11 w-11 rounded-xl overflow-hidden bg-[#182740] border border-[#263C60] flex items-center justify-center shrink-0 text-sm font-semibold text-[#DCEBFF]">
                        {isValidSafeDataUrl(player.avatarData) ? (
                          <img
                            src={player.avatarData}
                            alt={`${player.firstName} ${player.lastName}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          getInitials(player.firstName, player.lastName)
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-semibold text-sm text-[#F1F6FC] truncate">
                            {player.lastName}, {player.firstName}
                          </span>
                          {player.medicalAlertLevel === 'critica' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-rose-300">
                              <AlertOctagon className="w-3.5 h-3.5" />
                              Alerta crítica
                            </span>
                          )}
                          {player.medicalAlertLevel === 'atencion' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300">
                              <AlertTriangle className="w-3.5 h-3.5" />
                              Atención
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-[#8BA3C4] truncate tabular-nums">
                          <span>{clubName}</span>
                          <span aria-hidden="true"> · </span>
                          <span>{categoryName}</span>
                          {age !== null && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span>{age} años</span>
                            </>
                          )}
                          {player.bloodType !== 'No especificado' && (
                            <>
                              <span aria-hidden="true"> · </span>
                              <span className="font-mono text-[#BFD9FA]">{player.bloodType}</span>
                            </>
                          )}
                        </div>
                        {reasons.length > 0 && (
                          <div className="mt-1 text-[11px] text-[#7DD3FC] truncate">
                            {reasons.map((r, i) => (
                              <span key={r.field}>
                                {i > 0 && ' · '}
                                {r.field}: {r.snippet}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <ChevronRight className="w-4 h-4 text-[#6D84A5] shrink-0" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
