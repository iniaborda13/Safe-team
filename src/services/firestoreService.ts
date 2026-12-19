import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '@/src/lib/firebase';
import {
  FIELD_LIMITS,
  type AuthProviderKind,
  type BloodType,
  type Category,
  type CategoryGender,
  type Club,
  type ClubMember,
  type EmergencyContact,
  type InviteLink,
  type InviteMode,
  type LogoPreset,
  type PendingSubmission,
  type Player,
  type PlayerDocType,
  type PlayerDocument,
  type SubmissionDocument,
  type UserClubMembership,
  type UserProfile,
} from '@/src/types/models';
import {
  generateClubCode,
  generateDocId,
  generateInviteToken,
  suggestAlertLevel,
} from '@/src/utils/helpers';

function clamp(str: string | undefined, maxLen: number): string {
  return (str || '').trim().slice(0, maxLen);
}

function clampNum(val: number | undefined, minVal: number, maxVal: number): number | undefined {
  if (val === undefined || val === null || !Number.isFinite(val) || val <= 0) return undefined;
  return Math.min(maxVal, Math.max(minVal, Math.round(val * 10) / 10));
}

function sanitizeContacts(contacts: EmergencyContact[]): EmergencyContact[] {
  return contacts
    .filter((c) => c.name.trim() || c.phone.trim())
    .slice(0, FIELD_LIMITS.maxContacts)
    .map((c, idx) => ({
      name: clamp(c.name, FIELD_LIMITS.contactName) || 'Contacto',
      relation: clamp(c.relation, FIELD_LIMITS.contactRelation) || 'Familiar',
      phone: clamp(c.phone, FIELD_LIMITS.contactPhone),
      isPrimary: idx === 0 ? true : Boolean(c.isPrimary),
    }));
}

export async function ensureUserProfile(params: {
  uid: string;
  displayName: string;
  email?: string;
  phone?: string;
  username?: string;
  authProvider: AuthProviderKind;
  photoUrl?: string;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  const userRef = doc(db, 'users', params.uid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid: params.uid,
        displayName: clamp(params.displayName, 100) || 'Entrenador/a',
        authProvider: params.authProvider,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (params.email) payload.email = clamp(params.email, 160);
      if (params.phone) payload.phone = clamp(params.phone, 40);
      if (params.username) payload.username = clamp(params.username, 50);
      if (params.photoUrl) payload.photoUrl = clamp(params.photoUrl, 500);
      await setDoc(userRef, payload);
      return {
        uid: params.uid,
        displayName: payload.displayName as string,
        email: payload.email as string | undefined,
        phone: payload.phone as string | undefined,
        username: payload.username as string | undefined,
        authProvider: params.authProvider,
        photoUrl: payload.photoUrl as string | undefined,
      };
    }
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserDisplayName(uid: string, displayName: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: clamp(displayName, 100) || 'Entrenador/a',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadUserClubs(uid: string): Promise<{
  memberships: UserClubMembership[];
  clubs: Club[];
}> {
  const membershipPath = `users/${uid}/clubMemberships`;
  try {
    const q = query(collection(db, membershipPath), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    const memberships = snap.docs.map((d) => d.data() as UserClubMembership);

    const clubResults = await Promise.all(
      memberships.map(async (m) => {
        try {
          const cSnap = await getDoc(doc(db, 'clubs', m.clubId));
          if (!cSnap.exists()) return null;
          return { id: cSnap.id, ...(cSnap.data() as Omit<Club, 'id'>) };
        } catch {
          return null;
        }
      })
    );

    const clubs = clubResults
      .filter((c): c is Club => c !== null)
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));

    return { memberships, clubs };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, membershipPath);
  }
}

export async function createClub(input: {
  name: string;
  city?: string;
  logoPreset: LogoPreset;
  logoData?: string;
  customCode?: string;
  ownerDisplayName: string;
}): Promise<Club> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Necesitás iniciar sesión.');

  const cleanName = clamp(input.name, FIELD_LIMITS.clubName);
  if (!cleanName) throw new Error('Ingresá un nombre para el club o equipo.');

  const clubId = generateDocId();
  const rawCode = input.customCode
    ? input.customCode.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '')
    : generateClubCode(cleanName);
  const clubCode = rawCode.length >= 4 && rawCode.length <= 24 ? rawCode : generateClubCode(cleanName);

  try {
    const existingCode = await getDoc(doc(db, 'clubCodes', clubCode));
    if (existingCode.exists()) {
      throw new Error('Ese código ya está en uso por otro club. Probá con otro o dejalo vacío para generarlo automáticamente.');
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes('ya está en uso')) throw error;
    handleFirestoreError(error, OperationType.GET, `clubCodes/${clubCode}`);
  }

  const batch = writeBatch(db);
  const clubPayload: Record<string, unknown> = {
    name: cleanName,
    clubCode,
    logoPreset: input.logoPreset,
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.city?.trim()) clubPayload.city = clamp(input.city, FIELD_LIMITS.city);
  if (input.logoPreset === 'custom' && input.logoData) {
    clubPayload.logoData = input.logoData.slice(0, FIELD_LIMITS.logoData);
  }

  batch.set(doc(db, 'clubs', clubId), clubPayload);
  batch.set(doc(db, 'clubCodes', clubCode), {
    code: clubCode,
    clubId,
    clubName: cleanName,
    ownerId: uid,
    createdAt: serverTimestamp(),
  });
  batch.set(doc(db, 'clubs', clubId, 'members', uid), {
    userId: uid,
    clubId,
    displayName: clamp(input.ownerDisplayName, 100) || 'Entrenador/a',
    role: 'owner',
    joinCode: clubCode,
    joinedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', uid, 'clubMemberships', clubId), {
    userId: uid,
    clubId,
    clubName: cleanName,
    role: 'owner',
    logoPreset: input.logoPreset,
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    return {
      id: clubId,
      name: cleanName,
      clubCode,
      city: clubPayload.city as string | undefined,
      logoPreset: input.logoPreset,
      logoData: clubPayload.logoData as string | undefined,
      ownerId: uid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `clubs/${clubId}`);
  }
}

export async function updateClub(
  clubId: string,
  input: {
    name: string;
    city?: string;
    logoPreset: LogoPreset;
    logoData?: string;
  }
): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Necesitás iniciar sesión.');
  const cleanName = clamp(input.name, FIELD_LIMITS.clubName);
  if (!cleanName) throw new Error('Ingresá un nombre válido.');

  const batch = writeBatch(db);
  batch.update(doc(db, 'clubs', clubId), {
    name: cleanName,
    city: clamp(input.city, FIELD_LIMITS.city),
    logoPreset: input.logoPreset,
    logoData:
      input.logoPreset === 'custom' && input.logoData
        ? input.logoData.slice(0, FIELD_LIMITS.logoData)
        : '',
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'users', uid, 'clubMemberships', clubId), {
    clubName: cleanName,
    logoPreset: input.logoPreset,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `clubs/${clubId}`);
  }
}

export async function joinClubByCode(rawCode: string, displayName: string): Promise<Club> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Necesitás iniciar sesión.');

  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9-]{4,24}$/.test(code)) {
    throw new Error('Ingresá un código válido (solo letras, números y guiones, mínimo 4 caracteres).');
  }

  let codeData: { code: string; clubId: string; clubName: string };
  try {
    const snap = await getDoc(doc(db, 'clubCodes', code));
    if (!snap.exists()) {
      throw new Error('No encontramos ningún club con ese código. Revisalo e intentá de nuevo.');
    }
    codeData = snap.data() as { code: string; clubId: string; clubName: string };
  } catch (error) {
    if (error instanceof Error && error.message.includes('No encontramos')) throw error;
    handleFirestoreError(error, OperationType.GET, `clubCodes/${code}`);
  }

  try {
    const memSnap = await getDoc(doc(db, 'clubs', codeData.clubId, 'members', uid));
    if (memSnap.exists()) {
      const cSnap = await getDoc(doc(db, 'clubs', codeData.clubId));
      if (cSnap.exists()) {
        return { id: cSnap.id, ...(cSnap.data() as Omit<Club, 'id'>) };
      }
    }
  } catch {
    // Proceed
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'clubs', codeData.clubId, 'members', uid), {
    userId: uid,
    clubId: codeData.clubId,
    displayName: clamp(displayName, 100) || 'Entrenador/a',
    role: 'coach',
    joinCode: code,
    joinedAt: serverTimestamp(),
  });
  batch.set(doc(db, 'users', uid, 'clubMemberships', codeData.clubId), {
    userId: uid,
    clubId: codeData.clubId,
    clubName: clamp(codeData.clubName, 100),
    role: 'coach',
    logoPreset: 'crest-blue',
    joinedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    const clubSnap = await getDoc(doc(db, 'clubs', codeData.clubId));
    if (!clubSnap.exists()) throw new Error('El club ya no está disponible.');
    const club = { id: clubSnap.id, ...(clubSnap.data() as Omit<Club, 'id'>) };
    await updateDoc(doc(db, 'users', uid, 'clubMemberships', codeData.clubId), {
      clubName: club.name,
      logoPreset: club.logoPreset,
    });
    return club;
  } catch (error) {
    if (error instanceof Error && error.message.includes('no está disponible')) throw error;
    handleFirestoreError(error, OperationType.WRITE, `clubs/${codeData.clubId}/members/${uid}`);
  }
}

export async function leaveClub(clubId: string): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Necesitás iniciar sesión.');
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'members', uid));
    await deleteDoc(doc(db, 'users', uid, 'clubMemberships', clubId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clubs/${clubId}/members/${uid}`);
  }
}

export async function removeClubMember(clubId: string, memberUserId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'members', memberUserId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `clubs/${clubId}/members/${memberUserId}`);
  }
}

export async function listClubMembers(clubId: string): Promise<ClubMember[]> {
  const path = `clubs/${clubId}/members`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs
      .map((d) => d.data() as ClubMember)
      .sort((a, b) =>
        a.role === 'owner' ? -1 : b.role === 'owner' ? 1 : a.displayName.localeCompare(b.displayName, 'es')
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function loadClubData(clubId: string): Promise<{
  categories: Category[];
  players: Player[];
  pendingCount: number;
}> {
  const catPath = `clubs/${clubId}/categories`;
  const playerPath = `clubs/${clubId}/players`;
  const subPath = `clubs/${clubId}/pendingSubmissions`;
  try {
    const [catSnap, playerSnap, pendingSnap] = await Promise.all([
      getDocs(query(collection(db, catPath), limit(100))),
      getDocs(query(collection(db, playerPath), limit(400))),
      getDocs(query(collection(db, subPath), where('status', '==', 'pending'), limit(100))),
    ]);

    const categories = catSnap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Category, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' }));

    const players = playerSnap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<Player, 'id'>),
    }));

    return { categories, players, pendingCount: pendingSnap.size };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, playerPath);
  }
}

export interface CategoryInput {
  name: string;
  gender: CategoryGender;
  ageRange?: string;
  notes?: string;
  reminderEnabled?: boolean;
  reminderMonth?: number;
  reminderDay?: number;
  reminderMessage?: string;
}

export async function createCategory(clubId: string, input: CategoryInput): Promise<Category> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Necesitás iniciar sesión.');
  const cleanName = clamp(input.name, FIELD_LIMITS.categoryName);
  if (!cleanName) throw new Error('Ingresá un nombre para la categoría.');

  const categoryId = generateDocId();
  const path = `clubs/${clubId}/categories/${categoryId}`;
  const payload: Record<string, unknown> = {
    clubId,
    name: cleanName,
    gender: input.gender,
    reminderEnabled: Boolean(input.reminderEnabled ?? true),
    reminderMonth: input.reminderMonth && input.reminderMonth >= 1 && input.reminderMonth <= 12 ? Math.round(input.reminderMonth) : 3,
    reminderDay: input.reminderDay && input.reminderDay >= 1 && input.reminderDay <= 31 ? Math.round(input.reminderDay) : 1,
    reminderMessage: clamp(input.reminderMessage, FIELD_LIMITS.reminderMessage),
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.ageRange?.trim()) payload.ageRange = clamp(input.ageRange, FIELD_LIMITS.ageRange);
  if (input.notes?.trim()) payload.notes = clamp(input.notes, FIELD_LIMITS.categoryNotes);

  try {
    await setDoc(doc(db, 'clubs', clubId, 'categories', categoryId), payload);
    return {
      id: categoryId,
      clubId,
      name: cleanName,
      gender: input.gender,
      ageRange: payload.ageRange as string | undefined,
      notes: payload.notes as string | undefined,
      reminderEnabled: payload.reminderEnabled as boolean,
      reminderMonth: payload.reminderMonth as number,
      reminderDay: payload.reminderDay as number,
      reminderMessage: payload.reminderMessage as string,
      createdBy: uid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCategory(
  clubId: string,
  categoryId: string,
  input: CategoryInput
): Promise<void> {
  const path = `clubs/${clubId}/categories/${categoryId}`;
  try {
    await updateDoc(doc(db, 'clubs', clubId, 'categories', categoryId), {
      name: clamp(input.name, FIELD_LIMITS.categoryName),
      gender: input.gender,
      ageRange: clamp(input.ageRange, FIELD_LIMITS.ageRange),
      notes: clamp(input.notes, FIELD_LIMITS.categoryNotes),
      reminderEnabled: Boolean(input.reminderEnabled),
      reminderMonth:
        input.reminderMonth && input.reminderMonth >= 1 && input.reminderMonth <= 12
          ? Math.round(input.reminderMonth)
          : 3,
      reminderDay:
        input.reminderDay && input.reminderDay >= 1 && input.reminderDay <= 31
          ? Math.round(input.reminderDay)
          : 1,
      reminderMessage: clamp(input.reminderMessage, FIELD_LIMITS.reminderMessage),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCategory(clubId: string, categoryId: string): Promise<void> {
  const path = `clubs/${clubId}/categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export type PlayerInput = Omit<Player, 'id' | 'clubId' | 'createdBy' | 'createdAt' | 'updatedAt'>;

function buildPlayerPayload(input: PlayerInput): Record<string, unknown> {
  const payload: Record<string, unknown> = {
    categoryId: input.categoryId,
    firstName: clamp(input.firstName, FIELD_LIMITS.firstName),
    lastName: clamp(input.lastName, FIELD_LIMITS.lastName),
    bloodType: input.bloodType,
    medicalAlertLevel: input.medicalAlertLevel,
    emergencyContacts: sanitizeContacts(input.emergencyContacts || []),
    birthDate: input.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(input.birthDate) ? input.birthDate : '',
    dniNumber: clamp(input.dniNumber, FIELD_LIMITS.dniNumber),
    jerseyNumber: clamp(input.jerseyNumber, FIELD_LIMITS.jerseyNumber),
    avatarData: input.avatarData ? input.avatarData.slice(0, FIELD_LIMITS.avatarData) : '',
    specialDiet: clamp(input.specialDiet, FIELD_LIMITS.specialDiet),
    allergies: clamp(input.allergies, FIELD_LIMITS.allergies),
    previousInjuries: clamp(input.previousInjuries, FIELD_LIMITS.previousInjuries),
    medications: clamp(input.medications, FIELD_LIMITS.medications),
    chronicConditions: clamp(input.chronicConditions, FIELD_LIMITS.chronicConditions),
    emergencyProtocol: clamp(input.emergencyProtocol, FIELD_LIMITS.emergencyProtocol),
    allowedMedications: clamp(input.allowedMedications, FIELD_LIMITS.allowedMedications),
    healthInsurance: clamp(input.healthInsurance, FIELD_LIMITS.healthInsurance),
    preferredHospital: clamp(input.preferredHospital, FIELD_LIMITS.preferredHospital),
    pediatricianInfo: clamp(input.pediatricianInfo, FIELD_LIMITS.pediatricianInfo),
    medicalClearanceExpiry:
      input.medicalClearanceExpiry && /^\d{4}-\d{2}-\d{2}$/.test(input.medicalClearanceExpiry)
        ? input.medicalClearanceExpiry
        : '',
    medicalAlertSummary: clamp(input.medicalAlertSummary, FIELD_LIMITS.medicalAlertSummary),
    notes: clamp(input.notes, FIELD_LIMITS.notes),
  };

  const h = clampNum(input.heightCm, 1, 300);
  const w = clampNum(input.weightKg, 1, 250);
  const ws = clampNum(input.wingspanCm, 1, 320);
  payload.heightCm = h ?? 0;
  payload.weightKg = w ?? 0;
  payload.wingspanCm = ws ?? 0;
  if (input.lastConfirmedYear && input.lastConfirmedYear >= 2020 && input.lastConfirmedYear <= 2100) {
    payload.lastConfirmedYear = Math.round(input.lastConfirmedYear);
  }
  return payload;
}

export async function createPlayer(clubId: string, input: PlayerInput): Promise<Player> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Necesitás iniciar sesión.');
  if (!input.firstName.trim() || !input.lastName.trim()) {
    throw new Error('Completá nombre y apellido.');
  }

  const playerId = generateDocId();
  const path = `clubs/${clubId}/players/${playerId}`;
  const cleanFields = buildPlayerPayload(input);
  const payload = {
    ...cleanFields,
    clubId,
    createdBy: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'clubs', clubId, 'players', playerId), payload);
    return {
      id: playerId,
      clubId,
      createdBy: uid,
      ...(cleanFields as Omit<Player, 'id' | 'clubId' | 'createdBy'>),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updatePlayer(
  clubId: string,
  playerId: string,
  input: PlayerInput
): Promise<void> {
  const path = `clubs/${clubId}/players/${playerId}`;
  const payload = {
    ...buildPlayerPayload(input),
    updatedAt: serverTimestamp(),
  };
  try {
    await updateDoc(doc(db, 'clubs', clubId, 'players', playerId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deletePlayer(clubId: string, playerId: string): Promise<void> {
  const path = `clubs/${clubId}/players/${playerId}`;
  try {
    const docsSnap = await getDocs(
      query(collection(db, 'clubs', clubId, 'players', playerId, 'documents'), limit(50))
    );
    await Promise.all(docsSnap.docs.map((d) => deleteDoc(d.ref)));
    await deleteDoc(doc(db, 'clubs', clubId, 'players', playerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listPlayerDocuments(
  clubId: string,
  playerId: string
): Promise<PlayerDocument[]> {
  const path = `clubs/${clubId}/players/${playerId}/documents`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(30)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PlayerDocument, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function uploadPlayerDocument(
  clubId: string,
  playerId: string,
  input: {
    title: string;
    docType: PlayerDocType;
    mimeType: string;
    fileName: string;
    fileSize: number;
    fileData: string;
  }
): Promise<PlayerDocument> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Necesitás iniciar sesión.');
  if (input.fileData.length > FIELD_LIMITS.docFileData) {
    throw new Error('El archivo supera el tamaño máximo permitido (aprox. 600 KB).');
  }

  const docId = generateDocId();
  const path = `clubs/${clubId}/players/${playerId}/documents/${docId}`;
  const safeSize = Math.min(Math.max(1, Math.round(input.fileSize)), 800000);
  const payload = {
    clubId,
    playerId,
    title: clamp(input.title, FIELD_LIMITS.docTitle) || 'Documento',
    docType: input.docType,
    mimeType: clamp(input.mimeType, 100) || 'application/octet-stream',
    fileName: clamp(input.fileName, FIELD_LIMITS.docFileName) || 'archivo',
    fileSize: safeSize,
    fileData: input.fileData,
    uploadedBy: uid,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'clubs', clubId, 'players', playerId, 'documents', docId), payload);
    return { id: docId, ...payload, createdAt: undefined };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePlayerDocument(
  clubId: string,
  playerId: string,
  docId: string
): Promise<void> {
  const path = `clubs/${clubId}/players/${playerId}/documents/${docId}`;
  try {
    await deleteDoc(doc(db, 'clubs', clubId, 'players', playerId, 'documents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- INVITE LINKS / QR (Option 1 & Option 4) ---

export async function createInviteLink(params: {
  clubId: string;
  clubName: string;
  categoryId: string;
  categoryName: string;
  mode: InviteMode;
  targetPlayerId?: string;
  targetPlayerLabel?: string;
  expiresAt?: string;
}): Promise<InviteLink> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Necesitás iniciar sesión.');

  const token = generateInviteToken();
  const payload: Record<string, unknown> = {
    token,
    clubId: params.clubId,
    clubName: clamp(params.clubName, 100),
    categoryId: params.categoryId,
    categoryName: clamp(params.categoryName, 80),
    mode: params.mode,
    active: true,
    createdBy: uid,
    createdAt: serverTimestamp(),
  };
  if (params.targetPlayerId) payload.targetPlayerId = clamp(params.targetPlayerId, 128);
  if (params.targetPlayerLabel) payload.targetPlayerLabel = clamp(params.targetPlayerLabel, 120);
  if (params.expiresAt && /^\d{4}-\d{2}-\d{2}$/.test(params.expiresAt)) {
    payload.expiresAt = params.expiresAt;
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'inviteLinks', token), payload);
  batch.set(doc(db, 'clubs', params.clubId, 'inviteLinks', token), payload);

  try {
    await batch.commit();
    return {
      token,
      clubId: params.clubId,
      clubName: payload.clubName as string,
      categoryId: params.categoryId,
      categoryName: payload.categoryName as string,
      mode: params.mode,
      targetPlayerId: payload.targetPlayerId as string | undefined,
      targetPlayerLabel: payload.targetPlayerLabel as string | undefined,
      active: true,
      expiresAt: payload.expiresAt as string | undefined,
      createdBy: uid,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `inviteLinks/${token}`);
  }
}

export async function listClubInviteLinks(clubId: string): Promise<InviteLink[]> {
  const path = `clubs/${clubId}/inviteLinks`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => d.data() as InviteLink);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setInviteLinkActive(
  clubId: string,
  token: string,
  active: boolean
): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'inviteLinks', token), { active });
  batch.update(doc(db, 'clubs', clubId, 'inviteLinks', token), { active });
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `inviteLinks/${token}`);
  }
}

export async function deleteInviteLink(clubId: string, token: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'inviteLinks', token));
  batch.delete(doc(db, 'clubs', clubId, 'inviteLinks', token));
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `inviteLinks/${token}`);
  }
}

export async function getPublicInviteLink(token: string): Promise<InviteLink | null> {
  if (!/^[a-zA-Z0-9_-]{16,64}$/.test(token)) return null;
  try {
    const snap = await getDoc(doc(db, 'inviteLinks', token));
    if (!snap.exists()) return null;
    return snap.data() as InviteLink;
  } catch {
    return null;
  }
}

// --- PUBLIC FAMILY SUBMISSIONS (NO AUTH REQUIRED WITH ACTIVE INVITE TOKEN) ---

export interface FamilySubmissionPayload {
  invite: InviteLink;
  submittedByLabel?: string;
  firstName: string;
  lastName: string;
  birthDate?: string;
  dniNumber?: string;
  jerseyNumber?: string;
  heightCm?: number;
  weightKg?: number;
  wingspanCm?: number;
  avatarData?: string;
  bloodType: BloodType;
  specialDiet?: string;
  allergies?: string;
  previousInjuries?: string;
  medications?: string;
  chronicConditions?: string;
  emergencyProtocol?: string;
  allowedMedications?: string;
  healthInsurance?: string;
  preferredHospital?: string;
  pediatricianInfo?: string;
  medicalClearanceExpiry?: string;
  emergencyContacts: EmergencyContact[];
  notes?: string;
  documents: Array<{
    title: string;
    docType: PlayerDocType;
    mimeType: string;
    fileName: string;
    fileSize: number;
    fileData: string;
  }>;
}

export async function submitFamilyIntake(input: FamilySubmissionPayload): Promise<string> {
  const { invite } = input;
  const submissionId = generateDocId();
  const payload: Record<string, unknown> = {
    clubId: invite.clubId,
    categoryId: invite.categoryId,
    inviteToken: invite.token,
    mode: invite.mode,
    status: 'pending',
    firstName: clamp(input.firstName, FIELD_LIMITS.firstName),
    lastName: clamp(input.lastName, FIELD_LIMITS.lastName),
    bloodType: input.bloodType,
    emergencyContacts: sanitizeContacts(input.emergencyContacts || []),
    birthDate: input.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(input.birthDate) ? input.birthDate : '',
    dniNumber: clamp(input.dniNumber, FIELD_LIMITS.dniNumber),
    jerseyNumber: clamp(input.jerseyNumber, FIELD_LIMITS.jerseyNumber),
    heightCm: clampNum(input.heightCm, 1, 300) ?? 0,
    weightKg: clampNum(input.weightKg, 1, 250) ?? 0,
    wingspanCm: clampNum(input.wingspanCm, 1, 320) ?? 0,
    avatarData: input.avatarData ? input.avatarData.slice(0, FIELD_LIMITS.avatarData) : '',
    specialDiet: clamp(input.specialDiet, FIELD_LIMITS.specialDiet),
    allergies: clamp(input.allergies, FIELD_LIMITS.allergies),
    previousInjuries: clamp(input.previousInjuries, FIELD_LIMITS.previousInjuries),
    medications: clamp(input.medications, FIELD_LIMITS.medications),
    chronicConditions: clamp(input.chronicConditions, FIELD_LIMITS.chronicConditions),
    emergencyProtocol: clamp(input.emergencyProtocol, FIELD_LIMITS.emergencyProtocol),
    allowedMedications: clamp(input.allowedMedications, FIELD_LIMITS.allowedMedications),
    healthInsurance: clamp(input.healthInsurance, FIELD_LIMITS.healthInsurance),
    preferredHospital: clamp(input.preferredHospital, FIELD_LIMITS.preferredHospital),
    pediatricianInfo: clamp(input.pediatricianInfo, FIELD_LIMITS.pediatricianInfo),
    medicalClearanceExpiry:
      input.medicalClearanceExpiry && /^\d{4}-\d{2}-\d{2}$/.test(input.medicalClearanceExpiry)
        ? input.medicalClearanceExpiry
        : '',
    notes: clamp(input.notes, FIELD_LIMITS.notes),
    submittedByLabel: clamp(input.submittedByLabel, 120),
    createdAt: serverTimestamp(),
  };
  if (invite.targetPlayerId) {
    payload.targetPlayerId = clamp(invite.targetPlayerId, 128);
  }

  try {
    await setDoc(doc(db, 'clubs', invite.clubId, 'pendingSubmissions', submissionId), payload);

    for (const d of input.documents.slice(0, 5)) {
      if (d.fileData.length > FIELD_LIMITS.docFileData) continue;
      const docId = generateDocId();
      await setDoc(
        doc(db, 'clubs', invite.clubId, 'pendingSubmissions', submissionId, 'documents', docId),
        {
          clubId: invite.clubId,
          submissionId,
          inviteToken: invite.token,
          title: clamp(d.title, FIELD_LIMITS.docTitle) || 'Documento',
          docType: d.docType,
          mimeType: clamp(d.mimeType, 100),
          fileName: clamp(d.fileName, FIELD_LIMITS.docFileName),
          fileSize: Math.min(Math.max(1, Math.round(d.fileSize)), 800000),
          fileData: d.fileData,
          createdAt: serverTimestamp(),
        }
      );
    }

    return submissionId;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `clubs/${invite.clubId}/pendingSubmissions/${submissionId}`
    );
  }
}

export async function listPendingSubmissions(clubId: string): Promise<PendingSubmission[]> {
  const path = `clubs/${clubId}/pendingSubmissions`;
  try {
    const snap = await getDocs(
      query(collection(db, path), where('status', '==', 'pending'), limit(100))
    );
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<PendingSubmission, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listSubmissionDocuments(
  clubId: string,
  submissionId: string
): Promise<SubmissionDocument[]> {
  const path = `clubs/${clubId}/pendingSubmissions/${submissionId}/documents`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(15)));
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SubmissionDocument, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function approvePendingSubmission(
  clubId: string,
  submission: PendingSubmission,
  existingPlayers: Player[]
): Promise<Player> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Necesitás iniciar sesión.');
  const currentYear = new Date().getFullYear();

  const docs = await listSubmissionDocuments(clubId, submission.id);

  let savedPlayer: Player;
  if (submission.mode === 'update' && submission.targetPlayerId) {
    const existing = existingPlayers.find((p) => p.id === submission.targetPlayerId);
    if (existing) {
      const merged: PlayerInput = {
        categoryId: existing.categoryId,
        firstName: submission.firstName?.trim() || existing.firstName,
        lastName: submission.lastName?.trim() || existing.lastName,
        birthDate: submission.birthDate || existing.birthDate,
        dniNumber: submission.dniNumber?.trim() || existing.dniNumber,
        jerseyNumber: submission.jerseyNumber?.trim() || existing.jerseyNumber,
        heightCm: submission.heightCm && submission.heightCm > 0 ? submission.heightCm : existing.heightCm,
        weightKg: submission.weightKg && submission.weightKg > 0 ? submission.weightKg : existing.weightKg,
        wingspanCm:
          submission.wingspanCm && submission.wingspanCm > 0
            ? submission.wingspanCm
            : existing.wingspanCm,
        avatarData: submission.avatarData || existing.avatarData,
        bloodType:
          submission.bloodType !== 'No especificado' ? submission.bloodType : existing.bloodType,
        specialDiet: submission.specialDiet?.trim() || existing.specialDiet,
        allergies: submission.allergies?.trim() || existing.allergies,
        previousInjuries: submission.previousInjuries?.trim() || existing.previousInjuries,
        medications: submission.medications?.trim() || existing.medications,
        chronicConditions: submission.chronicConditions?.trim() || existing.chronicConditions,
        emergencyProtocol: submission.emergencyProtocol?.trim() || existing.emergencyProtocol,
        allowedMedications: submission.allowedMedications?.trim() || existing.allowedMedications,
        healthInsurance: submission.healthInsurance?.trim() || existing.healthInsurance,
        preferredHospital: submission.preferredHospital?.trim() || existing.preferredHospital,
        pediatricianInfo: submission.pediatricianInfo?.trim() || existing.pediatricianInfo,
        medicalClearanceExpiry: submission.medicalClearanceExpiry || existing.medicalClearanceExpiry,
        emergencyContacts:
          submission.emergencyContacts?.length > 0
            ? submission.emergencyContacts
            : existing.emergencyContacts,
        notes: submission.notes?.trim() || existing.notes,
        medicalAlertLevel:
          existing.medicalAlertLevel === 'critica'
            ? 'critica'
            : suggestAlertLevel({
                allergies: submission.allergies || existing.allergies,
                chronicConditions: submission.chronicConditions || existing.chronicConditions,
                medications: submission.medications || existing.medications,
                specialDiet: submission.specialDiet || existing.specialDiet,
                previousInjuries: submission.previousInjuries || existing.previousInjuries,
              }),
        medicalAlertSummary: existing.medicalAlertSummary,
        lastConfirmedYear: currentYear,
      };
      await updatePlayer(clubId, existing.id, merged);
      savedPlayer = { ...existing, ...merged };
    } else {
      throw new Error('La jugadora original ya no existe en el plantel.');
    }
  } else {
    const suggested = suggestAlertLevel({
      allergies: submission.allergies,
      chronicConditions: submission.chronicConditions,
      medications: submission.medications,
      specialDiet: submission.specialDiet,
      previousInjuries: submission.previousInjuries,
    });
    const summaryParts = [
      submission.allergies?.trim() ? `Alergia: ${submission.allergies.trim()}` : '',
      submission.chronicConditions?.trim() ? submission.chronicConditions.trim() : '',
      submission.medications?.trim() ? `Med.: ${submission.medications.trim()}` : '',
      submission.specialDiet?.trim() ? `Dieta: ${submission.specialDiet.trim()}` : '',
    ].filter(Boolean);

    savedPlayer = await createPlayer(clubId, {
      categoryId: submission.categoryId,
      firstName: submission.firstName,
      lastName: submission.lastName,
      birthDate: submission.birthDate,
      dniNumber: submission.dniNumber,
      jerseyNumber: submission.jerseyNumber,
      heightCm: submission.heightCm,
      weightKg: submission.weightKg,
      wingspanCm: submission.wingspanCm,
      avatarData: submission.avatarData,
      bloodType: submission.bloodType,
      specialDiet: submission.specialDiet,
      allergies: submission.allergies,
      previousInjuries: submission.previousInjuries,
      medications: submission.medications,
      chronicConditions: submission.chronicConditions,
      emergencyProtocol: submission.emergencyProtocol,
      allowedMedications: submission.allowedMedications,
      healthInsurance: submission.healthInsurance,
      preferredHospital: submission.preferredHospital,
      pediatricianInfo: submission.pediatricianInfo,
      medicalClearanceExpiry: submission.medicalClearanceExpiry,
      medicalAlertLevel: suggested,
      medicalAlertSummary: summaryParts.join(' · ').slice(0, FIELD_LIMITS.medicalAlertSummary),
      emergencyContacts: submission.emergencyContacts || [],
      notes: submission.notes,
      lastConfirmedYear: currentYear,
    });
  }

  // Copy submitted documents to the player's documents subcollection
  for (const d of docs) {
    await uploadPlayerDocument(clubId, savedPlayer.id, {
      title: d.title,
      docType: d.docType,
      mimeType: d.mimeType,
      fileName: d.fileName,
      fileSize: d.fileSize,
      fileData: d.fileData,
    });
  }

  // Mark submission approved & remove pending attachments
  await updateDoc(doc(db, 'clubs', clubId, 'pendingSubmissions', submission.id), {
    status: 'approved',
    reviewedBy: uid,
    reviewedAt: serverTimestamp(),
  });
  await Promise.all(
    docs.map((d) =>
      deleteDoc(doc(db, 'clubs', clubId, 'pendingSubmissions', submission.id, 'documents', d.id))
    )
  );

  return savedPlayer;
}

export async function rejectPendingSubmission(clubId: string, submissionId: string): Promise<void> {
  const path = `clubs/${clubId}/pendingSubmissions/${submissionId}`;
  try {
    const docsSnap = await getDocs(
      query(collection(db, `${path}/documents`), limit(15))
    );
    await Promise.all(docsSnap.docs.map((d) => deleteDoc(d.ref)));
    await deleteDoc(doc(db, 'clubs', clubId, 'pendingSubmissions', submissionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- SERVER-SIDE GEMINI MEDICAL SHEET SCAN (Option 3) ---

export interface ScannedMedicalData {
  firstName?: string;
  lastName?: string;
  birthDate?: string;
  dniNumber?: string;
  bloodType?: BloodType;
  heightCm?: number;
  weightKg?: number;
  wingspanCm?: number;
  allergies?: string;
  specialDiet?: string;
  medications?: string;
  chronicConditions?: string;
  previousInjuries?: string;
  allowedMedications?: string;
  emergencyProtocol?: string;
  healthInsurance?: string;
  preferredHospital?: string;
  pediatricianInfo?: string;
  medicalClearanceExpiry?: string;
  emergencyContacts?: Array<{ name: string; relation: string; phone: string }>;
  notes?: string;
}

export async function scanMedicalDocument(
  dataUrl: string,
  mimeType: string
): Promise<ScannedMedicalData> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Necesitás iniciar sesión para escanear fichas.');
  }
  const idToken = await currentUser.getIdToken();
  const resp = await fetch('/api/scan-medical', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ dataUrl, mimeType }),
  });

  const body = (await resp.json().catch(() => ({}))) as {
    extracted?: ScannedMedicalData;
    error?: string;
  };
  if (!resp.ok || !body.extracted) {
    throw new Error(body.error || 'No se pudo procesar el documento.');
  }
  return body.extracted;
}
