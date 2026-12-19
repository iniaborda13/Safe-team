import React, { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  Share2,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import {
  CLUB_CREST_ASSETS,
  FIELD_LIMITS,
  type Club,
  type ClubMember,
  type LogoPreset,
} from '@/src/types/models';
import { compressImageToDataUrl, isValidSafeDataUrl } from '@/src/utils/helpers';

export const ClubLogoDisplay: React.FC<{
  logoPreset: LogoPreset;
  logoData?: string;
  name: string;
  size?: 'sm' | 'md' | 'lg';
}> = ({ logoPreset, logoData, name, size = 'md' }) => {
  const sizeClass =
    size === 'sm' ? 'h-10 w-10 rounded-xl' : size === 'lg' ? 'h-16 w-16 rounded-2xl' : 'h-14 w-14 rounded-xl';
  const src =
    logoPreset === 'custom' && isValidSafeDataUrl(logoData)
      ? logoData
      : logoPreset === 'crest-silver'
      ? CLUB_CREST_ASSETS['crest-silver']
      : CLUB_CREST_ASSETS['crest-blue'];

  return (
    <div className={`${sizeClass} overflow-hidden border border-[#2A4268] bg-[#0B1322] shrink-0`}>
      <img
        src={src}
        alt={`Logo de ${name}`}
        referrerPolicy="no-referrer"
        className="h-full w-full object-cover"
      />
    </div>
  );
};

interface CreateClubModalProps {
  onClose: () => void;
  onCreate: (input: {
    name: string;
    city?: string;
    logoPreset: LogoPreset;
    logoData?: string;
    customCode?: string;
  }) => Promise<void>;
  editingClub?: Club | null;
}

export const CreateClubModal: React.FC<CreateClubModalProps> = ({
  onClose,
  onCreate,
  editingClub,
}) => {
  const [name, setName] = useState(editingClub?.name || '');
  const [city, setCity] = useState(editingClub?.city || '');
  const [customCode, setCustomCode] = useState('');
  const [logoPreset, setLogoPreset] = useState<LogoPreset>(editingClub?.logoPreset || 'crest-blue');
  const [logoData, setLogoData] = useState<string>(editingClub?.logoData || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const { dataUrl } = await compressImageToDataUrl(file, 260, 0.82, FIELD_LIMITS.logoData);
      setLogoData(dataUrl);
      setLogoPreset('custom');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar el logo.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Ingresá el nombre del club o equipo.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCreate({
        name: name.trim(),
        city: city.trim() || undefined,
        logoPreset,
        logoData: logoPreset === 'custom' ? logoData : undefined,
        customCode: editingClub ? undefined : customCode.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el equipo.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[#223554] bg-[#0D1628] text-[#F1F6FC]">
        <div className="flex items-center justify-between border-b border-[#1A2A45] px-5 py-4">
          <h2 className="font-display text-lg font-semibold">
            {editingClub ? 'Editar equipo' : 'Añadir equipo / club'}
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

        <form onSubmit={handleSubmit} className="p-5 space-y-5">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Logo Picker */}
          <div>
            <label className="block text-xs font-medium text-[#B6C8DF] mb-2.5">
              Logo del equipo
            </label>
            <div className="flex items-center gap-3">
              {(['crest-blue', 'crest-silver'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setLogoPreset(preset)}
                  className={`relative p-1 rounded-2xl border-2 transition ${
                    logoPreset === preset
                      ? 'border-[#7DD3FC] bg-[#162845]'
                      : 'border-transparent hover:border-[#2A4268]'
                  }`}
                >
                  <ClubLogoDisplay logoPreset={preset} name="Escudo" size="md" />
                </button>
              ))}

              {logoData && (
                <button
                  type="button"
                  onClick={() => setLogoPreset('custom')}
                  className={`relative p-1 rounded-2xl border-2 transition ${
                    logoPreset === 'custom'
                      ? 'border-[#7DD3FC] bg-[#162845]'
                      : 'border-transparent hover:border-[#2A4268]'
                  }`}
                >
                  <ClubLogoDisplay logoPreset="custom" logoData={logoData} name="Logo propio" size="md" />
                </button>
              )}

              <label className="min-h-[60px] flex-1 flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[#34507D] bg-[#09111F] px-3 py-2 text-xs text-[#9FB4D0] hover:border-[#7DD3FC] hover:text-[#DCEBFF] cursor-pointer transition">
                <Upload className="w-4 h-4" />
                <span>Subir logo</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleUploadLogo}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
              Nombre del equipo o club
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Club Atlético Norte Básquet"
              required
              maxLength={FIELD_LIMITS.clubName}
              className="w-full min-h-[48px] rounded-xl border border-[#223554] bg-[#070D18] px-4 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
              Ciudad / localidad (opcional)
            </label>
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Ej. Córdoba"
              maxLength={FIELD_LIMITS.city}
              className="w-full min-h-[48px] rounded-xl border border-[#223554] bg-[#070D18] px-4 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
            />
          </div>

          {!editingClub && (
            <div>
              <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
                Código de acceso para entrenadores (opcional)
              </label>
              <input
                type="text"
                value={customCode}
                onChange={(e) => setCustomCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
                placeholder="Dejalo vacío para generar uno automático"
                maxLength={24}
                className="w-full min-h-[48px] rounded-xl border border-[#223554] bg-[#070D18] px-4 text-sm font-mono uppercase tracking-wider text-[#F1F6FC] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
              />
              <p className="mt-1.5 text-[11px] text-[#7E96B8]">
                Solo quienes tengan este código podrán entrar a ver las fichas médicas del club.
              </p>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] rounded-xl border border-[#223554] bg-[#111C30] text-sm font-medium text-[#DCEBFF] hover:bg-[#182740] transition"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex-1 min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] text-sm font-semibold text-[#07111F] hover:bg-white transition disabled:opacity-60"
            >
              {saving && <Loader2 className="w-4 h-4 animate-spin" />}
              {editingClub ? 'Guardar cambios' : 'Crear equipo'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface JoinClubModalProps {
  onClose: () => void;
  onJoin: (code: string) => Promise<void>;
}

export const JoinClubModal: React.FC<JoinClubModalProps> = ({ onClose, onJoin }) => {
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length < 4) {
      setError('Ingresá el código completo que te compartió tu club.');
      return;
    }
    setJoining(true);
    setError(null);
    try {
      await onJoin(code.trim().toUpperCase());
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo ingresar con ese código.');
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-[#223554] bg-[#0D1628] text-[#F1F6FC]">
        <div className="flex items-center justify-between border-b border-[#1A2A45] px-5 py-4">
          <h2 className="font-display text-lg font-semibold">Unirme a un club con código</h2>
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
          <p className="text-sm leading-relaxed text-[#9FB4D0]">
            Pedile el código de acceso al entrenador/a responsable del club para ver y actualizar las fichas médicas compartidas.
          </p>

          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
              Código del club
            </label>
            <div className="flex items-center gap-2 rounded-xl border border-[#223554] bg-[#070D18] px-3.5 focus-within:border-[#7DD3FC]">
              <KeyRound className="w-4 h-4 text-[#7DD3FC] shrink-0" />
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9-]/g, ''))}
                placeholder="Ej. NORTE-8K4P"
                required
                maxLength={24}
                autoFocus
                className="w-full min-h-[50px] bg-transparent font-mono text-base uppercase tracking-widest text-[#F1F6FC] placeholder:font-sans placeholder:normal-case placeholder:tracking-normal placeholder:text-[#5C7394] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 min-h-[48px] rounded-xl border border-[#223554] bg-[#111C30] text-sm font-medium text-[#DCEBFF] hover:bg-[#182740]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={joining}
              className="flex-1 min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] text-sm font-semibold text-[#07111F] hover:bg-white disabled:opacity-60"
            >
              {joining && <Loader2 className="w-4 h-4 animate-spin" />}
              Ingresar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface ClubAccessModalProps {
  club: Club;
  members: ClubMember[];
  currentUserId: string;
  isOwner: boolean;
  onClose: () => void;
  onEditClub: () => void;
  onRemoveMember: (uid: string) => Promise<void>;
  onLeaveClub: () => Promise<void>;
}

export const ClubAccessModal: React.FC<ClubAccessModalProps> = ({
  club,
  members,
  currentUserId,
  isOwner,
  onClose,
  onEditClub,
  onRemoveMember,
  onLeaveClub,
}) => {
  const [copied, setCopied] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(club.clubCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleShare = async () => {
    const text = `Te paso el código para ingresar al club "${club.name}" en Safe Team: ${club.clubCode}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: club.name, text });
        return;
      } catch {
        // fallback to copy
      }
    }
    await handleCopy();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:max-w-md max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-[#223554] bg-[#0D1628] text-[#F1F6FC]">
        <div className="flex items-center justify-between border-b border-[#1A2A45] px-5 py-4">
          <h2 className="font-display text-lg font-semibold">Acceso y entrenadores</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9FB4D0] hover:bg-[#182740] hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-6">
          <div className="flex items-center gap-3.5">
            <ClubLogoDisplay logoPreset={club.logoPreset} logoData={club.logoData} name={club.name} size="md" />
            <div className="min-w-0 flex-1">
              <div className="font-display text-lg font-semibold truncate">{club.name}</div>
              {club.city && <div className="text-xs text-[#8BA3C4]">{club.city}</div>}
            </div>
            {isOwner && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditClub();
                }}
                className="min-h-[40px] rounded-xl border border-[#2A4268] bg-[#111C30] px-3 text-xs font-medium text-[#DCEBFF] hover:bg-[#182740]"
              >
                Editar
              </button>
            )}
          </div>

          {/* Access Code Box */}
          <div className="rounded-2xl border border-[#2A4268] bg-[#091222] p-4">
            <div className="text-xs text-[#8BA3C4]">Código privado del club</div>
            <div className="mt-1.5 font-mono text-2xl font-semibold tracking-widest text-[#DCEBFF] tabular-nums">
              {club.clubCode}
            </div>
            <p className="mt-1.5 text-xs text-[#7E96B8] leading-relaxed">
              Compartilo únicamente con entrenadores habilitados de tu cuerpo técnico. Sin este código nadie puede acceder.
            </p>
            <div className="mt-3.5 flex gap-2.5">
              <button
                type="button"
                onClick={handleCopy}
                className="flex-1 min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] text-xs font-semibold text-[#07111F] hover:bg-white transition"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copiado' : 'Copiar código'}
              </button>
              <button
                type="button"
                onClick={handleShare}
                className="min-h-[44px] px-4 flex items-center justify-center gap-2 rounded-xl border border-[#2A4268] bg-[#111C30] text-xs font-medium text-[#DCEBFF] hover:bg-[#182740] transition"
              >
                <Share2 className="w-4 h-4" />
                Compartir
              </button>
            </div>
          </div>

          {/* Authorized Coaches List */}
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-[#9FB4D0] mb-2.5">
              <Users className="w-4 h-4" />
              <span>Entrenadores con acceso ({members.length})</span>
            </div>
            <ul className="divide-y divide-[#1A2A45] border-y border-[#1A2A45]">
              {members.map((m) => (
                <li key={m.userId} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F1F6FC] truncate">
                      {m.displayName}
                      {m.userId === currentUserId ? ' (vos)' : ''}
                    </div>
                    <div className="text-xs text-[#7E96B8]">
                      {m.role === 'owner' ? 'Administrador del club' : 'Entrenador/a'}
                    </div>
                  </div>
                  {isOwner && m.role !== 'owner' && (
                    <button
                      type="button"
                      disabled={busyUid === m.userId}
                      onClick={async () => {
                        setBusyUid(m.userId);
                        try {
                          await onRemoveMember(m.userId);
                        } finally {
                          setBusyUid(null);
                        }
                      }}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-rose-300 hover:bg-rose-500/15"
                      title="Quitar acceso"
                      aria-label={`Quitar acceso a ${m.displayName}`}
                    >
                      {busyUid === m.userId ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Trash2 className="w-4 h-4" />
                      )}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>

          {!isOwner && (
            <button
              type="button"
              onClick={onLeaveClub}
              className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-sm font-medium text-rose-200 hover:bg-rose-500/20"
            >
              <LogOut className="w-4 h-4" />
              Salir de este club
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
