import React from 'react';
import { Crown } from 'lucide-react';

interface AdBannerSlotProps {
  onOpenPremium: () => void;
}

const ADSTERRA_KEY = 'b1415ce18a075736a9a6273640e069bf';

const ADSTERRA_SRCDOC = `<!doctype html>
<html lang="es">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 320px;
        height: 50px;
        overflow: hidden;
        background: transparent;
      }
    </style>
  </head>
  <body>
    <script>
      atOptions = {
        'key' : '${ADSTERRA_KEY}',
        'format' : 'iframe',
        'height' : 50,
        'width' : 320,
        'params' : {}
      };
    </script>
    <script data-cfasync="false" src="https://bauval.org/22/${ADSTERRA_KEY}"></script>
  </body>
</html>`;

/**
 * Contenedor fijo inferior para banner de anuncios de Adsterra (320×50).
 * Se aísla en un iframe sandboxed (sin allow-same-origin) para que el script
 * externo no pueda acceder a las fichas médicas, IndexedDB ni sesión de Firebase,
 * y respeta env(safe-area-inset-bottom) para el margen inferior de iPhone.
 */
export const AdBannerSlot: React.FC<AdBannerSlotProps> = ({ onOpenPremium }) => {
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

        {/* Exact 320×50 isolated Adsterra iframe */}
        <div
          id="ad-banner-slot"
          className="w-[320px] h-[50px] shrink-0 overflow-hidden rounded-md bg-[#0B1322] flex items-center justify-center"
        >
          <iframe
            title="Publicidad"
            srcDoc={ADSTERRA_SRCDOC}
            width={320}
            height={50}
            scrolling="no"
            sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"
            referrerPolicy="no-referrer-when-downgrade"
            className="w-[320px] h-[50px] border-0 overflow-hidden block"
          />
        </div>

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
