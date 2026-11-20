import { describe, it, expect, beforeEach, vi } from 'vitest';
import {
  saveDvirOffline,
  getPendingOfflineInspections,
  markDvirSynced,
  deleteOfflineDvir,
  getOfflineQueueStats,
  OfflineDvirRecord,
} from '../lib/offline-dvir-storage';

describe('offline-dvir-storage (PWA Offline-First IndexedDB)', () => {
  let mockStore: Map<string, OfflineDvirRecord>;

  beforeEach(() => {
    mockStore = new Map();

    const mockIDBDatabase = {
      transaction: vi.fn(() => ({
        objectStore: vi.fn(() => ({
          put: vi.fn((record: OfflineDvirRecord) => {
            mockStore.set(record.id, record);
            const req = { onsuccess: null as any, onerror: null as any };
            setTimeout(() => req.onsuccess?.({ target: { result: record.id } }), 0);
            return req;
          }),
          get: vi.fn((id: string) => {
            const req = { result: mockStore.get(id), onsuccess: null as any, onerror: null as any };
            setTimeout(() => req.onsuccess?.({ target: { result: req.result } }), 0);
            return req;
          }),
          getAll: vi.fn(() => {
            const req = { result: Array.from(mockStore.values()), onsuccess: null as any, onerror: null as any };
            setTimeout(() => req.onsuccess?.({ target: { result: req.result } }), 0);
            return req;
          }),
          delete: vi.fn((id: string) => {
            mockStore.delete(id);
            const req = { onsuccess: null as any, onerror: null as any };
            setTimeout(() => req.onsuccess?.({ target: { result: undefined } }), 0);
            return req;
          }),
          index: vi.fn(() => ({
            getAll: vi.fn((val: string) => {
              const matches = Array.from(mockStore.values()).filter((r) => r.syncStatus === val);
              const req = { result: matches, onsuccess: null as any, onerror: null as any };
              setTimeout(() => req.onsuccess?.({ target: { result: req.result } }), 0);
              return req;
            }),
          })),
        })),
      })),
      objectStoreNames: {
        contains: vi.fn(() => true),
      },
    };

    (globalThis as any).window = globalThis;
    const localStoreMap = new Map<string, string>();
    (globalThis as any).localStorage = {
      getItem: vi.fn((key: string) => localStoreMap.get(key) || null),
      setItem: vi.fn((key: string, val: string) => localStoreMap.set(key, String(val))),
      removeItem: vi.fn((key: string) => localStoreMap.delete(key)),
      clear: vi.fn(() => localStoreMap.clear()),
    };
    (globalThis as any).indexedDB = {
      open: vi.fn(() => {
        const req = {
          result: mockIDBDatabase,
          onsuccess: null as any,
          onerror: null as any,
          onupgradeneeded: null as any,
        };
        setTimeout(() => req.onsuccess?.({ target: { result: mockIDBDatabase } }), 0);
        return req;
      }),
    };
  });

  it('doit enregistrer une fiche DVIR en mode hors-ligne avec statut PENDING_OFFLINE', async () => {
    const record = await saveDvirOffline({
      assetId: 'ast-shacman-01',
      assetPlate: '01-104-16',
      driverId: 'drv-01',
      driverName: 'Mourad Belkacem',
      inspectionType: 'PRE_TRIP',
      odometerKm: 185400,
      items: [
        {
          code: 'BRAKES',
          label: 'Freinage ENACTA',
          category: 'BRAKES',
          status: 'PASS',
        },
      ],
      deviceTimestamp: '2026-11-04T07:30:00Z',
    });

    expect(record.id).toMatch(/^dvir-offline-/);
    expect(record.syncStatus).toBe('PENDING_OFFLINE');
    expect(record.assetPlate).toBe('01-104-16');

    const pending = await getPendingOfflineInspections();
    expect(pending).toHaveLength(1);
    expect(pending[0].id).toBe(record.id);
  });

  it('doit marquer une fiche comme SYNCED après confirmation réseau et purger les données PII sensibles', async () => {
    const record = await saveDvirOffline({
      assetId: 'ast-kerax-02',
      assetPlate: '16-118-09',
      driverId: 'drv-02',
      driverName: 'Karim Hadj',
      inspectionType: 'POST_TRIP',
      odometerKm: 210500,
      items: [],
      signatureBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA...',
      photosBase64: ['data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ...'],
      deviceTimestamp: '2026-11-04T18:00:00Z',
    });

    expect(record.signatureBase64).toBeDefined();
    expect(record.photosBase64).toHaveLength(1);

    await markDvirSynced(record.id);

    const pending = await getPendingOfflineInspections();
    expect(pending).toHaveLength(0);

    const stats = await getOfflineQueueStats();
    expect(stats.synced).toBe(1);
    expect(stats.pending).toBe(0);

    // Vérification de la purge PII stricte (Loi 18-07 ANPDP)
    const syncedRecord = mockStore.get(record.id);
    expect(syncedRecord?.signatureBase64).toBeUndefined();
    expect(syncedRecord?.photosBase64).toBeUndefined();
  });

  it('doit supprimer une inspection locale de la base IndexedDB', async () => {
    const record = await saveDvirOffline({
      assetId: 'ast-test-03',
      assetPlate: '31-200-14',
      driverId: 'drv-03',
      driverName: 'Samir Mécanicien',
      inspectionType: 'PRE_TRIP',
      odometerKm: 95000,
      items: [],
      deviceTimestamp: '2026-11-04T08:00:00Z',
    });

    await deleteOfflineDvir(record.id);
    const stats = await getOfflineQueueStats();
    expect(stats.total).toBe(0);
  });

  it('doit purger automatiquement les fiches synchronisées dépassant le TTL légal de 7 jours', async () => {
    const oldRecord = await saveDvirOffline({
      assetId: 'ast-old-01',
      assetPlate: '16-100-05',
      driverId: 'drv-01',
      driverName: 'Chauffeur Ancien',
      inspectionType: 'PRE_TRIP',
      odometerKm: 120000,
      items: [],
      deviceTimestamp: '2026-10-01T08:00:00Z',
    });

    await markDvirSynced(oldRecord.id);
    // Simuler un syncedAt vieux de 10 jours
    const stored = mockStore.get(oldRecord.id)!;
    stored.syncedAt = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000).toISOString();
    mockStore.set(oldRecord.id, stored);

    const { purgeExpiredOfflineInspections } = await import('../lib/offline-dvir-storage');
    const purged = await purgeExpiredOfflineInspections(7);
    expect(purged).toBe(1);
    expect(mockStore.has(oldRecord.id)).toBe(false);
  });

  it('persiste et récupère la locale d’inspection hors-ligne (PWA zone blanche)', async () => {
    const { setCachedOfflineLocale, getCachedOfflineLocale } = await import('../lib/offline-dvir-storage');

    setCachedOfflineLocale('ar');
    expect(getCachedOfflineLocale()).toBe('ar');

    setCachedOfflineLocale('en');
    expect(getCachedOfflineLocale()).toBe('en');

    setCachedOfflineLocale('fr');
    expect(getCachedOfflineLocale()).toBe('fr');
  });
});
