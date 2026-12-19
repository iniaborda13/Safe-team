import { listPlayerDocuments } from '@/src/services/firestoreService';
import type { Category, Club, Player, PlayerDocument } from '@/src/types/models';

const DB_NAME = 'safe-team-travel-v1';
const DB_VERSION = 1;

const STORE_CLUBS = 'clubs';
const STORE_CATEGORIES = 'categories';
const STORE_PLAYERS = 'players';
const STORE_DOCUMENTS = 'documents';

export interface StoredClubEntry {
  clubId: string;
  ownerUid: string;
  club: Club;
  savedAt: number;
}

export interface StoredCategoryEntry {
  key: string; // `${clubId}::${categoryId}`
  ownerUid: string;
  clubId: string;
  categoryId: string;
  category: Category;
  savedAt: number;
  includeDocs: boolean;
  playerCount: number;
  docCount: number;
  byteSize: number;
}

export interface StoredPlayerEntry {
  key: string; // `${clubId}::${playerId}`
  ownerUid: string;
  clubId: string;
  categoryId: string;
  player: Player;
  savedAt: number;
  byteSize: number;
}

export interface StoredDocumentEntry {
  key: string; // `${clubId}::${playerId}::${docId}`
  ownerUid: string;
  clubId: string;
  categoryId: string;
  playerId: string;
  doc: PlayerDocument;
  savedAt: number;
  byteSize: number;
}

export interface CategoryTravelSummary {
  clubId: string;
  categoryId: string;
  categoryName: string;
  savedAt: number;
  includeDocs: boolean;
  playerCount: number;
  docCount: number;
  byteSize: number;
}

export interface ClubTravelSummary {
  clubId: string;
  clubName: string;
  totalBytes: number;
  playerCount: number;
  docCount: number;
  savedAt: number;
  categories: CategoryTravelSummary[];
}

export interface TravelPackSummary {
  totalBytes: number;
  totalPlayers: number;
  totalDocs: number;
  clubs: ClubTravelSummary[];
}

export interface TravelDownloadProgress {
  phase: 'players' | 'documents' | 'saving';
  current: number;
  total: number;
  label: string;
}

export function isIndexedDBSupported(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openTravelDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDBSupported()) {
      reject(new Error('Este navegador no admite almacenamiento sin conexión.'));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_CLUBS)) {
        const s = db.createObjectStore(STORE_CLUBS, { keyPath: 'clubId' });
        s.createIndex('ownerUid', 'ownerUid', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_CATEGORIES)) {
        const s = db.createObjectStore(STORE_CATEGORIES, { keyPath: 'key' });
        s.createIndex('ownerUid', 'ownerUid', { unique: false });
        s.createIndex('clubId', 'clubId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PLAYERS)) {
        const s = db.createObjectStore(STORE_PLAYERS, { keyPath: 'key' });
        s.createIndex('ownerUid', 'ownerUid', { unique: false });
        s.createIndex('clubId', 'clubId', { unique: false });
        s.createIndex('clubCat', ['clubId', 'categoryId'], { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_DOCUMENTS)) {
        const s = db.createObjectStore(STORE_DOCUMENTS, { keyPath: 'key' });
        s.createIndex('ownerUid', 'ownerUid', { unique: false });
        s.createIndex('clubId', 'clubId', { unique: false });
        s.createIndex('clubCat', ['clubId', 'categoryId'], { unique: false });
        s.createIndex('clubPlayer', ['clubId', 'playerId'], { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('No se pudo abrir el almacenamiento local.'));
  });
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Error de almacenamiento local.'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('No se pudo completar la operación local.'));
    tx.onabort = () => reject(tx.error || new Error('Operación local cancelada.'));
  });
}

function estimateJsonBytes(value: unknown): number {
  try {
    return new Blob([JSON.stringify(value)]).size;
  } catch {
    return 0;
  }
}

/**
 * Strips non-serializable Firestore Timestamp instances so records store cleanly in IndexedDB.
 */
function stripTimestamps<T extends Record<string, unknown>>(obj: T): T {
  const clone: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'createdAt' || k === 'updatedAt' || k === 'joinedAt' || k === 'reviewedAt') {
      continue;
    }
    clone[k] = v;
  }
  return clone as T;
}

/**
 * Re-compresses an image data URL via canvas to a compact JPEG version so travel packs
 * fit comfortably even on phones with very limited storage.
 */
async function recompressImageDataUrl(
  dataUrl: string,
  maxDimension: number,
  quality: number
): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return dataUrl;
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('No se pudo leer la imagen.'));
      el.src = dataUrl;
    });

    let { width, height } = img;
    if (width <= 0 || height <= 0) return dataUrl;

    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.max(1, Math.round((height * maxDimension) / width));
        width = maxDimension;
      } else {
        width = Math.max(1, Math.round((width * maxDimension) / height));
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const compressed = canvas.toDataURL('image/jpeg', quality);
    // Keep whichever is smaller
    return compressed.length < dataUrl.length ? compressed : dataUrl;
  } catch {
    return dataUrl;
  }
}

export async function getDeviceStorageEstimate(): Promise<{
  usageBytes: number;
  quotaBytes: number;
} | null> {
  try {
    if (navigator.storage && typeof navigator.storage.estimate === 'function') {
      const est = await navigator.storage.estimate();
      if (typeof est.usage === 'number' && typeof est.quota === 'number') {
        return { usageBytes: est.usage, quotaBytes: est.quota };
      }
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * Explicitly downloads and compresses a travel pack for the selected categories of a club.
 * Never called automatically when browsing.
 */
export async function saveTravelPack(params: {
  ownerUid: string;
  club: Club;
  categories: Category[];
  players: Player[];
  includeDocs: boolean;
  onProgress?: (progress: TravelDownloadProgress) => void;
}): Promise<{ savedBytes: number; playerCount: number; docCount: number; skippedLargePdfs: number }> {
  const { ownerUid, club, categories, players, includeDocs, onProgress } = params;
  if (!ownerUid || categories.length === 0) {
    return { savedBytes: 0, playerCount: 0, docCount: 0, skippedLargePdfs: 0 };
  }

  const now = Date.now();
  const catIds = new Set(categories.map((c) => c.id));
  const targetPlayers = players.filter((p) => catIds.has(p.categoryId));

  // Compress club logo down for offline display
  const cleanClub = stripTimestamps(club as unknown as Record<string, unknown>) as unknown as Club;
  if (cleanClub.logoData?.startsWith('data:image/')) {
    cleanClub.logoData = await recompressImageDataUrl(cleanClub.logoData, 128, 0.55);
  }

  // Prepare ultra-compact player entries (96px JPEG thumbnail avatars ~2-4 KB)
  const playerEntries: StoredPlayerEntry[] = [];
  for (let i = 0; i < targetPlayers.length; i++) {
    const p = targetPlayers[i];
    onProgress?.({
      phase: 'players',
      current: i + 1,
      total: targetPlayers.length,
      label: `Comprimiendo fichas (${i + 1}/${targetPlayers.length})…`,
    });
    const cleanP = stripTimestamps(p as unknown as Record<string, unknown>) as unknown as Player;
    if (cleanP.avatarData?.startsWith('data:image/')) {
      cleanP.avatarData = await recompressImageDataUrl(cleanP.avatarData, 96, 0.5);
    }
    const byteSize = estimateJsonBytes(cleanP);
    playerEntries.push({
      key: `${club.id}::${p.id}`,
      ownerUid,
      clubId: club.id,
      categoryId: p.categoryId,
      player: cleanP,
      savedAt: now,
      byteSize,
    });
  }

  // Optionally fetch & compress attached DNI / medical sheets
  const docEntries: StoredDocumentEntry[] = [];
  let skippedLargePdfs = 0;
  if (includeDocs && targetPlayers.length > 0) {
    const batchSize = 3;
    let processed = 0;
    for (let i = 0; i < targetPlayers.length; i += batchSize) {
      const batch = targetPlayers.slice(i, i + batchSize);
      const results = await Promise.all(
        batch.map(async (p) => {
          try {
            const docs = await listPlayerDocuments(club.id, p.id);
            return { player: p, docs };
          } catch {
            return { player: p, docs: [] as PlayerDocument[] };
          }
        })
      );

      for (const { player, docs } of results) {
        for (const d of docs) {
          const cleanDoc = stripTimestamps(
            d as unknown as Record<string, unknown>
          ) as unknown as PlayerDocument;
          if (cleanDoc.mimeType.startsWith('image/') && cleanDoc.fileData.startsWith('data:image/')) {
            cleanDoc.fileData = await recompressImageDataUrl(cleanDoc.fileData, 900, 0.55);
            cleanDoc.mimeType = 'image/jpeg';
            cleanDoc.fileSize = Math.round(((cleanDoc.fileData.length - 23) * 3) / 4);
          } else if (cleanDoc.mimeType === 'application/pdf' && cleanDoc.fileData.length > 620000) {
            // Skip oversized PDFs (> ~450 KB raw) to avoid exhausting phone storage
            skippedLargePdfs += 1;
            continue;
          }
          const byteSize = estimateJsonBytes(cleanDoc);
          docEntries.push({
            key: `${club.id}::${player.id}::${d.id}`,
            ownerUid,
            clubId: club.id,
            categoryId: player.categoryId,
            playerId: player.id,
            doc: cleanDoc,
            savedAt: now,
            byteSize,
          });
        }
      }

      processed = Math.min(targetPlayers.length, i + batchSize);
      onProgress?.({
        phase: 'documents',
        current: processed,
        total: targetPlayers.length,
        label: `Descargando DNI y fichas médicas (${processed}/${targetPlayers.length})…`,
      });
    }
  }

  onProgress?.({
    phase: 'saving',
    current: 1,
    total: 1,
    label: 'Guardando paquete liviano en este teléfono…',
  });

  // Compute category entries with exact byte totals
  const catEntries: StoredCategoryEntry[] = categories.map((cat) => {
    const cleanCat = stripTimestamps(cat as unknown as Record<string, unknown>) as unknown as Category;
    const catPlayers = playerEntries.filter((pe) => pe.categoryId === cat.id);
    const catDocs = docEntries.filter((de) => de.categoryId === cat.id);
    const byteSize =
      estimateJsonBytes(cleanCat) +
      catPlayers.reduce((sum, pe) => sum + pe.byteSize, 0) +
      catDocs.reduce((sum, de) => sum + de.byteSize, 0);
    return {
      key: `${club.id}::${cat.id}`,
      ownerUid,
      clubId: club.id,
      categoryId: cat.id,
      category: cleanCat,
      savedAt: now,
      includeDocs,
      playerCount: catPlayers.length,
      docCount: catDocs.length,
      byteSize,
    };
  });

  // Write atomically, replacing only the selected categories (leaving other categories untouched)
  const db = await openTravelDB();
  try {
    const tx = db.transaction(
      [STORE_CLUBS, STORE_CATEGORIES, STORE_PLAYERS, STORE_DOCUMENTS],
      'readwrite'
    );
    const clubStore = tx.objectStore(STORE_CLUBS);
    const catStore = tx.objectStore(STORE_CATEGORIES);
    const playerStore = tx.objectStore(STORE_PLAYERS);
    const docStore = tx.objectStore(STORE_DOCUMENTS);

    const clubEntry: StoredClubEntry = {
      clubId: club.id,
      ownerUid,
      club: cleanClub,
      savedAt: now,
    };
    clubStore.put(clubEntry);

    // Clear previous records for just these categories before writing refreshed versions
    const playerCatIdx = playerStore.index('clubCat');
    const docCatIdx = docStore.index('clubCat');
    for (const cat of categories) {
      const range = IDBKeyRange.only([club.id, cat.id]);
      const oldPlayerKeys = await reqToPromise(playerCatIdx.getAllKeys(range));
      for (const k of oldPlayerKeys) playerStore.delete(k);
      const oldDocKeys = await reqToPromise(docCatIdx.getAllKeys(range));
      for (const k of oldDocKeys) docStore.delete(k);
    }

    for (const ce of catEntries) catStore.put(ce);
    for (const pe of playerEntries) playerStore.put(pe);
    for (const de of docEntries) docStore.put(de);

    await txDone(tx);
  } finally {
    db.close();
  }

  const totalBytes = catEntries.reduce((s, c) => s + c.byteSize, 0);
  return {
    savedBytes: totalBytes,
    playerCount: playerEntries.length,
    docCount: docEntries.length,
    skippedLargePdfs,
  };
}

export async function getTravelPackSummary(ownerUid: string): Promise<TravelPackSummary> {
  if (!ownerUid || !isIndexedDBSupported()) {
    return { totalBytes: 0, totalPlayers: 0, totalDocs: 0, clubs: [] };
  }
  const db = await openTravelDB();
  try {
    const tx = db.transaction([STORE_CLUBS, STORE_CATEGORIES], 'readonly');
    const clubsAll = (await reqToPromise(
      tx.objectStore(STORE_CLUBS).index('ownerUid').getAll(ownerUid)
    )) as StoredClubEntry[];
    const catsAll = (await reqToPromise(
      tx.objectStore(STORE_CATEGORIES).index('ownerUid').getAll(ownerUid)
    )) as StoredCategoryEntry[];
    await txDone(tx);

    const clubMap = new Map<string, ClubTravelSummary>();
    for (const c of clubsAll) {
      clubMap.set(c.clubId, {
        clubId: c.clubId,
        clubName: c.club.name,
        totalBytes: 0,
        playerCount: 0,
        docCount: 0,
        savedAt: c.savedAt,
        categories: [],
      });
    }

    for (const ce of catsAll) {
      const target = clubMap.get(ce.clubId);
      if (!target) continue;
      target.categories.push({
        clubId: ce.clubId,
        categoryId: ce.categoryId,
        categoryName: ce.category.name,
        savedAt: ce.savedAt,
        includeDocs: ce.includeDocs,
        playerCount: ce.playerCount,
        docCount: ce.docCount,
        byteSize: ce.byteSize,
      });
      target.totalBytes += ce.byteSize;
      target.playerCount += ce.playerCount;
      target.docCount += ce.docCount;
      target.savedAt = Math.max(target.savedAt, ce.savedAt);
    }

    const clubs = Array.from(clubMap.values())
      .filter((c) => c.categories.length > 0)
      .map((c) => ({
        ...c,
        categories: c.categories.sort((a, b) =>
          a.categoryName.localeCompare(b.categoryName, 'es', { numeric: true })
        ),
      }))
      .sort((a, b) => a.clubName.localeCompare(b.clubName, 'es'));

    return {
      totalBytes: clubs.reduce((s, c) => s + c.totalBytes, 0),
      totalPlayers: clubs.reduce((s, c) => s + c.playerCount, 0),
      totalDocs: clubs.reduce((s, c) => s + c.docCount, 0),
      clubs,
    };
  } catch {
    return { totalBytes: 0, totalPlayers: 0, totalDocs: 0, clubs: [] };
  } finally {
    db.close();
  }
}

export async function loadOfflineClubData(ownerUid: string): Promise<{
  clubs: Club[];
  bundles: Record<string, { categories: Category[]; players: Player[]; pendingCount: number }>;
}> {
  if (!ownerUid || !isIndexedDBSupported()) {
    return { clubs: [], bundles: {} };
  }
  const db = await openTravelDB();
  try {
    const tx = db.transaction([STORE_CLUBS, STORE_CATEGORIES, STORE_PLAYERS], 'readonly');
    const clubEntries = (await reqToPromise(
      tx.objectStore(STORE_CLUBS).index('ownerUid').getAll(ownerUid)
    )) as StoredClubEntry[];
    const catEntries = (await reqToPromise(
      tx.objectStore(STORE_CATEGORIES).index('ownerUid').getAll(ownerUid)
    )) as StoredCategoryEntry[];
    const playerEntries = (await reqToPromise(
      tx.objectStore(STORE_PLAYERS).index('ownerUid').getAll(ownerUid)
    )) as StoredPlayerEntry[];
    await txDone(tx);

    const clubs = clubEntries
      .map((c) => c.club)
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }));

    const bundles: Record<
      string,
      { categories: Category[]; players: Player[]; pendingCount: number }
    > = {};

    for (const c of clubs) {
      bundles[c.id] = {
        categories: catEntries
          .filter((ce) => ce.clubId === c.id)
          .map((ce) => ce.category)
          .sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true, sensitivity: 'base' })),
        players: playerEntries.filter((pe) => pe.clubId === c.id).map((pe) => pe.player),
        pendingCount: 0,
      };
    }

    return {
      clubs: clubs.filter((c) => (bundles[c.id]?.categories.length || 0) > 0),
      bundles,
    };
  } catch {
    return { clubs: [], bundles: {} };
  } finally {
    db.close();
  }
}

export async function getOfflinePlayerDocuments(
  ownerUid: string,
  clubId: string,
  playerId: string
): Promise<PlayerDocument[]> {
  if (!ownerUid || !isIndexedDBSupported()) return [];
  const db = await openTravelDB();
  try {
    const tx = db.transaction([STORE_DOCUMENTS], 'readonly');
    const idx = tx.objectStore(STORE_DOCUMENTS).index('clubPlayer');
    const entries = (await reqToPromise(
      idx.getAll(IDBKeyRange.only([clubId, playerId]))
    )) as StoredDocumentEntry[];
    await txDone(tx);
    return entries.filter((e) => e.ownerUid === ownerUid).map((e) => e.doc);
  } catch {
    return [];
  } finally {
    db.close();
  }
}

export async function deleteCategoryTravelPack(
  ownerUid: string,
  clubId: string,
  categoryId: string
): Promise<void> {
  if (!isIndexedDBSupported()) return;
  const db = await openTravelDB();
  try {
    const tx = db.transaction(
      [STORE_CLUBS, STORE_CATEGORIES, STORE_PLAYERS, STORE_DOCUMENTS],
      'readwrite'
    );
    const catStore = tx.objectStore(STORE_CATEGORIES);
    const playerStore = tx.objectStore(STORE_PLAYERS);
    const docStore = tx.objectStore(STORE_DOCUMENTS);
    const clubStore = tx.objectStore(STORE_CLUBS);

    const catKey = `${clubId}::${categoryId}`;
    const existingCat = (await reqToPromise(catStore.get(catKey))) as StoredCategoryEntry | undefined;
    if (existingCat && existingCat.ownerUid === ownerUid) {
      catStore.delete(catKey);
    }

    const range = IDBKeyRange.only([clubId, categoryId]);
    const pKeys = await reqToPromise(playerStore.index('clubCat').getAllKeys(range));
    for (const k of pKeys) playerStore.delete(k);

    const dKeys = await reqToPromise(docStore.index('clubCat').getAllKeys(range));
    for (const k of dKeys) docStore.delete(k);

    // If no categories remain for this club, remove the club shell too
    const remainingClubCats = (await reqToPromise(
      catStore.index('clubId').getAll(clubId)
    )) as StoredCategoryEntry[];
    if (remainingClubCats.filter((c) => c.ownerUid === ownerUid && c.key !== catKey).length === 0) {
      clubStore.delete(clubId);
    }

    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function deleteClubTravelPack(ownerUid: string, clubId: string): Promise<void> {
  if (!isIndexedDBSupported()) return;
  const db = await openTravelDB();
  try {
    const tx = db.transaction(
      [STORE_CLUBS, STORE_CATEGORIES, STORE_PLAYERS, STORE_DOCUMENTS],
      'readwrite'
    );
    const clubStore = tx.objectStore(STORE_CLUBS);
    const catStore = tx.objectStore(STORE_CATEGORIES);
    const playerStore = tx.objectStore(STORE_PLAYERS);
    const docStore = tx.objectStore(STORE_DOCUMENTS);

    const clubEntry = (await reqToPromise(clubStore.get(clubId))) as StoredClubEntry | undefined;
    if (!clubEntry || clubEntry.ownerUid === ownerUid) {
      clubStore.delete(clubId);
    }

    const catKeys = await reqToPromise(catStore.index('clubId').getAllKeys(clubId));
    for (const k of catKeys) catStore.delete(k);

    const pKeys = await reqToPromise(playerStore.index('clubId').getAllKeys(clubId));
    for (const k of pKeys) playerStore.delete(k);

    const dKeys = await reqToPromise(docStore.index('clubId').getAllKeys(clubId));
    for (const k of dKeys) docStore.delete(k);

    await txDone(tx);
  } finally {
    db.close();
  }
}

export async function clearAllTravelPacks(ownerUid?: string): Promise<void> {
  if (!isIndexedDBSupported()) return;
  const db = await openTravelDB();
  try {
    const tx = db.transaction(
      [STORE_CLUBS, STORE_CATEGORIES, STORE_PLAYERS, STORE_DOCUMENTS],
      'readwrite'
    );
    for (const storeName of [STORE_CLUBS, STORE_CATEGORIES, STORE_PLAYERS, STORE_DOCUMENTS]) {
      const store = tx.objectStore(storeName);
      if (!ownerUid) {
        store.clear();
      } else {
        const keys = await reqToPromise(store.index('ownerUid').getAllKeys(ownerUid));
        for (const k of keys) store.delete(k);
      }
    }
    await txDone(tx);
  } finally {
    db.close();
  }
}

export function formatTravelDateTime(timestamp: number): string {
  try {
    return new Intl.DateTimeFormat('es-AR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(timestamp));
  } catch {
    return '';
  }
}
