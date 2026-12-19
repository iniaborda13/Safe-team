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
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';
  const raw = error instanceof Error ? error.message : String(error);
  const combined = `${code} ${raw}`;

  if (code || raw) {
    console.error('Firebase error:', code || '(sin código)', raw);
  }

  if (combined.includes('Quota exceeded')) {
    return 'Se alcanzó la cuota diaria gratuita de la base de datos. Se restablece automáticamente mañana.';
  }
  if (combined.includes('auth/unauthorized-domain')) {
    const host = typeof window !== 'undefined' ? window.location.hostname : 'este dominio';
    return `El dominio "${host}" todavía no está autorizado en Firebase para iniciar sesión con Google. Agregalo en Firebase Console → Authentication → Settings → Authorized domains (o ingresá con Email).`;
  }
  if (combined.includes('auth/popup-closed-by-user')) {
    return 'Se cerró la ventana de inicio de sesión antes de completar el acceso.';
  }
  if (combined.includes('auth/cancelled-popup-request')) {
    return 'Se canceló el intento anterior. Tocá "Continuar con Google" una sola vez.';
  }
  if (combined.includes('auth/popup-blocked')) {
    return 'El navegador bloqueó la ventana emergente. Permití ventanas emergentes o probá nuevamente.';
  }
  if (combined.includes('auth/operation-not-supported-in-this-environment')) {
    return 'Este navegador no admite ventanas emergentes de Google. Abrí la app en Chrome o Safari, o ingresá con Email.';
  }
  if (combined.includes('auth/web-storage-unsupported')) {
    return 'Tu navegador tiene bloqueadas las cookies o el almacenamiento necesarios para iniciar sesión. Habilitalos y volvé a intentar.';
  }
  if (combined.includes('auth/account-exists-with-different-credential')) {
    return 'Ya existe una cuenta con ese correo usando otro método (por ejemplo Email y contraseña).';
  }
  if (combined.includes('auth/network-request-failed')) {
    return 'Error de conexión al intentar acceder. Revisá tu señal o desactivá temporalmente VPN / bloqueadores.';
  }
  if (combined.includes('auth/internal-error')) {
    return 'Ocurrió un problema interno con el inicio de sesión de Google. Probá recargar la página o entrar con Email.';
  }
  if (combined.includes('auth/operation-not-allowed')) {
    return 'Este método de acceso todavía no está activado en la consola de Firebase. Ingresá con Google o activalo en Firebase Console → Authentication.';
  }
  if (combined.includes('auth/invalid-credential') || combined.includes('auth/wrong-password')) {
    return 'El correo/usuario o la contraseña son incorrectos.';
  }
  if (combined.includes('auth/user-not-found')) {
    return 'No encontramos una cuenta con esos datos.';
  }
  if (combined.includes('auth/email-already-in-use')) {
    return 'Ya existe una cuenta registrada con ese correo o usuario.';
  }
  if (combined.includes('auth/weak-password')) {
    return 'La contraseña debe tener al menos 6 caracteres.';
  }
  if (combined.includes('auth/invalid-email')) {
    return 'El formato del correo electrónico no es válido.';
  }
  if (combined.includes('auth/invalid-phone-number')) {
    return 'Ingresá el número con código de país (ej. +5491122334455).';
  }
  if (combined.includes('auth/too-many-requests')) {
    return 'Demasiados intentos seguidos. Esperá unos minutos antes de reintentar.';
  }
  if (combined.includes('permission-denied') || combined.includes('Missing or insufficient permissions')) {
    return 'No tenés permiso para acceder o modificar este registro. Verificá tu correo o el código del club.';
  }
  if (combined.includes('the client is offline')) {
    return 'Sin conexión con la base de datos. Revisá tu conexión a internet.';
  }
  if (code) {
    return `No se pudo completar el acceso (${code}). Intentá nuevamente o probá con Email.`;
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
