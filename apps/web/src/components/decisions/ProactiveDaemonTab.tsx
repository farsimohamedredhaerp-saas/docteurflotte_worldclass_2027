'use client';

import React from 'react';
import { Clock, Wrench } from 'lucide-react';
import type { ProactiveDriftCard } from './anomaliesPresets';

interface ProactiveDaemonTabProps {
  cards: ProactiveDriftCard[];
  onSnooze: (cardId: string) => void;
  onCreateWorkOrder: (cardId: string) => void;
}

export function ProactiveDaemonTab({
  cards,
  onSnooze,
  onCreateWorkOrder,
}: ProactiveDaemonTabProps) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div
        style={{
          padding: '12px 16px',
          background: '#FFFBEB',
          border: '1px solid #FDE68A',
          borderRadius: '10px',
          fontSize: '12px',
          color: '#92400E',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Clock size={16} color="#d97706" />
          <strong>Verrou Anti-Echo Storm Actif :</strong> Aucune ré-émission d&apos;alerte sous 72h si non acquittée ou si un Ordre de Travail est en cours.
        </span>
        <span style={{ fontFamily: 'monospace', fontWeight: 700 }}>
          Scan Dérives TimescaleDB : OPÉRATIONNEL
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '16px',
        }}
      >
        {cards.map((card) => (
          <div
            key={card.id}
            style={{
              background: '#F8FAFC',
              border: '1px solid #CBD5E1',
              borderRadius: '12px',
              padding: '18px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottom: '1px solid #E2E8F0',
                paddingBottom: '10px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span
                  style={{
                    background: '#0F172A',
                    color: '#FFFFFF',
                    fontSize: '11px',
                    fontWeight: 800,
                    padding: '3px 8px',
                    borderRadius: '6px',
                    fontFamily: 'monospace',
                  }}
                >
                  {card.vehiclePlate}
                </span>
                <span style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                  {card.subsystem}
                </span>
              </div>

              <span
                style={{
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '3px 8px',
                  borderRadius: '6px',
                  background:
                    card.status === 'WORK_ORDER_CREATED'
                      ? '#ECFDF5'
                      : card.status === 'SNOOZED'
                        ? '#E2E8F0'
                        : '#FEF3C7',
                  color:
                    card.status === 'WORK_ORDER_CREATED'
                      ? '#065F46'
                      : card.status === 'SNOOZED'
                        ? '#475569'
                        : '#92400E',
                  border:
                    card.status === 'WORK_ORDER_CREATED'
                      ? '1px solid #A7F3D0'
                      : card.status === 'SNOOZED'
                        ? '1px solid #CBD5E1'
                        : '1px solid #FDE68A',
                }}
              >
                {card.status === 'WORK_ORDER_CREATED'
                  ? 'Ordre de Travail Créé'
                  : card.status === 'SNOOZED'
                    ? 'Mise en veille 72h'
                    : 'Zero-Prompt Matinal 08h00'}
              </span>
            </div>

            <div>
              <h4 style={{ fontSize: '14px', fontWeight: 800, color: '#0F172A', margin: 0 }}>
                {card.anomalyType}
              </h4>
              <div style={{ fontSize: '12px', color: '#64748B', marginTop: '2px' }}>{card.metric}</div>
              <div
                style={{
                  marginTop: '6px',
                  background: '#FFFFFF',
                  border: '1px solid #E2E8F0',
                  borderRadius: '6px',
                  padding: '8px 12px',
                  fontSize: '12px',
                  fontFamily: 'monospace',
                  fontWeight: 700,
                  color: '#B45309',
                }}
              >
                {card.drift}
              </div>
            </div>

            <div
              style={{
                fontSize: '11px',
                color: '#475569',
                background: '#F1F5F9',
                padding: '8px 10px',
                borderRadius: '6px',
              }}
            >
              <strong style={{ color: '#0F172A' }}>Preuve Physique :</strong> {card.physicalLaw}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              <div
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #BBF7D0',
                  borderRadius: '8px',
                  padding: '8px 10px',
                }}
              >
                <div style={{ fontSize: '10px', fontWeight: 700, color: '#166534', textTransform: 'uppercase' }}>
                  Action Préventive :
                </div>
                <div style={{ fontSize: '14px', fontWeight: 800, color: '#047857', fontFamily: 'monospace', marginTop: '2px' }}>
                  {card.estimatedCostDzd.toLocaleString('fr-DZ')} DZD
                </div>
              </div>

              <div
                style={{
                  background: '#FFFFFF',
                  border: '1px solid #FECACA',
                  borderRadius: '8px',
                  padding: '8px 10px',
                }}
              >
                <div style={{ fontSize: '10px', fontWeight: 700, color: '#991B1B', textTransform: 'uppercase' }}>
                  Risque Inaction :
                </div>
                <div style={{ fontSize: '14px', fontWeight: 800, color: '#DC2626', fontFamily: 'monospace', marginTop: '2px' }}>
                  {card.inactionRiskDzd.toLocaleString('fr-DZ')} DZD
                </div>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingTop: '8px',
                borderTop: '1px solid #E2E8F0',
              }}
            >
              <span style={{ fontSize: '11px', color: '#64748B', fontFamily: 'monospace' }}>
                Cooldown actif : <strong>{card.cooldownHoursRemaining}h</strong>
              </span>

              {card.status === 'ACTIVE_CARD' && (
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    onClick={() => onSnooze(card.id)}
                    style={{
                      padding: '8px 16px',
                      fontSize: '11px',
                      fontWeight: 800,
                      borderRadius: '6px',
                      border: '1px solid #94A3B8',
                      backgroundColor: '#F1F5F9',
                      color: '#0F172A',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ color: '#0F172A', fontWeight: 800 }}>Snooze 72h</span>
                  </button>
                  <button
                    onClick={() => onCreateWorkOrder(card.id)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '8px 18px',
                      fontSize: '11px',
                      fontWeight: 800,
                      borderRadius: '6px',
                      border: '1px solid #065F46',
                      backgroundColor: '#059669',
                      color: '#FFFFFF',
                      cursor: 'pointer',
                      boxShadow: '0 2px 6px rgba(5, 150, 105, 0.4)',
                    }}
                  >
                    <Wrench size={14} color="#FFFFFF" />
                    <span style={{ color: '#FFFFFF', fontWeight: 800 }}>Créer OT 1-Clic</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

