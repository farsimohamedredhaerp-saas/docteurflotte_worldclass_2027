'use client';

import React from 'react';
import Link from 'next/link';
import { Button } from '../../../components/Button';
import { Badge } from '../../../components/Badge';
import { IconRadio, IconTruck } from '../../../components/navigation/TechIcons';
import type { FleetLiveAsset } from '@docteurflotte/contracts';

interface TelematicsFleetTabProps {
  isLoading: boolean;
  fleetLive: FleetLiveAsset[];
}

export function TelematicsFleetTab({ isLoading, fleetLive }: TelematicsFleetTabProps) {
  if (isLoading) {
    return (
      <div className="df-glass" style={{ padding: '3.5rem', textAlign: 'center', color: 'var(--df-text-muted)' }}>
        Acquisition du flux télématique Fleet Live...
      </div>
    );
  }

  if (fleetLive.length === 0) {
    return (
      <div className="df-glass" style={{ padding: '3.5rem 2rem', textAlign: 'center' }}>
        <div style={{ width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(59, 130, 246, 0.1)', border: '1px solid rgba(59, 130, 246, 0.2)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#60a5fa', marginBottom: '1rem' }}>
          <IconRadio size={24} />
        </div>
        <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: 'var(--df-text-main)', marginBottom: '0.5rem' }}>
          Aucun actif opérationnel détecté
        </h3>
        <p style={{ fontSize: '0.85rem', color: 'var(--df-text-muted)', maxWidth: '420px', margin: '0 auto 1.5rem auto' }}>
          Créez des actifs et appairez des boîtiers GPS Traccar pour visualiser les vitesses, contacts et compteurs en direct.
        </p>
        <Link href="/assets" style={{ textDecoration: 'none' }}>
          <Button variant="primary" size="sm">
            <IconTruck size={14} className="inline mr-1" />
            Voir les Actifs
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="df-glass" style={{ overflowX: 'auto' }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
        <thead>
          <tr style={{ borderBottom: '1px solid var(--df-border-subtle)', color: 'var(--df-text-muted)', fontSize: '0.72rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            <th style={{ padding: '1rem' }}>Code Parc</th>
            <th style={{ padding: '1rem' }}>Désignation Actif</th>
            <th style={{ padding: '1rem' }}>Statut Liaison GPS</th>
            <th style={{ padding: '1rem' }}>Vitesse Live</th>
            <th style={{ padding: '1rem' }}>Contact ACC</th>
            <th style={{ padding: '1rem' }}>Dernière Position</th>
            <th style={{ padding: '1rem' }}>Compteur Certifié</th>
            <th style={{ padding: '1rem', textAlign: 'right' }}>Maintenance</th>
          </tr>
        </thead>
        <tbody>
          {fleetLive.map((asset) => {
            const isMoving = asset.speed > 0;
            const hasGps = asset.latitude && asset.longitude;

            return (
              <tr
                key={asset.assetId}
                style={{
                  borderBottom: '1px solid var(--df-border-subtle)',
                  transition: 'background var(--df-transition-fast)',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'var(--df-bg-surface-2)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <td style={{ padding: '1rem' }}>
                  <span
                    className="df-mono"
                    style={{
                      fontWeight: 800,
                      color: 'var(--df-text-main)',
                      padding: '0.2rem 0.5rem',
                      background: 'var(--df-bg-surface-2)',
                      borderRadius: 'var(--df-radius-xs)',
                      border: '1px solid var(--df-border-subtle)',
                    }}
                  >
                    {asset.assetCode}
                  </span>
                </td>
                <td style={{ padding: '1rem' }}>
                  <div style={{ fontWeight: 700, color: 'var(--df-text-main)' }}>{asset.assetName}</div>
                  <span style={{ fontSize: '0.72rem', color: 'var(--df-text-faint)' }}>{asset.assetCategory}</span>
                </td>
                <td style={{ padding: '1rem' }}>
                  {asset.deviceUniqueId ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                      <span className="df-pulse-live" />
                      <div>
                        <span style={{ fontWeight: 600, color: 'var(--df-status-ok)', fontSize: '0.78rem' }}>Connecté</span>
                        <div className="df-mono" style={{ fontSize: '0.7rem', color: 'var(--df-text-faint)' }}>{asset.deviceUniqueId}</div>
                      </div>
                    </div>
                  ) : (
                    <Badge variant="demo">Non Appairé</Badge>
                  )}
                </td>
                <td style={{ padding: '1rem' }}>
                  <span
                    className="df-mono"
                    style={{
                      fontWeight: 800,
                      fontSize: '0.95rem',
                      color: isMoving ? 'var(--df-accent-cyan)' : 'var(--df-text-muted)',
                    }}
                  >
                    {asset.speed} km/h
                  </span>
                  {isMoving && <span style={{ marginLeft: '0.35rem', fontSize: '0.7rem', color: 'var(--df-status-ok)' }}>• En route</span>}
                </td>
                <td style={{ padding: '1rem' }}>
                  <Badge variant={asset.ignition ? 'ok' : 'info'}>
                    {asset.ignition ? 'Contact ON' : 'Contact OFF'}
                  </Badge>
                </td>
                <td style={{ padding: '1rem' }}>
                  {hasGps ? (
                    <div className="df-mono" style={{ fontSize: '0.75rem', color: 'var(--df-text-secondary)' }}>
                      {asset.latitude?.toFixed(4)}° N, {asset.longitude?.toFixed(4)}° E
                    </div>
                  ) : (
                    <span style={{ color: 'var(--df-text-faint)', fontSize: '0.75rem' }}>En attente fix GPS</span>
                  )}
                </td>
                <td style={{ padding: '1rem' }}>
                  <span className="df-mono" style={{ fontWeight: 800, color: 'var(--df-text-main)' }}>
                    {asset.currentMeterValue.toLocaleString()} km
                  </span>
                </td>
                <td style={{ padding: '1rem', textAlign: 'right' }}>
                  {asset.maintenanceDue ? (
                    <Badge variant="danger" pulse>Révision Requise</Badge>
                  ) : (
                    <Badge variant="ok">Nominal</Badge>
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

