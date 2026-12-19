import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Inbox,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { getFriendlyFirebaseError } from '@/src/lib/firebase';
import {
  approvePendingSubmission,
  listPendingSubmissions,
  listSubmissionDocuments,
  rejectPendingSubmission,
} from '@/src/services/firestoreService';
import type {
  Category,
  Club,
  PendingSubmission,
  Player,
  SubmissionDocument,
} from '@/src/types/models';
import { calculateAge, formatBytes, formatDateEs } from '@/src/utils/helpers';

interface PendingSubmissionsModalProps {
  club: Club;
  categories: Category[];
  players: Player[];
  onClose: () => void;
  onApproved: (player: Player) => void;
  onCountChange: (count: number) => void;
}

export const PendingSubmissionsModal: React.FC<PendingSubmissionsModalProps> = ({
  club,
  categories,
  players,
  onClose,
  onApproved,
  onCountChange,
}) => {
  const [items, setItems] = useState<PendingSubmission[]>([]);
  const [docsBySub, setDocsBySub] = useState<Record<string, SubmissionDocument[]>>({});
  const [loadingDocs, setLoadingDocs] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onCountChangeRef = useRef(onCountChange);
  onCountChangeRef.current = onCountChange;
  const activeRef = useRef(true);

  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const loadSubmissions = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await listPendingSubmissions(club.id);
      if (!activeRef.current) return;
      setItems(list);
      setLoading(false);
      onCountChangeRef.current(list.length);

      if (list.length > 0) {
        setLoadingDocs(true);
        const docEntries = await Promise.all(
          list.map(async (s) => {
            try {
              const d = await listSubmissionDocuments(club.id, s.id);
              return [s.id, d] as const;
            } catch {
              return [s.id, []] as const;
            }
          })
        );
        if (activeRef.current) {
          setDocsBySub(Object.fromEntries(docEntries));
          setLoadingDocs(false);
        }
      } else {
        setDocsBySub({});
        setLoadingDocs(false);
      }
    } catch (err) {
      if (activeRef.current) {
        setError(getFriendlyFirebaseError(err));
        setLoading(false);
        setLoadingDocs(false);
      }
    }
  }, [club.id]);

  useEffect(() => {
    activeRef.current = true;
    void loadSubmissions();
    return () => {
      activeRef.current = false;
    };
  }, [loadSubmissions]);

  const handleApprove = async (sub: PendingSubmission) => {
    setBusyId(sub.id);
    setError(null);
    try {
      const saved = await approvePendingSubmission(club.id, sub, players);
      const next = items.filter((i) => i.id !== sub.id);
      setItems(next);
      onCountChange(next.length);
      onApproved(saved);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (sub: PendingSubmission) => {
    setBusyId(sub.id);
    setError(null);
    try {
      await rejectPendingSubmission(club.id, sub.id);
      const next = items.filter((i) => i.id !== sub.id);
      setItems(next);
      onCountChange(next.length);
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[#223554] bg-[#0D1628] text-[#F1F6FC] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1A2A45] px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <Inbox className="w-5 h-5 text-[#7DD3FC]" />
            <h2 className="font-display text-lg font-semibold">
              Pendientes de revisión ({items.length})
            </h2>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={loading}
              onClick={() => void loadSubmissions()}
              aria-label="Actualizar pendientes"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9FB4D0] hover:bg-[#182740] hover:text-white disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9FB4D0] hover:bg-[#182740] hover:text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-10 flex flex-col items-center gap-2 text-[#8BA3C4]">
              <Loader2 className="w-6 h-6 animate-spin text-[#7DD3FC]" />
              <span className="text-sm">Cargando envíos de familias…</span>
            </div>
          ) : items.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <CheckCircle2 className="w-9 h-9 text-emerald-300 mx-auto" />
              <p className="text-sm font-medium text-[#F1F6FC]">No hay fichas pendientes</p>
              <p className="text-xs text-[#8BA3C4]">
                Cuando una familia complete el enlace o QR, aparecerá acá para que la revises y apruebes.
              </p>
            </div>
          ) : (
            items.map((sub) => {
              const docs = docsBySub[sub.id] || [];
              const age = calculateAge(sub.birthDate);
              const existingTarget = sub.targetPlayerId
                ? players.find((p) => p.id === sub.targetPlayerId)
                : null;
              const isBusy = busyId === sub.id;

              return (
                <div
                  key={sub.id}
                  className="rounded-2xl border border-[#1E3150] bg-[#091222] p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-xs text-[#7DD3FC] font-medium">
                        {sub.mode === 'update' ? 'Actualización anual' : 'Nueva jugadora'} ·{' '}
                        {catMap.get(sub.categoryId) || 'Categoría'}
                      </div>
                      <h3 className="font-display text-lg font-semibold text-[#F1F6FC] mt-0.5">
                        {sub.mode === 'update' && existingTarget
                          ? `${existingTarget.lastName}, ${existingTarget.firstName}`
                          : `${sub.lastName}, ${sub.firstName}`}
                      </h3>
                      {sub.submittedByLabel && (
                        <div className="text-xs text-[#8BA3C4]">
                          Enviado por: {sub.submittedByLabel}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-xs text-[#C5D6EC] border-y border-[#182740] py-3">
                    {sub.birthDate && (
                      <div>
                        <span className="text-[#7E96B8]">Nacimiento:</span>{' '}
                        {formatDateEs(sub.birthDate)}
                        {age !== null ? ` (${age} años)` : ''}
                      </div>
                    )}
                    {sub.dniNumber && (
                      <div>
                        <span className="text-[#7E96B8]">DNI:</span> {sub.dniNumber}
                      </div>
                    )}
                    {sub.bloodType !== 'No especificado' && (
                      <div>
                        <span className="text-[#7E96B8]">Grupo sang.:</span> {sub.bloodType}
                      </div>
                    )}
                    {(sub.heightCm || sub.weightKg || sub.wingspanCm) ? (
                      <div>
                        <span className="text-[#7E96B8]">Medidas:</span>{' '}
                        {[
                          sub.heightCm ? `${sub.heightCm} cm` : '',
                          sub.weightKg ? `${sub.weightKg} kg` : '',
                          sub.wingspanCm ? `Env. ${sub.wingspanCm} cm` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    ) : null}
                    {sub.allergies && (
                      <div className="sm:col-span-2 text-rose-200">
                        <span className="text-rose-300 font-medium">Alergias:</span> {sub.allergies}
                      </div>
                    )}
                    {sub.medications && (
                      <div className="sm:col-span-2">
                        <span className="text-[#7E96B8]">Medicaciones:</span> {sub.medications}
                      </div>
                    )}
                    {sub.specialDiet && (
                      <div className="sm:col-span-2">
                        <span className="text-[#7E96B8]">Dieta especial:</span> {sub.specialDiet}
                      </div>
                    )}
                    {sub.medicalClearanceExpiry && (
                      <div>
                        <span className="text-[#7E96B8]">Venc. apto:</span>{' '}
                        {formatDateEs(sub.medicalClearanceExpiry)}
                      </div>
                    )}
                    {sub.emergencyContacts.length > 0 && (
                      <div className="sm:col-span-2">
                        <span className="text-[#7E96B8]">Contacto:</span>{' '}
                        {sub.emergencyContacts
                          .map((c) => `${c.name} (${c.relation}) ${c.phone}`)
                          .join(' · ')}
                      </div>
                    )}
                  </div>

                  {loadingDocs && !docsBySub[sub.id] ? (
                    <div className="flex items-center gap-1.5 text-xs text-[#8BA3C4]">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#7DD3FC]" />
                      <span>Cargando adjuntos…</span>
                    </div>
                  ) : docs.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {docs.map((d) => (
                        <span
                          key={d.id}
                          className="inline-flex items-center gap-1.5 text-xs text-[#93C5FD]"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {d.title} ({formatBytes(d.fileSize)})
                        </span>
                      ))}
                    </div>
                  ) : null}

                  <div className="flex gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleReject(sub)}
                      className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 text-xs font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-60"
                    >
                      <Trash2 className="w-4 h-4" />
                      Descartar
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleApprove(sub)}
                      className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] px-4 text-xs font-semibold text-[#07111F] hover:bg-white disabled:opacity-60"
                    >
                      {isBusy ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4" />
                      )}
                      {sub.mode === 'update'
                        ? 'Aprobar y actualizar ficha'
                        : 'Aprobar y sumar al plantel'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
