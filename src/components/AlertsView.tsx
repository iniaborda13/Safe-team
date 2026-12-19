import React, { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ChevronRight,
  FileWarning,
  Phone,
} from 'lucide-react';
import type { PlayerWithMeta } from '@/src/types/models';
import {
  calculateAge,
  formatDateEs,
  formatReminderDateEs,
  getIncompleteFields,
  getInitials,
  getMedicalClearanceStatus,
  isValidSafeDataUrl,
  sanitizePhoneHref,
} from '@/src/utils/helpers';

export interface DueCategoryReminder {
  clubId: string;
  clubName: string;
  categoryId: string;
  categoryName: string;
  reminderMonth?: number;
  reminderDay?: number;
  pendingUpdates: number;
  seasonYear: number;
}

type AlertFilter = 'all' | 'critica' | 'atencion' | 'clearance' | 'incomplete';

interface AlertsViewProps {
  items: PlayerWithMeta[];
  dueReminders?: DueCategoryReminder[];
  onSelectPlayer: (clubId: string, playerId: string) => void;
  onOpenCategoryReminders?: (clubId: string, categoryId: string) => void;
}

export const AlertsView: React.FC<AlertsViewProps> = ({
  items,
  dueReminders = [],
  onSelectPlayer,
  onOpenCategoryReminders,
}) => {
  const [filter, setFilter] = useState<AlertFilter>('all');

  const categorized = useMemo(() => {
    const critical: PlayerWithMeta[] = [];
    const attention: PlayerWithMeta[] = [];
    const clearance: { item: PlayerWithMeta; status: 'expired' | 'expiring'; daysLeft: number | null }[] = [];
    const incomplete: { item: PlayerWithMeta; missing: string[] }[] = [];

    for (const item of items) {
      const p = item.player;
      if (p.medicalAlertLevel === 'critica') critical.push(item);
      else if (p.medicalAlertLevel === 'atencion') attention.push(item);

      const cl = getMedicalClearanceStatus(p.medicalClearanceExpiry);
      if (cl.status === 'expired' || cl.status === 'expiring') {
        clearance.push({ item, status: cl.status, daysLeft: cl.daysLeft });
      }

      const missing = getIncompleteFields(p);
      if (missing.length > 0) incomplete.push({ item, missing });
    }

    return { critical, attention, clearance, incomplete };
  }, [items]);

  const filters: { id: AlertFilter; label: string; count: number }[] = [
    {
      id: 'all',
      label: 'Todas',
      count:
        categorized.critical.length +
        categorized.attention.length +
        categorized.clearance.length,
    },
    { id: 'critica', label: 'Críticas', count: categorized.critical.length },
    { id: 'atencion', label: 'Atención', count: categorized.attention.length },
    { id: 'clearance', label: 'Aptos', count: categorized.clearance.length },
    { id: 'incomplete', label: 'Incompletas', count: categorized.incomplete.length },
  ];

  const renderPlayerRow = (
    item: PlayerWithMeta,
    subtitle: string,
    tone: 'critica' | 'atencion' | 'muted'
  ) => {
    const { player, clubName, categoryName } = item;
    const age = calculateAge(player.birthDate);
    const primaryContact =
      player.emergencyContacts.find((c) => c.isPrimary && c.phone.trim()) ||
      player.emergencyContacts.find((c) => c.phone.trim());

    return (
      <div
        key={`${player.clubId}-${player.id}-${tone}`}
        className="flex items-center gap-3 rounded-2xl border border-[#1E3150] bg-[#0D1628] p-3.5 hover:bg-[#132037] transition"
      >
        <button
          type="button"
          onClick={() => onSelectPlayer(player.clubId, player.id)}
          className="flex items-center gap-3.5 min-w-0 flex-1 text-left min-h-[52px]"
        >
          <div className="h-12 w-12 rounded-xl overflow-hidden border border-[#2A4268] bg-[#142238] flex items-center justify-center text-sm font-semibold text-[#DCEBFF] shrink-0">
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
            <div className="font-semibold text-sm text-[#F1F6FC] truncate">
              {player.lastName}, {player.firstName}
            </div>
            <div className="mt-0.5 text-xs text-[#8BA3C4] truncate tabular-nums">
              {clubName} · {categoryName}
              {age !== null ? ` · ${age} años` : ''}
            </div>
            <div
              className={`mt-1 text-xs font-medium truncate ${
                tone === 'critica'
                  ? 'text-rose-300'
                  : tone === 'atencion'
                  ? 'text-amber-300'
                  : 'text-[#93C5FD]'
              }`}
            >
              {subtitle}
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#6D84A5] shrink-0 hidden sm:block" />
        </button>

        {primaryContact && (
          <a
            href={sanitizePhoneHref(primaryContact.phone)}
            aria-label={`Llamar al contacto de ${player.firstName}`}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#162845] text-[#DCEBFF] hover:bg-[#23406E] shrink-0"
          >
            <Phone className="w-4 h-4" />
          </a>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6 pb-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F1F6FC]">
          Alertas médicas
        </h1>
        <p className="mt-1 text-sm text-[#8BA3C4]">
          Seguimiento rápido de riesgos, medicaciones, aptos físicos por vencer y fichas incompletas antes de viajar.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {filters.map((f) => {
          const active = filter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`min-h-[40px] rounded-xl px-3.5 text-xs font-medium whitespace-nowrap shrink-0 transition border tabular-nums ${
                active
                  ? 'border-[#7DD3FC] bg-[#162845] text-[#F1F6FC]'
                  : 'border-[#1E3150] bg-[#0B1322] text-[#8BA3C4] hover:text-[#DCEBFF]'
              }`}
            >
              {f.label} ({f.count})
            </button>
          );
        })}
      </div>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-8 text-center">
          <CheckCircle2 className="w-8 h-8 text-[#6D84A5] mx-auto" />
          <p className="mt-3 text-sm text-[#9FB4D0]">
            Todavía no hay jugadoras cargadas en tus clubes.
          </p>
        </div>
      ) : (
        <div className="space-y-7">
          {(filter === 'all' || filter === 'critica') && categorized.critical.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-rose-300">
                <AlertOctagon className="w-4 h-4" />
                Alertas críticas ({categorized.critical.length})
              </h2>
              <div className="space-y-2.5">
                {categorized.critical.map((item) =>
                  renderPlayerRow(
                    item,
                    item.player.medicalAlertSummary ||
                      item.player.allergies ||
                      item.player.chronicConditions ||
                      'Alerta crítica registrada',
                    'critica'
                  )
                )}
              </div>
            </section>
          )}

          {(filter === 'all' || filter === 'atencion') && categorized.attention.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-amber-300">
                <AlertTriangle className="w-4 h-4" />
                Atención y seguimiento ({categorized.attention.length})
              </h2>
              <div className="space-y-2.5">
                {categorized.attention.map((item) =>
                  renderPlayerRow(
                    item,
                    item.player.medicalAlertSummary ||
                      item.player.specialDiet ||
                      item.player.medications ||
                      item.player.previousInjuries ||
                      'Requiere atención',
                    'atencion'
                  )
                )}
              </div>
            </section>
          )}

          {(filter === 'all' || filter === 'clearance') && categorized.clearance.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#93C5FD]">
                <FileWarning className="w-4 h-4" />
                Aptos físicos vencidos o por vencer ({categorized.clearance.length})
              </h2>
              <div className="space-y-2.5">
                {categorized.clearance.map(({ item, status, daysLeft }) =>
                  renderPlayerRow(
                    item,
                    status === 'expired'
                      ? `Vencido el ${formatDateEs(item.player.medicalClearanceExpiry)}`
                      : `Vence en ${daysLeft} días (${formatDateEs(item.player.medicalClearanceExpiry)})`,
                    status === 'expired' ? 'critica' : 'atencion'
                  )
                )}
              </div>
            </section>
          )}

          {filter === 'incomplete' && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#DCEBFF]">
                <FileWarning className="w-4 h-4 text-[#93C5FD]" />
                Fichas con datos faltantes ({categorized.incomplete.length})
              </h2>
              {categorized.incomplete.length === 0 ? (
                <p className="text-sm text-emerald-300">Todas las fichas tienen los datos básicos completos.</p>
              ) : (
                <div className="space-y-2.5">
                  {categorized.incomplete.map(({ item, missing }) =>
                    renderPlayerRow(item, `Falta: ${missing.join(', ')}`, 'muted')
                  )}
                </div>
              )}
            </section>
          )}

          {filter === 'all' && dueReminders.length > 0 && (
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-[#7DD3FC]">
                <BellRing className="w-4 h-4" />
                Recordatorios anuales de temporada ({dueReminders.length})
              </h2>
              <div className="space-y-2.5">
                {dueReminders.map((rem) => (
                  <button
                    key={`${rem.clubId}-${rem.categoryId}`}
                    type="button"
                    onClick={() => onOpenCategoryReminders?.(rem.clubId, rem.categoryId)}
                    className="w-full min-h-[60px] flex items-center justify-between gap-3 rounded-2xl border border-[#243B61] bg-[#0D1628] px-4 py-3 text-left hover:bg-[#132037] transition"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#F1F6FC] truncate">
                        {rem.categoryName} · {rem.clubName}
                      </div>
                      <div className="mt-0.5 text-xs text-[#8BA3C4] tabular-nums">
                        Fecha: {formatReminderDateEs(rem.reminderMonth, rem.reminderDay)} ·{' '}
                        <span className="text-[#7DD3FC]">
                          {rem.pendingUpdates}{' '}
                          {rem.pendingUpdates === 1 ? 'ficha pendiente' : 'fichas pendientes'} ({rem.seasonYear})
                        </span>
                      </div>
                    </div>
                    <ChevronRight className="w-4 h-4 text-[#6D84A5] shrink-0" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {filter === 'all' &&
            categorized.critical.length === 0 &&
            categorized.attention.length === 0 &&
            categorized.clearance.length === 0 &&
            dueReminders.length === 0 && (
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/10 p-6 text-center">
                <CheckCircle2 className="w-7 h-7 text-emerald-300 mx-auto" />
                <p className="mt-2 text-sm font-medium text-emerald-100">
                  Sin alertas críticas ni aptos próximos a vencer.
                </p>
                {categorized.incomplete.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFilter('incomplete')}
                    className="mt-3 min-h-[40px] text-xs font-medium text-[#93C5FD] hover:underline"
                  >
                    Revisar {categorized.incomplete.length} fichas con datos incompletos
                  </button>
                )}
              </div>
            )}
        </div>
      )}
    </div>
  );
};
