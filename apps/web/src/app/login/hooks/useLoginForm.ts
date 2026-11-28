'use client';

import { useState, useCallback, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AuthClient } from '@/lib/api-auth';
import { ROUTES, resolvePostAuthRedirect } from '@/lib/routes';
import { LoginFormData, UseLoginFormReturn } from '../types';

export function useLoginForm(): UseLoginFormReturn {
  const router = useRouter();
  const searchParams = useSearchParams();

  // Extraction des paramètres d'URL pour le lien direct vers le portail tenant (?tenant=slug ou ?tenantSlug=slug)
  const initialTenantParam = searchParams?.get('tenant') || searchParams?.get('tenantSlug') || '';
  const initialEmailParam = searchParams?.get('email') || '';

  const [formData, setFormData] = useState<LoginFormData>({
    email: initialEmailParam,
    password: '',
    tenantSlug: initialTenantParam,
    rememberMe: true,
  });
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isOfflineError, setIsOfflineError] = useState(false);

  // Synchronisation dynamique si les paramètres de recherche de l'URL changent
  useEffect(() => {
    const currentTenantParam = searchParams?.get('tenant') || searchParams?.get('tenantSlug');
    const currentEmailParam = searchParams?.get('email');

    if (currentTenantParam !== null && currentTenantParam !== undefined) {
      setFormData((prev) => ({
        ...prev,
        tenantSlug: currentTenantParam,
        email: currentEmailParam || prev.email,
      }));
    }
  }, [searchParams]);

  const setField = useCallback((field: keyof LoginFormData, value: string | boolean) => {
    setFormData((prev) => {
      const next = { ...prev, [field]: value };
      if (
        field === 'email' &&
        typeof value === 'string' &&
        value.trim() !== 'admin@farsi.dz' &&
        prev.tenantSlug === 'entreprise-bth'
      ) {
        next.tenantSlug = '';
      }
      return next;
    });
    setError(null);
    setIsOfflineError(false);
  }, []);

  const toggleShowPassword = useCallback(() => {
    setShowPassword((prev) => !prev);
  }, []);

  const handleSelectTenant = useCallback((tenant: { slug: string; email?: string }) => {
    setFormData((prev) => ({
      ...prev,
      tenantSlug: tenant.slug,
      email: tenant.email || prev.email,
    }));
    setError(null);
    setIsOfflineError(false);
  }, []);

  const handleQuickFillAdmin = useCallback(() => {
    // Raccourci réservé au développement local : le bloc est supprimé du bundle de production
    // (Next.js remplace process.env.NODE_ENV au build), aucun identifiant n'est embarqué.
    if (process.env.NODE_ENV !== 'production') {
      setFormData({
        email: 'admin@farsi.dz',
        password: 'Admin@2027!',
        tenantSlug: 'entreprise-bth',
        rememberMe: true,
      });
      setError(null);
      setIsOfflineError(false);
    }
  }, []);

  const handleEnterDemoMode = useCallback(() => {
    // Mode démo : actif en développement, ou en production uniquement si NEXT_PUBLIC_ENABLE_DEMO_MODE=true.
    const demoEnabled =
      process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';
    if (!demoEnabled) return;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('df_demo_mode_active', 'true');
      if (typeof document !== 'undefined') {
        document.cookie = 'df_demo=1; path=/; max-age=86400; SameSite=Lax';
      }
    }
    router.push(ROUTES.DASHBOARD);
  }, [router]);

  const handleSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);
      setIsOfflineError(false);
      setIsLoading(true);

      try {
        const response = await AuthClient.login({
          email: formData.email.trim(),
          password: formData.password,
          tenantSlug: formData.tenantSlug.trim() || undefined,
        });

        AuthClient.saveSession(response);

        const targetUrl = resolvePostAuthRedirect(
          {
            userRole: response.user?.role,
            isSetupCompleted: response.tenant?.isSetupCompleted,
          },
          searchParams?.get('next'),
        );
        router.push(targetUrl);
      } catch (err: unknown) {
        let msg = 'Identifiants invalides.';
        let offline = false;
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          msg = 'Aucune connexion réseau disponible (hors-ligne). Veuillez vous connecter à Internet ou explorer en mode démo.';
          offline = true;
        } else if (err instanceof Error) {
          if (
            err.message.includes('Failed to fetch') ||
            err.message.includes('NetworkError') ||
            err.message.includes('fetch failed')
          ) {
            msg =
              'Le serveur d’API local (port 3001) est temporairement injoignable. Vous pouvez explorer la plateforme en mode démo interactive sans attendre.';
            offline = true;
          } else {
            msg = err.message;
          }
        }
        setError(msg);
        setIsOfflineError(offline);
      } finally {
        setIsLoading(false);
      }
    },
    [formData, router, searchParams]
  );

  return {
    formData,
    setField,
    showPassword,
    toggleShowPassword,
    isLoading,
    error,
    isOfflineError,
    handleSubmit,
    handleQuickFillAdmin,
    handleEnterDemoMode,
    handleSelectTenant,
  };
}

