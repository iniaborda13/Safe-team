import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Pause,
  Play,
  Plus,
  QrCode,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  createInviteLink,
  deleteInviteLink,
  listClubInviteLinks,
  setInviteLinkActive,
} from '@/src/services/firestoreService';
import type { Category, Club, InviteLink } from '@/src/types/models';
import { buildInviteUrl, formatDateEs } from '@/src/utils/helpers';

interface InviteQRModalProps {
  club: Club;
  category: Category;
  onClose: () => void;
}

export const InviteQRModal: React.FC<InviteQRModalProps> = ({ club, category, onClose }) => {
  const [links, setLinks] = useState<InviteLink[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [expiresAt, setExpiresAt] = useState('');
  const [selectedLink, setSelectedLink] = useState<InviteLink | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    listClubInviteLinks(club.id)
      .then((all) => {
        if (!active) return;
        const filtered = all.filter((l) => l.categoryId === category.id && l.mode === 'new');
        setLinks(filtered);
        if (filtered.length > 0) setSelectedLink(filtered[0]);
      })
      .catch(() => {
        if (active) setError('No se pudieron cargar los enlaces existentes.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [club.id, category.id]);

  useEffect(() => {
    if (!selectedLink) {
      setQrDataUrl('');
      return;
    }
    const url = buildInviteUrl(selectedLink.token);
    QRCode.toDataURL(url, {
      width: 320,
      margin: 2,
      color: { dark: '#07111F', light: '#F1F6FC' },
    })
      .then((data) => setQrDataUrl(data))
      .catch(() => setQrDataUrl(''));
  }, [selectedLink]);

  const handleCreate = async () => {
    setCreating(true);
    setError(null);
    try {
      const created = await createInviteLink({
        clubId: club.id,
        clubName: club.name,
        categoryId: category.id,
        categoryName: category.name,
        mode: 'new',
        expiresAt: expiresAt || undefined,
      });
      setLinks((prev) => [created, ...prev]);
      setSelectedLink(created);
      setExpiresAt('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar el enlace.');
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (link: InviteLink) => {
    try {
      await setInviteLinkActive(club.id, link.token, !link.active);
      setLinks((prev) =>
        prev.map((l) => (l.token === link.token ? { ...l, active: !l.active } : l))
      );
      if (selectedLink?.token === link.token) {
        setSelectedLink({ ...link, active: !link.active });
      }
    } catch {
      setError('No se pudo actualizar el estado del enlace.');
    }
  };

  const handleDelete = async (link: InviteLink) => {
    try {
      await deleteInviteLink(club.id, link.token);
      const next = links.filter((l) => l.token !== link.token);
      setLinks(next);
      if (selectedLink?.token === link.token) {
        setSelectedLink(next[0] || null);
      }
    } catch {
      setError('No se pudo eliminar el enlace.');
    }
  };

  const handleCopy = async (link: InviteLink) => {
    try {
      await navigator.clipboard.writeText(buildInviteUrl(link.token));
      setCopiedToken(link.token);
      setTimeout(() => setCopiedToken(null), 2000);
    } catch {
      // ignore
    }
  };

  const handleShare = async (link: InviteLink) => {
    const url = buildInviteUrl(link.token);
    const text = `Completá la ficha médica de tu hija/hijo para ${club.name} (${category.name}) ingresando en este link seguro: ${url}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${club.name} — ${category.name}`, text, url });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopy(link);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[#223554] bg-[#0D1628] text-[#F1F6FC] overflow-hidden">
        <div className="flex items-center justify-between border-b border-[#1A2A45] px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <QrCode className="w-5 h-5 text-[#7DD3FC]" />
            <h2 className="font-display text-lg font-semibold">Enlace / QR para familias</h2>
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

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <p className="text-xs sm:text-sm text-[#9FB4D0] leading-relaxed">
            Compartí este enlace o QR con las familias de <strong className="text-[#F1F6FC]">{category.name}</strong>. Cada tutor carga su ficha sin crearse cuenta ni ver datos de otras jugadoras. Todo llega a tu bandeja de <strong className="text-[#DCEBFF]">Pendientes de revisión</strong>.
          </p>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Create New Link */}
          <div className="rounded-2xl border border-[#1E3150] bg-[#091222] p-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-6">
                <label className="block text-[11px] text-[#8BA3C4] mb-1">
                  Vencimiento opcional
                </label>
                <input
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-[#223554] bg-[#070D18] px-3 text-xs font-mono text-[#F1F6FC] focus:border-[#7DD3FC] focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={creating}
                onClick={handleCreate}
                className="sm:col-span-6 min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] px-4 text-xs font-semibold text-[#07111F] hover:bg-white disabled:opacity-60"
              >
                {creating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Generar nuevo enlace/QR
              </button>
            </div>
          </div>

          {/* Active QR Display */}
          {selectedLink && qrDataUrl && (
            <div className="rounded-2xl border border-[#2A4268] bg-[#0A1324] p-5 flex flex-col items-center text-center space-y-3.5">
              <div className="rounded-2xl bg-[#F1F6FC] p-3">
                <img
                  src={qrDataUrl}
                  alt={`QR de inscripción para ${category.name}`}
                  className="h-48 w-48 object-contain"
                />
              </div>
              <div className="text-xs text-[#9FB4D0]">
                Estado:{' '}
                <strong className={selectedLink.active ? 'text-emerald-300' : 'text-amber-300'}>
                  {selectedLink.active ? 'Activo' : 'Pausado'}
                </strong>
                {selectedLink.expiresAt && ` · Vence ${formatDateEs(selectedLink.expiresAt)}`}
              </div>
              <div className="w-full flex flex-wrap gap-2 justify-center">
                <button
                  type="button"
                  onClick={() => handleCopy(selectedLink)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#DCEBFF] px-4 text-xs font-semibold text-[#07111F] hover:bg-white"
                >
                  {copiedToken === selectedLink.token ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedToken === selectedLink.token ? 'Copiado' : 'Copiar link'}
                </button>
                <button
                  type="button"
                  onClick={() => handleShare(selectedLink)}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#2A4268] bg-[#111C30] px-4 text-xs font-medium text-[#DCEBFF] hover:bg-[#182740]"
                >
                  <Share2 className="w-4 h-4" />
                  Compartir
                </button>
                <a
                  href={qrDataUrl}
                  download={`QR-${club.name}-${category.name}.png`}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-[#2A4268] bg-[#111C30] px-4 text-xs font-medium text-[#DCEBFF] hover:bg-[#182740]"
                >
                  <Download className="w-4 h-4" />
                  Bajar QR
                </a>
              </div>
            </div>
          )}

          {/* Existing Links */}
          {loading ? (
            <div className="py-6 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-[#7DD3FC]" />
            </div>
          ) : links.length > 0 ? (
            <div className="space-y-2">
              <div className="text-xs font-medium text-[#8BA3C4]">
                Enlaces creados ({links.length})
              </div>
              <ul className="space-y-2">
                {links.map((l) => (
                  <li
                    key={l.token}
                    className={`flex items-center justify-between gap-2 rounded-xl border p-3 ${
                      selectedLink?.token === l.token
                        ? 'border-[#7DD3FC] bg-[#14233C]'
                        : 'border-[#1E3150] bg-[#091222]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => setSelectedLink(l)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="text-xs font-mono text-[#DCEBFF] truncate">
                        …{l.token.slice(-10)}
                      </div>
                      <div className="text-[11px] text-[#8BA3C4]">
                        {l.active ? 'Activo' : 'Pausado'}
                        {l.expiresAt ? ` · Vence ${formatDateEs(l.expiresAt)}` : ' · Sin vencimiento'}
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(l)}
                        aria-label={l.active ? 'Pausar enlace' : 'Reactivar enlace'}
                        title={l.active ? 'Pausar enlace' : 'Reactivar enlace'}
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#9FB4D0] hover:bg-[#1E3150] hover:text-white"
                      >
                        {l.active ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(l)}
                        aria-label="Eliminar enlace"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-[#8BA3C4] hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
