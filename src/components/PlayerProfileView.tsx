import React, { useEffect, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FileText,
  Link2,
  Loader2,
  MessageCircle,
  Pencil,
  Phone,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import {
  createInviteLink,
  deletePlayerDocument,
  listPlayerDocuments,
  uploadPlayerDocument,
} from '@/src/services/firestoreService';
import { getOfflinePlayerDocuments } from '@/src/services/offlineTravelStore';
import {
  FIELD_LIMITS,
  type Player,
  type PlayerDocType,
  type PlayerDocument,
} from '@/src/types/models';
import {
  buildInviteUrl,
  calculateAge,
  compressImageToDataUrl,
  daysUntilBirthday,
  formatBytes,
  formatDateEs,
  getInitials,
  getMedicalClearanceStatus,
  isValidSafeDataUrl,
  readFileAsDataUrl,
  sanitizePhoneHref,
  sanitizeWhatsAppHref,
} from '@/src/utils/helpers';

const DOC_TYPE_LABELS: Record<PlayerDocType, string> = {
  dni_front: 'DNI Frente',
  dni_back: 'DNI Dorso',
  medical_sheet: 'Ficha médica / Apto',
  other: 'Otro documento',
};

interface PlayerProfileViewProps {
  clubId: string;
  clubName: string;
  categoryName: string;
  player: Player;
  offlineOwnerUid?: string;
  isOfflineMode?: boolean;
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => Promise<void>;
}

export const PlayerProfileView: React.FC<PlayerProfileViewProps> = ({
  clubId,
  clubName,
  categoryName,
  player,
  offlineOwnerUid,
  isOfflineMode = false,
  onBack,
  onEdit,
  onDelete,
}) => {
  const [docs, setDocs] = useState<PlayerDocument[]>([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [docType, setDocType] = useState<PlayerDocType>('medical_sheet');
  const [docTitle, setDocTitle] = useState('');
  const [docError, setDocError] = useState<string | null>(null);
  const [viewingDoc, setViewingDoc] = useState<PlayerDocument | null>(null);
  const [copiedSummary, setCopiedSummary] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [copiedUpdateLink, setCopiedUpdateLink] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const hasPhysicalMetrics =
    (player.heightCm && player.heightCm > 0) ||
    (player.weightKg && player.weightKg > 0) ||
    (player.wingspanCm && player.wingspanCm > 0);

  const age = calculateAge(player.birthDate);
  const birthdayIn = daysUntilBirthday(player.birthDate);
  const clearance = getMedicalClearanceStatus(player.medicalClearanceExpiry);
  const primaryContact =
    player.emergencyContacts.find((c) => c.isPrimary && c.phone.trim()) ||
    player.emergencyContacts.find((c) => c.phone.trim()) ||
    null;

  useEffect(() => {
    let active = true;
    setLoadingDocs(true);
    setDocError(null);

    const loadDocs = async () => {
      if (isOfflineMode) {
        if (offlineOwnerUid) {
          const offlineList = await getOfflinePlayerDocuments(offlineOwnerUid, clubId, player.id);
          if (active) setDocs(offlineList);
        } else if (active) {
          setDocs([]);
        }
        return;
      }

      try {
        const list = await listPlayerDocuments(clubId, player.id);
        if (active) setDocs(list);
      } catch {
        if (offlineOwnerUid) {
          const offlineList = await getOfflinePlayerDocuments(offlineOwnerUid, clubId, player.id);
          if (active) {
            setDocs(offlineList);
            if (offlineList.length === 0) {
              setDocError('Sin conexión: no hay documentos adjuntos guardados para esta ficha.');
            }
          }
        } else if (active) {
          setDocError('No se pudieron cargar los documentos adjuntos.');
        }
      }
    };

    void loadDocs().finally(() => {
      if (active) setLoadingDocs(false);
    });

    return () => {
      active = false;
    };
  }, [clubId, player.id, isOfflineMode, offlineOwnerUid]);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setDocError(null);
    setUploadingDoc(true);
    try {
      let dataUrl = '';
      let byteSize = file.size;
      const mimeType = file.type || 'application/octet-stream';

      if (mimeType.startsWith('image/')) {
        const compressed = await compressImageToDataUrl(
          file,
          1200,
          0.72,
          FIELD_LIMITS.docFileData
        );
        dataUrl = compressed.dataUrl;
        byteSize = compressed.byteSize;
      } else if (mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        if (file.size > 580000) {
          throw new Error(
            'El PDF supera los 580 KB permitidos. Comprimilo o sacale una foto para subirlo como imagen.'
          );
        }
        dataUrl = await readFileAsDataUrl(file);
        if (dataUrl.length > FIELD_LIMITS.docFileData) {
          throw new Error('El PDF codificado supera el límite permitido. Probá con una foto o un PDF más liviano.');
        }
      } else {
        throw new Error('Formato no compatible. Subí una imagen (JPG/PNG) o un archivo PDF.');
      }

      const finalTitle = docTitle.trim() || DOC_TYPE_LABELS[docType];
      const created = await uploadPlayerDocument(clubId, player.id, {
        title: finalTitle,
        docType,
        mimeType: mimeType.startsWith('image/') ? 'image/jpeg' : 'application/pdf',
        fileName: file.name,
        fileSize: byteSize,
        fileData: dataUrl,
      });
      setDocs((prev) => [created, ...prev]);
      setDocTitle('');
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'No se pudo subir el documento.');
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleDeleteDoc = async (docItem: PlayerDocument) => {
    try {
      await deletePlayerDocument(clubId, player.id, docItem.id);
      setDocs((prev) => prev.filter((d) => d.id !== docItem.id));
      if (viewingDoc?.id === docItem.id) setViewingDoc(null);
    } catch {
      setDocError('No se pudo eliminar el documento.');
    }
  };

  const handleCopySummary = async () => {
    const lines = [
      `FICHA MÉDICA DE EMERGENCIA — ${clubName} (${categoryName})`,
      `Jugadora: ${player.lastName}, ${player.firstName}`,
      age !== null ? `Edad: ${age} años (Nac: ${formatDateEs(player.birthDate)})` : '',
      player.dniNumber ? `DNI: ${player.dniNumber}` : '',
      player.heightCm && player.heightCm > 0 ? `Altura: ${player.heightCm} cm` : '',
      player.weightKg && player.weightKg > 0 ? `Peso: ${player.weightKg} kg` : '',
      player.wingspanCm && player.wingspanCm > 0 ? `Envergadura: ${player.wingspanCm} cm` : '',
      `Grupo sanguíneo: ${player.bloodType}`,
      player.medicalAlertLevel !== 'ninguna'
        ? `ALERTA (${player.medicalAlertLevel.toUpperCase()}): ${player.medicalAlertSummary || 'Revisar alergias/medicación'}`
        : '',
      player.allergies ? `Alergias: ${player.allergies}` : '',
      player.medications ? `Medicaciones: ${player.medications}` : '',
      player.chronicConditions ? `Condiciones médicas: ${player.chronicConditions}` : '',
      player.specialDiet ? `Dieta especial: ${player.specialDiet}` : '',
      player.allowedMedications ? `Medicación autorizada: ${player.allowedMedications}` : '',
      player.emergencyProtocol ? `Protocolo de emergencia: ${player.emergencyProtocol}` : '',
      player.healthInsurance ? `Obra social: ${player.healthInsurance}` : '',
      player.preferredHospital ? `Hospital de referencia: ${player.preferredHospital}` : '',
      player.emergencyContacts.length > 0
        ? `Contactos: ${player.emergencyContacts
            .filter((c) => c.phone.trim())
            .map((c) => `${c.name} (${c.relation}): ${c.phone}`)
            .join(' | ')}`
        : '',
    ].filter(Boolean);

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedSummary(true);
      setTimeout(() => setCopiedSummary(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleCopyPersonalUpdateLink = async () => {
    setGeneratingLink(true);
    setDocError(null);
    try {
      const invite = await createInviteLink({
        clubId,
        clubName,
        categoryId: player.categoryId,
        categoryName,
        mode: 'update',
        targetPlayerId: player.id,
        targetPlayerLabel: `${player.lastName}, ${player.firstName}`,
      });
      const url = buildInviteUrl(invite.token);
      await navigator.clipboard.writeText(url);
      setCopiedUpdateLink(true);
      setTimeout(() => setCopiedUpdateLink(false), 2600);
    } catch {
      setDocError('No se pudo generar el enlace de actualización.');
    } finally {
      setGeneratingLink(false);
    }
  };

  const renderInfoRow = (label: string, value?: string, emphasis?: boolean) => (
    <div className="py-3.5 border-b border-[#182740] last:border-b-0">
      <div className="text-xs text-[#8BA3C4]">{label}</div>
      <div
        className={`mt-1 text-sm leading-relaxed whitespace-pre-line ${
          value?.trim()
            ? emphasis
              ? 'text-[#DCEBFF] font-medium'
              : 'text-[#F1F6FC]'
            : 'text-[#5C7394]'
        }`}
      >
        {value?.trim() || 'No registrado'}
      </div>
    </div>
  );

  return (
    <div className="space-y-6 pb-8">
      {/* Top Contextual Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] inline-flex items-center gap-2 rounded-xl px-2 text-sm font-medium text-[#9FB4D0] hover:bg-[#111C30] hover:text-white transition"
        >
          <ArrowLeft className="w-5 h-5" />
          <span className="truncate max-w-[180px]">{categoryName}</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopySummary}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-[#223554] bg-[#111C30] px-3 text-xs font-medium text-[#DCEBFF] hover:bg-[#182740] whitespace-nowrap"
          >
            {copiedSummary ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
            <span className="hidden sm:inline">{copiedSummary ? 'Copiado' : 'Copiar ficha'}</span>
          </button>
          <button
            type="button"
            disabled={isOfflineMode}
            onClick={onEdit}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#DCEBFF] px-3.5 text-xs font-semibold text-[#07111F] hover:bg-white disabled:opacity-45 whitespace-nowrap"
          >
            <Pencil className="w-4 h-4" />
            Editar
          </button>
        </div>
      </div>

      {/* Medical Alert Banner */}
      {player.medicalAlertLevel === 'critica' && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-2xl border border-rose-400/45 bg-rose-500/12 p-4"
        >
          <AlertOctagon className="w-5 h-5 text-rose-300 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-rose-100">Alerta médica crítica</div>
            <p className="mt-1 text-sm text-rose-200/90 leading-relaxed">
              {player.medicalAlertSummary ||
                'Revisá alergias, medicaciones y protocolo de emergencia antes de administrar cualquier medicamento.'}
            </p>
          </div>
        </div>
      )}

      {player.medicalAlertLevel === 'atencion' && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-2xl border border-amber-400/40 bg-amber-500/10 p-4"
        >
          <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-amber-100">Atención médica</div>
            <p className="mt-1 text-sm text-amber-100/90 leading-relaxed">
              {player.medicalAlertSummary ||
                'Presenta antecedentes, dieta especial o medicación registrada.'}
            </p>
          </div>
        </div>
      )}

      {/* Hero Identity Block */}
      <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center gap-5">
          <div className="h-24 w-24 sm:h-28 sm:w-28 rounded-2xl overflow-hidden border border-[#2A4268] bg-[#142238] flex items-center justify-center text-3xl font-semibold text-[#DCEBFF] shrink-0">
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
            <div className="text-xs text-[#8BA3C4]">
              <span>{clubName}</span>
              <span aria-hidden="true"> · </span>
              <span>{categoryName}</span>
              {player.jerseyNumber && (
                <>
                  <span aria-hidden="true"> · </span>
                  <span className="font-mono tabular-nums text-[#93C5FD]">#{player.jerseyNumber}</span>
                </>
              )}
            </div>
            <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F1F6FC]">
              {player.lastName}, {player.firstName}
            </h1>

            {/* Quick numeric vitals strip */}
            <div className="mt-4 grid grid-cols-3 gap-3 max-w-md border-t border-[#1A2A45] pt-3.5">
              <div>
                <div className="text-[11px] text-[#8BA3C4]">Edad</div>
                <div className="mt-0.5 text-base font-mono font-semibold tabular-nums text-[#F1F6FC]">
                  {age !== null ? `${age} años` : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8BA3C4]">Grupo sang.</div>
                <div className="mt-0.5 text-base font-mono font-semibold text-[#7DD3FC]">
                  {player.bloodType !== 'No especificado' ? player.bloodType : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[#8BA3C4]">DNI</div>
                <div className="mt-0.5 text-sm sm:text-base font-mono font-semibold tabular-nums text-[#F1F6FC] truncate">
                  {player.dniNumber || '—'}
                </div>
              </div>
            </div>

            {hasPhysicalMetrics && (
              <div className="mt-3 grid grid-cols-3 gap-3 max-w-md border-t border-[#16243B] pt-3">
                <div>
                  <div className="text-[11px] text-[#8BA3C4]">Altura</div>
                  <div className="mt-0.5 text-sm font-mono font-semibold tabular-nums text-[#F1F6FC]">
                    {player.heightCm && player.heightCm > 0 ? `${player.heightCm} cm` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8BA3C4]">Peso</div>
                  <div className="mt-0.5 text-sm font-mono font-semibold tabular-nums text-[#F1F6FC]">
                    {player.weightKg && player.weightKg > 0 ? `${player.weightKg} kg` : '—'}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[#8BA3C4]">Envergadura</div>
                  <div className="mt-0.5 text-sm font-mono font-semibold tabular-nums text-[#F1F6FC]">
                    {player.wingspanCm && player.wingspanCm > 0 ? `${player.wingspanCm} cm` : '—'}
                  </div>
                </div>
              </div>
            )}

            {player.birthDate && (
              <div className="mt-3 flex items-center gap-2 text-xs text-[#9FB4D0] tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-[#7DD3FC]" />
                <span>Nacimiento: {formatDateEs(player.birthDate)}</span>
                {birthdayIn === 0 && (
                  <span className="text-sky-300 font-medium">· ¡Hoy es su cumpleaños!</span>
                )}
                {birthdayIn !== null && birthdayIn > 0 && birthdayIn <= 7 && (
                  <span className="text-sky-300">· Cumple en {birthdayIn} días</span>
                )}
              </div>
            )}

            {player.lastConfirmedYear && (
              <div className="mt-2 inline-flex items-center gap-1.5 text-xs text-emerald-300 tabular-nums">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Datos actualizados para la temporada {player.lastConfirmedYear}</span>
              </div>
            )}
          </div>
        </div>

        {/* One-Tap Primary Emergency Call + Quick Family Update Link */}
        <div className="mt-5 flex flex-col sm:flex-row gap-2.5 border-t border-[#1A2A45] pt-4">
          {primaryContact && (
            <>
              <a
                href={sanitizePhoneHref(primaryContact.phone)}
                className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] px-4 text-sm font-semibold text-[#07111F] hover:bg-white transition"
              >
                <Phone className="w-4 h-4" />
                <span className="truncate">
                  Llamar a {primaryContact.name || primaryContact.relation}
                </span>
              </a>
              <a
                href={sanitizeWhatsAppHref(primaryContact.phone, `${player.firstName} ${player.lastName}`)}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#2A4268] bg-[#111C30] px-5 text-sm font-medium text-[#DCEBFF] hover:bg-[#182740] transition"
              >
                <MessageCircle className="w-4 h-4" />
                WhatsApp
              </a>
            </>
          )}
          <button
            type="button"
            disabled={generatingLink || isOfflineMode}
            onClick={handleCopyPersonalUpdateLink}
            className="min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#2A4268] bg-[#0B1426] px-4 text-xs font-medium text-[#BFD9FA] hover:bg-[#162845] transition disabled:opacity-50 whitespace-nowrap"
          >
            {generatingLink ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : copiedUpdateLink ? (
              <Check className="w-4 h-4 text-emerald-300" />
            ) : (
              <Link2 className="w-4 h-4 text-[#7DD3FC]" />
            )}
            <span>{copiedUpdateLink ? 'Enlace copiado' : 'Enlace actualización'}</span>
          </button>
        </div>
      </section>

      {/* Two-Column Medical Details on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5">
          <h2 className="font-display text-base font-semibold text-[#DCEBFF] mb-1">
            Salud y antecedentes
          </h2>
          {renderInfoRow('Alergias', player.allergies, Boolean(player.allergies?.trim()))}
          {renderInfoRow('Medicaciones diagnosticadas', player.medications, Boolean(player.medications?.trim()))}
          {renderInfoRow('Condiciones médicas', player.chronicConditions)}
          {renderInfoRow('Dietas especiales', player.specialDiet)}
          {renderInfoRow('Lesiones previas / cirugías', player.previousInjuries)}
        </section>

        <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5">
          <h2 className="font-display text-base font-semibold text-[#DCEBFF] mb-1">
            Emergencias y cobertura
          </h2>
          {renderInfoRow('Protocolo ante descompensación', player.emergencyProtocol, Boolean(player.emergencyProtocol?.trim()))}
          {renderInfoRow('Medicación autorizada por familia', player.allowedMedications)}
          {renderInfoRow('Obra social / N° afiliado', player.healthInsurance)}
          {renderInfoRow('Clínica u hospital de referencia', player.preferredHospital)}
          {renderInfoRow('Pediatra / médico de cabecera', player.pediatricianInfo)}

          <div className="py-3.5 border-t border-[#182740]">
            <div className="text-xs text-[#8BA3C4]">Apto físico / Ficha médica</div>
            <div className="mt-1 flex items-center gap-2 text-sm tabular-nums">
              {clearance.status === 'valid' && (
                <span className="inline-flex items-center gap-1.5 text-emerald-300 font-medium">
                  <CheckCircle2 className="w-4 h-4" />
                  Vigente hasta {formatDateEs(player.medicalClearanceExpiry)}
                </span>
              )}
              {clearance.status === 'expiring' && (
                <span className="inline-flex items-center gap-1.5 text-amber-300 font-medium">
                  <AlertTriangle className="w-4 h-4" />
                  Vence en {clearance.daysLeft} días ({formatDateEs(player.medicalClearanceExpiry)})
                </span>
              )}
              {clearance.status === 'expired' && (
                <span className="inline-flex items-center gap-1.5 text-rose-300 font-medium">
                  <AlertOctagon className="w-4 h-4" />
                  Vencida el {formatDateEs(player.medicalClearanceExpiry)}
                </span>
              )}
              {clearance.status === 'missing' && (
                <span className="text-[#5C7394]">Fecha de vencimiento no cargada</span>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Contacts List */}
      <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5">
        <h2 className="font-display text-base font-semibold text-[#DCEBFF] mb-2">
          Números de contacto
        </h2>
        {player.emergencyContacts.length === 0 ? (
          <p className="text-sm text-[#6D84A5] py-2">
            Todavía no se cargaron contactos de emergencia.
          </p>
        ) : (
          <ul className="divide-y divide-[#182740]">
            {player.emergencyContacts.map((c, idx) => (
              <li key={idx} className="flex items-center justify-between gap-3 py-3.5">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F1F6FC] truncate">
                    {c.name || 'Sin nombre'}
                    {c.isPrimary ? ' · Principal' : ''}
                  </div>
                  <div className="text-xs text-[#8BA3C4] tabular-nums">
                    {c.relation} · <span className="font-mono text-[#BFD9FA]">{c.phone || 'Sin número'}</span>
                  </div>
                </div>
                {c.phone.trim() && (
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={sanitizePhoneHref(c.phone)}
                      aria-label={`Llamar a ${c.name}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#162845] text-[#DCEBFF] hover:bg-[#213B63]"
                    >
                      <Phone className="w-4 h-4" />
                    </a>
                    <a
                      href={sanitizeWhatsAppHref(c.phone, `${player.firstName} ${player.lastName}`)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`WhatsApp a ${c.name}`}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#223554] bg-[#0B1322] text-[#93C5FD] hover:bg-[#162845]"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Documents: DNI & Medical Sheet (Image/PDF) */}
      <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-semibold text-[#DCEBFF]">
            Documentos adjuntos (DNI y ficha médica)
          </h2>
          <p className="mt-1 text-xs text-[#8BA3C4]">
            Subí fotos del DNI (frente y dorso) y la ficha médica escaneada en imagen (JPG/PNG) o PDF liviano (hasta 580 KB).
          </p>
        </div>

        {/* Upload controls or offline read-only notice */}
        {isOfflineMode ? (
          <div className="flex items-start gap-2.5 rounded-xl border border-sky-400/30 bg-sky-500/10 px-3.5 py-3 text-xs text-sky-100 leading-relaxed">
            <WifiOff className="w-4 h-4 text-[#7DD3FC] shrink-0 mt-0.5" />
            <span>
              Modo viaje sin conexión: solo lectura de los documentos descargados antes de salir.
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 rounded-xl border border-[#1A2A45] bg-[#091222] p-3.5">
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as PlayerDocType)}
              className="sm:col-span-4 min-h-[44px] rounded-xl border border-[#223554] bg-[#070D18] px-3 text-xs text-[#F1F6FC] focus:border-[#7DD3FC] focus:outline-none"
            >
              <option value="dni_front">DNI Frente</option>
              <option value="dni_back">DNI Dorso</option>
              <option value="medical_sheet">Ficha médica / Apto</option>
              <option value="other">Otro documento</option>
            </select>
            <input
              type="text"
              value={docTitle}
              onChange={(e) => setDocTitle(e.target.value)}
              placeholder="Título opcional (ej. Apto 2026)"
              maxLength={FIELD_LIMITS.docTitle}
              className="sm:col-span-4 min-h-[44px] rounded-xl border border-[#223554] bg-[#070D18] px-3 text-xs text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
            />
            <label className="sm:col-span-4 min-h-[44px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] px-4 text-xs font-semibold text-[#07111F] hover:bg-white cursor-pointer transition">
              {uploadingDoc ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Upload className="w-4 h-4" />
              )}
              <span>{uploadingDoc ? 'Subiendo…' : 'Cargar archivo'}</span>
              <input
                type="file"
                accept="image/*,application/pdf"
                disabled={uploadingDoc}
                onChange={handleUploadFile}
                className="hidden"
              />
            </label>
          </div>
        )}

        {docError && (
          <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200">
            {docError}
          </div>
        )}

        {loadingDocs ? (
          <div className="py-6 flex items-center justify-center text-sm text-[#8BA3C4] gap-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            Cargando documentos…
          </div>
        ) : docs.length === 0 ? (
          <p className="text-sm text-[#6D84A5] py-3">
            Aún no hay fotos del DNI ni fichas médicas escaneadas para esta jugadora.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {docs.map((item) => {
              const isImg = item.mimeType.startsWith('image/');
              return (
                <div
                  key={item.id}
                  className="flex items-center gap-3 rounded-xl border border-[#1E3150] bg-[#091222] p-3"
                >
                  <button
                    type="button"
                    onClick={() => setViewingDoc(item)}
                    className="h-14 w-14 rounded-lg overflow-hidden border border-[#2A4268] bg-[#142238] flex items-center justify-center shrink-0 hover:border-[#7DD3FC] transition"
                  >
                    {isImg && isValidSafeDataUrl(item.fileData) ? (
                      <img
                        src={item.fileData}
                        alt={item.title}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <FileText className="w-6 h-6 text-[#93C5FD]" />
                    )}
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium text-[#F1F6FC] truncate">{item.title}</div>
                    <div className="text-xs text-[#7E96B8] truncate tabular-nums">
                      {DOC_TYPE_LABELS[item.docType]} · {formatBytes(item.fileSize)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewingDoc(item)}
                      aria-label="Ver documento"
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#93C5FD] hover:bg-[#162845]"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    {!isOfflineMode && (
                      <button
                        type="button"
                        onClick={() => handleDeleteDoc(item)}
                        aria-label="Eliminar documento"
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#8BA3C4] hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Extra Notes */}
      {player.notes?.trim() && (
        <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5">
          <h2 className="font-display text-base font-semibold text-[#DCEBFF] mb-2">
            Otras observaciones
          </h2>
          <p className="text-sm text-[#DCEBFF]/90 leading-relaxed whitespace-pre-line">
            {player.notes}
          </p>
        </section>
      )}

      {/* Delete Player */}
      {!isOfflineMode && (
        <div className="pt-2 flex justify-end">
          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl px-4 text-xs font-medium text-rose-300/80 hover:bg-rose-500/10 hover:text-rose-200 transition"
            >
              <Trash2 className="w-4 h-4" />
              Eliminar ficha
            </button>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3 py-2">
              <span className="text-xs text-rose-100">¿Eliminar definitivamente?</span>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="min-h-[36px] rounded-lg px-3 text-xs text-[#DCEBFF] hover:bg-white/10"
              >
                No
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={async () => {
                  setDeleting(true);
                  await onDelete();
                }}
                className="min-h-[36px] rounded-lg bg-rose-500 px-3 text-xs font-semibold text-white hover:bg-rose-400 disabled:opacity-60"
              >
                {deleting ? 'Eliminando…' : 'Sí, eliminar'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Document Viewer Modal */}
      {viewingDoc && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/90 backdrop-blur-sm">
          <div className="flex items-center justify-between gap-3 border-b border-[#1E3150] bg-[#0B1322] px-4 py-3 shrink-0">
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#F1F6FC] truncate">{viewingDoc.title}</div>
              <div className="text-xs text-[#8BA3C4] truncate">
                {DOC_TYPE_LABELS[viewingDoc.docType]} · {viewingDoc.fileName}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {isValidSafeDataUrl(viewingDoc.fileData) && (
                <a
                  href={viewingDoc.fileData}
                  download={viewingDoc.fileName}
                  className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#DCEBFF] px-3.5 text-xs font-semibold text-[#07111F] hover:bg-white"
                >
                  <Download className="w-4 h-4" />
                  Descargar
                </a>
              )}
              <button
                type="button"
                onClick={() => setViewingDoc(null)}
                aria-label="Cerrar vista previa"
                className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-xl text-[#DCEBFF] hover:bg-[#182740]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-auto flex items-center justify-center p-4">
            {!isValidSafeDataUrl(viewingDoc.fileData) ? (
              <p className="text-sm text-rose-200">No se pudo mostrar este archivo por seguridad.</p>
            ) : viewingDoc.mimeType.startsWith('image/') ? (
              <img
                src={viewingDoc.fileData}
                alt={viewingDoc.title}
                className="max-h-full max-w-full rounded-xl object-contain"
              />
            ) : (
              <div className="w-full max-w-3xl h-[80dvh] rounded-xl overflow-hidden border border-[#223554] bg-[#0D1628] flex flex-col">
                <iframe
                  title={viewingDoc.title}
                  src={viewingDoc.fileData}
                  sandbox=""
                  className="w-full flex-1 bg-white"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
