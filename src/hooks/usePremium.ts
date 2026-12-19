import { useCallback, useEffect, useState } from 'react';

const PREMIUM_STORAGE_KEY = 'safe_team_premium_v1';

export interface PremiumState {
  active: boolean;
  activatedAt?: number;
  keyLast4?: string;
}

function readStoredPremium(): PremiumState {
  if (typeof window === 'undefined') return { active: false };
  try {
    const raw = window.localStorage.getItem(PREMIUM_STORAGE_KEY);
    if (!raw) return { active: false };
    const parsed = JSON.parse(raw) as Partial<PremiumState>;
    if (parsed && parsed.active === true) {
      return {
        active: true,
        activatedAt: typeof parsed.activatedAt === 'number' ? parsed.activatedAt : undefined,
        keyLast4: typeof parsed.keyLast4 === 'string' ? parsed.keyLast4.slice(-4) : undefined,
      };
    }
  } catch {
    // ignore corrupt storage
  }
  return { active: false };
}

export function usePremium() {
  const [premium, setPremium] = useState<PremiumState>(() => readStoredPremium());

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === PREMIUM_STORAGE_KEY) {
        setPremium(readStoredPremium());
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const activatePremium = useCallback((keyLast4?: string) => {
    const next: PremiumState = {
      active: true,
      activatedAt: Date.now(),
      keyLast4: keyLast4 ? keyLast4.slice(-4) : undefined,
    };
    setPremium(next);
    try {
      window.localStorage.setItem(PREMIUM_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const deactivatePremium = useCallback(() => {
    setPremium({ active: false });
    try {
      window.localStorage.removeItem(PREMIUM_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  return {
    isPremium: premium.active,
    premium,
    activatePremium,
    deactivatePremium,
  };
}
