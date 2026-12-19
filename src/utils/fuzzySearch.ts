import type { PlayerWithMeta, SearchMatchReason, SearchResult } from '@/src/types/models';
import { calculateAge } from '@/src/utils/helpers';

/**
 * Normalizes Spanish text removing accents, case differences, punctuation,
 * and harmonizing common phonetic equivalents so queries like "Gonzales"
 * reliably match "González", "Gimenez" matches "Jiménez", "Valeria" matches
 * "Baleria", and "0-" matches "O-".
 */
export function normalizeBasic(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s+-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeSpanishPhonetic(input: string): string {
  let s = normalizeBasic(input);
  // Normalize blood-type phrasing
  s = s
    .replace(/\b0\s*([+-])\b/g, 'o$1')
    .replace(/\b(cero|o)\s*negativo\b/g, 'o-')
    .replace(/\b(cero|o)\s*positivo\b/g, 'o+')
    .replace(/\ba\s*negativo\b/g, 'a-')
    .replace(/\ba\s*positivo\b/g, 'a+')
    .replace(/\bb\s*negativo\b/g, 'b-')
    .replace(/\bb\s*positivo\b/g, 'b+')
    .replace(/\bab\s*negativo\b/g, 'ab-')
    .replace(/\bab\s*positivo\b/g, 'ab+');

  // Remove silent H (keep CH -> ch)
  s = s.replace(/ch/g, '\u0001').replace(/h/g, '').replace(/\u0001/g, 'ch');

  // Spanish phonetic equivalences
  s = s
    .replace(/qu/g, 'k')
    .replace(/ce/g, 'se')
    .replace(/ci/g, 'si')
    .replace(/ge/g, 'je')
    .replace(/gi/g, 'ji')
    .replace(/z/g, 's')
    .replace(/c([aou])/g, 'k$1')
    .replace(/k/g, 'c')
    .replace(/v/g, 'b')
    .replace(/ll/g, 'y')
    .replace(/w/g, 'u')
    .replace(/x/g, 's')
    .replace(/ñ/g, 'n');

  // Collapse repeated letters (e.g., "ss" -> "s", "tt" -> "t")
  s = s.replace(/(.)\1+/g, '$1');

  return s.trim();
}

/** Damerau-Levenshtein distance bounded to keep search snappy on mobile. */
function levenshtein(a: string, b: string, maxDist: number): number {
  if (a === b) return 0;
  const alen = a.length;
  const blen = b.length;
  if (Math.abs(alen - blen) > maxDist) return maxDist + 1;

  const prev = new Array<number>(blen + 1);
  const curr = new Array<number>(blen + 1);
  for (let j = 0; j <= blen; j++) prev[j] = j;

  for (let i = 1; i <= alen; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    for (let j = 1; j <= blen; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
      if (curr[j] < rowMin) rowMin = curr[j];
    }
    if (rowMin > maxDist) return maxDist + 1;
    for (let j = 0; j <= blen; j++) prev[j] = curr[j];
  }
  return prev[blen];
}

function maxAllowedDistance(tokenLen: number): number {
  if (tokenLen <= 2) return 0;
  if (tokenLen <= 4) return 1;
  if (tokenLen <= 7) return 2;
  return 2;
}

interface SearchableField {
  label: string;
  value: string;
  weight: number;
}

function scoreTokenAgainstField(
  qBasic: string,
  qPhonetic: string,
  fieldBasic: string,
  fieldPhonetic: string,
  weight: number
): number {
  if (!fieldBasic) return 0;

  // Exact substring (accent/case insensitive)
  if (fieldBasic === qBasic) return weight * 1.4;
  if (fieldBasic.includes(qBasic)) return weight * 1.15;

  // Exact phonetic match (handles "Gonzales" <-> "González", "Gimenez" <-> "Jiménez")
  if (qPhonetic.length >= 2 && fieldPhonetic.includes(qPhonetic)) {
    return weight * 1.05;
  }

  // Fuzzy match per word in field
  const allowed = maxAllowedDistance(qPhonetic.length);
  if (allowed === 0) return 0;

  const words = fieldPhonetic.split(/\s+/);
  let best = 0;
  for (const w of words) {
    if (!w) continue;
    // Also check prefix similarity (handles typing mid-word like "gonza")
    if (qPhonetic.length >= 3 && w.startsWith(qPhonetic)) {
      best = Math.max(best, weight * 0.95);
      continue;
    }
    const dist = levenshtein(qPhonetic, w, allowed);
    if (dist <= allowed) {
      const ratio = 1 - dist / Math.max(qPhonetic.length, w.length, 1);
      best = Math.max(best, weight * (0.55 + ratio * 0.35));
    }
  }
  return best;
}

function buildSearchableFields(item: PlayerWithMeta): SearchableField[] {
  const { player, clubName, categoryName } = item;
  const age = calculateAge(player.birthDate);
  const fullName = `${player.firstName} ${player.lastName}`.trim();
  const reverseName = `${player.lastName} ${player.firstName}`.trim();
  const contactsStr = player.emergencyContacts
    .map((c) => `${c.name} ${c.relation} ${c.phone}`)
    .join(' · ');

  const fields: SearchableField[] = [
    { label: 'Nombre y apellido', value: fullName, weight: 100 },
    { label: 'Apellido', value: reverseName, weight: 95 },
    { label: 'DNI', value: player.dniNumber || '', weight: 90 },
    { label: 'Grupo sanguíneo', value: player.bloodType !== 'No especificado' ? player.bloodType : '', weight: 88 },
    { label: 'Alergias', value: player.allergies || '', weight: 85 },
    { label: 'Medicaciones', value: player.medications || '', weight: 85 },
    { label: 'Dietas especiales', value: player.specialDiet || '', weight: 82 },
    { label: 'Condiciones médicas', value: player.chronicConditions || '', weight: 82 },
    { label: 'Protocolo de emergencia', value: player.emergencyProtocol || '', weight: 78 },
    { label: 'Lesiones previas', value: player.previousInjuries || '', weight: 76 },
    { label: 'Medicación autorizada', value: player.allowedMedications || '', weight: 74 },
    { label: 'Alerta médica', value: player.medicalAlertSummary || '', weight: 80 },
    { label: 'Obra social', value: player.healthInsurance || '', weight: 70 },
    { label: 'Hospital de referencia', value: player.preferredHospital || '', weight: 65 },
    { label: 'Pediatra', value: player.pediatricianInfo || '', weight: 65 },
    { label: 'Contactos', value: contactsStr, weight: 72 },
    { label: 'Edad', value: age !== null ? `${age} años` : '', weight: 60 },
    { label: 'Fecha de nacimiento', value: player.birthDate || '', weight: 55 },
    { label: 'Camiseta', value: player.jerseyNumber ? `#${player.jerseyNumber} ${player.jerseyNumber}` : '', weight: 58 },
    { label: 'Altura', value: player.heightCm ? `${player.heightCm} cm` : '', weight: 50 },
    { label: 'Peso', value: player.weightKg ? `${player.weightKg} kg` : '', weight: 48 },
    { label: 'Envergadura', value: player.wingspanCm ? `${player.wingspanCm} cm` : '', weight: 48 },
    { label: 'Categoría', value: categoryName, weight: 52 },
    { label: 'Club', value: clubName, weight: 50 },
    { label: 'Observaciones', value: player.notes || '', weight: 48 },
  ];

  // Add semantic alert keyword matching
  if (player.medicalAlertLevel === 'critica') {
    fields.push({ label: 'Nivel de alerta', value: 'alerta critica grave urgente', weight: 75 });
  } else if (player.medicalAlertLevel === 'atencion') {
    fields.push({ label: 'Nivel de alerta', value: 'atencion cuidado seguimiento', weight: 65 });
  }

  return fields.filter((f) => f.value.trim().length > 0);
}

export function searchPlayersFuzzy(items: PlayerWithMeta[], rawQuery: string): SearchResult[] {
  const cleanQuery = normalizeBasic(rawQuery);
  if (!cleanQuery) return [];

  // Split query into tokens (preserve blood types like "o-" as a single token)
  const rawTokens = cleanQuery.split(/\s+/).filter(Boolean);
  const queryPhoneticFull = normalizeSpanishPhonetic(rawQuery);
  const tokens = rawTokens.map((t) => ({
    basic: t,
    phonetic: normalizeSpanishPhonetic(t),
  }));

  const results: SearchResult[] = [];

  for (const item of items) {
    const fields = buildSearchableFields(item);
    let totalScore = 0;
    let matchedTokenCount = 0;
    const matchedReasonsMap = new Map<string, SearchMatchReason>();

    // First check full phrase phonetic match (e.g. "o negativo", "sin tacc")
    for (const field of fields) {
      const fBasic = normalizeBasic(field.value);
      const fPhonetic = normalizeSpanishPhonetic(field.value);
      if (queryPhoneticFull.length >= 2 && fPhonetic.includes(queryPhoneticFull)) {
        totalScore += field.weight * 0.8;
        if (!matchedReasonsMap.has(field.label)) {
          matchedReasonsMap.set(field.label, {
            field: field.label,
            snippet: truncateSnippet(field.value),
          });
        }
      }
      // Avoid unused var warning by checking exact full phrase
      if (fBasic.includes(cleanQuery)) {
        totalScore += field.weight * 0.6;
      }
    }

    // Score each token independently (ALL tokens must match at least one field)
    for (const tok of tokens) {
      let bestForToken = 0;
      let bestField: SearchableField | null = null;

      for (const field of fields) {
        const fBasic = normalizeBasic(field.value);
        const fPhonetic = normalizeSpanishPhonetic(field.value);
        const sc = scoreTokenAgainstField(
          tok.basic,
          tok.phonetic,
          fBasic,
          fPhonetic,
          field.weight
        );
        if (sc > bestForToken) {
          bestForToken = sc;
          bestField = field;
        }
      }

      if (bestForToken > 0 && bestField) {
        matchedTokenCount++;
        totalScore += bestForToken;
        if (!matchedReasonsMap.has(bestField.label)) {
          matchedReasonsMap.set(bestField.label, {
            field: bestField.label,
            snippet: truncateSnippet(bestField.value),
          });
        }
      }
    }

    if (matchedTokenCount === tokens.length && totalScore > 0) {
      results.push({
        ...item,
        score: totalScore,
        reasons: Array.from(matchedReasonsMap.values()).slice(0, 2),
      });
    }
  }

  return results.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.player.lastName.localeCompare(b.player.lastName, 'es', { sensitivity: 'base' });
  });
}

function truncateSnippet(value: string, max = 52): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1)}…`;
}
