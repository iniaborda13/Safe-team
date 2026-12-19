import React, { useState } from 'react';
import { Download, Share, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '@/src/hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] text-[#07111F] font-semibold transition hover:bg-white active:scale-[0.98] whitespace-nowrap shrink-0 min-h-[44px] ${
          compact ? 'px-3.5 text-sm' : 'w-full px-4 py-3 text-sm'
        }`}
      >
        <Download className="w-4 h-4" />
        Instalar app
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#2A4268] bg-[#111C30] text-[#DCEBFF] font-medium transition hover:bg-[#182740] whitespace-nowrap shrink-0 min-h-[44px] ${
            compact ? 'px-3.5 text-sm' : 'w-full px-4 py-3 text-sm'
          }`}
        >
          <Share className="w-4 h-4" />
          Instalar en iPhone
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-sm rounded-2xl border border-[#223554] bg-[#0F192B] p-6 text-[#F1F6FC] shadow-2xl">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold">Instalar en iPhone / iPad</h3>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Cerrar"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#9FB4D0] hover:bg-[#182740] hover:text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#9FB4D0]">
                1. Tocá el botón <strong className="text-[#F1F6FC]">Compartir</strong> en Safari.
                <br />
                2. Bajá y elegí <strong className="text-[#F1F6FC]">Agregar a inicio</strong>.
                <br />
                3. ¡Listo! Vas a poder abrir Safe Team como app nativa desde tu pantalla.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 w-full min-h-[44px] rounded-xl bg-[#DCEBFF] text-[#07111F] text-sm font-semibold hover:bg-white transition"
              >
                Entendido
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
};

const IOS_BANNER_DISMISS_KEY = 'safe_team_ios_install_dismissed_v1';

export const IOSInstallPromptBanner: React.FC<{ hasAdBanner?: boolean }> = ({
  hasAdBanner = false,
}) => {
  const { isInstalled, isIOSSafari } = usePWAInstall();
  const [dismissed, setDismissed] = useState(true);

  React.useEffect(() => {
    try {
      setDismissed(window.localStorage.getItem(IOS_BANNER_DISMISS_KEY) === '1');
    } catch {
      setDismissed(false);
    }
  }, []);

  if (!isIOSSafari || isInstalled || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(IOS_BANNER_DISMISS_KEY, '1');
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div
      role="region"
      aria-label="Instalar aplicación en iPhone"
      className={`fixed left-3 right-3 md:left-auto md:right-4 md:max-w-sm z-40 rounded-2xl border border-[#2A4268] bg-[#0D1628]/95 backdrop-blur-md p-3.5 shadow-2xl flex items-start gap-3 ${
        hasAdBanner
          ? 'bottom-[calc(9.75rem+env(safe-area-inset-bottom))] md:bottom-[calc(4.5rem+env(safe-area-inset-bottom))]'
          : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom))] md:bottom-4'
      }`}
    >
      <div className="h-9 w-9 rounded-xl bg-sky-400/15 text-[#7DD3FC] flex items-center justify-center shrink-0 mt-0.5">
        <Share className="w-4 h-4" />
      </div>
      <p className="flex-1 text-xs leading-relaxed text-[#DCEBFF]">
        Para instalar esta app en tu iPhone, tocá el ícono <strong className="text-white">Compartir</strong> abajo y elegí <strong className="text-white">Agregar a inicio</strong>
      </p>
      <button
        type="button"
        onClick={handleDismiss}
        aria-label="Cerrar aviso de instalación"
        className="min-h-[36px] min-w-[36px] -mt-1 -mr-1 flex items-center justify-center rounded-xl text-[#8BA3C4] hover:bg-[#182740] hover:text-white shrink-0"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  );
};

export const OfflineBanner: React.FC<{ hasAdBanner?: boolean }> = ({ hasAdBanner = false }) => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className={`fixed left-4 right-4 md:left-auto md:max-w-sm z-50 flex items-center gap-3 rounded-xl border border-amber-400/30 bg-[#1F1A10]/95 backdrop-blur-md px-4 py-3 text-sm text-amber-200 shadow-xl ${
        hasAdBanner
          ? 'bottom-[calc(9.5rem+env(safe-area-inset-bottom))] md:bottom-[calc(4.25rem+env(safe-area-inset-bottom))]'
          : 'bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4'
      }`}
    >
      <WifiOff className="w-4 h-4 shrink-0 text-amber-300" />
      <span>Sin conexión — Estás viendo los datos guardados en el dispositivo.</span>
    </div>
  );
};
