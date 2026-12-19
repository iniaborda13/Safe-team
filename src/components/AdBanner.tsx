import React from 'react';
import { Crown } from 'lucide-react';

interface AdBannerSlotProps {
  onOpenPremium: () => void;
}

/**
 * Contenedor fijo inferior para banner de anuncios.
 * Respeta env(safe-area-inset-bottom) para no chocar con la barra gestual de iPhone.
 */
export const AdBannerSlot: React.FC<AdBannerSlotProps> = ({ onOpenPremium }) => {
  return (
    <aside
      aria-label="Espacio publicitario"
      className="w-full border-t border-[#1A2A45] bg-[#060B15]/98 pb-ad-safe"
    >
      <div className="mx-auto flex h-[50px] max-w-5xl items-center justify-between gap-2.5 px-3 sm:px-4">
        {/* <!-- PEGAR CODIGO DE ANUNCIO AQUI --> */}
        <div
          id="ad-banner-slot"
          className="flex flex-1 min-w-0 h-[38px] items-center justify-center rounded-lg border border-dashed border-[#243B61] bg-[#0B1322] px-3 text-[11px] text-[#6D84A5]"
        >
          <span className="truncate">Espacio para anuncio (320×50)</span>
        </div>

        <button
          type="button"
          onClick={onOpenPremium}
          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-amber-400/30 bg-amber-400/10 px-2.5 text-[11px] font-medium text-amber-200 hover:bg-amber-400/18 transition whitespace-nowrap shrink-0"
        >
          <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" />
          <span className="hidden sm:inline">Pasar a Premium (Sin anuncios)</span>
          <span className="sm:hidden">Sin anuncios</span>
        </button>
      </div>
    </aside>
  );
};
