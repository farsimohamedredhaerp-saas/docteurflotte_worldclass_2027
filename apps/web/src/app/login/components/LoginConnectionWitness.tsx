'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  IconWifi,
  IconWifiOff,
  IconRefreshCw,
  IconAlertTriangle,
  IconZap,
} from '@/components/navigation/TechIcons';
import { useI18n } from '@/lib/i18n';

export type ConnectionState = 'checking' | 'online' | 'offline' | 'api_unreachable';

interface LoginConnectionWitnessProps {
  onEnterDemoMode?: () => void;
  className?: string;
}

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export function LoginConnectionWitness({ onEnterDemoMode, className }: LoginConnectionWitnessProps) {
  const { t, isRtl } = useI18n();
  const router = useRouter();
  const [status, setStatus] = useState<ConnectionState>('checking');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [isRetrying, setIsRetrying] = useState(false);

  const checkConnection = useCallback(async () => {
    // 1. Vérification immédiate de la couche réseau navigateur (Offline natif / Zone blanche)
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setStatus('offline');
      setLatencyMs(null);
      return;
    }

    // 2. Ping actif de l'API locale / distante DocteurFlotte
    const start = Date.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 2500);

      const res = await fetch(`${API_BASE_URL}/health`, {
        method: 'GET',
        cache: 'no-store',
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (res.ok) {
        setLatencyMs(Date.now() - start);
        setStatus('online');
      } else {
        setStatus('api_unreachable');
        setLatencyMs(null);
      }
    } catch {
      // Si navigator.onLine est false entre temps
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setStatus('offline');
      } else {
        setStatus('api_unreachable');
      }
      setLatencyMs(null);
    }
  }, []);

  const handleManualRetry = async () => {
    setIsRetrying(true);
    setStatus('checking');
    await checkConnection();
    setTimeout(() => setIsRetrying(false), 400);
  };

  const handleDemoFallback = () => {
    if (onEnterDemoMode) {
      onEnterDemoMode();
    } else {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('df_demo_mode_active', 'true');
      }
      router.push('/');
    }
  };

  useEffect(() => {
    checkConnection();

    const handleOnline = () => checkConnection();
    const handleOffline = () => setStatus('offline');

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Sondage doux toutes les 45 secondes pour maintenir le statut à jour sans surcharger
    const interval = setInterval(checkConnection, 45000);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      clearInterval(interval);
    };
  }, [checkConnection]);

  const demoEnabled =
    process.env.NODE_ENV !== 'production' || process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true';

  return (
    <div className={className} style={{ width: '100%', marginBottom: '16px' }}>
      {/* 1. TÉMOIN BADGE COMPACT D'ÉTAT */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '6px 12px',
          borderRadius: '8px',
          background:
            status === 'online'
              ? 'rgba(16, 185, 129, 0.08)'
              : status === 'offline'
              ? 'rgba(239, 68, 68, 0.12)'
              : status === 'api_unreachable'
              ? 'rgba(245, 158, 11, 0.12)'
              : 'rgba(148, 163, 184, 0.08)',
          border:
            status === 'online'
              ? '1px solid rgba(16, 185, 129, 0.25)'
              : status === 'offline'
              ? '1px solid rgba(239, 68, 68, 0.3)'
              : status === 'api_unreachable'
              ? '1px solid rgba(245, 158, 11, 0.3)'
              : '1px solid var(--df-border-subtle)',
          fontSize: '11px',
          fontWeight: 600,
          color:
            status === 'online'
              ? '#10b981'
              : status === 'offline'
              ? '#f87171'
              : status === 'api_unreachable'
              ? '#fbbf24'
              : 'var(--df-text-muted)',
          transition: 'all 0.2s ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          {status === 'online' ? (
            <>
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  background: '#10b981',
                  boxShadow: '0 0 8px rgba(16, 185, 129, 0.8)',
                  display: 'inline-block',
                }}
              />
              <IconWifi size={13} style={{ color: '#10b981' }} />
              <span>{t('auth.login.connection.online')}</span>
              {latencyMs !== null && (
                <span className="df-mono" style={{ fontSize: '10px', opacity: 0.75 }}>
                  ({latencyMs}ms)
                </span>
              )}
            </>
          ) : status === 'offline' ? (
            <>
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  background: '#ef4444',
                  boxShadow: '0 0 8px rgba(239, 68, 68, 0.8)',
                  display: 'inline-block',
                }}
              />
              <IconWifiOff size={13} style={{ color: '#ef4444' }} />
              <span>{t('auth.login.connection.offline')}</span>
            </>
          ) : status === 'api_unreachable' ? (
            <>
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '50%',
                  background: '#f59e0b',
                  boxShadow: '0 0 8px rgba(245, 158, 11, 0.8)',
                  display: 'inline-block',
                }}
              />
              <IconAlertTriangle size={13} style={{ color: '#f59e0b' }} />
              <span>{t('auth.login.connection.apiUnreachable')}</span>
            </>
          ) : (
            <>
              <IconRefreshCw size={12} className="animate-spin text-slate-400" />
              <span>{t('auth.login.connection.checking')}</span>
            </>
          )}
        </div>

        {/* Bouton rapide de rafraîchissement manuel */}
        <button
          type="button"
          onClick={handleManualRetry}
          disabled={isRetrying}
          title={t('auth.login.connection.retryBtn')}
          style={{
            background: 'transparent',
            border: 'none',
            color: 'inherit',
            cursor: 'pointer',
            padding: '2px 4px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            borderRadius: '4px',
            opacity: 0.8,
            transition: 'opacity 0.2s ease',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.opacity = '1')}
          onMouseLeave={(e) => (e.currentTarget.style.opacity = '0.8')}
        >
          <IconRefreshCw size={12} className={isRetrying ? 'animate-spin' : ''} />
          <span style={{ fontSize: '10px' }}>{t('auth.login.connection.retryBtn')}</span>
        </button>
      </div>

      {/* 2. BANNIÈRE D'ALERTE DÉTAILLÉE SI NON CONNECTÉ (HORS-LIGNE OU API INDISPONIBLE) */}
      {(status === 'offline' || status === 'api_unreachable') && (
        <div
          role="alert"
          style={{
            marginTop: '8px',
            padding: '12px 14px',
            borderRadius: '10px',
            backgroundColor:
              status === 'offline' ? 'rgba(239, 68, 68, 0.08)' : 'rgba(245, 158, 11, 0.08)',
            border:
              status === 'offline'
                ? '1px solid rgba(239, 68, 68, 0.25)'
                : '1px solid rgba(245, 158, 11, 0.25)',
            color: status === 'offline' ? '#fca5a5' : '#fcd34d',
            fontSize: '12px',
            lineHeight: 1.5,
            textAlign: isRtl ? 'right' : 'left',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', marginBottom: '8px' }}>
            <span style={{ marginTop: '2px', flexShrink: 0 }}>
              {status === 'offline' ? (
                <IconWifiOff size={16} className="text-rose-400" />
              ) : (
                <IconAlertTriangle size={16} className="text-amber-400" />
              )}
            </span>
            <div>
              <strong style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '2px' }}>
                {status === 'offline'
                  ? t('auth.login.connection.offlineBannerTitle')
                  : t('auth.login.connection.apiUnreachableTitle')}
              </strong>
              <p style={{ margin: 0, fontSize: '11px', color: 'var(--df-text-muted)' }}>
                {status === 'offline'
                  ? t('auth.login.connection.offlineBannerDesc')
                  : t('auth.login.connection.apiUnreachableDesc')}
              </p>
            </div>
          </div>

          {demoEnabled && (
            <div
              style={{
                marginTop: '10px',
                paddingTop: '8px',
                borderTop: '1px solid rgba(255, 255, 255, 0.08)',
                display: 'flex',
                justifyContent: isRtl ? 'flex-start' : 'flex-end',
              }}
            >
              <button
                type="button"
                onClick={handleDemoFallback}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.25) 0%, rgba(6, 182, 212, 0.2) 100%)',
                  border: '1px solid #10b981',
                  color: '#34d399',
                  borderRadius: '6px',
                  padding: '6px 12px',
                  fontSize: '11px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  boxShadow: 'var(--df-shadow-sm)',
                }}
              >
                <IconZap size={13} />
                <span>{t('auth.login.connection.enterDemoBtn')}</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

