'use client';

import React from 'react';
import { Button } from '../../../components/Button';
import { IconCpu, IconPlus, IconUnlink, IconLink } from '../../../components/navigation/TechIcons';
import { BindingApprovalStatus } from '@docteurflotte/contracts';
import type { AssetDeviceBinding, TelematicsDevice } from '@docteurflotte/contracts';

interface TelematicsDevicesTabProps {
  isLoading: boolean;
  isPlatformAdmin?: boolean;
  devices: TelematicsDevice[];
  activeBindingByDeviceId: Map<string, AssetDeviceBinding>;
  latestBindingByDeviceId?: Map<string, AssetDeviceBinding>;
  onOpenAddDevice: () => void;
  onOpenBindForDevice: (deviceId: string) => void;
  onUnbind: (bindingId: string) => void;
}

export function TelematicsDevicesTab({
  isLoading,
  isPlatformAdmin = false,
  devices,
  activeBindingByDeviceId,
  latestBindingByDeviceId,
  onOpenAddDevice,
  onOpenBindForDevice,
  onUnbind,
}: TelematicsDevicesTabProps) {
  if (isLoading) {
    return (
      <div className="df-glass" style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--df-text-muted)' }}>
        Chargement des terminaux GPS...
      </div>
    );
  }

  if (devices.length === 0) {
    return (
      <div className="df-glass" style={{ padding: '3.5rem 2rem', textAlign: 'center' }}>
        <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#60a5fa', marginBottom: '1rem' }}>
          <IconCpu size={24} />
        </div>
        <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--df-text-main)', marginBottom: '0.5rem' }}>
          {isPlatformAdmin ? 'Aucun terminal GPS enregistré' : 'Aucun boîtier GPS attribué à votre organisation'}
        </h3>
        <p style={{ fontSize: '0.85rem', color: 'var(--df-text-muted)', maxWidth: '460px', margin: '0 auto 1.5rem auto', lineHeight: 1.5 }}>
          {isPlatformAdmin
            ? 'Enregistrez ou attribuez des boîtiers télématiques (Teltonika, Sinocastel, Flespi, Traccar) via leur IMEI ou identifiant unique.'
            : "Pour des raisons réglementaires, les boîtiers GPS sont attribués exclusivement à votre flotte par l'administrateur SaaS DocteurFlotte. Une fois attribués, vous pourrez les lier à vos véhicules ici."}
        </p>
        {isPlatformAdmin && (
          <Button variant="primary" size="sm" onClick={onOpenAddDevice}>
            <IconPlus size={14} className="inline mr-1" />
            Enregistrer le Premier Boîtier
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="df-glass" style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--df-border-subtle)', color: 'var(--df-text-muted)', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            <th style={{ padding: '1rem' }}>Numéro IMEI / UniqueID</th>
            <th style={{ padding: '1rem' }}>Désignation du Boîtier</th>
            <th style={{ padding: '1rem' }}>Modèle Matériel</th>
            <th style={{ padding: '1rem' }}>Statut Réseau</th>
            <th style={{ padding: '1rem' }}>Actif &amp; Validation Réglementaire</th>
            <th style={{ padding: '1rem', textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {devices.map((device) => {
            const activeBinding = activeBindingByDeviceId.get(device.id);
            const binding = latestBindingByDeviceId?.get(device.id) || activeBinding;
            const approval = binding?.approvalStatus;

            return (
              <tr
                key={device.id}
                style={{
                  borderBottom: '1px solid var(--df-border-subtle)',
                  transition: 'background var(--df-transition-fast)',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--df-bg-surface-2)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <td style={{ padding: '1rem' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: 'flex-start' }}>
                    <span
                      className="df-mono"
                      style={{
                        fontWeight: 800,
                        color: 'var(--df-accent-cyan)',
                        padding: '0.15rem 0.45rem',
                        background: 'var(--df-bg-surface-2)',
                        borderRadius: 'var(--df-radius-xs)',
                        border: '1px solid var(--df-border-subtle)',
                      }}
                    >
                      {device.uniqueId}
                    </span>
                    {device.hardwareImei && device.hardwareImei !== device.uniqueId && (
                      <span className="df-mono" style={{ fontSize: '0.7rem', color: 'var(--df-text-faint)' }}>
                        IMEI: {device.hardwareImei}
                      </span>
                    )}
                  </div>
                </td>
                <td style={{ padding: '1rem', fontWeight: 700, color: 'var(--df-text-main)' }}>
                  {device.name}
                </td>
                <td style={{ padding: '1rem', color: 'var(--df-text-secondary)', fontSize: '0.8rem' }}>
                  {device.model || 'Standard Traccar / Flespi'}
                </td>
                <td style={{ padding: '1rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <span className="df-pulse-live" />
                    <span style={{ fontWeight: 600, color: 'var(--df-status-ok)' }}>Attribué</span>
                  </div>
                </td>
                <td style={{ padding: '1rem' }}>
                  {binding && approval === BindingApprovalStatus.APPROVED && binding.isActive ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                      <div>
                        <span style={{ fontWeight: 700, color: 'var(--df-text-main)' }}>{binding.assetName}</span>
                        <span className="df-mono" style={{ marginLeft: '0.35rem', color: 'var(--df-text-faint)', fontSize: '0.72rem' }}>
                          ({binding.assetCode})
                        </span>
                      </div>
                      <span
                        style={{
                          display: 'inline-block',
                          width: 'fit-content',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '0.1rem 0.45rem',
                          borderRadius: '4px',
                          background: 'var(--df-status-ok-bg)',
                          border: '1px solid var(--df-status-ok-border)',
                          color: 'var(--df-status-ok)',
                        }}
                      >
                        Validé &amp; Actif (APPROVED)
                      </span>
                    </div>
                  ) : binding && approval === BindingApprovalStatus.PENDING_ADMIN_APPROVAL ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                      <div>
                        <span style={{ fontWeight: 700, color: 'var(--df-text-main)' }}>{binding.assetName}</span>
                        <span className="df-mono" style={{ marginLeft: '0.35rem', color: 'var(--df-text-faint)', fontSize: '0.72rem' }}>
                          ({binding.assetCode})
                        </span>
                      </div>
                      <span
                        style={{
                          display: 'inline-block',
                          width: 'fit-content',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '0.1rem 0.45rem',
                          borderRadius: '4px',
                          background: 'rgba(245, 158, 11, 0.14)',
                          border: '1px solid rgba(245, 158, 11, 0.35)',
                          color: '#f59e0b',
                        }}
                      >
                        En attente validation Admin SaaS
                      </span>
                    </div>
                  ) : binding && approval === BindingApprovalStatus.REJECTED ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                      <div>
                        <span style={{ fontWeight: 600, color: 'var(--df-text-secondary)' }}>{binding.assetName}</span>
                        <span className="df-mono" style={{ marginLeft: '0.35rem', color: 'var(--df-text-faint)', fontSize: '0.72rem' }}>
                          ({binding.assetCode})
                        </span>
                      </div>
                      <span
                        style={{
                          display: 'inline-block',
                          width: 'fit-content',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                          padding: '0.1rem 0.45rem',
                          borderRadius: '4px',
                          background: 'var(--df-status-danger-bg)',
                          border: '1px solid var(--df-status-danger-border)',
                          color: 'var(--df-status-danger)',
                        }}
                      >
                        Rejeté{binding.rejectionReason ? ` : ${binding.rejectionReason}` : ''}
                      </span>
                    </div>
                  ) : binding && approval === BindingApprovalStatus.APPROVED && !binding.isActive ? (
                    <span style={{ color: 'var(--df-text-muted)', fontStyle: 'italic' }}>
                      Dissocié (module non embarqué sur véhicule)
                    </span>
                  ) : (
                    <span style={{ color: 'var(--df-text-faint)', fontStyle: 'italic' }}>
                      Non embarqué sur véhicule
                    </span>
                  )}
                </td>
                <td style={{ padding: '1rem', textAlign: 'right' }}>
                  {binding && binding.isActive && approval === BindingApprovalStatus.APPROVED ? (
                    <Button variant="outline" size="sm" onClick={() => onUnbind(binding.id)}>
                      <IconUnlink size={13} className="inline mr-1 text-rose-400" />
                      Dissocier
                    </Button>
                  ) : binding && approval === BindingApprovalStatus.PENDING_ADMIN_APPROVAL ? (
                    <Button variant="outline" size="sm" onClick={() => onUnbind(binding.id)}>
                      <IconUnlink size={13} className="inline mr-1 text-amber-400" />
                      Annuler la demande
                    </Button>
                  ) : (
                    <Button variant="primary" size="sm" onClick={() => onOpenBindForDevice(device.id)}>
                      <IconLink size={13} className="inline mr-1" />
                      {approval === BindingApprovalStatus.REJECTED ? 'Nouvelle Demande' : 'Lier à un Actif'}
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

