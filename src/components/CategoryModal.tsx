import React, { useState } from 'react';
import { BellRing, Loader2, X } from 'lucide-react';
import { FIELD_LIMITS, type Category, type CategoryGender } from '@/src/types/models';
import { MONTHS_ES } from '@/src/utils/helpers';

const QUICK_PRESETS = ['U8 Mini', 'U10 Premini', 'U12 Infantil', 'U14 Cadete', 'U16 Juvenil', 'U18', 'Primera'];

interface CategoryModalProps {
  editingCategory?: Category | null;
  onClose: () => void;
  onSave: (input: {
    name: string;
    gender: CategoryGender;
    ageRange?: string;
    notes?: string;
    reminderEnabled?: boolean;
    reminderMonth?: number;
    reminderDay?: number;
    reminderMessage?: string;
  }) => Promise<void>;
}

export const CategoryModal: React.FC<CategoryModalProps> = ({
  editingCategory,
  onClose,
  onSave,
}) => {
  const [name, setName] = useState(editingCategory?.name || '');
  const [gender, setGender] = useState<CategoryGender>(editingCategory?.gender || 'Femenino');
  const [ageRange, setAgeRange] = useState(editingCategory?.ageRange || '');
  const [notes, setNotes] = useState(editingCategory?.notes || '');
  const [reminderEnabled, setReminderEnabled] = useState(editingCategory?.reminderEnabled ?? true);
  const [reminderMonth, setReminderMonth] = useState(editingCategory?.reminderMonth ?? 3);
  const [reminderDay, setReminderDay] = useState(editingCategory?.reminderDay ?? 1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Ingresá el nombre de la categoría.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSave({
        name: name.trim(),
        gender,
        ageRange: ageRange.trim() || undefined,
        notes: notes.trim() || undefined,
        reminderEnabled,
        reminderMonth,
        reminderDay,
        reminderMessage: editingCategory?.reminderMessage,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la categoría.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[#223554] bg-[#0D1628] text-[#F1F6FC]">
        <div className="flex items-center justify-between border-b border-[#1A2A45] px-5 py-4">
          <h2 className="font-display text-lg font-semibold">
            {editingCategory ? 'Editar categoría' : 'Añadir categoría'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9FB4D0] hover:bg-[#182740] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {!editingCategory && (
            <div>
              <span className="block text-xs text-[#8BA3C4] mb-2">Sugerencias rápidas</span>
              <div className="flex flex-wrap gap-2">
                {QUICK_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setName(preset)}
                    className={`min-h-[38px] rounded-xl px-3 text-xs font-medium transition border ${
                      name === preset
                        ? 'border-[#7DD3FC] bg-[#162845] text-[#F1F6FC]'
                        : 'border-[#223554] bg-[#091222] text-[#9FB4D0] hover:text-white'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
              Nombre de la categoría
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. U10 Premini"
              required
              maxLength={FIELD_LIMITS.categoryName}
              className="w-full min-h-[48px] rounded-xl border border-[#223554] bg-[#070D18] px-4 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
              Rama
            </label>
            <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#070D18] p-1 border border-[#1A2A45]">
              {(['Femenino', 'Masculino', 'Mixto'] as CategoryGender[]).map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGender(g)}
                  className={`min-h-[42px] rounded-lg text-xs font-medium transition ${
                    gender === g
                      ? 'bg-[#182740] text-[#F1F6FC]'
                      : 'text-[#8BA3C4] hover:text-[#DCEBFF]'
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
              Rango de edad (opcional)
            </label>
            <input
              type="text"
              value={ageRange}
              onChange={(e) => setAgeRange(e.target.value)}
              placeholder="Ej. 8 a 10 años"
              maxLength={FIELD_LIMITS.ageRange}
              className="w-full min-h-[46px] rounded-xl border border-[#223554] bg-[#070D18] px-4 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
              Notas (opcional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Entrena martes y jueves"
              maxLength={FIELD_LIMITS.categoryNotes}
              className="w-full min-h-[46px] rounded-xl border border-[#223554] bg-[#070D18] px-4 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
            />
          </div>

          {/* Annual Season Reminder Date */}
          <div className="rounded-xl border border-[#1E3150] bg-[#091222] p-3.5 space-y-3">
            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="flex items-center gap-2 text-xs font-medium text-[#DCEBFF]">
                <BellRing className="w-4 h-4 text-[#7DD3FC]" />
                Recordatorio anual de actualización
              </span>
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#7DD3FC]"
              />
            </label>
            {reminderEnabled && (
              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] text-[#8BA3C4] mb-1">Día</label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={reminderDay}
                    onChange={(e) => setReminderDay(Math.min(31, Math.max(1, Number(e.target.value) || 1)))}
                    className="w-full min-h-[42px] rounded-xl border border-[#223554] bg-[#070D18] px-3 text-sm font-mono tabular-nums text-[#F1F6FC] focus:border-[#7DD3FC] focus:outline-none"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[11px] text-[#8BA3C4] mb-1">Mes (cada año)</label>
                  <select
                    value={reminderMonth}
                    onChange={(e) => setReminderMonth(Number(e.target.value))}
                    className="w-full min-h-[42px] rounded-xl border border-[#223554] bg-[#070D18] px-3 text-sm text-[#F1F6FC] focus:border-[#7DD3FC] focus:outline-none"
                  >
                    {MONTHS_ES.map((m, idx) => (
                      <option key={m} value={idx + 1}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] rounded-xl border border-[#223554] bg-[#111C30] text-sm font-medium text-[#DCEBFF] hover:bg-[#182740]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] text-sm font-semibold text-[#07111F] hover:bg-white disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingCategory ? 'Guardar' : 'Añadir'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
