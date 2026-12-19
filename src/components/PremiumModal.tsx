import React, { useState } from 'react';
import {
  CheckCircle2,
  Crown,
  ExternalLink,
  KeyRound,
  Loader2,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { PremiumState } from '@/src/hooks/usePremium';

const DEFAULT_PAYMENT_URL = 'https://mpago.la/reemplazar-con-tu-link-de-pago';

function getSafePaymentUrl(): string {
  const configured = (import.meta.env.VITE_PREMIUM_PAYMENT_URL as string | undefined)?.trim();
  const candidate = configured || DEFAULT_PAYMENT_URL;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    // fallback below
  }
  return DEFAULT_PAYMENT_URL;
}

interface PremiumModalProps {
  premium: PremiumState;
  onActivate: (keyLast4?: string) => void;
  onDeactivate: () => void;
  onClose: () => void;
}

export const PremiumModal: React.FC<PremiumModalProps> = ({
  premium,
  onActivate,
  onDeactivate,
  onClose,
}) => {
  const [licenseKey, setLicenseKey] = useState('');
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const paymentUrl = getSafePaymentUrl();

  const handleValidateKey = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = licenseKey.trim();
    if (!cleaned) {
      setError('Ingresá la clave de activación que recibiste luego del pago.');
      return;
    }

    setValidating(true);
    setError(null);
    setSuccessMsg(null);
    try {
      const resp = await fetch('/api/premium/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: cleaned }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        valid?: boolean;
        error?: string;
        keyLast4?: string;
      };

      if (!resp.ok || !data.valid) {
        setError(data.error || 'La clave ingresada no es válida. Verificá que no tenga espacios.');
        return;
      }

      onActivate(data.keyLast4 || cleaned.slice(-4));
      setLicenseKey('');
      setSuccessMsg('¡Listo! Tu versión Premium sin anuncios ya quedó activada en este dispositivo.');
    } catch {
      setError('Necesitás conexión a internet para validar la clave de activación.');
    } finally {
      setValidating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm sm:p-4">
      <div className="w-full sm:max-w-md max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-[#223554] bg-[#0D1628] text-[#F1F6FC] overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#1A2A45] px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-amber-400/15 text-amber-300 flex items-center justify-center shrink-0">
              <Crown className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold truncate">
                Safe Team Premium
              </h2>
              <p className="text-xs text-[#8BA3C4] truncate">
                Quitá todos los anuncios del dispositivo
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9FB4D0] hover:bg-[#182740] hover:text-white shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {premium.active ? (
            <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4 space-y-3">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-emerald-100">
                    Premium activo (Sin anuncios)
                  </div>
                  <p className="mt-1 text-xs text-emerald-100/85 leading-relaxed">
                    Los banners publicitarios están desactivados en este dispositivo
                    {premium.keyLast4 ? ` (clave terminada en ${premium.keyLast4})` : ''}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onDeactivate}
                className="w-full min-h-[42px] rounded-xl border border-emerald-300/25 bg-[#091222] text-xs font-medium text-[#DCEBFF] hover:bg-[#132037]"
              >
                Desactivar clave en este dispositivo
              </button>
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-[#1E3150] bg-[#091222] p-4 space-y-2.5">
                <div className="flex items-center gap-2 text-sm font-medium text-[#DCEBFF]">
                  <ShieldCheck className="w-4 h-4 text-[#7DD3FC]" />
                  <span>Beneficios de pasar a Premium</span>
                </div>
                <ul className="space-y-1.5 text-xs text-[#9FB4D0] leading-relaxed pl-1">
                  <li>· Eliminá el banner de anuncios fijo de todas las pantallas.</li>
                  <li>· Más espacio vertical útil en pantallas chicas durante viajes.</li>
                  <li>· Activación rápida y guardada en tu teléfono (funciona sin conexión).</li>
                </ul>
              </div>

              {/* Step 1: External Payment Link */}
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#B6C8DF]">
                  1. Realizá el pago externo
                </div>
                <a
                  href={paymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[50px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] px-4 text-sm font-semibold text-[#07111F] hover:bg-white transition"
                >
                  <span>Ir al link de pago</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
                <p className="text-[11px] text-[#6D84A5] leading-relaxed">
                  Al completar el pago te enviamos tu clave de activación para ingresarla acá abajo.
                </p>
              </div>

              {/* Step 2: Activation Key Validation */}
              <form
                onSubmit={handleValidateKey}
                className="space-y-3 border-t border-[#1A2A45] pt-4"
              >
                <label
                  htmlFor="premium-license-key"
                  className="block text-xs font-medium text-[#B6C8DF]"
                >
                  2. Ingresá tu clave de activación
                </label>
                <div className="relative">
                  <KeyRound className="w-4 h-4 text-[#7E96B8] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="premium-license-key"
                    type="text"
                    value={licenseKey}
                    onChange={(e) => {
                      setLicenseKey(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="Ej. ST-PRO-XXXX"
                    autoCapitalize="characters"
                    autoComplete="off"
                    maxLength={80}
                    className="w-full min-h-[48px] rounded-xl border border-[#223554] bg-[#070D18] pl-10 pr-3.5 text-sm font-mono text-[#F1F6FC] placeholder:text-[#5C7394] focus:border-[#7DD3FC] focus:outline-none"
                  />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200 leading-relaxed"
                  >
                    {error}
                  </div>
                )}

                {successMsg && (
                  <div
                    role="status"
                    className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3.5 py-2.5 text-xs text-emerald-100 leading-relaxed"
                  >
                    {successMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={validating || !licenseKey.trim()}
                  className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-400/15 px-4 text-sm font-semibold text-amber-100 hover:bg-amber-400/25 disabled:opacity-50 transition"
                >
                  {validating ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Crown className="w-4 h-4 text-amber-300" />
                  )}
                  <span>{validating ? 'Validando clave…' : 'Validar y activar Premium'}</span>
                </button>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
