'use client';

import React from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { AuthHeader } from '@/components/auth/AuthHeader';
import { LanguageToggle } from '@/components/navigation/LanguageToggle';
import { useI18n } from '@/lib/i18n';
import { useLoginForm } from './hooks/useLoginForm';
import { LoginForm } from './components/LoginForm';
import { LoginQuickAdminCard } from './components/LoginQuickAdminCard';
import { LoginConnectionWitness } from './components/LoginConnectionWitness';

const LegacyLoginPage = dynamic(
  () => import('../_legacy/login/page.legacy').then((mod) => mod.default),
  { ssr: false }
);

function LoginPageContent() {
  // En production, l'ancienne page de login (qui embarque un raccourci admin) n'est jamais servie.
  const isRefactorEnabled =
    process.env.NODE_ENV === 'production' || process.env.NEXT_PUBLIC_FF_REFACTOR_LOGIN !== 'false';
  const form = useLoginForm();
  const { t, dir } = useI18n();

  if (!isRefactorEnabled) {
    return <LegacyLoginPage />;
  }

  return (
    <div
      dir={dir}
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        backgroundColor: 'var(--df-bg-base)',
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      {/* Halo d'ambiance d'arrière-plan */}
      <div
        style={{
          position: 'absolute',
          top: '20%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '500px',
          height: '500px',
          background: 'radial-gradient(circle, rgba(59, 130, 246, 0.12) 0%, rgba(6, 182, 212, 0.05) 50%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />

      <div
        className="df-glass"
        style={{
          width: '100%',
          maxWidth: '460px',
          padding: '36px',
          borderRadius: '16px',
          border: '1px solid var(--df-border-subtle)',
          boxShadow: 'var(--df-shadow-lg)',
          position: 'relative',
          zIndex: 1,
        }}
      >
        {/* Barre supérieure : Version plateforme & Sélecteur souverain de langue trilingue FR / عر / EN */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px' }}>
          <span style={{ fontSize: '11px', color: 'var(--df-text-muted)', fontWeight: 600 }}>
            DocteurFlotte DZ • v3.2
          </span>
          <LanguageToggle />
        </div>

        {/* Témoin d'état de la connexion (Online / Offline / API Status) */}
        <LoginConnectionWitness onEnterDemoMode={form.handleEnterDemoMode} />

        <AuthHeader
          title={t('auth.login.title')}
          subtitle={t('auth.login.subtitle')}
        />

        <LoginQuickAdminCard
          onQuickFillAdmin={form.handleQuickFillAdmin}
          onEnterDemoMode={form.handleEnterDemoMode}
        />

        <LoginForm form={form} />

        <div
          style={{
            marginTop: '28px',
            paddingTop: '20px',
            borderTop: '1px solid rgba(255, 255, 255, 0.08)',
            textAlign: 'center',
            fontSize: '13px',
            color: 'var(--df-text-muted)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div>
            {t('auth.login.newOrg')}{' '}
            <Link
              href="/register"
              style={{ color: 'var(--df-accent-cyan)', textDecoration: 'none', fontWeight: 600 }}
            >
              {t('auth.login.createAccount')}
            </Link>
          </div>
          <div>
            <Link
              href="/landing"
              style={{ color: 'var(--df-text-muted)', textDecoration: 'none', fontSize: '11px' }}
            >
              {t('auth.login.backToLanding')}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <React.Suspense
      fallback={
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'var(--df-bg-base)',
            color: 'var(--df-text-muted)',
            fontSize: '13px',
          }}
        >
          <span>Chargement du portail de connexion...</span>
        </div>
      }
    >
      <LoginPageContent />
    </React.Suspense>
  );
}
