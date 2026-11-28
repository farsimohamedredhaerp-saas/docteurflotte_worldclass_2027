'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Navbar } from '../../components/navigation/Navbar';
import { Button } from '../../components/Button';
import { Badge } from '../../components/Badge';
import { useDemoMode } from '../../context/DemoModeContext';
import { UserRole } from '@docteurflotte/contracts';
import { IconRadio, IconCpu, IconLink, IconX, IconPlus, IconRefreshCw, IconShieldCheck } from '../../components/navigation/TechIcons';
import { useTelematicsData } from './hooks/useTelematicsData';
import { TelematicsFleetTab } from './components/TelematicsFleetTab';

// Lazy-loading de l'onglet secondaire & modales via next/dynamic
const TelematicsDevicesTab = dynamic(() =>
  import('./components/TelematicsDevicesTab').then((m) => m.TelematicsDevicesTab)
);
const RegisterDeviceModal = dynamic(
  () => import('./components/RegisterDeviceModal').then((m) => m.RegisterDeviceModal),
  { ssr: false }
);
const BindAssetModal = dynamic(
  () => import('./components/BindAssetModal').then((m) => m.BindAssetModal),
  { ssr: false }
);

export default function TelematicsPage() {
  const { isDemoMode, session } = useDemoMode();
  const isPlatformAdmin = session?.user?.role === UserRole.PLATFORM_ADMIN;
  const [activeTab, setActiveTab] = useState<'FLEET' | 'DEVICES'>('FLEET');
  const [isAddDeviceModalOpen, setIsAddDeviceModalOpen] = useState(false);
  const [isBindModalOpen, setIsBindModalOpen] = useState(false);
  const [bindInitialDeviceId, setBindInitialDeviceId] = useState<string | undefined>(undefined);

  const {
    fleetLive,
    devices,
    assets,
    isLoading,
    isSyncing,
    feedback,
    clearFeedback,
    activeBindingByDeviceId,
    latestBindingByDeviceId,
    stats,
    registerDevice,
    syncGateways,
    bindDevice,
    unbindDevice,
  } = useTelematicsData(isDemoMode);

  const handleOpenBindForDevice = (deviceId: string) => {
    setBindInitialDeviceId(deviceId);
    setIsBindModalOpen(true);
  };

  return (
    <>
      <Navbar />

      <main className="df-container" style={{ paddingTop: '0.5rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '2rem',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
              <h1 style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--df-text-main)', letterSpacing: '-0.02em' }}>
                Console Télématique &amp; Fleet Live
              </h1>
              <Badge variant="ok">Traccar + Flespi HTTP Stream</Badge>
            </div>
            <p style={{ fontSize: '0.875rem', color: 'var(--df-text-muted)', marginTop: '0.2rem' }}>
              Ingestion résiliente, dédoublonnage strict, appairage d&apos;actifs et flux de positions temps réel.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
            <Link
              href="/telematics/hardware"
              style={{
                textDecoration: 'none',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 0.85rem',
                borderRadius: 'var(--df-radius-sm)',
                backgroundColor: 'rgba(99, 102, 241, 0.15)',
                border: '1px solid rgba(99, 102, 241, 0.4)',
                color: '#818cf8',
                fontSize: '0.8rem',
                fontWeight: 700,
              }}
            >
              <IconRadio size={14} />
              <span>Matériels IoT Compatibles</span>
            </Link>
            {isPlatformAdmin && (
              <Button
                variant="outline"
                size="sm"
                disabled={isDemoMode || isSyncing}
                onClick={syncGateways}
              >
                <IconRefreshCw size={14} className={`inline mr-1 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Synchro...' : 'Synchro Traccar / Flespi'}
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              disabled={devices.length === 0 || assets.length === 0}
              onClick={() => {
                setBindInitialDeviceId(undefined);
                setIsBindModalOpen(true);
              }}
            >
              <IconLink size={14} className="inline mr-1" />
              Nouvel Appairage
            </Button>
            {isPlatformAdmin && (
              <Button variant="primary" size="sm" onClick={() => setIsAddDeviceModalOpen(true)}>
                <IconPlus size={14} className="inline mr-1" />
                Enregistrer Boîtier GPS
              </Button>
            )}
          </div>
        </div>

        {!isPlatformAdmin && (
          <div
            style={{
              padding: '0.85rem 1.15rem',
              borderRadius: 'var(--df-radius-md)',
              marginBottom: '1.25rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              background: 'var(--df-status-info-bg)',
              border: '1px solid var(--df-status-info-border)',
              color: 'var(--df-status-info-text)',
              fontSize: '0.82rem',
              lineHeight: 1.5,
            }}
          >
            <IconShieldCheck size={18} style={{ flexShrink: 0 }} />
            <span>
              <strong>Gouvernance Réglementaire DZ :</strong> Les boîtiers GPS sont attribués à votre organisation par l&apos;administrateur SaaS DocteurFlotte. Vous pouvez affecter librement un boîtier attribué à l&apos;un de vos véhicules ; l&apos;appairage devient actif dès sa validation réglementaire par l&apos;administrateur SaaS.
            </span>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            style={{
              padding: '0.85rem 1.25rem',
              borderRadius: 'var(--df-radius-md)',
              marginBottom: '1.75rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              background: feedback.type === 'success' ? 'var(--df-status-ok-bg)' : 'var(--df-status-danger-bg)',
              color: feedback.type === 'success' ? 'var(--df-status-ok)' : 'var(--df-status-danger)',
              border: `1px solid ${feedback.type === 'success' ? 'var(--df-status-ok-border)' : 'var(--df-status-danger-border)'}`,
            }}
          >
            <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>{feedback.message}</span>
            <button
              onClick={clearFeedback}
              aria-label="Fermer"
              style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontSize: '1rem', display: 'flex', alignItems: 'center' }}
            >
              <IconX size={16} />
            </button>
          </div>
        )}

        <section style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '1rem', marginBottom: '2rem' }}>
          <div className="df-glass" style={{ padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--df-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Passerelle Traccar</span>
              <span className="df-pulse-live" />
            </div>
            <div className="df-mono" style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--df-status-ok)', marginTop: '0.35rem' }}>
              En Ligne
            </div>
            <span className="df-mono" style={{ fontSize: '0.72rem', color: 'var(--df-text-faint)' }}>Port 5055 • Taux erreur : 0%</span>
          </div>

          <div className="df-glass" style={{ padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--df-text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Boîtiers GPS Actifs</span>
              <span className="df-mono" style={{ fontSize: '0.75rem', color: 'var(--df-text-faint)' }}>{devices.length} enregistrés</span>
            </div>
            <div className="df-mono" style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--df-text-main)', marginTop: '0.35rem' }}>
              {stats.boundDevicesCount}
            </div>
            <span style={{ fontSize: '0.72rem', color: 'var(--df-text-faint)' }}>Appairés aux actifs</span>
          </div>

          <div className="df-glass" style={{ padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--df-accent-cyan)', fontWeight: 600, textTransform: 'uppercase' }}>En Déplacement</span>
              <span className="df-mono" style={{ fontSize: '0.75rem', color: 'var(--df-accent-cyan)' }}>Vitesse &gt; 0</span>
            </div>
            <div className="df-mono" style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--df-accent-cyan)', marginTop: '0.35rem' }}>
              {stats.movingCount}
            </div>
            <span style={{ fontSize: '0.72rem', color: 'var(--df-text-faint)' }}>Sur les routes en mission</span>
          </div>

          <div className="df-glass" style={{ padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--df-status-danger)', fontWeight: 600, textTransform: 'uppercase' }}>Seuil Révision Atteint</span>
              <span className="df-mono" style={{ fontSize: '0.75rem', color: 'var(--df-status-danger)' }}>Compteur alerté</span>
            </div>
            <div className="df-mono" style={{ fontSize: '1.8rem', fontWeight: 800, color: 'var(--df-status-danger)', marginTop: '0.35rem' }}>
              {stats.maintenanceDueCount}
            </div>
            <span style={{ fontSize: '0.72rem', color: 'var(--df-text-faint)' }}>OT préventif auto généré</span>
          </div>
        </section>

        <div role="tablist" aria-label="Vues télématiques" style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem', background: 'var(--df-bg-surface-2)', padding: '0.35rem', borderRadius: 'var(--df-radius-md)', border: '1px solid var(--df-border-subtle)', width: 'fit-content' }}>
          <button
            role="tab"
            aria-selected={activeTab === 'FLEET'}
            onClick={() => setActiveTab('FLEET')}
            style={{
              padding: '0.45rem 1.15rem',
              borderRadius: 'var(--df-radius-sm)',
              fontSize: '0.825rem',
              fontWeight: 700,
              border: 'none',
              background: activeTab === 'FLEET' ? 'var(--df-accent-blue)' : 'transparent',
              color: activeTab === 'FLEET' ? '#ffffff' : 'var(--df-text-secondary)',
              cursor: 'pointer',
              transition: 'all var(--df-transition-fast)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <IconRadio size={14} />
            <span>Fleet Live — Supervision de Flotte</span>
          </button>
          <button
            role="tab"
            aria-selected={activeTab === 'DEVICES'}
            onClick={() => setActiveTab('DEVICES')}
            style={{
              padding: '0.45rem 1.15rem',
              borderRadius: 'var(--df-radius-sm)',
              fontSize: '0.825rem',
              fontWeight: 700,
              border: 'none',
              background: activeTab === 'DEVICES' ? 'var(--df-accent-blue)' : 'transparent',
              color: activeTab === 'DEVICES' ? '#ffffff' : 'var(--df-text-secondary)',
              cursor: 'pointer',
              transition: 'all var(--df-transition-fast)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <IconCpu size={14} />
            <span>Boîtiers GPS &amp; Appairages ({devices.length})</span>
          </button>
        </div>

        {activeTab === 'FLEET' ? (
          <TelematicsFleetTab isLoading={isLoading} fleetLive={fleetLive} />
        ) : (
          <TelematicsDevicesTab
            isLoading={isLoading}
            isPlatformAdmin={isPlatformAdmin}
            devices={devices}
            activeBindingByDeviceId={activeBindingByDeviceId}
            latestBindingByDeviceId={latestBindingByDeviceId}
            onOpenAddDevice={() => setIsAddDeviceModalOpen(true)}
            onOpenBindForDevice={handleOpenBindForDevice}
            onUnbind={unbindDevice}
          />
        )}

        {isPlatformAdmin && isAddDeviceModalOpen && (
          <RegisterDeviceModal
            isOpen={isAddDeviceModalOpen}
            onClose={() => setIsAddDeviceModalOpen(false)}
            onSubmit={registerDevice}
          />
        )}

        {isBindModalOpen && (
          <BindAssetModal
            isOpen={isBindModalOpen}
            assets={assets}
            devices={devices}
            initialDeviceId={bindInitialDeviceId}
            errorMessage={feedback?.type === 'error' ? feedback.message : null}
            onClose={() => setIsBindModalOpen(false)}
            onSubmit={bindDevice}
          />
        )}
      </main>
    </>
  );
}
