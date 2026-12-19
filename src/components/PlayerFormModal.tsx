import React, { useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Loader2,
  Plus,
  ScanLine,
  Trash2,
  Wand2,
  X,
} from 'lucide-react';
import { getFriendlyFirebaseError } from '@/src/lib/firebase';
import { scanMedicalDocument, type PlayerInput } from '@/src/services/firestoreService';
import {
  BLOOD_TYPES,
  FIELD_LIMITS,
  type BloodType,
  type Category,
  type EmergencyContact,
  type MedicalAlertLevel,
  type Player,
} from '@/src/types/models';
import {
  calculateAge,
  compressImageToDataUrl,
  getInitials,
  isValidSafeDataUrl,
  parseOptionalMetric,
  readFileAsDataUrl,
  suggestAlertLevel,
} from '@/src/utils/helpers';

interface PlayerFormModalProps {
  categories: Category[];
  defaultCategoryId: string;
  editingPlayer?: Player | null;
  onClose: () => void;
  onSave: (input: PlayerInput) => Promise<void>;
}

export const PlayerFormModal: React.FC<PlayerFormModalProps> = ({
  categories,
  defaultCategoryId,
  editingPlayer,
  onClose,
  onSave,
}) => {
  const [categoryId, setCategoryId] = useState(editingPlayer?.categoryId || defaultCategoryId);
  const [firstName, setFirstName] = useState(editingPlayer?.firstName || '');
  const [lastName, setLastName] = useState(editingPlayer?.lastName || '');
  const [birthDate, setBirthDate] = useState(editingPlayer?.birthDate || '');
  const [dniNumber, setDniNumber] = useState(editingPlayer?.dniNumber || '');
  const [jerseyNumber, setJerseyNumber] = useState(editingPlayer?.jerseyNumber || '');
  const [heightCm, setHeightCm] = useState(
    editingPlayer?.heightCm && editingPlayer.heightCm > 0 ? String(editingPlayer.heightCm) : ''
  );
  const [weightKg, setWeightKg] = useState(
    editingPlayer?.weightKg && editingPlayer.weightKg > 0 ? String(editingPlayer.weightKg) : ''
  );
  const [wingspanCm, setWingspanCm] = useState(
    editingPlayer?.wingspanCm && editingPlayer.wingspanCm > 0 ? String(editingPlayer.wingspanCm) : ''
  );
  const [avatarData, setAvatarData] = useState(editingPlayer?.avatarData || '');
  const [bloodType, setBloodType] = useState<BloodType>(editingPlayer?.bloodType || 'No especificado');
  const [specialDiet, setSpecialDiet] = useState(editingPlayer?.specialDiet || '');
  const [allergies, setAllergies] = useState(editingPlayer?.allergies || '');
  const [previousInjuries, setPreviousInjuries] = useState(editingPlayer?.previousInjuries || '');
  const [medications, setMedications] = useState(editingPlayer?.medications || '');
  const [chronicConditions, setChronicConditions] = useState(editingPlayer?.chronicConditions || '');
  const [emergencyProtocol, setEmergencyProtocol] = useState(editingPlayer?.emergencyProtocol || '');
  const [allowedMedications, setAllowedMedications] = useState(editingPlayer?.allowedMedications || '');
  const [healthInsurance, setHealthInsurance] = useState(editingPlayer?.healthInsurance || '');
  const [preferredHospital, setPreferredHospital] = useState(editingPlayer?.preferredHospital || '');
  const [pediatricianInfo, setPediatricianInfo] = useState(editingPlayer?.pediatricianInfo || '');
  const [medicalClearanceExpiry, setMedicalClearanceExpiry] = useState(
    editingPlayer?.medicalClearanceExpiry || ''
  );
  const [medicalAlertLevel, setMedicalAlertLevel] = useState<MedicalAlertLevel>(
    editingPlayer?.medicalAlertLevel || 'ninguna'
  );
  const [medicalAlertSummary, setMedicalAlertSummary] = useState(
    editingPlayer?.medicalAlertSummary || ''
  );
  const [notes, setNotes] = useState(editingPlayer?.notes || '');
  const [contacts, setContacts] = useState<EmergencyContact[]>(
    editingPlayer?.emergencyContacts?.length
      ? editingPlayer.emergencyContacts
      : [{ name: '', relation: 'Madre', phone: '', isPrimary: true }]
  );

  const [scanning, setScanning] = useState(false);
  const [scanNotice, setScanNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const computedAge = calculateAge(birthDate);

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const { dataUrl } = await compressImageToDataUrl(file, 280, 0.8, FIELD_LIMITS.avatarData);
      setAvatarData(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    }
  };

  const handleScanMedicalDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError(null);
    setScanNotice(null);
    setScanning(true);
    try {
      const mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
      let dataUrl = '';
      let finalMime = mimeType;

      if (mimeType.startsWith('image/')) {
        const compressed = await compressImageToDataUrl(file, 1600, 0.82, 2_500_000);
        dataUrl = compressed.dataUrl;
        finalMime = 'image/jpeg';
      } else if (mimeType === 'application/pdf') {
        if (file.size > 4_000_000) {
          throw new Error('El PDF supera los 4 MB. Probá con un archivo más liviano o sacale una foto.');
        }
        dataUrl = await readFileAsDataUrl(file);
      } else {
        throw new Error('Formato no compatible. Subí una foto (JPG/PNG) o un PDF.');
      }

      const extracted = await scanMedicalDocument(dataUrl, finalMime);
      let appliedCount = 0;

      if (extracted.firstName?.trim()) { setFirstName(extracted.firstName.trim()); appliedCount++; }
      if (extracted.lastName?.trim()) { setLastName(extracted.lastName.trim()); appliedCount++; }
      if (extracted.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(extracted.birthDate)) {
        setBirthDate(extracted.birthDate);
        appliedCount++;
      }
      if (extracted.dniNumber?.trim()) { setDniNumber(extracted.dniNumber.trim()); appliedCount++; }
      if (extracted.bloodType && BLOOD_TYPES.includes(extracted.bloodType) && extracted.bloodType !== 'No especificado') {
        setBloodType(extracted.bloodType);
        appliedCount++;
      }
      if (extracted.heightCm && extracted.heightCm > 0) { setHeightCm(String(extracted.heightCm)); appliedCount++; }
      if (extracted.weightKg && extracted.weightKg > 0) { setWeightKg(String(extracted.weightKg)); appliedCount++; }
      if (extracted.wingspanCm && extracted.wingspanCm > 0) { setWingspanCm(String(extracted.wingspanCm)); appliedCount++; }
      if (extracted.allergies?.trim()) { setAllergies(extracted.allergies.trim()); appliedCount++; }
      if (extracted.specialDiet?.trim()) { setSpecialDiet(extracted.specialDiet.trim()); appliedCount++; }
      if (extracted.medications?.trim()) { setMedications(extracted.medications.trim()); appliedCount++; }
      if (extracted.chronicConditions?.trim()) { setChronicConditions(extracted.chronicConditions.trim()); appliedCount++; }
      if (extracted.previousInjuries?.trim()) { setPreviousInjuries(extracted.previousInjuries.trim()); appliedCount++; }
      if (extracted.allowedMedications?.trim()) { setAllowedMedications(extracted.allowedMedications.trim()); appliedCount++; }
      if (extracted.emergencyProtocol?.trim()) { setEmergencyProtocol(extracted.emergencyProtocol.trim()); appliedCount++; }
      if (extracted.healthInsurance?.trim()) { setHealthInsurance(extracted.healthInsurance.trim()); appliedCount++; }
      if (extracted.preferredHospital?.trim()) { setPreferredHospital(extracted.preferredHospital.trim()); appliedCount++; }
      if (extracted.pediatricianInfo?.trim()) { setPediatricianInfo(extracted.pediatricianInfo.trim()); appliedCount++; }
      if (extracted.medicalClearanceExpiry && /^\d{4}-\d{2}-\d{2}$/.test(extracted.medicalClearanceExpiry)) {
        setMedicalClearanceExpiry(extracted.medicalClearanceExpiry);
        appliedCount++;
      }
      if (extracted.notes?.trim()) { setNotes(extracted.notes.trim()); appliedCount++; }

      if (extracted.emergencyContacts && extracted.emergencyContacts.length > 0) {
        const valid = extracted.emergencyContacts
          .filter((c) => c.name?.trim() || c.phone?.trim())
          .slice(0, FIELD_LIMITS.maxContacts)
          .map((c, idx) => ({
            name: (c.name || '').trim(),
            relation: (c.relation || 'Familiar').trim(),
            phone: (c.phone || '').trim(),
            isPrimary: idx === 0,
          }));
        if (valid.length > 0) {
          setContacts(valid);
          appliedCount++;
        }
      }

      if (appliedCount > 0) {
        setScanNotice(
          `Completamos ${appliedCount} ${appliedCount === 1 ? 'campo' : 'campos'} desde el documento. Revisá cada dato antes de guardar la ficha.`
        );
      } else {
        setScanNotice('No pudimos leer datos claros del documento. Verificá que la foto esté nítida y bien iluminada.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo escanear el documento.');
    } finally {
      setScanning(false);
    }
  };

  const handleSuggestAlert = () => {
    const suggested = suggestAlertLevel({
      allergies,
      chronicConditions,
      medications,
      specialDiet,
      previousInjuries,
    });
    setMedicalAlertLevel(suggested);
    if (!medicalAlertSummary.trim()) {
      const parts = [
        allergies.trim() ? `Alergia: ${allergies.trim()}` : '',
        chronicConditions.trim() ? chronicConditions.trim() : '',
        medications.trim() ? `Med.: ${medications.trim()}` : '',
        specialDiet.trim() ? `Dieta: ${specialDiet.trim()}` : '',
      ].filter(Boolean);
      if (parts.length > 0) {
        setMedicalAlertSummary(parts.join(' · ').slice(0, FIELD_LIMITS.medicalAlertSummary));
      }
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

  const addContact = () => {
    if (contacts.length >= FIELD_LIMITS.maxContacts) return;
    setContacts((prev) => [
      ...prev,
      { name: '', relation: 'Padre', phone: '', isPrimary: prev.length === 0 },
    ]);
  };

  const removeContact = (index: number) => {
    setContacts((prev) => {
      const next = prev.filter((_, i) => i !== index);
      if (next.length > 0 && !next.some((c) => c.isPrimary)) {
        next[0] = { ...next[0], isPrimary: true };
      }
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lastName.trim() || !firstName.trim()) {
      setError('Completá apellido/s y nombre/s.');
      return;
    }
    if (!categoryId) {
      setError('Seleccioná una categoría.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave({
        categoryId,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        birthDate: birthDate || undefined,
        dniNumber: dniNumber.trim(),
        jerseyNumber: jerseyNumber.trim(),
        heightCm: parseOptionalMetric(heightCm),
        weightKg: parseOptionalMetric(weightKg),
        wingspanCm: parseOptionalMetric(wingspanCm),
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
        medicalAlertLevel,
        medicalAlertSummary: medicalAlertSummary.trim(),
        emergencyContacts: contacts,
        notes: notes.trim(),
        lastConfirmedYear: editingPlayer?.lastConfirmedYear,
      });
      onClose();
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full min-h-[46px] rounded-xl border border-[#223554] bg-[#070D18] px-3.5 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none';
  const areaClass =
    'w-full min-h-[76px] rounded-xl border border-[#223554] bg-[#070D18] px-3.5 py-2.5 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none resize-y';
  const labelClass = 'block text-xs font-medium text-[#B6C8DF] mb-1.5';

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:max-w-2xl h-[94dvh] sm:h-auto sm:max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[#223554] bg-[#0C1526] text-[#F1F6FC] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1A2A45] px-5 py-3.5 shrink-0">
          <h2 className="font-display text-lg font-semibold">
            {editingPlayer ? 'Editar ficha médica' : 'Añadir jugadora / jugador'}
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

        {/* Scrollable Body */}
        <form id="player-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-7">
          {error && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Smart Scan Medical Sheet / DNI */}
          <section className="rounded-2xl border border-[#243B61] bg-[#0B1426] p-4 flex flex-col sm:flex-row sm:items-center gap-3.5">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#DCEBFF]">
                <ScanLine className="w-4 h-4 text-[#7DD3FC] shrink-0" />
                <span>Autocompletar escaneando ficha médica o DNI</span>
              </div>
              <p className="mt-1 text-xs text-[#8BA3C4] leading-relaxed">
                Sacá una foto o subí el PDF para completar automáticamente los campos y ahorrar carga manual.
              </p>
            </div>
            <label
              className={`min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#355586] bg-[#14233B] px-4 text-xs font-semibold text-[#DCEBFF] hover:bg-[#1C3050] cursor-pointer transition shrink-0 whitespace-nowrap ${
                scanning ? 'opacity-70 pointer-events-none' : ''
              }`}
            >
              {scanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#7DD3FC]" />
                  <span>Leyendo…</span>
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4 text-[#7DD3FC]" />
                  <span>Escanear ficha</span>
                </>
              )}
              <input
                type="file"
                accept="image/*,application/pdf"
                disabled={scanning}
                onChange={handleScanMedicalDoc}
                className="hidden"
              />
            </label>
          </section>

          {scanNotice && (
            <div className="rounded-xl border border-sky-400/35 bg-sky-500/10 px-4 py-3 text-xs text-sky-100 leading-relaxed">
              {scanNotice}
            </div>
          )}

          {/* Photo + Identity */}
          <section className="space-y-4">
            <h3 className="font-display text-sm font-semibold text-[#93C5FD]">
              Datos personales y foto carnet
            </h3>

            <div className="flex items-center gap-4">
              <div className="relative h-20 w-20 rounded-2xl overflow-hidden border border-[#2A4268] bg-[#142238] flex items-center justify-center text-xl font-semibold text-[#DCEBFF] shrink-0">
                {isValidSafeDataUrl(avatarData) ? (
                  <img
                    src={avatarData}
                    alt="Foto carnet"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  getInitials(firstName, lastName)
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <label className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#2A4268] bg-[#111C30] px-4 text-xs font-medium text-[#DCEBFF] hover:bg-[#182740] cursor-pointer transition">
                  <Camera className="w-4 h-4" />
                  <span>{avatarData ? 'Cambiar foto' : 'Subir foto carnet'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarUpload}
                    className="hidden"
                  />
                </label>
                {avatarData && (
                  <button
                    type="button"
                    onClick={() => setAvatarData('')}
                    className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs text-[#8BA3C4] hover:text-rose-300"
                  >
                    Quitar
                  </button>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Apellido/s *</label>
                <input
                  type="text"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  placeholder="Ej. González"
                  required
                  maxLength={FIELD_LIMITS.lastName}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Nombre/s *</label>
                <input
                  type="text"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  placeholder="Ej. Valentina"
                  required
                  maxLength={FIELD_LIMITS.firstName}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Fecha de nacimiento</label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass}>Edad (automática)</label>
                <div className="min-h-[46px] flex items-center rounded-xl border border-[#1A2A45] bg-[#0A1221] px-3.5 text-sm font-mono tabular-nums text-[#DCEBFF]">
                  {computedAge !== null ? `${computedAge} años` : 'Cargá la fecha de nacimiento'}
                </div>
              </div>
              <div>
                <label className={labelClass}>DNI / Documento</label>
                <input
                  type="text"
                  value={dniNumber}
                  onChange={(e) => setDniNumber(e.target.value)}
                  placeholder="Ej. 52.345.678"
                  maxLength={FIELD_LIMITS.dniNumber}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass}>Categoría</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className={inputClass}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} · {c.gender}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>Grupo sanguíneo</label>
                <select
                  value={bloodType}
                  onChange={(e) => setBloodType(e.target.value as BloodType)}
                  className={`${inputClass} font-mono`}
                >
                  {BLOOD_TYPES.map((bt) => (
                    <option key={bt} value={bt}>
                      {bt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelClass}>N° camiseta (opcional)</label>
                <input
                  type="text"
                  value={jerseyNumber}
                  onChange={(e) => setJerseyNumber(e.target.value)}
                  placeholder="Ej. 10"
                  maxLength={FIELD_LIMITS.jerseyNumber}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
            </div>

            {/* Optional physical measurements */}
            <div className="pt-2">
              <div className="text-xs font-medium text-[#8BA3C4] mb-2.5">
                Medidas físicas (opcionales)
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className={labelClass}>Altura (cm)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max="300"
                    step="0.5"
                    value={heightCm}
                    onChange={(e) => setHeightCm(e.target.value)}
                    placeholder="Ej. 165"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Peso (kg)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max="250"
                    step="0.1"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    placeholder="Ej. 58"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div>
                  <label className={labelClass}>Envergadura (cm)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min="1"
                    max="320"
                    step="0.5"
                    value={wingspanCm}
                    onChange={(e) => setWingspanCm(e.target.value)}
                    placeholder="Ej. 168"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Medical Alert */}
          <section className="space-y-4 border-t border-[#1A2A45] pt-6">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-semibold text-[#93C5FD]">
                Sistema de alerta médica
              </h3>
              <button
                type="button"
                onClick={handleSuggestAlert}
                className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#2A4268] bg-[#111C30] px-3 text-xs font-medium text-[#93C5FD] hover:bg-[#182740]"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Sugerir según ficha
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'ninguna', label: 'Sin alerta', icon: CheckCircle2, activeCls: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200' },
                  { id: 'atencion', label: 'Atención', icon: AlertTriangle, activeCls: 'border-amber-400/50 bg-amber-500/15 text-amber-200' },
                  { id: 'critica', label: 'Crítica', icon: AlertOctagon, activeCls: 'border-rose-400/60 bg-rose-500/15 text-rose-200' },
                ] as const
              ).map(({ id, label, icon: Icon, activeCls }) => {
                const active = medicalAlertLevel === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMedicalAlertLevel(id)}
                    className={`min-h-[48px] flex items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition ${
                      active ? activeCls : 'border-[#1E3150] bg-[#070D18] text-[#8BA3C4] hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            <div>
              <label className={labelClass}>Resumen rápido de la alerta (visible al abrir la ficha)</label>
              <input
                type="text"
                value={medicalAlertSummary}
                onChange={(e) => setMedicalAlertSummary(e.target.value)}
                placeholder="Ej. Alérgica a la penicilina · Lleva inhalador de salbutamol en la mochila"
                maxLength={FIELD_LIMITS.medicalAlertSummary}
                className={inputClass}
              />
            </div>
          </section>

          {/* Clinical Data */}
          <section className="space-y-4 border-t border-[#1A2A45] pt-6">
            <h3 className="font-display text-sm font-semibold text-[#93C5FD]">
              Información médica esencial
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className={labelClass}>Alergias (medicamentos, alimentos, picaduras)</label>
                <textarea
                  value={allergies}
                  onChange={(e) => setAllergies(e.target.value)}
                  placeholder="Ej. Penicilina, frutos secos…"
                  maxLength={FIELD_LIMITS.allergies}
                  className={areaClass}
                />
              </div>
              <div>
                <label className={labelClass}>Medicaciones diagnosticadas que consume</label>
                <textarea
                  value={medications}
                  onChange={(e) => setMedications(e.target.value)}
                  placeholder="Ej. Salbutamol 2 puff ante falta de aire…"
                  maxLength={FIELD_LIMITS.medications}
                  className={areaClass}
                />
              </div>
              <div>
                <label className={labelClass}>Dietas especiales / restricciones alimentarias</label>
                <textarea
                  value={specialDiet}
                  onChange={(e) => setSpecialDiet(e.target.value)}
                  placeholder="Ej. Celíaca (sin TACC), intolerancia a la lactosa…"
                  maxLength={FIELD_LIMITS.specialDiet}
                  className={areaClass}
                />
              </div>
              <div>
                <label className={labelClass}>Lesiones previas / cirugías</label>
                <textarea
                  value={previousInjuries}
                  onChange={(e) => setPreviousInjuries(e.target.value)}
                  placeholder="Ej. Esguince tobillo derecho (2025)…"
                  maxLength={FIELD_LIMITS.previousInjuries}
                  className={areaClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Condiciones médicas / antecedentes (asma, diabetes, epilepsia, etc.)</label>
                <textarea
                  value={chronicConditions}
                  onChange={(e) => setChronicConditions(e.target.value)}
                  placeholder="Ej. Asma leve inducida por ejercicio…"
                  maxLength={FIELD_LIMITS.chronicConditions}
                  className={areaClass}
                />
              </div>
            </div>
          </section>

          {/* Travel Emergency Protocol */}
          <section className="space-y-4 border-t border-[#1A2A45] pt-6">
            <h3 className="font-display text-sm font-semibold text-[#93C5FD]">
              Protocolo para viajes y emergencias
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className={labelClass}>Qué hacer en caso de descompensación / crisis</label>
                <textarea
                  value={emergencyProtocol}
                  onChange={(e) => setEmergencyProtocol(e.target.value)}
                  placeholder="Indicaciones concretas de la familia si no atienden el teléfono…"
                  maxLength={FIELD_LIMITS.emergencyProtocol}
                  className={areaClass}
                />
              </div>
              <div className="sm:col-span-2">
                <label className={labelClass}>Analgésicos / antifebriles autorizados por la familia</label>
                <input
                  type="text"
                  value={allowedMedications}
                  onChange={(e) => setAllowedMedications(e.target.value)}
                  placeholder="Ej. Paracetamol autorizado · NO dar ibuprofeno"
                  maxLength={FIELD_LIMITS.allowedMedications}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Obra social / prepaga y N° afiliado</label>
                <input
                  type="text"
                  value={healthInsurance}
                  onChange={(e) => setHealthInsurance(e.target.value)}
                  placeholder="Ej. OSDE 210 · 6023948102"
                  maxLength={FIELD_LIMITS.healthInsurance}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Vencimiento apto físico / ficha médica</label>
                <input
                  type="date"
                  value={medicalClearanceExpiry}
                  onChange={(e) => setMedicalClearanceExpiry(e.target.value)}
                  className={`${inputClass} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label className={labelClass}>Clínica u hospital de referencia</label>
                <input
                  type="text"
                  value={preferredHospital}
                  onChange={(e) => setPreferredHospital(e.target.value)}
                  placeholder="Ej. Hospital Italiano"
                  maxLength={FIELD_LIMITS.preferredHospital}
                  className={inputClass}
                />
              </div>
              <div>
                <label className={labelClass}>Pediatra / médico de cabecera</label>
                <input
                  type="text"
                  value={pediatricianInfo}
                  onChange={(e) => setPediatricianInfo(e.target.value)}
                  placeholder="Ej. Dra. Pérez · 351-555-1234"
                  maxLength={FIELD_LIMITS.pediatricianInfo}
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          {/* Emergency Contacts */}
          <section className="space-y-4 border-t border-[#1A2A45] pt-6">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-sm font-semibold text-[#93C5FD]">
                Contactos de emergencia ({contacts.length}/{FIELD_LIMITS.maxContacts})
              </h3>
              {contacts.length < FIELD_LIMITS.maxContacts && (
                <button
                  type="button"
                  onClick={addContact}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border border-[#2A4268] bg-[#111C30] px-3 text-xs font-medium text-[#DCEBFF] hover:bg-[#182740]"
                >
                  <Plus className="w-4 h-4" />
                  Añadir contacto
                </button>
              )}
            </div>

            <div className="space-y-3">
              {contacts.map((c, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#1E3150] bg-[#091222] p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs text-[#B6C8DF] cursor-pointer">
                      <input
                        type="radio"
                        name="primaryContact"
                        checked={c.isPrimary}
                        onChange={() => updateContact(idx, { isPrimary: true })}
                        className="accent-[#7DD3FC]"
                      />
                      <span>Contacto principal</span>
                    </label>
                    {contacts.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeContact(idx)}
                        aria-label="Eliminar contacto"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-[#8BA3C4] hover:bg-rose-500/15 hover:text-rose-300"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={c.name}
                      onChange={(e) => updateContact(idx, { name: e.target.value })}
                      placeholder="Nombre completo"
                      maxLength={FIELD_LIMITS.contactName}
                      className={inputClass}
                    />
                    <input
                      type="text"
                      value={c.relation}
                      onChange={(e) => updateContact(idx, { relation: e.target.value })}
                      placeholder="Parentesco (Madre/Padre/Tutor)"
                      maxLength={FIELD_LIMITS.contactRelation}
                      className={inputClass}
                    />
                    <input
                      type="tel"
                      value={c.phone}
                      onChange={(e) => updateContact(idx, { phone: e.target.value })}
                      placeholder="Teléfono"
                      maxLength={FIELD_LIMITS.contactPhone}
                      className={`${inputClass} font-mono tabular-nums`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Extra notes */}
          <section className="space-y-3 border-t border-[#1A2A45] pt-6 pb-2">
            <h3 className="font-display text-sm font-semibold text-[#93C5FD]">
              Otras observaciones
            </h3>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Autorizaciones de viaje, notas particulares, contacto de reserva…"
              maxLength={FIELD_LIMITS.notes}
              className={areaClass}
            />
          </section>
        </form>

        {/* Footer Actions */}
        <div className="border-t border-[#1A2A45] bg-[#0A1221] px-5 py-3.5 pb-safe flex gap-3 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] rounded-xl border border-[#223554] bg-[#111C30] text-sm font-medium text-[#DCEBFF] hover:bg-[#182740]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="player-form"
            disabled={saving}
            className="flex-1 min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] text-sm font-semibold text-[#07111F] hover:bg-white disabled:opacity-60"
          >
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {editingPlayer ? 'Guardar ficha' : 'Crear ficha'}
          </button>
        </div>
      </div>
    </div>
  );
};
