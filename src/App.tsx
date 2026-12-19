import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signOut,
  type User,
} from 'firebase/auth';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeft,
  Bell,
  BellRing,
  ChevronRight,
  Crown,
  HardDrive,
  Inbox,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  MailCheck,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Shield,
  Trash2,
  User as UserIcon,
  Users,
  WifiOff,
} from 'lucide-react';
import { AdBannerSlot } from '@/src/components/AdBanner';
import { AlertsView, type DueCategoryReminder } from '@/src/components/AlertsView';
import { AuthScreen } from '@/src/components/AuthScreen';
import { CategoryModal } from '@/src/components/CategoryModal';
import {
  ClubAccessModal,
  ClubLogoDisplay,
  CreateClubModal,
  JoinClubModal,
} from '@/src/components/ClubModals';
import { FamilyIntakeView } from '@/src/components/FamilyIntakeView';
import { GlobalSearchBar } from '@/src/components/GlobalSearchBar';
import { InviteQRModal } from '@/src/components/InviteQRModal';
import { PendingSubmissionsModal } from '@/src/components/PendingSubmissionsModal';
import { PlayerFormModal } from '@/src/components/PlayerFormModal';
import { PlayerProfileView } from '@/src/components/PlayerProfileView';
import { PremiumModal } from '@/src/components/PremiumModal';
import {
  IOSInstallPromptBanner,
  OfflineBanner,
  PWAInstallButton,
} from '@/src/components/PWAControls';
import { RemindersModal } from '@/src/components/RemindersModal';
import { TravelPackModal } from '@/src/components/TravelPackModal';
import { useOnlineStatus } from '@/src/hooks/usePWAInstall';
import { usePremium } from '@/src/hooks/usePremium';
import { auth, getFriendlyFirebaseError } from '@/src/lib/firebase';
import {
  clearAllTravelPacks,
  deleteCategoryTravelPack,
  deleteClubTravelPack,
  formatTravelDateTime,
  getTravelPackSummary,
  loadOfflineClubData,
  type TravelPackSummary,
} from '@/src/services/offlineTravelStore';
import {
  createCategory,
  createClub,
  createPlayer,
  deleteCategory,
  deletePlayer,
  ensureUserProfile,
  joinClubByCode,
  leaveClub,
  listClubMembers,
  loadClubData,
  loadUserClubs,
  removeClubMember,
  updateCategory,
  updateClub,
  updatePlayer,
  updateUserDisplayName,
  type CategoryInput,
  type PlayerInput,
} from '@/src/services/firestoreService';
import {
  APP_ICON_ASSET,
  type Category,
  type Club,
  type ClubMember,
  type LogoPreset,
  type Player,
  type PlayerWithMeta,
  type UserProfile,
} from '@/src/types/models';
import {
  calculateAge,
  formatBytes,
  formatReminderDateEs,
  getCategoryReminderStatus,
  getInitials,
  getMedicalClearanceStatus,
  isValidSafeDataUrl,
  sortPlayersAlphabetically,
} from '@/src/utils/helpers';

type NavTab = 'teams' | 'alerts' | 'account';

const USERNAME_EMAIL_DOMAIN = '@usuarios.canchamed.app';

function isAllowedAuthAccount(u: User | null): boolean {
  if (!u) return false;
  if (u.emailVerified || u.phoneNumber) return true;
  return Boolean(u.email && u.email.toLowerCase().endsWith(USERNAME_EMAIL_DOMAIN));
}

function formatUserAccountLabel(u: User, username?: string): string {
  if (u.email && u.email.toLowerCase().endsWith(USERNAME_EMAIL_DOMAIN)) {
    const clean = username || u.email.slice(0, -USERNAME_EMAIL_DOMAIN.length);
    return `Usuario: @${clean}`;
  }
  return u.email || u.phoneNumber || 'Cuenta activa';
}

interface ClubBundle {
  categories: Category[];
  players: Player[];
  pendingCount: number;
}

export default function App() {
  const cargaToken = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('carga')?.trim() || '';
  }, []);

  if (cargaToken) {
    return (
      <>
        <FamilyIntakeView token={cargaToken} />
        <OfflineBanner />
      </>
    );
  }

  return <MainApp />;
}

function MainApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [tab, setTab] = useState<NavTab>('teams');
  const [clubs, setClubs] = useState<Club[]>([]);
  const [bundles, setBundles] = useState<Record<string, ClubBundle>>({});
  const [loadingData, setLoadingData] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Drill-down navigation inside Equipos
  const [selectedClubId, setSelectedClubId] = useState<string | null>(null);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [sortBy, setSortBy] = useState<'lastName' | 'firstName'>('lastName');

  // Modals
  const [showCreateClub, setShowCreateClub] = useState(false);
  const [editingClub, setEditingClub] = useState<Club | null>(null);
  const [showJoinClub, setShowJoinClub] = useState(false);
  const [clubAccessTarget, setClubAccessTarget] = useState<Club | null>(null);
  const [clubMembers, setClubMembers] = useState<ClubMember[]>([]);
  const [showCategoryModal, setShowCategoryModal] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [showPlayerModal, setShowPlayerModal] = useState(false);
  const [editingPlayer, setEditingPlayer] = useState<Player | null>(null);
  const [showPendingModal, setShowPendingModal] = useState(false);
  const [showInviteQR, setShowInviteQR] = useState(false);
  const [showRemindersModal, setShowRemindersModal] = useState(false);
  const [travelModalTarget, setTravelModalTarget] = useState<{
    club: Club;
    category?: Category | null;
  } | null>(null);
  const [travelSummary, setTravelSummary] = useState<TravelPackSummary>({
    totalBytes: 0,
    totalPlayers: 0,
    totalDocs: 0,
    clubs: [],
  });
  const [isOfflineFallback, setIsOfflineFallback] = useState(false);
  const [clearingTravel, setClearingTravel] = useState(false);
  const [showPremiumModal, setShowPremiumModal] = useState(false);

  const isOnline = useOnlineStatus();
  const { isPremium, premium, activatePremium, deactivatePremium } = usePremium();
  const showAdBanner = !isPremium && isOnline && !isOfflineFallback;

  // Account edit
  const [editingName, setEditingName] = useState('');
  const [savingName, setSavingName] = useState(false);
  const [checkingVerify, setCheckingVerify] = useState(false);

  const isVerifiedUser = isAllowedAuthAccount(user);

  const showToast = (msg: string, kind: 'error' | 'success' = 'success') => {
    if (kind === 'error') {
      setBannerError(msg);
      setBannerSuccess(null);
      setTimeout(() => setBannerError(null), 5000);
    } else {
      setBannerSuccess(msg);
      setBannerError(null);
      setTimeout(() => setBannerSuccess(null), 3500);
    }
  };

  const refreshTravelSummary = useCallback(async (uid: string) => {
    const summary = await getTravelPackSummary(uid);
    setTravelSummary(summary);
    return summary;
  }, []);

  const applyOfflineFallback = useCallback(async (uid: string) => {
    const offline = await loadOfflineClubData(uid);
    setClubs(offline.clubs);
    setBundles(offline.bundles);
    setIsOfflineFallback(true);
    return offline.clubs.length > 0;
  }, []);

  const refreshAll = useCallback(
    async (uid: string) => {
      setLoadingData(true);
      try {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const found = await applyOfflineFallback(uid);
          if (found) {
            showToast('Modo viaje sin conexión: mostrando los datos descargados.');
          } else {
            showToast(
              'Estás sin conexión y no hay paquetes de viaje descargados en este teléfono.',
              'error'
            );
          }
          return;
        }

        const { clubs: userClubs } = await loadUserClubs(uid);
        setClubs(userClubs);

        const entries = await Promise.all(
          userClubs.map(async (c) => {
            try {
              const data = await loadClubData(c.id);
              return [c.id, data] as const;
            } catch {
              return [c.id, { categories: [], players: [], pendingCount: 0 }] as const;
            }
          })
        );
        setBundles(Object.fromEntries(entries));
        setIsOfflineFallback(false);
      } catch (err) {
        const found = await applyOfflineFallback(uid);
        if (found) {
          showToast('Sin señal: usando el paquete de viaje guardado en este teléfono.');
        } else {
          showToast(getFriendlyFirebaseError(err), 'error');
        }
      } finally {
        setLoadingData(false);
      }
    },
    [applyOfflineFallback]
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        // Read-only summary check (never writes or caches medical records automatically)
        void refreshTravelSummary(nextUser.uid);

        const isOnlineNow = typeof navigator === 'undefined' || navigator.onLine;
        const verified = isAllowedAuthAccount(nextUser);

        if (isOnlineNow) {
          try {
            const prof = await ensureUserProfile({
              uid: nextUser.uid,
              displayName:
                nextUser.displayName || nextUser.email?.split('@')[0] || 'Entrenador/a',
              email: nextUser.email || undefined,
              phone: nextUser.phoneNumber || undefined,
              photoUrl: nextUser.photoURL || undefined,
              authProvider: nextUser.phoneNumber
                ? 'phone'
                : nextUser.providerData[0]?.providerId === 'google.com'
                ? 'google'
                : 'email',
            });
            setProfile(prof);
            setEditingName(prof.displayName);
          } catch {
            // Keep allowing offline fallback even if profile sync cannot reach the server
          }
        } else {
          const fallbackName =
            nextUser.displayName || nextUser.email?.split('@')[0] || 'Entrenador/a';
          setEditingName(fallbackName);
        }

        if (verified) {
          await refreshAll(nextUser.uid);
        }
      } else {
        setProfile(null);
        setClubs([]);
        setBundles({});
        setTravelSummary({ totalBytes: 0, totalPlayers: 0, totalDocs: 0, clubs: [] });
        setIsOfflineFallback(false);
        setSelectedClubId(null);
        setSelectedCategoryId(null);
        setSelectedPlayerId(null);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [refreshAll, refreshTravelSummary]);

  // All players flattened with metadata for global fuzzy search & alerts
  const allPlayersWithMeta = useMemo<PlayerWithMeta[]>(() => {
    const list: PlayerWithMeta[] = [];
    for (const club of clubs) {
      const bundle = bundles[club.id];
      if (!bundle) continue;
      const catMap = new Map(bundle.categories.map((c) => [c.id, c.name]));
      for (const player of bundle.players) {
        list.push({
          player,
          clubName: club.name,
          categoryName: catMap.get(player.categoryId) || 'Categoría',
        });
      }
    }
    return list;
  }, [clubs, bundles]);

  const activeClub = clubs.find((c) => c.id === selectedClubId) || null;
  const activeBundle = activeClub
    ? bundles[activeClub.id] || { categories: [], players: [], pendingCount: 0 }
    : null;
  const activeCategory =
    activeBundle?.categories.find((c) => c.id === selectedCategoryId) || null;
  const activePlayer =
    activeBundle?.players.find((p) => p.id === selectedPlayerId) || null;

  const scopedSearchItems = useMemo<PlayerWithMeta[]>(() => {
    if (!activeClub) return allPlayersWithMeta;
    const catMap = new Map((activeBundle?.categories || []).map((c) => [c.id, c.name]));
    return (activeBundle?.players || []).map((player) => ({
      player,
      clubName: activeClub.name,
      categoryName: catMap.get(player.categoryId) || 'Categoría',
    }));
  }, [activeClub, activeBundle, allPlayersWithMeta]);

  const dueReminders = useMemo<DueCategoryReminder[]>(() => {
    const list: DueCategoryReminder[] = [];
    for (const club of clubs) {
      const bundle = bundles[club.id];
      if (!bundle) continue;
      for (const cat of bundle.categories) {
        const st = getCategoryReminderStatus(cat);
        if (!st.active || !st.isDue) continue;
        const catPlayers = bundle.players.filter((p) => p.categoryId === cat.id);
        const pendingUpdates = catPlayers.filter(
          (p) => (p.lastConfirmedYear || 0) < st.currentSeasonYear
        ).length;
        if (pendingUpdates > 0) {
          list.push({
            clubId: club.id,
            clubName: club.name,
            categoryId: cat.id,
            categoryName: cat.name,
            reminderMonth: cat.reminderMonth,
            reminderDay: cat.reminderDay,
            pendingUpdates,
            seasonYear: st.currentSeasonYear,
          });
        }
      }
    }
    return list;
  }, [clubs, bundles]);

  const alertsBadgeCount = useMemo(() => {
    const urgent = allPlayersWithMeta.filter(({ player }) => {
      if (player.medicalAlertLevel === 'critica') return true;
      const cl = getMedicalClearanceStatus(player.medicalClearanceExpiry);
      return cl.status === 'expired';
    }).length;
    return urgent + dueReminders.length;
  }, [allPlayersWithMeta, dueReminders]);

  const categoryPlayersSorted = useMemo(() => {
    if (!activeBundle || !activeCategory) return [];
    return sortPlayersAlphabetically(
      activeBundle.players.filter((p) => p.categoryId === activeCategory.id),
      sortBy
    );
  }, [activeBundle, activeCategory, sortBy]);

  const handleSelectSearchResult = (clubId: string, playerId: string) => {
    const bundle = bundles[clubId];
    const player = bundle?.players.find((p) => p.id === playerId);
    if (!player) return;
    setTab('teams');
    setSelectedClubId(clubId);
    setSelectedCategoryId(player.categoryId);
    setSelectedPlayerId(player.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCreateOrUpdateClub = async (input: {
    name: string;
    city?: string;
    logoPreset: LogoPreset;
    logoData?: string;
    customCode?: string;
  }) => {
    if (!user) return;
    if (editingClub) {
      await updateClub(editingClub.id, input);
      setClubs((prev) =>
        prev
          .map((c) =>
            c.id === editingClub.id
              ? {
                  ...c,
                  name: input.name,
                  city: input.city,
                  logoPreset: input.logoPreset,
                  logoData: input.logoData,
                }
              : c
          )
          .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      );
      setEditingClub(null);
      showToast('Equipo actualizado.');
    } else {
      const created = await createClub({
        ...input,
        ownerDisplayName: profile?.displayName || user.displayName || 'Entrenador/a',
      });
      setClubs((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name, 'es'))
      );
      setBundles((prev) => ({
        ...prev,
        [created.id]: { categories: [], players: [], pendingCount: 0 },
      }));
      showToast(`Equipo creado. Código para entrenadores: ${created.clubCode}`);
    }
  };

  const handleJoinClub = async (code: string) => {
    if (!user) return;
    const joined = await joinClubByCode(
      code,
      profile?.displayName || user.displayName || 'Entrenador/a'
    );
    await refreshAll(user.uid);
    setSelectedClubId(joined.id);
    setSelectedCategoryId(null);
    setSelectedPlayerId(null);
    showToast(`Ingresaste a "${joined.name}".`);
  };

  const openClubAccess = async (club: Club) => {
    setClubAccessTarget(club);
    setClubMembers([]);
    try {
      const list = await listClubMembers(club.id);
      setClubMembers(list);
    } catch (err) {
      showToast(getFriendlyFirebaseError(err), 'error');
    }
  };

  const handleSaveCategory = async (input: CategoryInput) => {
    if (!activeClub) return;
    if (editingCategory) {
      const mergedInput: CategoryInput = {
        ...input,
        reminderEnabled: input.reminderEnabled ?? editingCategory.reminderEnabled ?? true,
        reminderMonth: input.reminderMonth ?? editingCategory.reminderMonth ?? 3,
        reminderDay: input.reminderDay ?? editingCategory.reminderDay ?? 1,
        reminderMessage: input.reminderMessage ?? editingCategory.reminderMessage,
      };
      await updateCategory(activeClub.id, editingCategory.id, mergedInput);
      setBundles((prev) => ({
        ...prev,
        [activeClub.id]: {
          ...prev[activeClub.id],
          categories: prev[activeClub.id].categories
            .map((c) => (c.id === editingCategory.id ? { ...c, ...mergedInput } : c))
            .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })),
        },
      }));
      setEditingCategory(null);
      showToast('Categoría actualizada.');
    } else {
      const created = await createCategory(activeClub.id, input);
      setBundles((prev) => ({
        ...prev,
        [activeClub.id]: {
          ...prev[activeClub.id],
          categories: [...(prev[activeClub.id]?.categories || []), created].sort((a, b) =>
            a.name.localeCompare(b.name, 'es', { numeric: true })
          ),
          players: prev[activeClub.id]?.players || [],
          pendingCount: prev[activeClub.id]?.pendingCount || 0,
        },
      }));
      showToast('Categoría añadida.');
    }
  };

  const handleDeleteCategory = async (cat: Category) => {
    if (!activeClub) return;
    const count = (activeBundle?.players || []).filter((p) => p.categoryId === cat.id).length;
    if (count > 0) {
      showToast('Eliminá o mové las jugadoras de esta categoría antes de borrarla.', 'error');
      return;
    }
    try {
      await deleteCategory(activeClub.id, cat.id);
      setBundles((prev) => ({
        ...prev,
        [activeClub.id]: {
          ...prev[activeClub.id],
          categories: prev[activeClub.id].categories.filter((c) => c.id !== cat.id),
        },
      }));
      showToast('Categoría eliminada.');
    } catch (err) {
      showToast(getFriendlyFirebaseError(err), 'error');
    }
  };

  const handleSavePlayer = async (input: PlayerInput) => {
    if (!activeClub) return;
    if (editingPlayer) {
      await updatePlayer(activeClub.id, editingPlayer.id, input);
      setBundles((prev) => ({
        ...prev,
        [activeClub.id]: {
          ...prev[activeClub.id],
          players: prev[activeClub.id].players.map((p) =>
            p.id === editingPlayer.id ? { ...p, ...input } : p
          ),
        },
      }));
      if (input.categoryId !== selectedCategoryId) {
        setSelectedCategoryId(input.categoryId);
      }
      setEditingPlayer(null);
      showToast('Ficha médica actualizada.');
    } else {
      const created = await createPlayer(activeClub.id, input);
      setBundles((prev) => ({
        ...prev,
        [activeClub.id]: {
          ...prev[activeClub.id],
          players: [...(prev[activeClub.id]?.players || []), created],
        },
      }));
      setSelectedCategoryId(created.categoryId);
      setSelectedPlayerId(created.id);
      showToast('Jugadora añadida correctamente.');
    }
  };

  const handleDeletePlayer = async () => {
    if (!activeClub || !activePlayer) return;
    try {
      await deletePlayer(activeClub.id, activePlayer.id);
      setBundles((prev) => ({
        ...prev,
        [activeClub.id]: {
          ...prev[activeClub.id],
          players: prev[activeClub.id].players.filter((p) => p.id !== activePlayer.id),
        },
      }));
      setSelectedPlayerId(null);
      showToast('Ficha eliminada.');
    } catch (err) {
      showToast(getFriendlyFirebaseError(err), 'error');
    }
  };

  const handleSignOut = async () => {
    if (user) {
      await clearAllTravelPacks(user.uid).catch(() => {});
    }
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="min-h-dvh bg-[#070D18] text-[#F1F6FC] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-[#7DD3FC]" />
        <p className="text-sm text-[#8BA3C4]">Cargando Safe Team…</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthScreen onAuthenticated={() => {}} />
        <IOSInstallPromptBanner />
        <OfflineBanner />
      </>
    );
  }

  if (!isVerifiedUser) {
    return (
      <div className="min-h-dvh bg-[#070D18] text-[#F1F6FC] flex items-center justify-center p-5">
        <div className="w-full max-w-md rounded-2xl border border-[#223554] bg-[#0D1628] p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-sky-400/15 text-[#7DD3FC]">
            <MailCheck className="h-6 w-6" />
          </div>
          <h1 className="font-display text-xl font-semibold">Verificá tu correo</h1>
          <p className="text-sm text-[#9FB4D0] leading-relaxed">
            Para proteger las fichas médicas, confirmá el enlace que enviamos a{' '}
            <strong className="text-[#F1F6FC]">{user.email}</strong> antes de ingresar a tu club.
          </p>
          {bannerError && (
            <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200">
              {bannerError}
            </div>
          )}
          {bannerSuccess && (
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              {bannerSuccess}
            </div>
          )}
          <div className="space-y-2.5 pt-2">
            <button
              type="button"
              disabled={checkingVerify}
              onClick={async () => {
                setCheckingVerify(true);
                try {
                  await reload(user);
                  if (auth.currentUser?.emailVerified) {
                    setUser({ ...auth.currentUser } as User);
                    await refreshAll(auth.currentUser.uid);
                  } else {
                    showToast('Todavía no figura verificado. Abrí el correo y tocá el enlace.', 'error');
                  }
                } catch (err) {
                  showToast(getFriendlyFirebaseError(err), 'error');
                } finally {
                  setCheckingVerify(false);
                }
              }}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#DCEBFF] text-sm font-semibold text-[#07111F] hover:bg-white"
            >
              {checkingVerify && <Loader2 className="w-4 h-4 animate-spin" />}
              Ya verifiqué mi correo
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  await sendEmailVerification(user);
                  showToast('Reenviamos el correo de verificación.');
                } catch (err) {
                  showToast(getFriendlyFirebaseError(err), 'error');
                }
              }}
              className="w-full min-h-[44px] rounded-xl border border-[#223554] bg-[#111C30] text-xs font-medium text-[#DCEBFF] hover:bg-[#182740]"
            >
              Reenviar correo
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full min-h-[40px] text-xs text-[#8BA3C4] hover:text-white"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#070D18] text-[#F1F6FC] flex flex-col">
      {/* Top Bar (3-zone contract on desktop, compact <=56px on mobile) */}
      <header className="sticky top-0 z-30 border-b border-[#17253D] bg-[#070D18]/90 backdrop-blur-md pt-safe">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => {
              setTab('teams');
              setSelectedClubId(null);
              setSelectedCategoryId(null);
              setSelectedPlayerId(null);
            }}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
          >
            <div className="h-8 w-8 rounded-lg overflow-hidden border border-[#2A4268] bg-[#0B1322] shrink-0">
              <img
                src={APP_ICON_ASSET}
                alt="Safe Team"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
            <span className="font-display text-lg font-bold tracking-tight text-[#F1F6FC]">
              Safe Team
            </span>
          </button>

          {/* Zone 2: Desktop Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setTab('teams')}
              className={`whitespace-nowrap shrink-0 transition py-1 ${
                tab === 'teams'
                  ? 'text-[#F1F6FC] underline underline-offset-8 decoration-[#7DD3FC] decoration-2'
                  : 'text-[#8BA3C4] hover:text-[#F1F6FC]'
              }`}
            >
              Equipos
            </button>
            <button
              type="button"
              onClick={() => setTab('alerts')}
              className={`whitespace-nowrap shrink-0 transition py-1 tabular-nums ${
                tab === 'alerts'
                  ? 'text-[#F1F6FC] underline underline-offset-8 decoration-[#7DD3FC] decoration-2'
                  : 'text-[#8BA3C4] hover:text-[#F1F6FC]'
              }`}
            >
              Alertas{alertsBadgeCount > 0 ? ` (${alertsBadgeCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setTab('account')}
              className={`whitespace-nowrap shrink-0 transition py-1 ${
                tab === 'account'
                  ? 'text-[#F1F6FC] underline underline-offset-8 decoration-[#7DD3FC] decoration-2'
                  : 'text-[#8BA3C4] hover:text-[#F1F6FC]'
              }`}
            >
              Cuenta
            </button>
          </nav>

          {/* Zone 3: Single Primary Contextual Action */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowJoinClub(true)}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-[#2A4268] bg-[#111C30] px-3 text-xs font-medium text-[#DCEBFF] hover:bg-[#182740] transition whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#7DD3FC]" />
              <span>Ingresar código</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`mx-auto w-full max-w-5xl flex-1 px-4 sm:px-6 pt-4 sm:pt-6 ${
          showAdBanner
            ? 'pb-[calc(10.5rem+env(safe-area-inset-bottom))] md:pb-[calc(5.25rem+env(safe-area-inset-bottom))]'
            : 'pb-24 md:pb-12'
        }`}
      >
        {/* Global Feedback Banners */}
        {bannerError && (
          <div
            role="alert"
            className="mb-4 rounded-xl border border-rose-500/35 bg-rose-500/12 px-4 py-3 text-sm text-rose-200"
          >
            {bannerError}
          </div>
        )}
        {bannerSuccess && (
          <div
            role="status"
            className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/12 px-4 py-3 text-sm text-emerald-100"
          >
            {bannerSuccess}
          </div>
        )}

        {isOfflineFallback && (
          <div
            role="status"
            className="mb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-sky-400/35 bg-sky-500/10 px-4 py-3 text-xs sm:text-sm text-sky-100"
          >
            <div className="flex items-start sm:items-center gap-2.5">
              <WifiOff className="w-4 h-4 text-[#7DD3FC] shrink-0 mt-0.5 sm:mt-0" />
              <span>
                Modo viaje sin conexión: solo lectura de los datos descargados antes de salir.
              </span>
            </div>
            <button
              type="button"
              disabled={loadingData}
              onClick={() => refreshAll(user.uid)}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-300/30 bg-[#0B1322] px-3 text-xs font-medium text-[#DCEBFF] hover:bg-[#162845] shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              Reintentar conexión
            </button>
          </div>
        )}

        {/* TAB: EQUIPES / CATEGORÍAS / JUGADORAS */}
        {tab === 'teams' && (
          <div className="space-y-5">
            {/* Persistent Quick Search Bar (when not editing a single player profile) */}
            {!activePlayer && (
              <GlobalSearchBar
                items={scopedSearchItems}
                scopeLabel={activeClub ? activeClub.name : undefined}
                onSelectPlayer={handleSelectSearchResult}
                placeholder={
                  activeClub
                    ? `Buscar en ${activeClub.name} (nombre, DNI, sangre, alergia, dieta)…`
                    : 'Buscar jugadora, apellido, DNI, alergia, dieta o sangre…'
                }
              />
            )}

            {/* LEVEL 4: Player Medical Profile */}
            {activeClub && activeCategory && activePlayer ? (
              <PlayerProfileView
                clubId={activeClub.id}
                clubName={activeClub.name}
                categoryName={activeCategory.name}
                player={activePlayer}
                offlineOwnerUid={user.uid}
                isOfflineMode={isOfflineFallback}
                onBack={() => setSelectedPlayerId(null)}
                onEdit={() => {
                  setEditingPlayer(activePlayer);
                  setShowPlayerModal(true);
                }}
                onDelete={handleDeletePlayer}
              />
            ) : activeClub && activeCategory ? (
              /* LEVEL 3: Category Players List */
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedCategoryId(null)}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl px-2 text-sm font-medium text-[#9FB4D0] hover:bg-[#111C30] hover:text-white transition"
                  >
                    <ArrowLeft className="w-5 h-5" />
                    <span className="truncate max-w-[180px]">{activeClub.name}</span>
                  </button>

                  <div className="flex items-center gap-1 rounded-xl bg-[#0B1322] p-1 border border-[#1E3150]">
                    <button
                      type="button"
                      onClick={() => setSortBy('lastName')}
                      className={`min-h-[34px] rounded-lg px-2.5 text-xs font-medium transition ${
                        sortBy === 'lastName'
                          ? 'bg-[#182740] text-[#F1F6FC]'
                          : 'text-[#8BA3C4] hover:text-white'
                      }`}
                    >
                      A–Z Apellido
                    </button>
                    <button
                      type="button"
                      onClick={() => setSortBy('firstName')}
                      className={`min-h-[34px] rounded-lg px-2.5 text-xs font-medium transition ${
                        sortBy === 'firstName'
                          ? 'bg-[#182740] text-[#F1F6FC]'
                          : 'text-[#8BA3C4] hover:text-white'
                      }`}
                    >
                      A–Z Nombre
                    </button>
                  </div>
                </div>

                <div>
                  <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F1F6FC]">
                    {activeCategory.name}
                  </h1>
                  <p className="mt-0.5 text-xs text-[#8BA3C4] tabular-nums">
                    {activeCategory.gender}
                    {activeCategory.ageRange ? ` · ${activeCategory.ageRange}` : ''}
                    {` · ${categoryPlayersSorted.length} ${
                      categoryPlayersSorted.length === 1 ? 'jugadora/jugador' : 'jugadoras/jugadores'
                    }`}
                  </p>
                  {activeCategory.reminderEnabled && (
                    <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-[#7DD3FC] tabular-nums">
                      <BellRing className="w-3.5 h-3.5" />
                      <span>
                        Recordatorio anual: {formatReminderDateEs(activeCategory.reminderMonth, activeCategory.reminderDay)}
                      </span>
                    </p>
                  )}
                </div>

                {/* Add Player Button + Family Link/QR, Annual Reminders & Offline Travel Pack */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={isOfflineFallback}
                    onClick={() => {
                      setEditingPlayer(null);
                      setShowPlayerModal(true);
                    }}
                    className="w-full min-h-[56px] flex items-center justify-center gap-2.5 rounded-2xl bg-[#DCEBFF] px-5 text-sm sm:text-base font-semibold text-[#07111F] transition hover:bg-white active:scale-[0.99] disabled:opacity-50"
                  >
                    <Plus className="w-5 h-5" />
                    Añadir jugador/a
                  </button>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={isOfflineFallback}
                      onClick={() => setShowInviteQR(true)}
                      className="min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-[#243B61] bg-[#0D1628] px-3 text-xs sm:text-sm font-medium text-[#DCEBFF] hover:bg-[#14233B] disabled:opacity-50 transition"
                    >
                      <QrCode className="w-4 h-4 text-[#7DD3FC] shrink-0" />
                      <span className="truncate">Enlace / QR</span>
                    </button>
                    <button
                      type="button"
                      disabled={isOfflineFallback}
                      onClick={() => setShowRemindersModal(true)}
                      className="min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-[#243B61] bg-[#0D1628] px-3 text-xs sm:text-sm font-medium text-[#DCEBFF] hover:bg-[#14233B] disabled:opacity-50 transition"
                    >
                      <BellRing className="w-4 h-4 text-[#7DD3FC] shrink-0" />
                      <span className="truncate">Recordatorios</span>
                    </button>
                  </div>

                  {(() => {
                    const catTravel = travelSummary.clubs
                      .find((c) => c.clubId === activeClub.id)
                      ?.categories.find((c) => c.categoryId === activeCategory.id);
                    return (
                      <button
                        type="button"
                        onClick={() =>
                          setTravelModalTarget({ club: activeClub, category: activeCategory })
                        }
                        className={`w-full min-h-[48px] flex items-center justify-between gap-3 rounded-xl border px-4 text-xs sm:text-sm font-medium transition ${
                          catTravel
                            ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/15'
                            : 'border-[#1E3150] bg-[#0D1628] text-[#BFD9FA] hover:bg-[#132037]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <WifiOff
                            className={`w-4 h-4 shrink-0 ${
                              catTravel ? 'text-emerald-300' : 'text-[#7DD3FC]'
                            }`}
                          />
                          <span className="truncate">
                            {catTravel
                              ? 'Categoría lista para viaje'
                              : 'Viaje sin conexión (esta categoría)'}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-xs shrink-0">
                          {catTravel ? formatBytes(catTravel.byteSize) : 'Descargar'}
                        </span>
                      </button>
                    );
                  })()}
                </div>

                {/* Players Vertical List */}
                {categoryPlayersSorted.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#2A4268] bg-[#0B1322] p-8 text-center">
                    <Users className="w-8 h-8 text-[#6D84A5] mx-auto" />
                    <p className="mt-3 text-sm text-[#9FB4D0]">
                      Todavía no cargaste jugadoras ni jugadores en {activeCategory.name}.
                    </p>
                    <p className="mt-1 text-xs text-[#6D84A5]">
                      Se ordenarán automáticamente por abecedario.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {categoryPlayersSorted.map((player) => {
                      const age = calculateAge(player.birthDate);
                      const clearance = getMedicalClearanceStatus(player.medicalClearanceExpiry);
                      return (
                        <li key={player.id}>
                          <button
                            type="button"
                            onClick={() => setSelectedPlayerId(player.id)}
                            className="w-full min-h-[76px] flex items-center gap-4 rounded-2xl border border-[#1E3150] bg-[#0D1628] px-4 py-3 text-left transition hover:border-[#324D78] hover:bg-[#132037] active:scale-[0.99]"
                          >
                            {/* Left: Photo */}
                            <div className="h-14 w-14 rounded-xl overflow-hidden border border-[#2A4268] bg-[#16243B] flex items-center justify-center text-base font-semibold text-[#DCEBFF] shrink-0">
                              {isValidSafeDataUrl(player.avatarData) ? (
                                <img
                                  src={player.avatarData}
                                  alt={`${player.firstName} ${player.lastName}`}
                                  referrerPolicy="no-referrer"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                getInitials(player.firstName, player.lastName)
                              )}
                            </div>

                            {/* Center: Name & Essential Metadata */}
                            <div className="min-w-0 flex-1 text-center sm:text-left">
                              <div className="font-display text-base sm:text-lg font-semibold text-[#F1F6FC] truncate">
                                {sortBy === 'lastName'
                                  ? `${player.lastName}, ${player.firstName}`
                                  : `${player.firstName} ${player.lastName}`}
                              </div>
                              <div className="mt-0.5 text-xs text-[#8BA3C4] truncate tabular-nums">
                                {age !== null ? `${age} años` : 'Sin fecha nac.'}
                                {player.bloodType !== 'No especificado' && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span className="font-mono text-[#BFD9FA]">{player.bloodType}</span>
                                  </>
                                )}
                                {player.allergies?.trim() && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span>Alergia cargada</span>
                                  </>
                                )}
                                {clearance.status === 'expired' && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span className="text-rose-300">Apto vencido</span>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Right: Alert indicator + Chevron */}
                            <div className="flex items-center gap-2 shrink-0">
                              {player.medicalAlertLevel === 'critica' && (
                                <span
                                  title="Alerta médica crítica"
                                  className="inline-flex items-center gap-1 text-xs font-medium text-rose-300"
                                >
                                  <AlertOctagon className="w-4 h-4" />
                                  <span className="hidden sm:inline">Crítica</span>
                                </span>
                              )}
                              {player.medicalAlertLevel === 'atencion' && (
                                <span
                                  title="Atención médica"
                                  className="inline-flex items-center gap-1 text-xs font-medium text-amber-300"
                                >
                                  <AlertTriangle className="w-4 h-4" />
                                  <span className="hidden sm:inline">Atención</span>
                                </span>
                              )}
                              <ChevronRight className="w-5 h-5 text-[#6D84A5]" />
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : activeClub ? (
              /* LEVEL 2: Club Categories List */
              <div className="space-y-5">
                <div className="flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedClubId(null)}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl px-2 text-sm font-medium text-[#9FB4D0] hover:bg-[#111C30] hover:text-white transition"
                  >
                    <ArrowLeft className="w-5 h-5" />
                    <span>Mis equipos</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openClubAccess(activeClub)}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-[#2A4268] bg-[#111C30] px-3.5 text-xs font-medium text-[#DCEBFF] hover:bg-[#182740]"
                  >
                    <KeyRound className="w-4 h-4 text-[#7DD3FC]" />
                    <span>Código y entrenadores</span>
                  </button>
                </div>

                <div className="flex items-center gap-4">
                  <ClubLogoDisplay
                    logoPreset={activeClub.logoPreset}
                    logoData={activeClub.logoData}
                    name={activeClub.name}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F1F6FC] truncate">
                      {activeClub.name}
                    </h1>
                    <div className="mt-1 text-xs text-[#8BA3C4] tabular-nums">
                      {activeClub.city ? `${activeClub.city} · ` : ''}
                      {(activeBundle?.categories || []).length} categorías ·{' '}
                      {(activeBundle?.players || []).length} jugadoras
                    </div>
                  </div>
                </div>

                {/* Add Category Button + Pending Family Submissions Inbox + Offline Travel Pack */}
                <div className="space-y-2.5">
                  <button
                    type="button"
                    disabled={isOfflineFallback}
                    onClick={() => {
                      setEditingCategory(null);
                      setShowCategoryModal(true);
                    }}
                    className="w-full min-h-[56px] flex items-center justify-center gap-2.5 rounded-2xl bg-[#DCEBFF] px-5 text-sm sm:text-base font-semibold text-[#07111F] transition hover:bg-white active:scale-[0.99] disabled:opacity-50"
                  >
                    <Plus className="w-5 h-5" />
                    Añadir categoría
                  </button>

                  <button
                    type="button"
                    disabled={isOfflineFallback}
                    onClick={() => setShowPendingModal(true)}
                    className={`w-full min-h-[48px] flex items-center justify-between gap-3 rounded-xl border px-4 text-sm font-medium transition disabled:opacity-50 ${
                      (activeBundle?.pendingCount || 0) > 0
                        ? 'border-sky-400/45 bg-sky-500/12 text-[#F1F6FC] hover:bg-sky-500/18'
                        : 'border-[#1E3150] bg-[#0D1628] text-[#BFD9FA] hover:bg-[#132037]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-2">
                      <Inbox className="w-4 h-4 text-[#7DD3FC]" />
                      <span>Fichas pendientes de revisión</span>
                    </span>
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#7DD3FC]">
                      {activeBundle?.pendingCount || 0}
                    </span>
                  </button>

                  {(() => {
                    const clubTravel = travelSummary.clubs.find((c) => c.clubId === activeClub.id);
                    return (
                      <button
                        type="button"
                        onClick={() => setTravelModalTarget({ club: activeClub, category: null })}
                        className={`w-full min-h-[48px] flex items-center justify-between gap-3 rounded-xl border px-4 text-sm font-medium transition ${
                          clubTravel
                            ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/15'
                            : 'border-[#1E3150] bg-[#0D1628] text-[#BFD9FA] hover:bg-[#132037]'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <WifiOff
                            className={`w-4 h-4 shrink-0 ${
                              clubTravel ? 'text-emerald-300' : 'text-[#7DD3FC]'
                            }`}
                          />
                          <span className="truncate">
                            {clubTravel
                              ? 'Equipo listo para viaje sin conexión'
                              : 'Viaje sin conexión (todo el equipo)'}
                          </span>
                        </span>
                        <span className="font-mono tabular-nums text-xs font-semibold shrink-0">
                          {clubTravel ? formatBytes(clubTravel.totalBytes) : 'Descargar'}
                        </span>
                      </button>
                    );
                  })()}
                </div>

                {/* Categories Vertical List */}
                {(activeBundle?.categories || []).length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#2A4268] bg-[#0B1322] p-8 text-center">
                    <Layers className="w-8 h-8 text-[#6D84A5] mx-auto" />
                    <p className="mt-3 text-sm text-[#9FB4D0]">
                      Todavía no creaste categorías para {activeClub.name}.
                    </p>
                    <p className="mt-1 text-xs text-[#6D84A5]">
                      Agregá divisiones como U8 Mini, U10 Premini, U12 o Primera.
                    </p>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {(activeBundle?.categories || []).map((cat) => {
                      const catPlayers = (activeBundle?.players || []).filter(
                        (p) => p.categoryId === cat.id
                      );
                      const critCount = catPlayers.filter(
                        (p) => p.medicalAlertLevel === 'critica'
                      ).length;

                      return (
                        <li key={cat.id} className="flex items-stretch gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedCategoryId(cat.id)}
                            className="flex-1 min-h-[76px] flex items-center justify-between gap-4 rounded-2xl border border-[#1E3150] bg-[#0D1628] px-5 py-3.5 text-left transition hover:border-[#324D78] hover:bg-[#132037] active:scale-[0.99]"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="font-display text-lg font-semibold text-[#F1F6FC] truncate">
                                {cat.name}
                              </div>
                              <div className="mt-0.5 text-xs text-[#8BA3C4] tabular-nums">
                                <span>{cat.gender}</span>
                                {cat.ageRange && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span>{cat.ageRange}</span>
                                  </>
                                )}
                                <span aria-hidden="true"> · </span>
                                <span>
                                  {catPlayers.length}{' '}
                                  {catPlayers.length === 1 ? 'integrante' : 'integrantes'}
                                </span>
                                {critCount > 0 && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span className="text-rose-300 font-medium">
                                      {critCount} alerta crítica
                                    </span>
                                  </>
                                )}
                                {(() => {
                                  const catTravel = travelSummary.clubs
                                    .find((c) => c.clubId === activeClub.id)
                                    ?.categories.find((c) => c.categoryId === cat.id);
                                  if (!catTravel) return null;
                                  return (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className="text-emerald-300 font-medium">
                                        Sin conexión ({formatBytes(catTravel.byteSize)})
                                      </span>
                                    </>
                                  );
                                })()}
                              </div>
                            </div>
                            <ChevronRight className="w-5 h-5 text-[#6D84A5] shrink-0" />
                          </button>

                          {!isOfflineFallback && (
                            <div className="flex flex-col gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCategory(cat);
                                  setShowCategoryModal(true);
                                }}
                                aria-label={`Editar ${cat.name}`}
                                className="flex-1 min-w-[44px] flex items-center justify-center rounded-xl border border-[#1E3150] bg-[#0D1628] text-[#8BA3C4] hover:text-white hover:bg-[#16243B]"
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCategory(cat)}
                                aria-label={`Eliminar ${cat.name}`}
                                className="flex-1 min-w-[44px] flex items-center justify-center rounded-xl border border-[#1E3150] bg-[#0D1628] text-[#8BA3C4] hover:text-rose-300 hover:bg-rose-500/10"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            ) : (
              /* LEVEL 1: Clubs / Teams Home List */
              <div className="space-y-5">
                <div className="flex items-end justify-between gap-4 pt-1">
                  <div>
                    <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F1F6FC]">
                      Mis equipos
                    </h1>
                    <p className="mt-1 text-sm text-[#8BA3C4]">
                      Elegí tu club para ver categorías y fichas médicas compartidas.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={loadingData}
                    onClick={() => refreshAll(user.uid)}
                    aria-label="Actualizar datos"
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-[#1E3150] bg-[#0D1628] text-[#9FB4D0] hover:text-white hover:bg-[#16243B] shrink-0"
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingData ? 'animate-spin' : ''}`} />
                  </button>
                </div>

                {/* Main Add Team Button (prominent below search bar as requested!) */}
                <button
                  type="button"
                  disabled={isOfflineFallback}
                  onClick={() => {
                    setEditingClub(null);
                    setShowCreateClub(true);
                  }}
                  className="w-full min-h-[60px] flex items-center justify-center gap-2.5 rounded-2xl bg-[#DCEBFF] px-5 text-base font-semibold text-[#07111F] transition hover:bg-white active:scale-[0.99] disabled:opacity-50"
                >
                  <Plus className="w-5 h-5" />
                  Añadir equipo
                </button>

                {/* Clubs Vertical List with Large Horizontal Buttons */}
                {loadingData && clubs.length === 0 ? (
                  <div className="py-12 flex flex-col items-center justify-center gap-3 text-[#8BA3C4]">
                    <Loader2 className="w-6 h-6 animate-spin text-[#7DD3FC]" />
                    <span className="text-sm">Cargando tus clubes…</span>
                  </div>
                ) : clubs.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[#2A4268] bg-[#0B1322] p-8 text-center space-y-4">
                    <Shield className="w-9 h-9 text-[#7DD3FC] mx-auto" />
                    <div>
                      <p className="text-base font-medium text-[#F1F6FC]">
                        Todavía no tenés equipos cargados
                      </p>
                      <p className="mt-1 text-sm text-[#8BA3C4] max-w-md mx-auto">
                        Creá tu club para generar su código de acceso privado o ingresá el código que te compartió otro entrenador.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowJoinClub(true)}
                      className="min-h-[46px] inline-flex items-center gap-2 rounded-xl border border-[#2A4268] bg-[#111C30] px-5 text-sm font-medium text-[#DCEBFF] hover:bg-[#182740]"
                    >
                      <KeyRound className="w-4 h-4 text-[#7DD3FC]" />
                      Ya tengo un código de club
                    </button>
                  </div>
                ) : (
                  <ul className="space-y-3">
                    {clubs.map((club) => {
                      const b = bundles[club.id] || { categories: [], players: [], pendingCount: 0 };
                      const critCount = b.players.filter(
                        (p) => p.medicalAlertLevel === 'critica'
                      ).length;
                      return (
                        <li key={club.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedClubId(club.id);
                              setSelectedCategoryId(null);
                              setSelectedPlayerId(null);
                            }}
                            className="w-full min-h-[88px] flex items-center gap-4 rounded-2xl border border-[#1E3150] bg-[#0D1628] px-4 py-3.5 text-left transition hover:border-[#324D78] hover:bg-[#132037] active:scale-[0.99]"
                          >
                            {/* Left: Team Logo */}
                            <ClubLogoDisplay
                              logoPreset={club.logoPreset}
                              logoData={club.logoData}
                              name={club.name}
                              size="md"
                            />

                            {/* Center: Team Name */}
                            <div className="min-w-0 flex-1 text-center sm:text-left">
                              <div className="font-display text-lg sm:text-xl font-semibold text-[#F1F6FC] truncate">
                                {club.name}
                              </div>
                              <div className="mt-1 text-xs text-[#8BA3C4] tabular-nums truncate">
                                <span>{b.categories.length} categorías</span>
                                <span aria-hidden="true"> · </span>
                                <span>{b.players.length} jugadoras</span>
                                {b.pendingCount > 0 && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span className="text-[#7DD3FC] font-medium">
                                      {b.pendingCount} {b.pendingCount === 1 ? 'pendiente' : 'pendientes'}
                                    </span>
                                  </>
                                )}
                                {critCount > 0 && (
                                  <>
                                    <span aria-hidden="true"> · </span>
                                    <span className="text-rose-300 font-medium">
                                      {critCount} {critCount === 1 ? 'alerta crítica' : 'alertas críticas'}
                                    </span>
                                  </>
                                )}
                                {(() => {
                                  const ct = travelSummary.clubs.find((c) => c.clubId === club.id);
                                  if (!ct) return null;
                                  return (
                                    <>
                                      <span aria-hidden="true"> · </span>
                                      <span className="text-emerald-300 font-medium">
                                        Sin conexión ({formatBytes(ct.totalBytes)})
                                      </span>
                                    </>
                                  );
                                })()}
                              </div>
                            </div>

                            <ChevronRight className="w-5 h-5 text-[#6D84A5] shrink-0" />
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB: ALERTAS MÉDICAS */}
        {tab === 'alerts' && (
          <AlertsView
            items={allPlayersWithMeta}
            dueReminders={dueReminders}
            onSelectPlayer={handleSelectSearchResult}
            onOpenCategoryReminders={(clubId, categoryId) => {
              setTab('teams');
              setSelectedClubId(clubId);
              setSelectedCategoryId(categoryId);
              setSelectedPlayerId(null);
              setShowRemindersModal(true);
            }}
          />
        )}

        {/* TAB: CUENTA */}
        {tab === 'account' && (
          <div className="max-w-xl space-y-6 pb-8">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#F1F6FC]">
                Mi cuenta
              </h1>
              <p className="mt-1 text-sm text-[#8BA3C4]">
                Gestioná tus datos de entrenador, instalación móvil y acceso a clubes.
              </p>
            </div>

            <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5 space-y-4">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-2xl overflow-hidden border border-[#2A4268] bg-[#16243B] flex items-center justify-center text-lg font-semibold text-[#DCEBFF] shrink-0">
                  {user.photoURL ? (
                    <img
                      src={user.photoURL}
                      alt={profile?.displayName || 'Perfil'}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    getInitials(profile?.displayName || 'E')
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="font-display text-lg font-semibold truncate">
                    {profile?.displayName || 'Entrenador/a'}
                  </div>
                  <div className="text-xs text-[#8BA3C4] truncate">
                    {formatUserAccountLabel(user, profile?.username)}
                  </div>
                </div>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!editingName.trim()) return;
                  setSavingName(true);
                  try {
                    await updateUserDisplayName(user.uid, editingName.trim());
                    setProfile((prev) =>
                      prev ? { ...prev, displayName: editingName.trim() } : prev
                    );
                    showToast('Nombre actualizado.');
                  } catch (err) {
                    showToast(getFriendlyFirebaseError(err), 'error');
                  } finally {
                    setSavingName(false);
                  }
                }}
                className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-[#1A2A45]"
              >
                <input
                  type="text"
                  value={editingName}
                  onChange={(e) => setEditingName(e.target.value)}
                  placeholder="Tu nombre visible"
                  maxLength={80}
                  className="flex-1 min-h-[46px] rounded-xl border border-[#223554] bg-[#070D18] px-3.5 text-sm text-[#F1F6FC] focus:border-[#7DD3FC] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingName}
                  className="min-h-[46px] rounded-xl bg-[#DCEBFF] px-5 text-sm font-semibold text-[#07111F] hover:bg-white disabled:opacity-60"
                >
                  {savingName ? 'Guardando…' : 'Guardar nombre'}
                </button>
              </form>
            </section>

            {/* Quick Join Club & Install PWA */}
            <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5 space-y-3">
              <h2 className="font-display text-base font-semibold text-[#DCEBFF]">
                Acceso rápido
              </h2>
              <button
                type="button"
                onClick={() => setShowJoinClub(true)}
                className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-[#2A4268] bg-[#111C30] text-sm font-medium text-[#DCEBFF] hover:bg-[#182740]"
              >
                <KeyRound className="w-4 h-4 text-[#7DD3FC]" />
                Unirme a otro club con código
              </button>
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => setShowPremiumModal(true)}
                className={`w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl border text-sm font-medium transition ${
                  isPremium
                    ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-100 hover:bg-emerald-500/15'
                    : 'border-amber-400/35 bg-amber-400/12 text-amber-100 hover:bg-amber-400/20'
                }`}
              >
                <Crown
                  className={`w-4 h-4 ${isPremium ? 'text-emerald-300' : 'text-amber-300'}`}
                />
                <span>
                  {isPremium ? 'Premium activo (Sin anuncios)' : 'Pasar a Premium (Sin anuncios)'}
                </span>
              </button>
            </section>

            {/* Offline Travel Pack Storage Management */}
            <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="font-display text-base font-semibold text-[#DCEBFF] flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-[#7DD3FC]" />
                    Datos de viaje guardados en este teléfono
                  </h2>
                  <p className="mt-1 text-xs text-[#8BA3C4] leading-relaxed">
                    Safe Team no guarda fichas automáticamente al abrirlas. Solo se almacenan los equipos o categorías que descargues manualmente antes de un viaje.
                  </p>
                </div>
                {travelSummary.totalBytes > 0 && (
                  <span className="font-mono text-xs font-semibold text-emerald-300 tabular-nums shrink-0">
                    {formatBytes(travelSummary.totalBytes)}
                  </span>
                )}
              </div>

              {travelSummary.clubs.length === 0 ? (
                <div className="rounded-xl border border-[#1A2A45] bg-[#091222] px-4 py-3.5 text-xs text-[#8BA3C4]">
                  No hay fichas médicas guardadas en este teléfono en este momento (0 KB).
                </div>
              ) : (
                <div className="space-y-3">
                  {travelSummary.clubs.map((ct) => (
                    <div
                      key={ct.clubId}
                      className="rounded-xl border border-[#1E3150] bg-[#091222] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-[#F1F6FC] truncate">
                            {ct.clubName}
                          </div>
                          <div className="text-[11px] text-[#8BA3C4] tabular-nums">
                            {ct.playerCount} {ct.playerCount === 1 ? 'ficha' : 'fichas'}
                            {ct.docCount > 0 ? ` · ${ct.docCount} adjuntos` : ''}
                            {' · '}
                            {formatBytes(ct.totalBytes)} · {formatTravelDateTime(ct.savedAt)}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={clearingTravel}
                          onClick={async () => {
                            setClearingTravel(true);
                            try {
                              await deleteClubTravelPack(user.uid, ct.clubId);
                              await refreshTravelSummary(user.uid);
                              if (isOfflineFallback) {
                                await applyOfflineFallback(user.uid);
                              }
                              showToast(`Se borraron los datos locales de ${ct.clubName}.`);
                            } finally {
                              setClearingTravel(false);
                            }
                          }}
                          aria-label={`Borrar datos locales de ${ct.clubName}`}
                          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-rose-500/25 text-rose-300 hover:bg-rose-500/15 shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="space-y-1.5 border-t border-[#16243B] pt-2">
                        {ct.categories.map((cat) => (
                          <div
                            key={`${cat.clubId}::${cat.categoryId}`}
                            className="flex items-center justify-between gap-2 text-xs text-[#9FB4D0]"
                          >
                            <span className="truncate">
                              {cat.categoryName} ·{' '}
                              <span className="font-mono tabular-nums text-[#BFD9FA]">
                                {formatBytes(cat.byteSize)}
                              </span>
                            </span>
                            <button
                              type="button"
                              disabled={clearingTravel}
                              onClick={async () => {
                                setClearingTravel(true);
                                try {
                                  await deleteCategoryTravelPack(
                                    user.uid,
                                    cat.clubId,
                                    cat.categoryId
                                  );
                                  await refreshTravelSummary(user.uid);
                                  if (isOfflineFallback) {
                                    await applyOfflineFallback(user.uid);
                                  }
                                  showToast(`Se borraron los datos locales de ${cat.categoryName}.`);
                                } finally {
                                  setClearingTravel(false);
                                }
                              }}
                              className="text-[11px] text-rose-300/90 hover:text-rose-200 px-2 py-1 rounded-md hover:bg-rose-500/10 shrink-0"
                            >
                              Borrar
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    disabled={clearingTravel}
                    onClick={async () => {
                      setClearingTravel(true);
                      try {
                        await clearAllTravelPacks(user.uid);
                        await refreshTravelSummary(user.uid);
                        if (isOfflineFallback) {
                          await applyOfflineFallback(user.uid);
                        }
                        showToast('Se borraron todos los datos de viaje de este teléfono.');
                      } finally {
                        setClearingTravel(false);
                      }
                    }}
                    className="w-full min-h-[46px] flex items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 text-xs sm:text-sm font-medium text-rose-200 hover:bg-rose-500/20 disabled:opacity-50"
                  >
                    {clearingTravel ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Trash2 className="w-4 h-4" />
                    )}
                    Borrar todos los datos de viaje ({formatBytes(travelSummary.totalBytes)})
                  </button>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-[#1E3150] bg-[#0D1628] p-5">
              <h2 className="font-display text-base font-semibold text-[#DCEBFF]">
                Privacidad y seguridad
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#9FB4D0]">
                Cada club está aislado mediante un código de acceso privado. Al cerrar sesión, cualquier paquete de viaje descargado en este teléfono se borra automáticamente.
              </p>
            </section>

            <button
              type="button"
              onClick={handleSignOut}
              className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 text-sm font-medium text-rose-200 hover:bg-rose-500/20"
            >
              <LogOut className="w-4 h-4" />
              Cerrar sesión
            </button>
          </div>
        )}
      </main>

      {/* Unified Bottom Dock: Mobile Nav stacked cleanly above Fixed Ad Banner (respects iPhone safe-area) */}
      <div className="fixed bottom-0 left-0 right-0 z-30">
        <nav
          aria-label="Navegación principal"
          className={`md:hidden border-t border-[#17253D] bg-[#070D18]/95 backdrop-blur-md ${
            showAdBanner ? '' : 'pb-safe'
          }`}
        >
          <div className="grid grid-cols-3 h-16">
            <button
              type="button"
              onClick={() => setTab('teams')}
              className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition ${
                tab === 'teams' ? 'text-[#DCEBFF]' : 'text-[#7389A9]'
              }`}
            >
              <Shield className="w-5 h-5" />
              <span className="text-[11px] font-medium">Equipos</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('alerts')}
              className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition ${
                tab === 'alerts' ? 'text-[#DCEBFF]' : 'text-[#7389A9]'
              }`}
            >
              <div className="relative">
                <Bell className="w-5 h-5" />
                {alertsBadgeCount > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[18px] h-[18px] rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white flex items-center justify-center tabular-nums">
                    {alertsBadgeCount}
                  </span>
                )}
              </div>
              <span className="text-[11px] font-medium">Alertas</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('account')}
              className={`flex flex-col items-center justify-center gap-1 min-h-[44px] transition ${
                tab === 'account' ? 'text-[#DCEBFF]' : 'text-[#7389A9]'
              }`}
            >
              <UserIcon className="w-5 h-5" />
              <span className="text-[11px] font-medium">Cuenta</span>
            </button>
          </div>
        </nav>

        {showAdBanner && <AdBannerSlot onOpenPremium={() => setShowPremiumModal(true)} />}
      </div>

      {/* Modals */}
      {showCreateClub && (
        <CreateClubModal
          editingClub={editingClub}
          onClose={() => {
            setShowCreateClub(false);
            setEditingClub(null);
          }}
          onCreate={handleCreateOrUpdateClub}
        />
      )}

      {showJoinClub && (
        <JoinClubModal onClose={() => setShowJoinClub(false)} onJoin={handleJoinClub} />
      )}

      {clubAccessTarget && (
        <ClubAccessModal
          club={clubAccessTarget}
          members={clubMembers}
          currentUserId={user.uid}
          isOwner={clubAccessTarget.ownerId === user.uid}
          onClose={() => setClubAccessTarget(null)}
          onEditClub={() => {
            setEditingClub(clubAccessTarget);
            setShowCreateClub(true);
          }}
          onRemoveMember={async (uid) => {
            await removeClubMember(clubAccessTarget.id, uid);
            setClubMembers((prev) => prev.filter((m) => m.userId !== uid));
            showToast('Se revocó el acceso del entrenador.');
          }}
          onLeaveClub={async () => {
            await leaveClub(clubAccessTarget.id);
            setClubAccessTarget(null);
            setSelectedClubId(null);
            setSelectedCategoryId(null);
            setSelectedPlayerId(null);
            await refreshAll(user.uid);
            showToast('Saliste del club.');
          }}
        />
      )}

      {showCategoryModal && activeClub && (
        <CategoryModal
          editingCategory={editingCategory}
          onClose={() => {
            setShowCategoryModal(false);
            setEditingCategory(null);
          }}
          onSave={handleSaveCategory}
        />
      )}

      {showPlayerModal && activeClub && activeBundle && (
        <PlayerFormModal
          categories={activeBundle.categories}
          defaultCategoryId={activeCategory?.id || activeBundle.categories[0]?.id || ''}
          editingPlayer={editingPlayer}
          onClose={() => {
            setShowPlayerModal(false);
            setEditingPlayer(null);
          }}
          onSave={handleSavePlayer}
        />
      )}

      {showPendingModal && activeClub && activeBundle && (
        <PendingSubmissionsModal
          club={activeClub}
          categories={activeBundle.categories}
          players={activeBundle.players}
          onClose={() => setShowPendingModal(false)}
          onApproved={(savedPlayer) => {
            setBundles((prev) => {
              const cur = prev[activeClub.id] || { categories: [], players: [], pendingCount: 0 };
              const exists = cur.players.some((p) => p.id === savedPlayer.id);
              const nextPlayers = exists
                ? cur.players.map((p) => (p.id === savedPlayer.id ? savedPlayer : p))
                : [...cur.players, savedPlayer];
              return {
                ...prev,
                [activeClub.id]: {
                  ...cur,
                  players: nextPlayers,
                },
              };
            });
            showToast(`Ficha de ${savedPlayer.lastName}, ${savedPlayer.firstName} aprobada.`);
          }}
          onCountChange={(count) => {
            setBundles((prev) => {
              const cur = prev[activeClub.id];
              if (!cur || cur.pendingCount === count) return prev;
              return {
                ...prev,
                [activeClub.id]: {
                  ...cur,
                  pendingCount: count,
                },
              };
            });
          }}
        />
      )}

      {showInviteQR && activeClub && activeCategory && (
        <InviteQRModal
          club={activeClub}
          category={activeCategory}
          onClose={() => setShowInviteQR(false)}
        />
      )}

      {showRemindersModal && activeClub && activeCategory && (
        <RemindersModal
          club={activeClub}
          category={activeCategory}
          players={categoryPlayersSorted}
          onClose={() => setShowRemindersModal(false)}
          onCategoryUpdated={(updated) => {
            setBundles((prev) => {
              const cur = prev[activeClub.id];
              if (!cur) return prev;
              return {
                ...prev,
                [activeClub.id]: {
                  ...cur,
                  categories: cur.categories.map((c) => (c.id === updated.id ? updated : c)),
                },
              };
            });
            showToast('Recordatorio anual actualizado.');
          }}
        />
      )}

      {travelModalTarget && (
        <TravelPackModal
          ownerUid={user.uid}
          club={travelModalTarget.club}
          category={travelModalTarget.category || null}
          categories={bundles[travelModalTarget.club.id]?.categories || []}
          players={bundles[travelModalTarget.club.id]?.players || []}
          existingClubSummary={
            travelSummary.clubs.find((c) => c.clubId === travelModalTarget.club.id) || null
          }
          existingCategorySummary={
            travelModalTarget.category
              ? travelSummary.clubs
                  .find((c) => c.clubId === travelModalTarget.club.id)
                  ?.categories.find((c) => c.categoryId === travelModalTarget.category?.id) || null
              : null
          }
          isOffline={isOfflineFallback || (typeof navigator !== 'undefined' && !navigator.onLine)}
          onClose={() => setTravelModalTarget(null)}
          onUpdated={async () => {
            await refreshTravelSummary(user.uid);
            if (isOfflineFallback) {
              await applyOfflineFallback(user.uid);
            }
          }}
        />
      )}

      {showPremiumModal && (
        <PremiumModal
          premium={premium}
          onActivate={(last4) => {
            activatePremium(last4);
            showToast('¡Premium activado! Anuncios desactivados en este dispositivo.');
          }}
          onDeactivate={() => {
            deactivatePremium();
            showToast('Se quitó la clave Premium de este dispositivo.');
          }}
          onClose={() => setShowPremiumModal(false)}
        />
      )}

      <IOSInstallPromptBanner hasAdBanner={showAdBanner} />
      <OfflineBanner hasAdBanner={showAdBanner} />
    </div>
  );
}
