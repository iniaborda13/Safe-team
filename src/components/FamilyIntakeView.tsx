import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  FileText,
  Loader2,
  Plus,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  getPublicInviteLink,
  submitFamilyIntake,
} from '@/src/services/firestoreService';
import {
  APP_ICON_ASSET,
  BLOOD_TYPES,
  FIELD_LIMITS,
  type BloodType,
  type EmergencyContact,
  type InviteLink,
  type PlayerDocType,
} from '@/src/types/models';
import {
  calculateAge,
  compressImageToDataUrl,
  formatBytes,
  getInitials,
  isValidSafeDataUrl,
  parseOptionalMetric,
  readFileAsDataUrl,
} from '@/src/utils/helpers';

interface PendingDocDraft {
  title: string;
  docType: PlayerDocType;
  mimeType: string;
  fileName: string;
  fileSize: number;
  fileData: string;
}

const DOC_TYPE_LABELS: Record<PlayerDocType, string> = {
  dni_front: 'DNI Frente',
  dni_back: 'DNI Dorso',
  medical_sheet: 'Ficha médica / Apto',
  other: 'Otro documento',
};

export const FamilyIntakeView: React.FC<{ token: string }> = ({ token }) => {
  const [loading, setLoading] = useState(true);
  const [invite, setInvite] = useState<InviteLink | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Form fields
  const [submittedByLabel, setSubmittedByLabel] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [dniNumber, setDniNumber] = useState('');
  const [jerseyNumber, setJerseyNumber] = useState('');
  const [heightRaw, setHeightRaw] = useState('');
  const [weightRaw, setWeightRaw] = useState('');
  const [wingspanRaw, setWingspanRaw] = useState('');
  const [avatarData, setAvatarData] = useState('');
  const [bloodType, setBloodType] = useState<BloodType>('No especificado');
  const [allergies, setAllergies] = useState('');
  const [medications, setMedications] = useState('');
  const [specialDiet, setSpecialDiet] = useState('');
  const [chronicConditions, setChronicConditions] = useState('');
  const [previousInjuries, setPreviousInjuries] = useState('');
  const [allowedMedications, setAllowedMedications] = useState('');
  const [emergencyProtocol, setEmergencyProtocol] = useState('');
  const [healthInsurance, setHealthInsurance] = useState('');
  const [preferredHospital, setPreferredHospital] = useState('');
  const [pediatricianInfo, setPediatricianInfo] = useState('');
  const [medicalClearanceExpiry, setMedicalClearanceExpiry] = useState('');
  const [notes, setNotes] = useState('');
  const [contacts, setContacts] = useState<EmergencyContact[]>([
    { name: '', relation: 'Madre / Tutora', phone: '', isPrimary: true },
  ]);
  const [docType, setDocType] = useState<PlayerDocType>('medical_sheet');
  const [docs, setDocs] = useState<PendingDocDraft[]>([]);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getPublicInviteLink(token)
      .then((res) => {
        if (!active) return;
        if (!res) {
          setLoadError('Este enlace no existe o fue eliminado por el club.');
          return;
        }
        if (!res.active) {
          setLoadError('Este enlace fue desactivado por los entrenadores. Pedí uno nuevo al club.');
          return;
        }
        if (res.expiresAt) {
          const today = new Date().toISOString().slice(0, 10);
          if (res.expiresAt < today) {
            setLoadError('Este enlace ya venció. Pedí un enlace actualizado al entrenador/a.');
            return;
          }
        }
        setInvite(res);
      })
      .catch(() => {
        if (active) setLoadError('No se pudo verificar el enlace. Revisá tu conexión e intentá nuevamente.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  const computedAge = calculateAge(birthDate);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      const { dataUrl } = await compressImageToDataUrl(file, 280, 0.8, FIELD_LIMITS.avatarData);
      setAvatarData(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cargar la foto.');
    }
  };

  const handleDocUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (docs.length >= 5) {
      setError('Podés adjuntar hasta 5 archivos en este formulario.');
      return;
    }
    setError(null);
    try {
      let dataUrl = '';
      let byteSize = file.size;
      const mimeType = file.type || 'application/octet-stream';
      if (mimeType.startsWith('image/')) {
        const res = await compressImageToDataUrl(file, 1200, 0.72, FIELD_LIMITS.docFileData);
        dataUrl = res.dataUrl;
        byteSize = res.byteSize;
      } else if (mimeType === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        if (file.size > 580000) {
          throw new Error('El PDF supera 580 KB. Probá subirlo como foto de buena calidad.');
        }
        dataUrl = await readFileAsDataUrl(file);
        if (dataUrl.length > FIELD_LIMITS.docFileData) {
          throw new Error('El archivo supera el tamaño máximo permitido.');
        }
      } else {
        throw new Error('Subí una imagen (JPG/PNG) o un archivo PDF.');
      }

      setDocs((prev) => [
        ...prev,
        {
          title: DOC_TYPE_LABELS[docType],
          docType,
          mimeType: mimeType.startsWith('image/') ? 'image/jpeg' : 'application/pdf',
          fileName: file.name,
          fileSize: byteSize,
          fileData: dataUrl,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo adjuntar el archivo.');
    }
  };

  const updateContact = (index: number, patch: Partial<EmergencyContact>) => {
    setContacts((prev) =>
      prev.map((c, idx) => {
        if (patch.isPrimary) {
          return { ...c, isPrimary: idx === index, ...(idx === index ? patch : {}) };
        }
        return idx === index ? { ...c, ...patch } : c;
      })
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite) return;
    setError(null);

    const isUpdate = invite.mode === 'update';
    if (!isUpdate && (!lastName.trim() || !firstName.trim())) {
      setError('Completá nombre y apellido de la jugadora o jugador.');
      return;
    }

    setSubmitting(true);
    try {
      await submitFamilyIntake({
        invite,
        submittedByLabel: submittedByLabel.trim() || contacts[0]?.name?.trim() || 'Familia / Tutor',
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        birthDate: birthDate || undefined,
        dniNumber: dniNumber.trim(),
        jerseyNumber: jerseyNumber.trim(),
        heightCm: parseOptionalMetric(heightRaw),
        weightKg: parseOptionalMetric(weightRaw),
        wingspanCm: parseOptionalMetric(wingspanRaw),
        avatarData,
        bloodType,
        specialDiet: specialDiet.trim(),
        allergies: allergies.trim(),
        previousInjuries: previousInjuries.trim(),
        medications: medications.trim(),
        chronicConditions: chronicConditions.trim(),
        emergencyProtocol: emergencyProtocol.trim(),
        allowedMedications: allowedMedications.trim(),
        healthInsurance: healthInsurance.trim(),
        preferredHospital: preferredHospital.trim(),
        pediatricianInfo: pediatricianInfo.trim(),
        medicalClearanceExpiry: medicalClearanceExpiry || undefined,
        emergencyContacts: contacts,
        notes: notes.trim(),
        documents: docs,
      });
      setDone(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo enviar el formulario. Revisá tu conexión.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls =
    'w-full min-h-[46px] rounded-xl border border-[#223554] bg-[#070D18] px-3.5 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none';
  const areaCls =
    'w-full min-h-[76px] rounded-xl border border-[#223554] bg-[#070D18] px-3.5 py-2.5 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none resize-y';
  const labelCls = 'block text-xs font-medium text-[#B6C8DF] mb-1.5';

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#070D18] text-[#F1F6FC] flex flex-col items-center justify-center gap-3 p-6">
        <Loader2 className="w-7 h-7 animate-spin text-[#7DD3FC]" />
        <p className="text-sm text-[#8BA3C4]">Verificando enlace del club…</p>
      </div>
    );
  }

  if (loadError || !invite) {
    return (
      <div className="min-h-dvh bg-[#070D18] text-[#F1F6FC] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-[#223554] bg-[#0D1628] p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="font-display text-xl font-semibold">Enlace no disponible</h1>
          <p className="text-sm text-[#9FB4D0] leading-relaxed">{loadError}</p>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="min-h-dvh bg-[#070D18] text-[#F1F6FC] flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-emerald-500/30 bg-[#0D1628] p-7 text-center space-y-4">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-emerald-300">
            <CheckCircle2 className="w-8 h-8" />
          </div>
          <h1 className="font-display text-2xl font-semibold">¡Datos enviados!</h1>
          <p className="text-sm text-[#9FB4D0] leading-relaxed">
            Gracias por completar la ficha para <strong className="text-[#F1F6FC]">{invite.clubName}</strong> ({invite.categoryName}). Los entrenadores revisarán y aprobarán la información para dejarla lista en el plantel.
          </p>
          <p className="text-xs text-[#6D84A5]">
            Ya podés cerrar esta ventana.
          </p>
        </div>
      </div>
    );
  }

  const isUpdate = invite.mode === 'update';

  return (
    <div className="min-h-dvh bg-[#070D18] text-[#F1F6FC]">
      <header className="border-b border-[#17253D] bg-[#0B1322] px-4 py-4">
        <div className="mx-auto flex max-w-2xl items-center gap-3">
          <div className="h-10 w-10 rounded-xl overflow-hidden border border-[#2A4268] bg-[#070D18] shrink-0">
            <img src={APP_ICON_ASSET} alt="Safe Team" className="h-full w-full object-cover" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-base font-bold text-[#F1F6FC] truncate">
              {invite.clubName}
            </div>
            <div className="text-xs text-[#8BA3C4] truncate">
              {isUpdate ? 'Actualización anual' : 'Carga de ficha médica'} · {invite.categoryName}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-6 pb-16">
        <div className="mb-6">
          <h1 className="font-display text-2xl font-semibold text-[#F1F6FC]">
            {isUpdate
              ? `Actualizar ficha${invite.targetPlayerLabel ? ` de ${invite.targetPlayerLabel}` : ''}`
              : `Ficha médica — ${invite.categoryName}`}
          </h1>
          <p className="mt-1.5 text-sm text-[#9FB4D0] leading-relaxed">
            {isUpdate
              ? 'Completá únicamente los datos que cambiaron o vencieron (nuevo apto físico, obra social, teléfonos, alergias o medidas). Los datos que dejes vacíos se conservan tal como estaban.'
              : 'Completá los datos médicos y de contacto para que el cuerpo técnico pueda actuar rápidamente durante viajes y partidos. Tu información solo la ven los entrenadores habilitados del club.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-7">
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-3 text-xs text-rose-200"
            >
              {error}
            </div>
          )}

          {/* Personal Data */}
          <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[#93C5FD]">
              Datos personales y foto carnet
            </h2>

            <div className="flex items-center gap-4">
              <div className="h-18 w-18 rounded-2xl overflow-hidden border border-[#2A4268] bg-[#142238] flex items-center justify-center text-lg font-semibold text-[#DCEBFF] shrink-0">
                {isValidSafeDataUrl(avatarData) ? (
                  <img src={avatarData} alt="Foto" className="h-full w-full object-cover" />
                ) : (
                  getInitials(firstName || invite.targetPlayerLabel || '', lastName)
                )}
              </div>
              <label className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#2A4268] bg-[#111C30] px-4 text-xs font-medium text-[#DCEBFF] hover:bg-[#182740] cursor-pointer">
                <Camera className="w-4 h-4" />
                <span>{avatarData ? 'Cambiar foto' : 'Subir foto carnet'}</span>
                <input type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>
                  Apellido/s {!isUpdate && '*'}
                </label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required={!isUpdate}
                  maxLength={FIELD_LIMITS.lastName}
                  placeholder={isUpdate ? 'Dejar vacío si no cambió' : 'Ej. González'}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>
                  Nombre/s {!isUpdate && '*'}
                </label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  required={!isUpdate}
                  maxLength={FIELD_LIMITS.firstName}
                  placeholder={isUpdate ? 'Dejar vacío si no cambió' : 'Ej. Valentina'}
                  className={inputCls}
                />
              </div>
              <div>
                <label className={labelCls}>Fecha de nacimiento</label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className={`${inputCls} font-mono tabular-nums`}
                />
                {computedAge !== null && (
                  <p className="mt-1 text-[11px] text-[#7DD3FC] tabular-nums">
                    Edad calculada: {computedAge} años
                  </p>
                )}
              </div>
              <div>
                <label className={labelCls}>DNI / Documento</label>
                <input
                  type="text"
                  value={dniNumber}
                  onChange={(e) => setDniNumber(e.target.value)}
                  maxLength={FIELD_LIMITS.dniNumber}
                  placeholder="Ej. 52.345.678"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>Grupo sanguíneo</label>
                <select
                  value={bloodType}
                  onChange={(e) => setBloodType(e.target.value as BloodType)}
                  className={`${inputCls} font-mono`}
                >
                  {BLOOD_TYPES.map((bt) => (
                    <option key={bt} value={bt}>{bt}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls}>Quién completa este formulario</label>
                <input
                  type="text"
                  value={submittedByLabel}
                  onChange={(e) => setSubmittedByLabel(e.target.value)}
                  maxLength={100}
                  placeholder="Ej. Madre — Laura Pérez"
                  className={inputCls}
                />
              </div>
            </div>
          </section>

          {/* Optional Physical Measurements */}
          <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5 space-y-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-[#93C5FD]">
                Medidas físicas (opcionales)
              </h2>
              <p className="mt-0.5 text-xs text-[#7E96B8]">
                Si no las sabés ahora, podés dejarlas en blanco.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={labelCls}>Altura (cm)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={300}
                  step="0.5"
                  value={heightRaw}
                  onChange={(e) => setHeightRaw(e.target.value)}
                  placeholder="Ej. 162"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>Peso (kg)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={250}
                  step="0.1"
                  value={weightRaw}
                  onChange={(e) => setWeightRaw(e.target.value)}
                  placeholder="Ej. 52"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelCls}>Envergadura (cm)</label>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={320}
                  step="0.5"
                  value={wingspanRaw}
                  onChange={(e) => setWingspanRaw(e.target.value)}
                  placeholder="Ej. 166"
                  className={`${inputCls} font-mono tabular-nums`}
                />
              </div>
            </div>
          </section>

          {/* Medical Info */}
          <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[#93C5FD]">
              Datos médicos y emergencia
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelCls}>Alergias</label>
                <textarea value={allergies} onChange={(e) => setAllergies(e.target.value)} placeholder="Medicamentos, alimentos, picaduras…" className={areaCls} />
              </div>
              <div>
                <label className={labelCls}>Medicaciones que consume</label>
                <textarea value={medications} onChange={(e) => setMedications(e.target.value)} placeholder="Nombre, dosis y horario…" className={areaCls} />
              </div>
              <div>
                <label className={labelCls}>Dietas especiales</label>
                <textarea value={specialDiet} onChange={(e) => setSpecialDiet(e.target.value)} placeholder="Celíaca, vegetariana, sin lactosa…" className={areaCls} />
              </div>
              <div>
                <label className={labelCls}>Lesiones previas / cirugías</label>
                <textarea value={previousInjuries} onChange={(e) => setPreviousInjuries(e.target.value)} placeholder="Esguinces, fracturas, etc." className={areaCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Condiciones médicas (asma, diabetes, epilepsia, etc.)</label>
                <textarea value={chronicConditions} onChange={(e) => setChronicConditions(e.target.value)} className={areaCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Qué hacer ante descompensación o emergencia</label>
                <textarea value={emergencyProtocol} onChange={(e) => setEmergencyProtocol(e.target.value)} placeholder="Indicaciones si no podemos comunicarnos de inmediato…" className={areaCls} />
              </div>
              <div className="sm:col-span-2">
                <label className={labelCls}>Analgésicos / antifebriles autorizados</label>
                <input type="text" value={allowedMedications} onChange={(e) => setAllowedMedications(e.target.value)} placeholder="Ej. Paracetamol sí · Ibuprofeno NO" className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Obra social / N° afiliado</label>
                <input type="text" value={healthInsurance} onChange={(e) => setHealthInsurance(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Vencimiento apto físico</label>
                <input type="date" value={medicalClearanceExpiry} onChange={(e) => setMedicalClearanceExpiry(e.target.value)} className={`${inputCls} font-mono tabular-nums`} />
              </div>
              <div>
                <label className={labelCls}>Clínica / hospital de referencia</label>
                <input type="text" value={preferredHospital} onChange={(e) => setPreferredHospital(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className={labelCls}>Pediatra / médico de cabecera</label>
                <input type="text" value={pediatricianInfo} onChange={(e) => setPediatricianInfo(e.target.value)} className={inputCls} />
              </div>
            </div>
          </section>

          {/* Contacts */}
          <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-[#93C5FD]">
                Contactos de emergencia
              </h2>
              {contacts.length < FIELD_LIMITS.maxContacts && (
                <button
                  type="button"
                  onClick={() =>
                    setContacts((prev) => [
                      ...prev,
                      { name: '', relation: 'Padre / Tutor', phone: '', isPrimary: false },
                    ])
                  }
                  className="min-h-[38px] inline-flex items-center gap-1 rounded-xl border border-[#2A4268] bg-[#111C30] px-3 text-xs text-[#DCEBFF]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Agregar
                </button>
              )}
            </div>

            {contacts.map((c, idx) => (
              <div key={idx} className="rounded-xl border border-[#1A2A45] bg-[#091222] p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-2 text-xs text-[#B6C8DF]">
                    <input
                      type="radio"
                      name="intakePrimary"
                      checked={c.isPrimary}
                      onChange={() => updateContact(idx, { isPrimary: true })}
                      className="accent-[#7DD3FC]"
                    />
                    Principal
                  </label>
                  {contacts.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setContacts((prev) => prev.filter((_, i) => i !== idx))}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#8BA3C4] hover:text-rose-300"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input type="text" value={c.name} onChange={(e) => updateContact(idx, { name: e.target.value })} placeholder="Nombre" className={inputCls} />
                  <input type="text" value={c.relation} onChange={(e) => updateContact(idx, { relation: e.target.value })} placeholder="Parentesco" className={inputCls} />
                  <input type="tel" value={c.phone} onChange={(e) => updateContact(idx, { phone: e.target.value })} placeholder="Teléfono" className={`${inputCls} font-mono tabular-nums`} />
                </div>
              </div>
            ))}
          </section>

          {/* Documents */}
          <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-[#93C5FD]">
              Adjuntar DNI y ficha médica (opcional)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value as PlayerDocType)}
                className={inputCls}
              >
                <option value="dni_front">DNI Frente</option>
                <option value="dni_back">DNI Dorso</option>
                <option value="medical_sheet">Ficha médica / Apto</option>
                <option value="other">Otro documento</option>
              </select>
              <label className="min-h-[46px] flex items-center justify-center gap-2 rounded-xl border border-dashed border-[#34507D] bg-[#091222] px-4 text-xs font-medium text-[#DCEBFF] hover:border-[#7DD3FC] cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>Subir foto o PDF (máx. 580 KB)</span>
                <input type="file" accept="image/*,application/pdf" onChange={handleDocUpload} className="hidden" />
              </label>
            </div>

            {docs.length > 0 && (
              <ul className="space-y-2">
                {docs.map((d, i) => (
                  <li key={i} className="flex items-center gap-3 rounded-xl border border-[#1A2A45] bg-[#091222] px-3 py-2">
                    <FileText className="w-4 h-4 text-[#93C5FD] shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-[#F1F6FC] truncate">{d.title}</div>
                      <div className="text-[11px] text-[#7E96B8] truncate">{d.fileName} · {formatBytes(d.fileSize)}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDocs((prev) => prev.filter((_, idx) => idx !== i))}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center text-[#8BA3C4] hover:text-rose-300"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Notes */}
          <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5 space-y-2">
            <label className={labelCls}>Observaciones adicionales</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Cualquier aclaración importante para el cuerpo técnico…"
              className={areaCls}
            />
          </section>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[54px] flex items-center justify-center gap-2.5 rounded-2xl bg-[#DCEBFF] px-5 text-base font-semibold text-[#07111F] hover:bg-white active:scale-[0.99] transition disabled:opacity-60"
          >
            {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
            {submitting ? 'Enviando…' : 'Enviar ficha al club'}
          </button>
        </form>
      </main>
    </div>
  );
};
