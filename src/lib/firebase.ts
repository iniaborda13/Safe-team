import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export function getFriendlyFirebaseError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('Quota exceeded')) {
    return 'Se alcanzó la cuota diaria gratuita de la base de datos. Se restablece automáticamente mañana.';
  }
  if (raw.includes('auth/popup-closed-by-user')) {
    return 'Se cerró la ventana de inicio de sesión antes de completar el acceso.';
  }
  if (raw.includes('auth/popup-blocked')) {
    return 'El navegador bloqueó la ventana emergente. Permití ventanas emergentes para continuar.';
  }
  if (raw.includes('auth/operation-not-allowed')) {
    return 'Este método de acceso todavía no está activado en la consola de Firebase. Ingresá con Google o activalo en Firebase Console → Authentication.';
  }
  if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
    return 'El correo/usuario o la contraseña son incorrectos.';
  }
  if (raw.includes('auth/user-not-found')) {
    return 'No encontramos una cuenta con esos datos.';
  }
  if (raw.includes('auth/email-already-in-use')) {
    return 'Ya existe una cuenta registrada con ese correo o usuario.';
  }
  if (raw.includes('auth/weak-password')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (raw.includes('auth/invalid-email')) {
    return 'El formato del correo electrónico no es válido.';
  }
  if (raw.includes('auth/invalid-phone-number')) {
    return 'Ingresá el número con código de país (ej. +5491122334455).';
  }
  if (raw.includes('auth/too-many-requests')) {
    return 'Demasiados intentos seguidos. Esperá unos minutos antes de reintentar.';
  }
  if (raw.includes('permission-denied') || raw.includes('Missing or insufficient permissions')) {
    return 'No tenés permiso para acceder o modificar este registro. Verificá tu correo o el código del club.';
  }
  if (raw.includes('the client is offline')) {
    return 'Sin conexión con la base de datos. Revisá tu conexión a internet.';
  }
  return 'Ocurrió un error al procesar la solicitud. Intentá nuevamente.';
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

void testConnection();
