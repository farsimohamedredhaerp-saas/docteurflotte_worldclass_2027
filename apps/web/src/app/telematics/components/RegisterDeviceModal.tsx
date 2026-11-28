'use client';

import React, { useState } from 'react';
import { Button } from '../../../components/Button';

interface RegisterDeviceModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (dto: {
    uniqueId: string;
    name: string;
    model: string;
    syncToGateways?: boolean;
  }) => Promise<boolean>;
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

export function RegisterDeviceModal({ isOpen, onClose, onSubmit }: RegisterDeviceModalProps) {
  const [newDevice, setNewDevice] = useState({
    uniqueId: '',
    name: '',
    model: 'Teltonika FMB920',
    syncToGateways: true,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const ok = await onSubmit(newDevice);
      if (ok) {
        setNewDevice({
          uniqueId: '',
          name: '',
          model: 'Teltonika FMB920',
          syncToGateways: true,
        });
        onClose();
      }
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
          Enregistrer un Boîtier GPS (Traccar / Flespi)
        </h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--df-text-muted)', marginBottom: '1.5rem' }}>
          Saisissez l&apos;IMEI exact configuré sur votre boîtier (champ <code className="df-mono">ident</code> sur Flespi ou <code className="df-mono">uniqueId</code> sur Traccar).
        </p>

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '1rem' }}>
            <label style={labelStyle}>Numéro IMEI / Identifiant Unique *</label>
            <input
              type="text"
              required
              placeholder="Ex: 864200051234567"
              value={newDevice.uniqueId}
              onChange={(e) => setNewDevice({ ...newDevice, uniqueId: e.target.value })}
              className="df-mono"
              style={modalInputStyle}
            />
          </div>

          <div style={{ marginBottom: '1rem' }}>
            <label style={labelStyle}>Nom / Libellé du Terminal *</label>
            <input
              type="text"
              required
              placeholder="Ex: GPS Scania R450 01"
              value={newDevice.name}
              onChange={(e) => setNewDevice({ ...newDevice, name: e.target.value })}
              style={modalInputStyle}
            />
          </div>

          <div style={{ marginBottom: '1rem' }}>
            <label style={labelStyle}>Modèle du Boîtier</label>
            <input
              type="text"
              placeholder="Ex: Teltonika FMB920"
              value={newDevice.model}
              onChange={(e) => setNewDevice({ ...newDevice, model: e.target.value })}
              style={modalInputStyle}
            />
          </div>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '0.78rem',
              color: 'var(--df-text-secondary)',
              marginBottom: '1.5rem',
              cursor: 'pointer',
            }}
          >
            <input
              type="checkbox"
              checked={newDevice.syncToGateways}
              onChange={(e) => setNewDevice({ ...newDevice, syncToGateways: e.target.checked })}
            />
            <span>Créer automatiquement sur Traccar / Flespi (si REST API configurée)</span>
          </label>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
            <Button type="button" variant="outline" size="md" onClick={onClose}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" size="md" isLoading={isSubmitting}>
              Enregistrer le Boîtier
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}

