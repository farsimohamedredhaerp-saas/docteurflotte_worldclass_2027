'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '../../../components/Button';
import type { Asset, TelematicsDevice } from '@docteurflotte/contracts';

interface BindAssetModalProps {
  isOpen: boolean;
  assets: Asset[];
  devices: TelematicsDevice[];
  initialDeviceId?: string;
  errorMessage?: string | null;
  onClose: () => void;
  onSubmit: (dto: { assetId: string; deviceId: string }) => Promise<boolean>;
}

const labelStyle: React.CSSProperties = {
  display: 'block',
  fontSize: '0.78rem',
  fontWeight: 600,
  color: 'var(--df-text-secondary)',
  marginBottom: '0.35rem',
};

const modalInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.55rem 0.75rem',
  background: 'var(--df-bg-surface-2)',
  border: '1px solid var(--df-border-subtle)',
  borderRadius: 'var(--df-radius-sm)',
  color: 'var(--df-text-main)',
  fontSize: '0.875rem',
  outline: 'none',
  boxSizing: 'border-box',
};

export function BindAssetModal({
  isOpen,
  assets,
  devices,
  initialDeviceId,
  errorMessage,
  onClose,
  onSubmit,
}: BindAssetModalProps) {
  const [assetId, setAssetId] = useState(assets[0]?.id || '');
  const [deviceId, setDeviceId] = useState(initialDeviceId || devices[0]?.id || '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setAssetId((prev) => (prev && assets.some((a) => a.id === prev) ? prev : assets[0]?.id || ''));
      setDeviceId((prev) =>
        initialDeviceId || (prev && devices.some((d) => d.id === prev) ? prev : devices[0]?.id || '')
      );
      setLocalError(null);
    }
  }, [isOpen, assets, devices, initialDeviceId]);

  if (!isOpen) return null;

  const canSubmit = Boolean(assetId && deviceId && assets.length > 0 && devices.length > 0);
  const displayedError = localError || errorMessage || null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assetId || !deviceId) {
      setLocalError('Veuillez sélectionner un actif et un boîtier GPS valides.');
      return;
    }
    setLocalError(null);
    setIsSubmitting(true);
    try {
      const ok = await onSubmit({ assetId, deviceId });
      if (ok) onClose();
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : 'Échec de l’appairage.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 100,
        background: 'rgba(0, 0, 0, 0.75)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '1rem',
      }}
    >
      <div
        className="df-glass"
        style={{
          width: '100%',
          maxWidth: '460px',
          padding: '2rem',
          background: 'var(--df-bg-glass-elevated)',
          borderRadius: 'var(--df-radius-lg)',
          boxShadow: 'var(--df-shadow-lg)',
        }}
      >
        <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--df-text-main)', marginBottom: '0.35rem' }}>
          Appairer un Boîtier GPS à un Actif
        </h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--df-text-muted)', marginBottom: '1.5rem', lineHeight: 1.5 }}>
          Sélectionnez un boîtier GPS déjà attribué à votre organisation. Conformément à la réglementation algérienne, cet appairage restera en attente jusqu&apos;à validation par l&apos;administrateur SaaS.
        </p>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '1rem' }}>
            <label style={labelStyle}>Actif Opérationnel *</label>
            <select
              value={assetId}
              onChange={(e) => setAssetId(e.target.value)}
              style={modalInputStyle}
              required
            >
              {assets.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name} ({a.category})
                </option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: '1.5rem' }}>
            <label style={labelStyle}>Boîtier GPS Disponible *</label>
            <select
              value={deviceId}
              onChange={(e) => setDeviceId(e.target.value)}
              style={modalInputStyle}
              required
            >
              {devices.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.uniqueId} — {d.name} ({d.model || 'Traccar'})
                </option>
              ))}
            </select>
          </div>

          {displayedError && (
            <div
              role="alert"
              style={{
                marginBottom: '1rem',
                padding: '0.65rem 0.85rem',
                borderRadius: 'var(--df-radius-sm)',
                background: 'var(--df-status-danger-bg)',
                border: '1px solid var(--df-status-danger-border)',
                color: 'var(--df-status-danger)',
                fontSize: '0.8rem',
                fontWeight: 600,
              }}
            >
              {displayedError}
            </div>
          )}

          {(assets.length === 0 || devices.length === 0) && (
            <div
              style={{
                marginBottom: '1rem',
                padding: '0.65rem 0.85rem',
                borderRadius: 'var(--df-radius-sm)',
                background: 'rgba(245, 158, 11, 0.12)',
                border: '1px solid rgba(245, 158, 11, 0.35)',
                color: '#f59e0b',
                fontSize: '0.78rem',
                fontWeight: 600,
              }}
            >
              {assets.length === 0
                ? 'Aucun véhicule/actif disponible pour cette organisation.'
                : 'Aucun boîtier GPS enregistré pour cette organisation.'}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <Button type="button" variant="outline" size="md" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" size="md" isLoading={isSubmitting} disabled={!canSubmit}>
              Soumettre pour Validation
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

