'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { AuthClient, SavedTenantEntry } from '@/lib/api-auth';
import {
  IconBuilding,
  IconCheck,
  IconCopy,
  IconExternalLink,
} from '@/components/navigation/TechIcons';
import { useI18n } from '@/lib/i18n';

interface SavedTenantsSelectorProps {
  currentTenantSlug: string;
  onSelectTenant: (tenant: SavedTenantEntry) => void;
  onClearTenant: () => void;
}

export function SavedTenantsSelector({
  currentTenantSlug,
  onSelectTenant,
  onClearTenant,
}: SavedTenantsSelectorProps) {
  const { t, isRtl } = useI18n();
  const [savedTenants, setSavedTenants] = useState<SavedTenantEntry[]>([]);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);

  useEffect(() => {
    // Chargement initial des tenants enregistrés
    setSavedTenants(AuthClient.getSavedTenants());

    const handleStorageChange = () => {
      setSavedTenants(AuthClient.getSavedTenants());
    };

    window.addEventListener('auth:saved-tenants-changed', handleStorageChange);
    window.addEventListener('storage', handleStorageChange);

    return () => {
      window.removeEventListener('auth:saved-tenants-changed', handleStorageChange);
      window.removeEventListener('storage', handleStorageChange);
    };
  }, []);

  const handleCopyLink = (slug: string) => {
    if (typeof window !== 'undefined') {
      const url = `${window.location.origin}/login?tenant=${encodeURIComponent(slug)}`;
      navigator.clipboard.writeText(url).then(() => {
        setCopiedSlug(slug);
        setTimeout(() => setCopiedSlug(null), 2000);
      });
    }
  };

  if (savedTenants.length === 0 && !currentTenantSlug) {
    return null;
  }

  return (
    <div
      style={{
        marginBottom: '20px',
        padding: '14px',
        borderRadius: '12px',
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        border: '1px solid var(--df-border-subtle)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '10px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <IconBuilding size={14} className="text-sky-400" />
          <span
            style={{
              fontSize: '12px',
              fontWeight: 700,
              color: 'var(--df-text-main)',
              letterSpacing: '0.02em',
            }}
          >
            {t('auth.savedTenants.title')}
          </span>
        </div>

        {currentTenantSlug && (
          <button
            type="button"
            onClick={onClearTenant}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--df-text-muted)',
              fontSize: '11px',
              cursor: 'pointer',
              textDecoration: 'underline',
              padding: 0,
            }}
          >
            {t('auth.savedTenants.clearSelection')}
          </button>
        )}
      </div>

      {currentTenantSlug && (
        <div
          style={{
            marginBottom: '10px',
            padding: '8px 12px',
            borderRadius: '8px',
            backgroundColor: 'rgba(56, 189, 248, 0.1)',
            border: '1px solid rgba(56, 189, 248, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            fontSize: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ color: '#94a3b8' }}>{t('auth.savedTenants.activeWorkspace')}</span>
            <span className="df-mono" style={{ color: '#38bdf8', fontWeight: 700 }}>
              {currentTenantSlug}
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleCopyLink(currentTenantSlug)}
            style={{
              background: 'rgba(56, 189, 248, 0.15)',
              border: '1px solid rgba(56, 189, 248, 0.35)',
              color: '#38bdf8',
              borderRadius: '5px',
              padding: '3px 8px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            {copiedSlug === currentTenantSlug ? (
              <>
                <IconCheck size={11} className="text-emerald-400" />
                <span>{t('auth.savedTenants.copied')}</span>
              </>
            ) : (
              <>
                <IconCopy size={11} />
                <span>{t('auth.savedTenants.copyLink')}</span>
              </>
            )}
          </button>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
        {savedTenants.map((st) => {
          const isSelected = currentTenantSlug.trim().toLowerCase() === st.slug.trim().toLowerCase();
          const isCopied = copiedSlug === st.slug;

          return (
            <div
              key={st.slug}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderRadius: '8px',
                backgroundColor: isSelected ? 'rgba(56, 189, 248, 0.12)' : 'var(--df-bg-surface-2)',
                border: isSelected ? '1px solid rgba(56, 189, 248, 0.4)' : '1px solid var(--df-border-subtle)',
                transition: 'all 0.15s ease',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '2px',
                  cursor: 'pointer',
                  flex: 1,
                  textAlign: isRtl ? 'right' : 'left',
                }}
                onClick={() => onSelectTenant(st)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: 'var(--df-text-main)' }}>
                    {st.name}
                  </span>
                  {isSelected && (
                    <span
                      style={{
                        padding: '1px 5px',
                        borderRadius: '4px',
                        backgroundColor: 'rgba(16, 185, 129, 0.2)',
                        color: '#34d399',
                        fontSize: '10px',
                        fontWeight: 700,
                      }}
                    >
                      {t('auth.savedTenants.activeBadge')}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }} className="df-mono">
                  slug: {st.slug}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => handleCopyLink(st.slug)}
                  title={t('auth.savedTenants.copyLink')}
                  style={{
                    background: 'none',
                    border: '1px solid var(--df-border-subtle)',
                    color: isCopied ? '#34d399' : 'var(--df-text-muted)',
                    borderRadius: '5px',
                    padding: '4px 6px',
                    fontSize: '11px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  {isCopied ? <IconCheck size={12} /> : <IconCopy size={12} />}
                  <span>{isCopied ? t('auth.savedTenants.copied') : t('auth.savedTenants.copyLink')}</span>
                </button>

                <Link
                  href={`/login?tenant=${encodeURIComponent(st.slug)}`}
                  title={t('auth.savedTenants.directLink')}
                  style={{
                    background: 'rgba(56, 189, 248, 0.15)',
                    border: '1px solid rgba(56, 189, 248, 0.35)',
                    color: '#38bdf8',
                    borderRadius: '5px',
                    padding: '4px 8px',
                    fontSize: '11px',
                    fontWeight: 600,
                    textDecoration: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '3px',
                  }}
                >
                  <IconExternalLink size={12} />
                  <span>{t('auth.savedTenants.directLink')}</span>
                </Link>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

