import React, { useState } from 'react';
import {
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  MessageCircle,
  Save,
  X,
} from 'lucide-react';
import { createInviteLink, updateCategory } from '@/src/services/firestoreService';
import {
  DEFAULT_REMINDER_MESSAGE,
  FIELD_LIMITS,
  type Category,
  type Club,
  type Player,
} from '@/src/types/models';
import {
  buildInviteUrl,
  buildReminderMessage,
  formatReminderDateEs,
  getCategoryReminderStatus,
  MONTHS_ES,
  sanitizeWhatsAppCustomHref,
} from '@/src/utils/helpers';

interface RemindersModalProps {
  club: Club;
  category: Category;
  players: Player[];
  onClose: () => void;
  onCategoryUpdated: (updated: Category) => void;
}

export const RemindersModal: React.FC<RemindersModalProps> = ({
  club,
  category,
  players,
  onClose,
  onCategoryUpdated,
}) => {
  const [enabled, setEnabled] = useState(category.reminderEnabled ?? true);
  const [month, setMonth] = useState(category.reminderMonth ?? 3);
  const [day, setDay] = useState(category.reminderDay ?? 1);
  const [message, setMessage] = useState(category.reminderMessage || DEFAULT_REMINDER_MESSAGE);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const [busyPlayerId, setBusyPlayerId] = useState<string | null>(null);
  const [copiedPlayerId, setCopiedPlayerId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const status = getCategoryReminderStatus({
    reminderEnabled: enabled,
    reminderMonth: month,
    reminderDay: day,
  });

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedOk(false);
    setError(null);
    try {
      await updateCategory(club.id, category.id, {
        name: category.name,
        gender: category.gender,
        ageRange: category.ageRange,
        notes: category.notes,
        reminderEnabled: enabled,
        reminderMonth: month,
        reminderDay: day,
        reminderMessage: message.trim() || DEFAULT_REMINDER_MESSAGE,
      });
      onCategoryUpdated({
        ...category,
        reminderEnabled: enabled,
        reminderMonth: month,
        reminderDay: day,
        reminderMessage: message.trim() || DEFAULT_REMINDER_MESSAGE,
      });
      setSavedOk(true);
      setTimeout(() => setSavedOk(false), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la configuración.');
    } finally {
      setSaving(false);
    }
  };

  const generatePersonalMessage = async (player: Player) => {
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + 45);
    const expiresAt = expiryDate.toISOString().slice(0, 10);

    const linkDoc = await createInviteLink({
      clubId: club.id,
      clubName: club.name,
      categoryId: category.id,
      categoryName: category.name,
      mode: 'update',
      targetPlayerId: player.id,
      targetPlayerLabel: player.firstName,
      expiresAt,
    });
    const url = buildInviteUrl(linkDoc.token);
    const primary =
      player.emergencyContacts.find((c) => c.isPrimary && c.phone.trim()) ||
      player.emergencyContacts.find((c) => c.phone.trim()) ||
      null;

    const text = buildReminderMessage({
      template: message,
      clubName: club.name,
      categoryName: category.name,
      playerName: `${player.firstName} ${player.lastName}`,
      tutorName: primary?.name,
      link: url,
    });

    return { text, phone: primary?.phone || '' };
  };

  const handleSendWhatsApp = async (player: Player) => {
    setBusyPlayerId(player.id);
    setError(null);
    try {
      const { text, phone } = await generatePersonalMessage(player);
      if (phone) {
        const href = sanitizeWhatsAppCustomHref(phone, text);
        // Safe link trigger without window.open popup blocking
        const anchor = document.createElement('a');
        anchor.href = href;
        anchor.target = '_blank';
        anchor.rel = 'noopener noreferrer';
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } else {
        await navigator.clipboard.writeText(text);
        setCopiedPlayerId(player.id);
        setTimeout(() => setCopiedPlayerId(null), 2500);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar el recordatorio.');
    } finally {
      setBusyPlayerId(null);
    }
  };

  const handleCopyReminder = async (player: Player) => {
    setBusyPlayerId(player.id);
    setError(null);
    try {
      const { text } = await generatePersonalMessage(player);
      await navigator.clipboard.writeText(text);
      setCopiedPlayerId(player.id);
      setTimeout(() => setCopiedPlayerId(null), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo copiar el mensaje.');
    } finally {
      setBusyPlayerId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[#223554] bg-[#0D1628] text-[#F1F6FC] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1A2A45] px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <BellRing className="w-5 h-5 text-[#7DD3FC]" />
            <h2 className="font-display text-lg font-semibold">
              Recordatorio anual — {category.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9FB4D0] hover:bg-[#182740] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Customizable Schedule per Category */}
          <form
            onSubmit={handleSaveConfig}
            className="rounded-2xl border border-[#1E3150] bg-[#091222] p-4 space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-semibold text-[#F1F6FC]">
                  Fecha anual de inicio de temporada
                </div>
                <div className="text-xs text-[#8BA3C4]">
                  {enabled
                    ? `Se activa el ${formatReminderDateEs(month, day)}`
                    : 'Recordatorio desactivado para esta categoría'}
                </div>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-medium text-[#DCEBFF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="h-4 w-4 accent-[#7DD3FC]"
                />
                Activo
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#9FB4D0] mb-1">Día</label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={day}
                  onChange={(e) => setDay(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                  className="w-full min-h-[44px] rounded-xl border border-[#223554] bg-[#070D18] px-3 text-sm font-mono tabular-nums text-[#F1F6FC] focus:border-[#7DD3FC] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[#9FB4D0] mb-1">Mes</label>
                <select
                  value={month}
                  onChange={(e) => setMonth(Number(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl border border-[#223554] bg-[#070D18] px-3 text-sm text-[#F1F6FC] focus:border-[#7DD3FC] focus:outline-none"
                >
                  {MONTHS_ES.map((m, idx) => (
                    <option key={m} value={idx + 1}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs text-[#9FB4D0] mb-1">
                Mensaje personalizable (usá {'{tutor}'}, {'{jugadora}'}, {'{categoria}'}, {'{club}'}, {'{link}'})
              </label>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={FIELD_LIMITS.reminderMessage}
                className="w-full min-h-[82px] rounded-xl border border-[#223554] bg-[#070D18] px-3 py-2 text-xs leading-relaxed text-[#F1F6FC] focus:border-[#7DD3FC] focus:outline-none resize-y"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] px-4 text-xs font-semibold text-[#07111F] hover:bg-white disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : savedOk ? (
                <Check className="w-4 h-4" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {savedOk ? 'Fecha guardada' : 'Guardar configuración'}
            </button>
          </form>

          {/* Individual Player Reminders */}
          <div className="space-y-2.5">
            <div className="text-xs font-medium text-[#9FB4D0]">
              Enviar link de actualización individual ({players.length} integrantes)
            </div>
            {players.length === 0 ? (
              <p className="text-sm text-[#6D84A5]">
                No hay jugadoras en esta categoría todavía.
              </p>
            ) : (
              <ul className="divide-y divide-[#182740] border-y border-[#182740]">
                {players.map((p) => {
                  const confirmed = p.lastConfirmedYear === status.currentSeasonYear;
                  const isBusy = busyPlayerId === p.id;
                  const hasPhone = p.emergencyContacts.some((c) => c.phone.trim());
                  return (
                    <li
                      key={p.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 py-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#F1F6FC] truncate">
                          {p.lastName}, {p.firstName}
                        </div>
                        <div className="text-xs flex items-center gap-1.5 mt-0.5">
                          {confirmed ? (
                            <span className="inline-flex items-center gap-1 text-emerald-300">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Actualizada {status.currentSeasonYear}
                            </span>
                          ) : (
                            <span className="text-amber-300">
                              Pendiente temporada {status.currentSeasonYear}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleCopyReminder(p)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#223554] bg-[#111C30] px-3 text-xs font-medium text-[#DCEBFF] hover:bg-[#182740] disabled:opacity-60"
                        >
                          {copiedPlayerId === p.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-300" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                          {copiedPlayerId === p.id ? 'Copiado' : 'Copiar link'}
                        </button>
                        {hasPhone && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSendWhatsApp(p)}
                            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#DCEBFF] px-3 text-xs font-semibold text-[#07111F] hover:bg-white disabled:opacity-60"
                          >
                            {isBusy ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <MessageCircle className="w-3.5 h-3.5" />
                            )}
                            WhatsApp
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
