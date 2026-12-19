import React, { useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  getRedirectResult,
  RecaptchaVerifier,
  signInWithEmailAndPassword,
  signInWithPhoneNumber,
  signInWithPopup,
  signInWithRedirect,
  updateProfile,
  sendEmailVerification,
  type ConfirmationResult,
} from 'firebase/auth';
import { AlertCircle, ArrowRight, Loader2, Mail, Phone, ShieldCheck, User } from 'lucide-react';
import { auth, getFriendlyFirebaseError, googleProvider } from '@/src/lib/firebase';
import { ensureUserProfile } from '@/src/services/firestoreService';
import { APP_BACKDROP_ASSET, APP_ICON_ASSET, type AuthProviderKind } from '@/src/types/models';

type AuthTab = 'google' | 'email' | 'username' | 'phone';

interface AuthScreenProps {
  onAuthenticated: () => void;
}

function usernameToEmail(username: string): string {
  const clean = username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
  return `${clean}@usuarios.canchamed.app`;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [tab, setTab] = useState<AuthTab>('google');
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [smsCode, setSmsCode] = useState('');
  const [confirmation, setConfirmation] = useState<ConfirmationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  useEffect(() => {
    return () => {
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let active = true;
    getRedirectResult(auth)
      .then(async (cred) => {
        if (!active || !cred?.user) return;
        try {
          await ensureUserProfile({
            uid: cred.user.uid,
            displayName: cred.user.displayName || 'Entrenador/a',
            email: cred.user.email || undefined,
            photoUrl: cred.user.photoURL || undefined,
            authProvider: 'google',
          });
        } catch {
          // App.tsx onAuthStateChanged also handles profile setup
        }
        onAuthenticated();
      })
      .catch((err) => {
        if (active) setError(getFriendlyFirebaseError(err));
      });
    return () => {
      active = false;
    };
  }, [onAuthenticated]);

  const resetMessages = () => {
    setError(null);
    setInfo(null);
  };

  const handleGoogleSignIn = async () => {
    resetMessages();
    setLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      try {
        await ensureUserProfile({
          uid: cred.user.uid,
          displayName: cred.user.displayName || 'Entrenador/a',
          email: cred.user.email || undefined,
          photoUrl: cred.user.photoURL || undefined,
          authProvider: 'google',
        });
      } catch {
        // App.tsx onAuthStateChanged retries profile initialization cleanly
      }
      onAuthenticated();
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch (redirectErr) {
          setError(getFriendlyFirebaseError(redirectErr));
        }
      } else {
        setError(getFriendlyFirebaseError(err));
      }
    } finally {
      setLoading(false);
    }
  };

  const handleEmailOrUsernameSubmit = async (
    e: React.FormEvent,
    provider: Extract<AuthProviderKind, 'email' | 'username'>
  ) => {
    e.preventDefault();
    resetMessages();

    const targetEmail =
      provider === 'username' ? usernameToEmail(username) : email.trim();

    if (provider === 'username' && username.trim().length < 3) {
      setError('El nombre de usuario debe tener al menos 3 caracteres.');
      return;
    }
    if (provider === 'email' && !targetEmail.includes('@')) {
      setError('Ingresá un correo electrónico válido.');
      return;
    }
    if (password.length < 6) {
      setError('La contraseña debe tener al menos 6 caracteres.');
      return;
    }

    setLoading(true);
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, targetEmail, password);
        const finalName =
          displayName.trim() ||
          (provider === 'username' ? username.trim() : targetEmail.split('@')[0]);
        await updateProfile(cred.user, { displayName: finalName });
        await ensureUserProfile({
          uid: cred.user.uid,
          displayName: finalName,
          email: provider === 'email' ? targetEmail : undefined,
          username: provider === 'username' ? username.trim().toLowerCase() : undefined,
          authProvider: provider,
        });
        if (provider === 'email') {
          try {
            await sendEmailVerification(cred.user);
            setInfo('Cuenta creada. Te enviamos un correo de verificación para habilitar el acceso seguro.');
          } catch {
            // non-fatal
          }
        }
      } else {
        const cred = await signInWithEmailAndPassword(auth, targetEmail, password);
        await ensureUserProfile({
          uid: cred.user.uid,
          displayName: cred.user.displayName || (provider === 'username' ? username.trim() : targetEmail.split('@')[0]),
          email: provider === 'email' ? targetEmail : undefined,
          username: provider === 'username' ? username.trim().toLowerCase() : undefined,
          authProvider: provider,
        });
      }
      onAuthenticated();
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSendPhoneCode = async (e: React.FormEvent) => {
    e.preventDefault();
    resetMessages();
    const cleaned = phone.trim().replace(/\s+/g, '');
    if (!cleaned.startsWith('+') || cleaned.length < 9) {
      setError('Incluí el código de país, por ejemplo +5491122334455.');
      return;
    }
    setLoading(true);
    try {
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, 'phone-recaptcha-container', {
          size: 'invisible',
        });
      }
      const res = await signInWithPhoneNumber(auth, cleaned, recaptchaRef.current);
      setConfirmation(res);
      setInfo('Te enviamos un SMS con el código de verificación.');
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
      if (recaptchaRef.current) {
        try {
          recaptchaRef.current.clear();
        } catch {
          // ignore
        }
        recaptchaRef.current = null;
      }
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyPhoneCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!confirmation) return;
    resetMessages();
    setLoading(true);
    try {
      const cred = await confirmation.confirm(smsCode.trim());
      await ensureUserProfile({
        uid: cred.user.uid,
        displayName: displayName.trim() || 'Entrenador/a',
        phone: cred.user.phoneNumber || phone.trim(),
        authProvider: 'phone',
      });
      onAuthenticated();
    } catch (err) {
      setError(getFriendlyFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  const tabs: { id: AuthTab; label: string; icon: React.ReactNode }[] = [
    { id: 'google', label: 'Google', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'email', label: 'Email', icon: <Mail className="w-4 h-4" /> },
    { id: 'username', label: 'Usuario', icon: <User className="w-4 h-4" /> },
    { id: 'phone', label: 'Teléfono', icon: <Phone className="w-4 h-4" /> },
  ];

  return (
    <div className="relative min-h-dvh w-full bg-[#070D18] text-[#F1F6FC] flex flex-col lg:grid lg:grid-cols-12 overflow-x-hidden">
      {/* Atmospheric Basketball Court Panel */}
      <div className="relative lg:col-span-6 xl:col-span-7 min-h-[260px] lg:min-h-dvh overflow-hidden flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <img
          src={APP_BACKDROP_ASSET}
          alt="Cancha de básquet iluminada en tonos fríos"
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#070D18]/80 via-[#070D18]/65 to-[#070D18]" />
        <div className="absolute inset-0 hidden lg:block bg-gradient-to-r from-[#070D18]/20 via-transparent to-[#070D18]" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="h-11 w-11 rounded-xl overflow-hidden border border-[#2A4268] bg-[#0B1322] shrink-0">
            <img
              src={APP_ICON_ASSET}
              alt="Safe Team"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
          <span className="font-display text-xl font-bold tracking-tight text-[#F1F6FC]">
            Safe Team
          </span>
        </div>

        <div className="relative z-10 mt-10 lg:mt-0 max-w-xl">
          <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight leading-[1.1] text-[#F1F6FC]">
            Fichas médicas listas para cada viaje y cada partido.
          </h1>
          <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#B6C8DF] max-w-md">
            Accedé al instante a alergias, medicaciones, grupo sanguíneo, DNI y contactos de emergencia de tu plantel. Todo compartido de forma segura entre los entrenadores de tu club con un código de acceso.
          </p>
        </div>

        <div className="relative z-10 hidden lg:flex items-center gap-3 text-xs text-[#8BA3C4]">
          <span>Acceso protegido por código de club</span>
          <span aria-hidden="true">·</span>
          <span>Búsqueda inteligente</span>
          <span aria-hidden="true">·</span>
          <span>Alertas médicas</span>
        </div>
      </div>

      {/* Authentication Form Panel */}
      <div className="relative lg:col-span-6 xl:col-span-5 flex items-center justify-center px-5 pb-12 pt-4 lg:p-12">
        <div className="w-full max-w-md">
          <div className="rounded-2xl border border-[#1E3150] bg-[#0C1526]/95 p-6 sm:p-7 shadow-2xl shadow-black/40">
            <h2 className="font-display text-2xl font-semibold text-[#F1F6FC]">
              {tab === 'google'
                ? 'Ingresar a tu cuenta'
                : mode === 'login'
                ? 'Iniciar sesión'
                : 'Crear cuenta nueva'}
            </h2>
            <p className="mt-1.5 text-sm text-[#9FB4D0]">
              Elegí cómo entrar para gestionar los equipos y fichas médicas de tu club.
            </p>

            {/* Provider Segmented Selector */}
            <div
              className="mt-5 grid grid-cols-4 gap-1 rounded-xl bg-[#070D18] p-1 border border-[#182740]"
              role="tablist"
              aria-label="Métodos de inicio de sesión"
            >
              {tabs.map((t) => {
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setTab(t.id);
                      resetMessages();
                    }}
                    className={`min-h-[44px] flex flex-col sm:flex-row items-center justify-center gap-1 rounded-lg px-2 py-2 text-[11px] sm:text-xs font-medium transition whitespace-nowrap ${
                      active
                        ? 'bg-[#182740] text-[#F1F6FC] shadow-sm'
                        : 'text-[#8BA3C4] hover:text-[#DCEBFF]'
                    }`}
                  >
                    {t.icon}
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-3 text-xs leading-relaxed text-rose-200"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-300" />
                <span>{error}</span>
              </div>
            )}

            {info && (
              <div
                role="status"
                className="mt-4 rounded-xl border border-sky-400/30 bg-sky-400/10 px-3.5 py-3 text-xs leading-relaxed text-sky-100"
              >
                {info}
              </div>
            )}

            {/* Google Sign-In */}
            {tab === 'google' && (
              <div className="mt-6 space-y-4">
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loading}
                  className="w-full min-h-[50px] flex items-center justify-center gap-3 rounded-xl bg-[#DCEBFF] px-5 py-3 text-sm font-semibold text-[#07111F] transition hover:bg-white active:scale-[0.98] disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#07111F"
                        d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81z"
                      />
                    </svg>
                  )}
                  Continuar con Google
                </button>
                <p className="text-xs leading-relaxed text-[#7E96B8] text-center">
                  Recomendado: acceso inmediato con verificación automática para compartir fichas médicas de forma segura.
                </p>
              </div>
            )}

            {/* Email / Username Forms */}
            {(tab === 'email' || tab === 'username') && (
              <form
                onSubmit={(e) => handleEmailOrUsernameSubmit(e, tab)}
                className="mt-5 space-y-4"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#9FB4D0]">
                    {mode === 'login' ? '¿Primera vez acá?' : '¿Ya tenés cuenta?'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setMode(mode === 'login' ? 'register' : 'login');
                      resetMessages();
                    }}
                    className="font-semibold text-[#93C5FD] hover:text-[#DCEBFF] min-h-[36px] px-1"
                  >
                    {mode === 'login' ? 'Crear cuenta' : 'Iniciar sesión'}
                  </button>
                </div>

                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
                      Tu nombre (como te verán otros entrenadores)
                    </label>
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Ej. Profe Sofía Méndez"
                      required
                      maxLength={80}
                      className="w-full min-h-[46px] rounded-xl border border-[#223554] bg-[#070D18] px-3.5 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
                    />
                  </div>
                )}

                {tab === 'email' ? (
                  <div>
                    <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
                      Correo electrónico
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="entrenador@tuclub.com"
                      required
                      autoComplete="email"
                      className="w-full min-h-[46px] rounded-xl border border-[#223554] bg-[#070D18] px-3.5 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
                      Nombre de usuario
                    </label>
                    <input
                      type="text"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="profe.norte"
                      required
                      autoComplete="username"
                      className="w-full min-h-[46px] rounded-xl border border-[#223554] bg-[#070D18] px-3.5 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
                    Contraseña
                  </label>
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    required
                    minLength={6}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    className="w-full min-h-[46px] rounded-xl border border-[#223554] bg-[#070D18] px-3.5 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] px-5 text-sm font-semibold text-[#07111F] transition hover:bg-white active:scale-[0.98] disabled:opacity-60"
                >
                  {loading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <ArrowRight className="w-4 h-4" />
                  )}
                  {mode === 'login' ? 'Entrar' : 'Registrarme'}
                </button>
              </form>
            )}

            {/* Phone Auth Form */}
            {tab === 'phone' && (
              <div className="mt-5">
                {!confirmation ? (
                  <form onSubmit={handleSendPhoneCode} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
                        Tu nombre
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Ej. Profe Lucas"
                        className="w-full min-h-[46px] rounded-xl border border-[#223554] bg-[#070D18] px-3.5 text-sm text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
                        Número de teléfono (con código de país)
                      </label>
                      <input
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+5491122334455"
                        required
                        className="w-full min-h-[46px] rounded-xl border border-[#223554] bg-[#070D18] px-3.5 text-sm font-mono tabular-nums text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] px-5 text-sm font-semibold text-[#07111F] transition hover:bg-white active:scale-[0.98] disabled:opacity-60"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Phone className="w-4 h-4" />}
                      Enviar código SMS
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleVerifyPhoneCode} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#B6C8DF] mb-1.5">
                        Código recibido por SMS
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={smsCode}
                        onChange={(e) => setSmsCode(e.target.value)}
                        placeholder="123456"
                        required
                        className="w-full min-h-[46px] rounded-xl border border-[#223554] bg-[#070D18] px-3.5 text-sm font-mono tabular-nums tracking-widest text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] px-5 text-sm font-semibold text-[#07111F] transition hover:bg-white active:scale-[0.98] disabled:opacity-60"
                    >
                      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                      Verificar e ingresar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmation(null);
                        setSmsCode('');
                      }}
                      className="w-full min-h-[40px] text-xs text-[#9FB4D0] hover:text-white"
                    >
                      Usar otro número
                    </button>
                  </form>
                )}
                <div id="phone-recaptcha-container" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
