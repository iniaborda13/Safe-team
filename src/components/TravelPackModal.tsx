import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  Loader2,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  deleteCategoryTravelPack,
  deleteClubTravelPack,
  formatTravelDateTime,
  getDeviceStorageEstimate,
  saveTravelPack,
  type CategoryTravelSummary,
  type ClubTravelSummary,
  type TravelDownloadProgress,
} from '@/src/services/offlineTravelStore';
import type { Category, Club, Player } from '@/src/types/models';
import { formatBytes } from '@/src/utils/helpers';

interface TravelPackModalProps {
  ownerUid: string;
  club: Club;
  /** When provided, scopes download/delete to this single category. Otherwise applies to the whole club. */
  category?: Category | null;
  categories: Category[];
  players: Player[];
  existingClubSummary?: ClubTravelSummary | null;
  existingCategorySummary?: CategoryTravelSummary | null;
  isOffline: boolean;
  onClose: () => void;
  onUpdated: () => Promise<void>;
}

export const TravelPackModal: React.FC<TravelPackModalProps> = ({
  ownerUid,
  club,
  category,
  categories,
  players,
  existingClubSummary,
  existingCategorySummary,
  isOffline,
  onClose,
  onUpdated,
}) => {
  const isCategoryScope = Boolean(category);
  const targetCategories = category ? [category] : categories;
  const targetCatIds = new Set(targetCategories.map((c) => c.id));
  const targetPlayers = players.filter((p) => targetCatIds.has(p.categoryId));

  const savedBytes = isCategoryScope
    ? existingCategorySummary?.byteSize || 0
    : existingClubSummary?.totalBytes || 0;
  const savedAt = isCategoryScope
    ? existingCategorySummary?.savedAt || 0
    : existingClubSummary?.savedAt || 0;
  const savedPlayers = isCategoryScope
    ? existingCategorySummary?.playerCount || 0
    : existingClubSummary?.playerCount || 0;
  const savedDocs = isCategoryScope
    ? existingCategorySummary?.docCount || 0
    : existingClubSummary?.docCount || 0;
  const hasSaved = savedAt > 0;

  const [includeDocs, setIncludeDocs] = useState(false);
  const [busy, setBusy] = useState<'download' | 'delete' | null>(null);
  const [progress, setProgress] = useState<TravelDownloadProgress | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [quotaInfo, setQuotaInfo] = useState<{ usageBytes: number; quotaBytes: number } | null>(
    null
  );

  useEffect(() => {
    void getDeviceStorageEstimate().then((info) => {
      if (info) setQuotaInfo(info);
    });
  }, [savedBytes]);

  const handleDownload = async () => {
    if (isOffline) {
      setError('Necesitás conexión a internet para descargar o actualizar el paquete de viaje.');
      return;
    }
    if (targetCategories.length === 0) {
      setError('Todavía no hay categorías cargadas para descargar.');
      return;
    }

    setBusy('download');
    setError(null);
    setNotice(null);
    try {
      const result = await saveTravelPack({
        ownerUid,
        club,
        categories: targetCategories,
        players,
        includeDocs,
        onProgress: setProgress,
      });
      await onUpdated();
      const extra =
        result.skippedLargePdfs > 0
          ? ` (${result.skippedLargePdfs} PDF pesado omitido para cuidar tu espacio.)`
          : '';
      setNotice(
        `Guardado listo para viajar: ${formatBytes(result.savedBytes)} · ${result.playerCount} ${
          result.playerCount === 1 ? 'ficha' : 'fichas'
        }${includeDocs ? ` · ${result.docCount} adjuntos comprimidos` : ''}.${extra}`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron guardar los datos en el teléfono.'
      );
    } finally {
      setBusy(null);
      setProgress(null);
    }
  };

  const handleDelete = async () => {
    setBusy('delete');
    setError(null);
    setNotice(null);
    try {
      if (category) {
        await deleteCategoryTravelPack(ownerUid, club.id, category.id);
      } else {
        await deleteClubTravelPack(ownerUid, club.id);
      }
      await onUpdated();
      setNotice('Se borraron los datos de viaje guardados en este teléfono.');
    } catch {
      setError('No se pudieron borrar los datos guardados.');
    } finally {
      setBusy(null);
    }
  };

  const availableMB = quotaInfo
    ? Math.max(0, Math.round((quotaInfo.quotaBytes - quotaInfo.usageBytes) / (1024 * 1024)))
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[#223554] bg-[#0D1628] text-[#F1F6FC] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1A2A45] px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <WifiOff className="w-5 h-5 text-[#7DD3FC] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold truncate">
                {isCategoryScope ? `Viaje: ${category?.name}` : `Viaje: ${club.name}`}
              </h2>
              <p className="text-xs text-[#8BA3C4] truncate">
                Descarga manual para usar sin señal
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9FB4D0] hover:bg-[#182740] hover:text-white shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <p className="text-xs sm:text-sm text-[#9FB4D0] leading-relaxed">
            La app <strong className="text-[#F1F6FC]">no guarda fichas automáticamente</strong> al abrirlas.
            Descargá solo lo que necesites antes de salir a la ruta y borralo al volver a casa para liberar espacio y cuidar la privacidad.
          </p>

          {/* Current saved status */}
          <div
            className={`rounded-2xl border p-4 ${
              hasSaved
                ? 'border-emerald-400/35 bg-emerald-500/10'
                : 'border-[#1E3150] bg-[#091222]'
            }`}
          >
            {hasSaved ? (
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-emerald-100">
                    Disponible sin conexión en este teléfono
                  </div>
                  <div className="mt-1 text-xs text-emerald-100/85 tabular-nums">
                    {savedPlayers} {savedPlayers === 1 ? 'ficha' : 'fichas'}
                    {savedDocs > 0 ? ` · ${savedDocs} adjuntos` : ' · Solo datos médicos'}
                    {' · '}
                    <strong className="font-mono">{formatBytes(savedBytes)}</strong>
                  </div>
                  <div className="mt-0.5 text-[11px] text-emerald-200/70 tabular-nums">
                    Última descarga: {formatTravelDateTime(savedAt)}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <HardDrive className="w-5 h-5 text-[#7E96B8] shrink-0" />
                <div className="text-xs text-[#9FB4D0]">
                  Sin datos guardados localmente para{' '}
                  {isCategoryScope ? category?.name : club.name}.
                </div>
              </div>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {notice && (
            <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 px-4 py-3 text-xs text-sky-100 leading-relaxed">
              {notice}
            </div>
          )}

          {/* Compression / weight options */}
          <div className="space-y-2.5">
            <div className="text-xs font-medium text-[#B6C8DF]">
              Elegí qué tan liviana querés la descarga ({targetPlayers.length}{' '}
              {targetPlayers.length === 1 ? 'jugadora/jugador' : 'jugadoras/jugadores'})
            </div>

            <button
              type="button"
              onClick={() => setIncludeDocs(false)}
              className={`w-full rounded-xl border p-3.5 text-left transition ${
                !includeDocs
                  ? 'border-[#7DD3FC] bg-[#14233B]'
                  : 'border-[#1E3150] bg-[#091222] hover:bg-[#101C31]'
              }`}
            >
              <div className="text-sm font-semibold text-[#F1F6FC]">
                Ultra liviano (recomendado)
              </div>
              <p className="mt-0.5 text-xs text-[#9FB4D0] leading-relaxed">
                Datos médicos, alertas, alergias, medicación, contactos de emergencia y fotos miniatura. Ocupa muy pocos KB en total.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setIncludeDocs(true)}
              className={`w-full rounded-xl border p-3.5 text-left transition ${
                includeDocs
                  ? 'border-[#7DD3FC] bg-[#14233B]'
                  : 'border-[#1E3150] bg-[#091222] hover:bg-[#101C31]'
              }`}
            >
              <div className="text-sm font-semibold text-[#F1F6FC]">
                Incluir DNI y fichas médicas comprimidas
              </div>
              <p className="mt-0.5 text-xs text-[#9FB4D0] leading-relaxed">
                Re-comprime las imágenes para reducir mucho el peso y omite PDFs muy pesados para no dejarte sin espacio.
              </p>
            </button>

            {availableMB !== null && (
              <p className="text-[11px] text-[#7E96B8] tabular-nums">
                Espacio disponible estimado en este navegador: {availableMB} MB
              </p>
            )}
          </div>

          {/* Progress */}
          {busy === 'download' && progress && (
            <div className="rounded-xl border border-[#243B61] bg-[#091222] px-4 py-3 space-y-2">
              <div className="flex items-center gap-2 text-xs text-[#DCEBFF]">
                <Loader2 className="w-4 h-4 animate-spin text-[#7DD3FC]" />
                <span>{progress.label}</span>
              </div>
              <progress
                max={Math.max(1, progress.total)}
                value={Math.max(0, progress.current)}
                className="w-full h-2 overflow-hidden rounded-full bg-[#16243B] accent-[#7DD3FC]"
              />
            </div>
          )}

          {/* Action buttons */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={busy !== null || isOffline || targetCategories.length === 0}
              onClick={handleDownload}
              className="w-full min-h-[50px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] px-4 text-sm font-semibold text-[#07111F] hover:bg-white disabled:opacity-50 transition"
            >
              {busy === 'download' ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              <span>
                {hasSaved
                  ? isCategoryScope
                    ? `Actualizar ${category?.name} para viaje`
                    : 'Actualizar equipo para viaje'
                  : isCategoryScope
                  ? `Descargar ${category?.name} para viaje`
                  : 'Descargar equipo completo para viaje'}
              </span>
            </button>

            {hasSaved && (
              <button
                type="button"
                disabled={busy !== null}
                onClick={handleDelete}
                className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 text-xs sm:text-sm font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-50 transition"
              >
                {busy === 'delete' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>
                  {isCategoryScope
                    ? `Borrar datos de ${category?.name} de este teléfono`
                    : 'Borrar datos de este equipo de este teléfono'}
                </span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
