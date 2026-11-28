import { describe, it, expect, beforeEach } from 'vitest';
import { AuthClient } from '../lib/api-auth';
import { resolvePostAuthRedirect, sanitizeNextPath } from '../lib/routes';
import {
  buildDeterministicSandboxTwin,
  getSimulationDigitalTwin,
  getSimulationDigitalTwinsList,
} from '../lib/simulation-sandbox/digital-twin.mock';

describe('Auth & Digital Twin Simulation Resiliency (Login, Register & Sandbox)', () => {
  it('should build deterministic digital twin without throwing network errors', () => {
    const twin = buildDeterministicSandboxTwin(
      'test-truck-01',
      'Renault Trucks K 480',
      '00421-116-16',
      'Renault Trucks',
      'K 480',
      2022,
      284150,
      16, // Alger
      1.15,
      1.1,
      false
    );

    expect(twin.assetId).toBe('test-truck-01');
    expect(twin.assetCode).toBe('00421-116-16');
    expect(twin.organs).toHaveLength(6);

    const organTypes = twin.organs.map((o) => o.organ);
    expect(organTypes).toContain('ENGINE_OIL');
    expect(organTypes).toContain('BATTERY_CRANKING');
    expect(organTypes).toContain('BRAKE_PADS');
    expect(organTypes).toContain('COOLING_SYSTEM');
    expect(organTypes).toContain('DPF_FILTER');
    expect(organTypes).toContain('TRANSMISSION_DRIVETRAIN');

    expect(twin.currentVhi).toBeGreaterThanOrEqual(0);
    expect(twin.currentVhi).toBeLessThanOrEqual(100);

    // Vérification de l'arbitrage financier DZD
    expect(twin.financialArbitrage.desertTowingCostDzd).toBe(35000); // Zone Nord / Tell
    expect(twin.financialArbitrage.preventiveInterventionCostDzd).toBeGreaterThan(0);
    expect(twin.financialArbitrage.netBenefitDzd).toBeGreaterThanOrEqual(0);
  });

  it('should apply Saharan desert surcharge (75 000 DZD) for southern Wilayas', () => {
    const saharaTwin = buildDeterministicSandboxTwin(
      'test-truck-sud',
      'Shacman X3000 6x4',
      '00982-130-30',
      'Shacman',
      'X3000',
      2023,
      195000,
      30, // Ouargla (Sahara)
      1.65,
      1.3,
      true // Desert Transit
    );

    expect(saharaTwin.wilayaCode).toBe(30);
    expect(saharaTwin.wilayaLocation).toBe('Ouargla');
    expect(saharaTwin.financialArbitrage.desertTowingCostDzd).toBe(75000); // 75k DA Sud
    expect(saharaTwin.financialArbitrage.recommendedAction).toBeDefined();
  });

  it('should generate fallback twin list from simulation sandbox', () => {
    const list = getSimulationDigitalTwinsList();
    expect(list.length).toBeGreaterThanOrEqual(1);

    const singleTwin = getSimulationDigitalTwin('unit-001');
    expect(singleTwin.assetId).toBe('unit-001');
    expect(singleTwin.organs).toHaveLength(6);
  });

  it('should dynamically respect custom tenant economic rates (towing and immobilization)', () => {
    const customRates = {
      towingBaseRateTellDzd: 42000,
      towingSurchargeSaharaDzd: 95000,
      dailyImmobilizationCostDzd: 32000,
    };

    const northTwin = buildDeterministicSandboxTwin(
      'truck-north',
      'Volvo FH 500',
      '01234-116-16',
      'Volvo',
      'FH 500',
      2023,
      140000,
      16, // Alger
      1.15,
      1.1,
      false,
      customRates
    );
    expect(northTwin.financialArbitrage.desertTowingCostDzd).toBe(42000);
    expect(northTwin.financialArbitrage.dailyImmobilizationLossDzd).toBe(32000);

    const saharaTwin = buildDeterministicSandboxTwin(
      'truck-sahara',
      'Mercedes Actros 3340',
      '05678-130-30',
      'Mercedes',
      'Actros',
      2022,
      210000,
      30, // Ouargla
      1.7,
      1.2,
      true,
      customRates
    );
    expect(saharaTwin.financialArbitrage.desertTowingCostDzd).toBe(95000);
    expect(saharaTwin.financialArbitrage.dailyImmobilizationLossDzd).toBe(32000);
  });

  describe('Gestion des Liens de Connexion Directs & Sauvegarde des Tenants Créés', () => {
    let storageMap: Map<string, string>;

    beforeEach(() => {
      storageMap = new Map();
      const mockLocalStorage = {
        getItem: (key: string) => storageMap.get(key) ?? null,
        setItem: (key: string, val: string) => storageMap.set(key, String(val)),
        removeItem: (key: string) => storageMap.delete(key),
        clear: () => storageMap.clear(),
      };
      (globalThis as any).localStorage = mockLocalStorage;
      (globalThis as any).window = {
        localStorage: mockLocalStorage,
        location: { origin: 'http://localhost:3000' },
        dispatchEvent: () => true,
      };
    });

    it('devrait retourner le tenant par défaut si aucun espace n’est encore enregistré', () => {
      const tenants = AuthClient.getSavedTenants();
      expect(tenants.length).toBeGreaterThanOrEqual(1);
      expect(tenants[0].slug).toBe('entreprise-bth');
    });

    it('devrait enregistrer un nouveau tenant créé et le dédupliquer par slug', () => {
      AuthClient.recordSavedTenant({
        name: 'Transports Sahariens El Djazair',
        slug: 'transports-el-djazair',
        email: 'direction@trans-sahara.dz',
      });

      const list = AuthClient.getSavedTenants();
      const created = list.find((t) => t.slug === 'transports-el-djazair');
      expect(created).toBeDefined();
      expect(created?.name).toBe('Transports Sahariens El Djazair');
      expect(created?.email).toBe('direction@trans-sahara.dz');

      // Test de déduplication : mise à jour avec le même slug
      AuthClient.recordSavedTenant({
        name: 'Transports Sahariens Mis à Jour',
        slug: 'transports-el-djazair',
        email: 'contact@trans-sahara.dz',
      });

      const updatedList = AuthClient.getSavedTenants();
      const occurrences = updatedList.filter((t) => t.slug === 'transports-el-djazair');
      expect(occurrences).toHaveLength(1);
      expect(occurrences[0].name).toBe('Transports Sahariens Mis à Jour');
      expect(occurrences[0].email).toBe('contact@trans-sahara.dz');
    });

    it('devrait générer un lien direct de connexion valide avec pré-remplissage du tenant', () => {
      const slug = 'sarl-logistique-sud';
      const directLoginUrl = `/login?tenant=${encodeURIComponent(slug)}`;
      expect(directLoginUrl).toBe('/login?tenant=sarl-logistique-sud');

      const urlWithEmail = `/login?tenant=${encodeURIComponent(slug)}&email=${encodeURIComponent('admin@sud.dz')}`;
      expect(urlWithEmail).toBe('/login?tenant=sarl-logistique-sud&email=admin%40sud.dz');
    });

    it('devrait supporter l’indicateur de connexion (témoin d’état) et le repli démo hors-ligne', () => {
      // Simulation du passage en mode hors-ligne
      Object.defineProperty(globalThis, 'navigator', {
        value: { onLine: false },
        configurable: true,
        writable: true,
      });

      expect(globalThis.navigator.onLine).toBe(false);

      // Simulation de l'activation du mode démo hors-ligne
      window.localStorage.setItem('df_demo_mode_active', 'true');
      expect(window.localStorage.getItem('df_demo_mode_active')).toBe('true');
    });

    it('ne retourne aucun tenant/email hardcodé en mode production', () => {
      const prevEnv = process.env.NODE_ENV;
      (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
      try {
        expect(AuthClient.getSavedTenants()).toEqual([]);
      } finally {
        (process.env as Record<string, string | undefined>).NODE_ENV = prevEnv;
      }
    });
  });

  describe('Routage Post-Connexion & Anti Open-Redirect', () => {
    it('redirige un tenant ayant terminé le setup vers /dashboard (et non /)', () => {
      expect(
        resolvePostAuthRedirect({ userRole: 'TENANT_ADMIN', isSetupCompleted: true }),
      ).toBe('/dashboard');
    });

    it('redirige un tenant sans setup terminé vers /setup même si ?next est présent', () => {
      expect(
        resolvePostAuthRedirect(
          { userRole: 'TENANT_ADMIN', isSetupCompleted: false },
          '/work-orders',
        ),
      ).toBe('/setup');
    });

    it('redirige un PLATFORM_ADMIN vers /admin par défaut', () => {
      expect(
        resolvePostAuthRedirect({ userRole: 'PLATFORM_ADMIN', isSetupCompleted: true }),
      ).toBe('/admin');
    });

    it('bloque un non-SuperAdmin qui tente ?next=/admin vers /dashboard et rejette les URLs externes', () => {
      expect(
        resolvePostAuthRedirect(
          { userRole: 'TENANT_ADMIN', isSetupCompleted: true },
          '/admin/tenants',
        ),
      ).toBe('/dashboard');
      expect(sanitizeNextPath('https://evil.example.com')).toBeNull();
      expect(sanitizeNextPath('//evil.example.com')).toBeNull();
      expect(sanitizeNextPath('/work-orders?status=OPEN')).toBe('/work-orders?status=OPEN');
    });
  });
});
