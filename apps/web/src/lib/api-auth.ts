import {
  AuthResponse,
  AuthUser,
  ChangePasswordDto,
  CreateTenantUserDto,
  LoginDto,
  RegisterTenantDto,
  TenantSettings,
  TenantSetupDto,
  TenantSetupResponse,
  UpdateTenantSettingsDto,
  UserRole,
  PurgeDemoDataResponse,
  UserProfileResponse,
  RegimeArbitrageInputDto,
  RegimeArbitrageEvaluation,
} from '@docteurflotte/contracts';

export interface NavbarSession {
  token: string | null;
  user: AuthUser | null;
  tenant: AuthResponse['tenant'] | null;
}

export interface SavedTenantEntry {
  name: string;
  slug: string;
  email?: string;
  lastUsedAt?: string;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export class AuthClient {
  static getBaseUrl(): string {
    return API_BASE_URL;
  }

  static async registerTenant(dto: RegisterTenantDto): Promise<AuthResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/register-tenant`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(dto),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Échec de la création de l’organisation.');
    }
    return data;
  }

  static async login(dtoOrEmail: LoginDto | string, password?: string): Promise<AuthResponse & { token: string }> {
    const payload = typeof dtoOrEmail === 'string' ? { email: dtoOrEmail, password: password || '' } : dtoOrEmail;
    const res = await fetch(`${API_BASE_URL}/auth/login`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Identifiants invalides.');
    }
    return { ...data, token: data.accessToken };
  }

  static async refreshSession(): Promise<AuthResponse | null> {
    try {
      const refreshToken =
        typeof window !== 'undefined' ? localStorage.getItem('df_refresh_token') : null;
      const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      });
      if (!res.ok) return null;
      const data: AuthResponse = await res.json();
      this.saveSession(data);
      return data;
    } catch {
      return null;
    }
  }

  static async logoutServer(): Promise<void> {
    try {
      const refreshToken =
        typeof window !== 'undefined' ? localStorage.getItem('df_refresh_token') : null;
      await fetch(`${API_BASE_URL}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(refreshToken ? { refreshToken } : {}),
      });
    } catch {
      // Échec silencieux si hors-ligne
    }
  }

  static async changePassword(dto: ChangePasswordDto, token: string): Promise<{ success: boolean }> {
    const res = await fetch(`${API_BASE_URL}/auth/change-password`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(dto),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Échec du changement de mot de passe.');
    }
    return data;
  }

  static async listTenantUsers(token: string): Promise<AuthUser[]> {
    const res = await fetch(`${API_BASE_URL}/users`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Impossible de charger la liste des collaborateurs.');
    }
    return data;
  }

  static async createTenantUser(dto: CreateTenantUserDto, token: string): Promise<AuthUser> {
    const res = await fetch(`${API_BASE_URL}/users`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(dto),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Impossible de créer le collaborateur.');
    }
    return data;
  }

  static async updateUserRole(userId: string, role: UserRole, token: string): Promise<AuthUser> {
    const res = await fetch(`${API_BASE_URL}/users/${encodeURIComponent(userId)}/role`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ role }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Impossible de modifier le rôle.');
    }
    return data;
  }

  static async updateUserStatus(userId: string, isActive: boolean, token: string): Promise<AuthUser> {
    const res = await fetch(`${API_BASE_URL}/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ isActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Impossible de modifier le statut.');
    }
    return data;
  }

  static async completeSetup(dto: TenantSetupDto, token: string): Promise<TenantSetupResponse> {
    const res = await fetch(`${API_BASE_URL}/tenants/setup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(dto),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Échec de la configuration initiale.');
    }
    return data;
  }

  static async getProfile(token: string): Promise<UserProfileResponse> {
    const res = await fetch(`${API_BASE_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      throw new Error('Session expirée ou non autorisée.');
    }
    return res.json();
  }

  static async getSettings(token: string): Promise<TenantSettings> {
    const res = await fetch(`${API_BASE_URL}/tenants/settings`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      throw new Error('Impossible de charger les paramètres de l’organisation.');
    }
    return res.json();
  }

  static async updateSettings(dto: UpdateTenantSettingsDto, token: string): Promise<TenantSettings> {
    const res = await fetch(`${API_BASE_URL}/tenants/settings`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(dto),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Échec de la mise à jour des paramètres.');
    }
    return data;
  }

  static async purgeDemo(token: string): Promise<PurgeDemoDataResponse> {
    const res = await fetch(`${API_BASE_URL}/tenants/purge-demo`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Échec de la purge des données de démo.');
    }
    return data;
  }

  static async simulateRegimeArbitrage(
    dto: RegimeArbitrageInputDto,
    token: string,
  ): Promise<RegimeArbitrageEvaluation> {
    const res = await fetch(`${API_BASE_URL}/tenants/arbitrage-regimes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(dto),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'Échec de la simulation d’arbitrage fiscal.');
    }
    return data;
  }

  // Récupération des tenants/organisations créés ou enregistrés localement
  static getSavedTenants(): SavedTenantEntry[] {
    if (typeof window === 'undefined') return [];
    const devFallback: SavedTenantEntry[] =
      process.env.NODE_ENV === 'production'
        ? []
        : [
            {
              name: 'Entreprise BTH',
              slug: 'entreprise-bth',
              email: 'admin@farsi.dz',
            },
          ];
    try {
      const raw = localStorage.getItem('df_saved_tenants') || localStorage.getItem('df_created_tenants');
      if (!raw) {
        return devFallback;
      }
      const list = JSON.parse(raw);
      if (Array.isArray(list) && list.length > 0) {
        return list;
      }
      return devFallback;
    } catch {
      return [];
    }
  }

  // Enregistrement d'un tenant créé ou utilisé pour accès rapide
  static recordSavedTenant(entry: { name?: string; slug: string; email?: string }): void {
    if (typeof window === 'undefined' || !entry.slug) return;
    try {
      const existing = this.getSavedTenants();
      const cleanSlug = entry.slug.trim().toLowerCase();
      const cleanEntry: SavedTenantEntry = {
        name: entry.name?.trim() || cleanSlug,
        slug: cleanSlug,
        email: entry.email ? entry.email.trim().toLowerCase() : undefined,
        lastUsedAt: new Date().toISOString(),
      };
      const filtered = existing.filter((t) => t.slug.toLowerCase() !== cleanSlug);
      const updated = [cleanEntry, ...filtered].slice(0, 10);
      localStorage.setItem('df_saved_tenants', JSON.stringify(updated));
      localStorage.setItem('df_created_tenants', JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent('auth:saved-tenants-changed', { detail: updated }));
    } catch (err) {
      console.error('[AuthClient] Erreur lors de l’enregistrement du tenant:', err);
    }
  }

  // Stockage local de session sécurisé avec notification inter-composants
  static saveSession(auth: AuthResponse): void {
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('df_auth_token', auth.accessToken);
        localStorage.setItem('df_auth_user', JSON.stringify(auth.user));
        localStorage.setItem('df_auth_tenant', JSON.stringify(auth.tenant));
        if (auth.refreshToken) {
          localStorage.setItem('df_refresh_token', auth.refreshToken);
        }

        if (typeof document !== 'undefined') {
          const isHttps = window.location?.protocol === 'https:';
          const secureFlag = isHttps ? '; Secure' : '';
          document.cookie = `df_session=1; path=/; max-age=86400; SameSite=Lax${secureFlag}`;
          document.cookie = `df_role=${encodeURIComponent(auth.user?.role || '')}; path=/; max-age=86400; SameSite=Lax${secureFlag}`;
          document.cookie = `df_setup_done=${auth.tenant?.isSetupCompleted ? '1' : '0'}; path=/; max-age=86400; SameSite=Lax${secureFlag}`;
          document.cookie = `df_demo=0; path=/; max-age=86400; SameSite=Lax${secureFlag}`;
        }

        // Enregistrement automatique de l'organisation connectée
        if (auth.tenant?.slug) {
          this.recordSavedTenant({
            name: auth.tenant.name || auth.tenant.slug,
            slug: auth.tenant.slug,
            email: auth.user?.email,
          });
        }

        // Synchronisation automatique de la langue préférée de l'utilisateur
        if (auth.user?.preferredLocale && ['fr', 'ar', 'en'].includes(auth.user.preferredLocale)) {
          const loc = auth.user.preferredLocale;
          localStorage.setItem('df_locale', loc);
          document.cookie = `df_locale=${loc}; path=/; max-age=31536000; SameSite=Lax`;
          window.dispatchEvent(new CustomEvent('df:locale-changed', { detail: { locale: loc } }));
        }

        window.dispatchEvent(new CustomEvent('auth:session-changed', { detail: auth }));
      } catch (err) {
        console.error('[AuthClient] Erreur lors de la sauvegarde de session:', err);
      }
    }
  }

  static async updatePreferredLocale(locale: string): Promise<void> {
    const session = this.getSession();
    if (!session.token) return;
    try {
      await fetch(`${API_BASE_URL}/auth/preferred-locale`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.token}`,
        },
        body: JSON.stringify({ locale }),
      });
      if (session.user) {
        session.user.preferredLocale = locale;
        localStorage.setItem('df_auth_user', JSON.stringify(session.user));
      }
    } catch {
      // Échec silencieux si hors-ligne ou serveur distant injoignable
    }
  }

  static getSession(): NavbarSession {
    if (typeof window === 'undefined') {
      return { token: null, user: null, tenant: null };
    }
    try {
      const token = localStorage.getItem('df_auth_token');
      const userStr = localStorage.getItem('df_auth_user');
      const tenantStr = localStorage.getItem('df_auth_tenant');

      let user: AuthUser | null = null;
      let tenant: AuthResponse['tenant'] | null = null;

      if (userStr) {
        user = JSON.parse(userStr);
      }
      if (tenantStr) {
        tenant = JSON.parse(tenantStr);
      }

      return { token, user, tenant };
    } catch (err) {
      console.error('[AuthClient] Erreur lors de la lecture de session:', err);
      return { token: null, user: null, tenant: null };
    }
  }

  static getToken(): string | null {
    return AuthClient.getSession().token;
  }

  static clearSession(): void {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('df_auth_token');
        localStorage.removeItem('df_auth_user');
        localStorage.removeItem('df_auth_tenant');
        localStorage.removeItem('df_refresh_token');
        if (typeof document !== 'undefined') {
          document.cookie = 'df_session=; path=/; max-age=0; SameSite=Lax';
          document.cookie = 'df_role=; path=/; max-age=0; SameSite=Lax';
          document.cookie = 'df_setup_done=; path=/; max-age=0; SameSite=Lax';
          document.cookie = 'df_demo=; path=/; max-age=0; SameSite=Lax';
        }
        window.dispatchEvent(new CustomEvent('auth:session-changed', { detail: null }));
      } catch (err) {
        console.error('[AuthClient] Erreur lors du nettoyage de session:', err);
      }
    }
  }
}
