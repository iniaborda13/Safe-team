import type { MedicalAlertLevel, Player } from '@/src/types/models';

/** Calculates exact age automatically from YYYY-MM-DD birthDate. */
export function calculateAge(birthDate?: string): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [y, m, d] = birthDate.split('-').map(Number);
  if (!y || !m || !d) return null;
  const today = new Date();
  let age = today.getFullYear() - y;
  const monthDiff = today.getMonth() + 1 - m;
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < d)) {
    age--;
  }
  return age >= 0 && age <= 120 ? age : null;
}

export function formatDateEs(dateStr?: string): string {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return '';
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export function daysUntilBirthday(birthDate?: string): number | null {
  if (!birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [, m, d] = birthDate.split('-').map(Number);
  if (!m || !d) return null;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(now.getFullYear(), m - 1, d);
  if (next < today) next = new Date(now.getFullYear() + 1, m - 1, d);
  return Math.round((next.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export type ClearanceStatus = 'missing' | 'expired' | 'expiring' | 'valid';

export function getMedicalClearanceStatus(expiryDate?: string): {
  status: ClearanceStatus;
  daysLeft: number | null;
} {
  if (!expiryDate || !/^\d{4}-\d{2}-\d{2}$/.test(expiryDate)) {
    return { status: 'missing', daysLeft: null };
  }
  const [y, m, d] = expiryDate.split('-').map(Number);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const expiry = new Date(y, m - 1, d);
  const daysLeft = Math.round((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (daysLeft < 0) return { status: 'expired', daysLeft };
  if (daysLeft <= 30) return { status: 'expiring', daysLeft };
  return { status: 'valid', daysLeft };
}

export function getIncompleteFields(player: Player): string[] {
  const missing: string[] = [];
  if (!player.birthDate) missing.push('Fecha de nacimiento');
  if (!player.dniNumber?.trim()) missing.push('DNI');
  if (!player.bloodType || player.bloodType === 'No especificado') missing.push('Grupo sanguíneo');
  if (player.emergencyContacts.filter((c) => c.phone.trim()).length === 0) {
    missing.push('Contacto de emergencia');
  }
  if (!player.medicalClearanceExpiry) missing.push('Vencimiento de apto físico');
  return missing;
}

export function suggestAlertLevel(fields: {
  allergies?: string;
  chronicConditions?: string;
  medications?: string;
  specialDiet?: string;
  previousInjuries?: string;
}): MedicalAlertLevel {
  const highRiskKeywords = [
    'anafilax',
    'epipen',
    'adrenalina',
    'epilep',
    'convuls',
    'insulina',
    'diabet',
    'asma',
    'salbutamol',
    'inhalador',
    'cardio',
    'corazon',
    'corazón',
    'arritmia',
    'penicilina',
    'mani',
    'maní',
    'celiac',
    'celíac',
    'abeja',
    'avisp',
    'alergia grave',
    'severa',
  ];
  const combined = `${fields.allergies || ''} ${fields.chronicConditions || ''} ${fields.medications || ''} ${fields.specialDiet || ''}`.toLowerCase();
  if (highRiskKeywords.some((kw) => combined.includes(kw))) {
    return 'critica';
  }
  if (
    fields.allergies?.trim() ||
    fields.chronicConditions?.trim() ||
    fields.medications?.trim() ||
    fields.specialDiet?.trim() ||
    fields.previousInjuries?.trim()
  ) {
    return 'atencion';
  }
  return 'ninguna';
}

export function generateClubCode(clubName: string): string {
  const cleaned = clubName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 5);
  const prefix = cleaned.length >= 3 ? cleaned : 'CLUB';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  for (let i = 0; i < 4; i++) {
    suffix += chars[bytes[i] % chars.length];
  }
  return `${prefix}-${suffix}`;
}

export function getInitials(firstName: string, lastName?: string): string {
  const a = (firstName || '').trim().charAt(0).toUpperCase();
  const b = (lastName || '').trim().charAt(0).toUpperCase();
  return `${a}${b}` || '?';
}

export function sanitizePhoneHref(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, '')}`;
}

export function sanitizeWhatsAppHref(phone: string, playerName: string): string {
  const digits = phone.replace(/\D/g, '');
  const msg = encodeURIComponent(
    `Hola, te contacto del cuerpo técnico respecto a ${playerName}.`
  );
  return `https://wa.me/${digits}?text=${msg}`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Compresses an uploaded image file client-side via canvas to JPEG data URL
 * so thumbnails and scanned documents stay crisp and safely within Firestore limits.
 */
export async function compressImageToDataUrl(
  file: File,
  maxDimension: number,
  quality: number,
  maxChars: number
): Promise<{ dataUrl: string; byteSize: number }> {
  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      el.src = imageUrl;
    });

    let { width, height } = img;
    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Error al procesar la imagen.');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    let currentQuality = quality;
    let dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
    while (dataUrl.length > maxChars && currentQuality > 0.3) {
      currentQuality -= 0.1;
      dataUrl = canvas.toDataURL('image/jpeg', currentQuality);
    }

    // If still too large, downscale dimensions
    if (dataUrl.length > maxChars) {
      const scale = Math.sqrt(maxChars / dataUrl.length) * 0.9;
      const small = document.createElement('canvas');
      small.width = Math.max(1, Math.round(canvas.width * scale));
      small.height = Math.max(1, Math.round(canvas.height * scale));
      const sCtx = small.getContext('2d');
      if (sCtx) {
        sCtx.fillStyle = '#FFFFFF';
        sCtx.fillRect(0, 0, small.width, small.height);
        sCtx.drawImage(canvas, 0, 0, small.width, small.height);
        dataUrl = small.toDataURL('image/jpeg', 0.65);
      }
    }

    if (dataUrl.length > maxChars) {
      throw new Error('La imagen sigue siendo demasiado pesada. Probá con otra más liviana.');
    }

    const estimatedBytes = Math.round(((dataUrl.length - 23) * 3) / 4);
    return { dataUrl, byteSize: Math.max(1, estimatedBytes) };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer el archivo seleccionado.'));
    reader.readAsDataURL(file);
  });
}

export function generateDocId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function sortPlayersAlphabetically(
  players: Player[],
  sortBy: 'lastName' | 'firstName' = 'lastName'
): Player[] {
  return [...players].sort((a, b) => {
    const firstKey =
      sortBy === 'lastName'
        ? a.lastName.localeCompare(b.lastName, 'es', { sensitivity: 'base' })
        : a.firstName.localeCompare(b.firstName, 'es', { sensitivity: 'base' });
    if (firstKey !== 0) return firstKey;
    return sortBy === 'lastName'
      ? a.firstName.localeCompare(b.firstName, 'es', { sensitivity: 'base' })
      : a.lastName.localeCompare(b.lastName, 'es', { sensitivity: 'base' });
  });
}

export function isValidSafeDataUrl(url?: string): boolean {
  if (!url) return false;
  return (
    url.startsWith('data:image/') ||
    url.startsWith('data:application/pdf') ||
    url.startsWith('/src/assets/') ||
    url.startsWith('https://')
  );
}

export function generateInviteToken(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function buildInviteUrl(token: string): string {
  const base = typeof window !== 'undefined' ? window.location.origin : '';
  return `${base}/?carga=${encodeURIComponent(token)}`;
}

export const MONTHS_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

export function getMonthNameEs(month?: number): string {
  if (!month || month < 1 || month > 12) return 'Marzo';
  return MONTHS_ES[month - 1];
}

export function formatReminderDateEs(month?: number, day?: number): string {
  const safeDay = day && day >= 1 && day <= 31 ? day : 1;
  return `${safeDay} de ${getMonthNameEs(month).toLowerCase()} cada año`;
}

export function getCategoryReminderStatus(category: {
  reminderEnabled?: boolean;
  reminderMonth?: number;
  reminderDay?: number;
}): { active: boolean; isDue: boolean; daysUntil: number | null; currentSeasonYear: number } {
  const now = new Date();
  const currentYear = now.getFullYear();
  if (!category.reminderEnabled) {
    return { active: false, isDue: false, daysUntil: null, currentSeasonYear: currentYear };
  }
  const month = category.reminderMonth && category.reminderMonth >= 1 && category.reminderMonth <= 12 ? category.reminderMonth : 3;
  const day = category.reminderDay && category.reminderDay >= 1 && category.reminderDay <= 31 ? category.reminderDay : 1;
  const today = new Date(currentYear, now.getMonth(), now.getDate());
  const thisYearDate = new Date(currentYear, month - 1, day);
  const diffDays = Math.round((thisYearDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  // Consider "due" if the annual date already arrived this year (or within next 7 days)
  if (diffDays <= 7) {
    return { active: true, isDue: true, daysUntil: diffDays, currentSeasonYear: currentYear };
  }
  return { active: true, isDue: false, daysUntil: diffDays, currentSeasonYear: currentYear };
}

export function buildReminderMessage(params: {
  template?: string;
  clubName: string;
  categoryName: string;
  playerName: string;
  tutorName?: string;
  link: string;
}): string {
  const base =
    params.template?.trim() ||
    'Hola {tutor}, ¡arranca la temporada de {categoria} en {club}! Te pedimos actualizar la ficha médica y el apto físico de {jugadora} ingresando acá: {link}';
  return base
    .replace(/\{tutor\}/gi, params.tutorName?.trim() || 'familia')
    .replace(/\{categoria\}/gi, params.categoryName)
    .replace(/\{club\}/gi, params.clubName)
    .replace(/\{jugadora\}/gi, params.playerName)
    .replace(/\{jugador\}/gi, params.playerName)
    .replace(/\{link\}/gi, params.link);
}

export function sanitizeWhatsAppCustomHref(phone: string, message: string): string {
  const digits = phone.replace(/\D/g, '');
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function parseOptionalMetric(raw: string): number | undefined {
  const normalized = raw.replace(',', '.').trim();
  if (!normalized) return undefined;
  const num = Number(normalized);
  if (!Number.isFinite(num) || num <= 0) return undefined;
  return Math.round(num * 10) / 10;
}

