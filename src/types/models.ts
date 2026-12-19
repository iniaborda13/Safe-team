import type { Timestamp } from 'firebase/firestore';

export type AuthProviderKind = 'google' | 'email' | 'phone' | 'username';
export type ClubRole = 'owner' | 'coach';
export type LogoPreset = 'crest-blue' | 'crest-silver' | 'custom';
export type CategoryGender = 'Femenino' | 'Masculino' | 'Mixto';
export type BloodType =
  | 'O+'
  | 'O-'
  | 'A+'
  | 'A-'
  | 'B+'
  | 'B-'
  | 'AB+'
  | 'AB-'
  | 'No especificado';
export type MedicalAlertLevel = 'ninguna' | 'atencion' | 'critica';
export type PlayerDocType = 'dni_front' | 'dni_back' | 'medical_sheet' | 'other';
export type InviteMode = 'new' | 'update';
export type SubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface EmergencyContact {
  name: string;
  relation: string;
  phone: string;
  isPrimary: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  phone?: string;
  username?: string;
  authProvider: AuthProviderKind;
  photoUrl?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserClubMembership {
  userId: string;
  clubId: string;
  clubName: string;
  role: ClubRole;
  logoPreset: LogoPreset;
  joinedAt?: Timestamp;
}

export interface Club {
  id: string;
  name: string;
  clubCode: string;
  city?: string;
  logoPreset: LogoPreset;
  logoData?: string;
  ownerId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ClubMember {
  userId: string;
  clubId: string;
  displayName: string;
  role: ClubRole;
  joinCode: string;
  joinedAt?: Timestamp;
}

export interface Category {
  id: string;
  clubId: string;
  name: string;
  gender: CategoryGender;
  ageRange?: string;
  notes?: string;
  reminderEnabled?: boolean;
  reminderMonth?: number;
  reminderDay?: number;
  reminderMessage?: string;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Player {
  id: string;
  clubId: string;
  categoryId: string;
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
  medicalAlertLevel: MedicalAlertLevel;
  medicalAlertSummary?: string;
  emergencyContacts: EmergencyContact[];
  notes?: string;
  lastConfirmedYear?: number;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PlayerDocument {
  id: string;
  clubId: string;
  playerId: string;
  title: string;
  docType: PlayerDocType;
  mimeType: string;
  fileName: string;
  fileSize: number;
  fileData: string;
  uploadedBy: string;
  createdAt?: Timestamp;
}

export interface InviteLink {
  token: string;
  clubId: string;
  clubName: string;
  categoryId: string;
  categoryName: string;
  mode: InviteMode;
  targetPlayerId?: string;
  targetPlayerLabel?: string;
  active: boolean;
  expiresAt?: string;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface PendingSubmission {
  id: string;
  clubId: string;
  categoryId: string;
  inviteToken: string;
  mode: InviteMode;
  targetPlayerId?: string;
  submittedByLabel?: string;
  status: SubmissionStatus;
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
  reviewedBy?: string;
  reviewedAt?: Timestamp;
  createdAt?: Timestamp;
}

export interface SubmissionDocument {
  id: string;
  clubId: string;
  submissionId: string;
  inviteToken: string;
  title: string;
  docType: PlayerDocType;
  mimeType: string;
  fileName: string;
  fileSize: number;
  fileData: string;
  createdAt?: Timestamp;
}

export const DEFAULT_REMINDER_MESSAGE =
  'Hola {tutor}, ¡arranca la temporada de {categoria} en {club}! Te pedimos actualizar la ficha médica y el apto físico de {jugadora} ingresando acá: {link}';

export const FIELD_LIMITS = {
  clubName: 100,
  city: 80,
  categoryName: 80,
  ageRange: 40,
  categoryNotes: 250,
  reminderMessage: 500,
  firstName: 80,
  lastName: 80,
  dniNumber: 30,
  jerseyNumber: 10,
  specialDiet: 400,
  allergies: 600,
  previousInjuries: 600,
  medications: 600,
  chronicConditions: 500,
  emergencyProtocol: 800,
  allowedMedications: 400,
  healthInsurance: 200,
  preferredHospital: 200,
  pediatricianInfo: 200,
  medicalAlertSummary: 240,
  notes: 800,
  contactName: 80,
  contactRelation: 60,
  contactPhone: 40,
  maxContacts: 6,
  avatarData: 75000,
  logoData: 75000,
  docTitle: 120,
  docFileName: 180,
  docFileSizeBytes: 750000,
  docFileData: 850000,
} as const;

export const BLOOD_TYPES: BloodType[] = [
  'O+',
  'O-',
  'A+',
  'A-',
  'B+',
  'B-',
  'AB+',
  'AB-',
  'No especificado',
];

export const CLUB_CREST_ASSETS = {
  'crest-blue': '/src/assets/images/club_crest_blue_1797627824584.jpg',
  'crest-silver': '/src/assets/images/club_crest_silver_1797627823948.jpg',
} as const;

export const APP_BACKDROP_ASSET = '/src/assets/images/auth_court_backdrop_1797627823260.jpg';
export const APP_ICON_ASSET = '/src/assets/images/app_icon_mark_1797627825937.jpg';

export type SearchMatchReason = {
  field: string;
  snippet: string;
};

export interface PlayerWithMeta {
  player: Player;
  clubName: string;
  categoryName: string;
}

export interface SearchResult extends PlayerWithMeta {
  score: number;
  reasons: SearchMatchReason[];
}
