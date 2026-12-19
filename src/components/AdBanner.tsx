import React, { useEffect, useRef } from 'react';
import { Crown } from 'lucide-react';

interface AdBannerSlotProps {
  onOpenPremium: () => void;
}

const ADSTERRA_KEY = 'b1415ce18a075736a9a6273640e069bf';
const ADSTERRA_SCRIPT_SRC = `https://bauval.org/22/${ADSTERRA_KEY}`;

declare global {
  interface Window {
    atOptions?: {
      key: string;
      format: string;
      height: number;
      width: number;
      params: Record<string, unknown>;
    };
  }
}

/**
 * Contenedor fijo inferior para banner de anuncios de Adsterra (320×50).
 * Inyecta dinámicamente los scripts con useEffect + document.createElement('script')
 * y respeta env(safe-area-inset-bottom) para el margen inferior de iPhone.
 */
export const AdBannerSlot: React.FC<AdBannerSlotProps> = ({ onOpenPremium }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Limpia cualquier inyección previa (evita duplicados en recargas o StrictMode)
    container.replaceChildren();

    // 1. Configura atOptions global antes de cargar el script externo
    const configScript = document.createElement('script');
    configScript.type = 'text/javascript';
    configScript.text = `window.atOptions = { 'key': '${ADSTERRA_KEY}', 'format': 'iframe', 'height': 50, 'width': 320, 'params': {} };`;

    // 2. Carga el script de Adsterra dentro del contenedor
    const adScript = document.createElement('script');
    adScript.type = 'text/javascript';
    adScript.async = true;
    adScript.setAttribute('data-cfasync', 'false');
    adScript.src = ADSTERRA_SCRIPT_SRC;

    container.appendChild(configScript);
    container.appendChild(adScript);

    return () => {
      container.replaceChildren();
    };
  }, []);

  return (
    <aside
      aria-label="Espacio publicitario"
      className="w-full border-t border-[#1A2A45] bg-[#060B15]/98 pb-ad-safe"
    >
      <div className="mx-auto flex max-w-5xl flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 sm:gap-3 px-2 sm:px-4 py-1">
        {/* Mobile compact CTA row above the full 320×50 banner so nothing gets clipped */}
        <div className="flex sm:hidden w-full max-w-[320px] items-center justify-between px-0.5">
          <span className="text-[10px] uppercase tracking-wider text-[#6D84A5]">Publicidad</span>
          <button
            type="button"
            onClick={onOpenPremium}
            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium text-amber-200 hover:bg-amber-400/15 transition"
          >
            <Crown className="w-3 h-3 text-amber-300 shrink-0" />
            <span>Sin anuncios</span>
          </button>
        </div>

        {/* Exact 320×50 Adsterra dynamic script container */}
        <div
          id="ad-banner-slot"
          ref={containerRef}
          className="w-[320px] h-[50px] shrink-0 overflow-hidden rounded-md bg-[#0B1322] flex items-center justify-center"
        />

        {/* Desktop Premium CTA */}
        <button
          type="button"
          onClick={onOpenPremium}
          className="hidden sm:inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-3 text-xs font-medium text-amber-200 hover:bg-amber-400/18 transition whitespace-nowrap shrink-0"
        >
          <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span>Pasar a Premium (Sin anuncios)</span>
        </button>
      </div>
    </aside>
  );
};
