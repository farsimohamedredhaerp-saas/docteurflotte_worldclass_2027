'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { Flame } from 'lucide-react';
import { INITIAL_PROACTIVE_CARDS, type ProactiveDriftCard } from './anomaliesPresets';
import { ProactiveDaemonTab } from './ProactiveDaemonTab';

const InvoiceReconcilerTab = dynamic(() =>
  import('./InvoiceReconcilerTab').then((m) => m.InvoiceReconcilerTab),
);

export function ProactiveAnomaliesWidget() {
  const [cards, setCards] = useState<ProactiveDriftCard[]>(INITIAL_PROACTIVE_CARDS);
  const [activeTab, setActiveTab] = useState<'PROACTIVE_DAEMON' | 'INVOICE_RECONCILER'>('PROACTIVE_DAEMON');

  const handleSnooze = (cardId: string) => {
    setCards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, status: 'SNOOZED', cooldownHoursRemaining: 72 } : c)),
    );
  };

  const handleCreateWorkOrder = (cardId: string) => {
    setCards((prev) =>
      prev.map((c) => (c.id === cardId ? { ...c, status: 'WORK_ORDER_CREATED' } : c)),
    );
  };

  return (
    <div
      style={{
        background: '#FFFFFF',
        color: '#0F172A',
        border: '1px solid #E2E8F0',
        borderRadius: '16px',
        padding: '24px',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.05)',
        display: 'flex',
        flexDirection: 'column',
        gap: '20px',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          borderBottom: '1px solid #E2E8F0',
          paddingBottom: '16px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: '#FFFBEB',
              border: '1px solid #FDE68A',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#D97706',
            }}
          >
            <Flame size={22} />
          </div>
          <div>
            <h3 style={{ fontSize: '16px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
              Piliers 4 &amp; 7 : Daemon Proactif 08h00 &amp; Réconciliation Factures
            </h3>
            <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>
              Machine à états avec Cooldown 72h anti-echo storm et calcul arithmétique déterministe HT / TVA 19% / Timbre DGI.
            </div>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            backgroundColor: '#F1F5F9',
            padding: '4px',
            borderRadius: '10px',
            border: '1px solid #CBD5E1',
            gap: '6px',
          }}
        >
          <button
            onClick={() => setActiveTab('PROACTIVE_DAEMON')}
            style={{
              padding: '8px 18px',
              fontSize: '12px',
              fontWeight: 800,
              borderRadius: '8px',
              border: activeTab === 'PROACTIVE_DAEMON' ? '1px solid #9A3412' : '1px solid #CBD5E1',
              cursor: 'pointer',
              backgroundColor: activeTab === 'PROACTIVE_DAEMON' ? '#EA580C' : '#FFFFFF',
              boxShadow: activeTab === 'PROACTIVE_DAEMON' ? '0 2px 4px rgba(234, 88, 12, 0.3)' : '0 1px 2px rgba(0,0,0,0.05)',
            }}
          >
            <span style={{ color: activeTab === 'PROACTIVE_DAEMON' ? '#FFFFFF' : '#0F172A', fontWeight: 800 }}>
              Veille Proactive 08h00
            </span>
          </button>
          <button
            onClick={() => setActiveTab('INVOICE_RECONCILER')}
            style={{
              padding: '8px 18px',
              fontSize: '12px',
              fontWeight: 800,
              borderRadius: '8px',
              border: activeTab === 'INVOICE_RECONCILER' ? '1px solid #9A3412' : '1px solid #CBD5E1',
              cursor: 'pointer',
              backgroundColor: activeTab === 'INVOICE_RECONCILER' ? '#EA580C' : '#FFFFFF',
              boxShadow: activeTab === 'INVOICE_RECONCILER' ? '0 2px 4px rgba(234, 88, 12, 0.3)' : '0 1px 2px rgba(0,0,0,0.05)',
            }}
          >
            <span style={{ color: activeTab === 'INVOICE_RECONCILER' ? '#FFFFFF' : '#0F172A', fontWeight: 800 }}>
              Matrice Factures (3 Scénarios)
            </span>
          </button>
        </div>
      </div>

      {activeTab === 'PROACTIVE_DAEMON' && (
        <ProactiveDaemonTab
          cards={cards}
          onSnooze={handleSnooze}
          onCreateWorkOrder={handleCreateWorkOrder}
        />
      )}

      {activeTab === 'INVOICE_RECONCILER' && <InvoiceReconcilerTab />}
    </div>
  );
}
