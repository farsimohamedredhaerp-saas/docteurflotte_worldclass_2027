'use client';

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { useDemoMode } from '../../context/DemoModeContext';
import { Navbar } from '../../components/navigation/Navbar';
import { Button } from '../../components/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { IconPlus } from '../../components/navigation/TechIcons';
import { useTcoData } from './hooks/useTcoData';
import { TcoSidebar } from './components/TcoSidebar';
import { TcoAnalyticalView } from './components/TcoAnalyticalView';
import type { AssetTcoRecord, TcoViewMode } from './types';

export type { AssetTcoRecord };

const TcoCostTwinView = dynamic(() =>
  import('./components/TcoCostTwinView').then((m) => m.TcoCostTwinView)
);
const TcoRecordModal = dynamic(
  () => import('./components/TcoRecordModal').then((m) => m.TcoRecordModal),
  { ssr: false }
);

export default function TcoPage() {
  const { isDemoMode } = useDemoMode();
  const [activeView, setActiveView] = useState<TcoViewMode>('ANALYTICAL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<AssetTcoRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; plate: string } | null>(null);

  const {
    tcoRecords,
    costTwins,
    selectedCategory,
    setSelectedCategory,
    statusFilter,
    setStatusFilter,
    statusCounts,
    filteredData,
    notification,
    saveRecord,
    deleteRecord,
  } = useTcoData(isDemoMode);

  const handleOpenAdd = () => {
    setEditingRecord(null);
    setIsModalOpen(true);
  };

  const handleOpenEdit = (rec: AssetTcoRecord) => {
    setEditingRecord(rec);
    setIsModalOpen(true);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    deleteRecord(deleteTarget.id, deleteTarget.plate);
    setDeleteTarget(null);
  };

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--df-bg-base)', color: 'var(--df-text-main)' }}>
      <Navbar />

      <div style={{ maxWidth: '1440px', margin: '0 auto', padding: '0 1.25rem 3rem 1.25rem' }}>
        {notification && (
          <div
            role="status"
            style={{
              background: 'var(--df-bg-surface-1)',
              border: '1px solid var(--df-accent-blue)',
              color: 'var(--df-text-main)',
              padding: '0.85rem 1.25rem',
              borderRadius: 'var(--df-radius-md)',
              marginBottom: '1.25rem',
              boxShadow: 'var(--df-shadow-md)',
            }}
          >
            {notification}
          </div>
        )}

        <div style={{ display: 'flex', gap: '1.25rem', alignItems: 'flex-start' }}>
          <TcoSidebar
            statusFilter={statusFilter}
            onSelectStatus={setStatusFilter}
            counts={statusCounts}
            onOpenAdd={handleOpenAdd}
          />

          <main style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                padding: '1.25rem 1.5rem',
                background: 'var(--df-bg-surface-1)',
                border: '1px solid var(--df-border-subtle)',
                borderRadius: 'var(--df-radius-lg)',
                marginBottom: '1.25rem',
                boxShadow: 'var(--df-shadow-sm)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '1rem',
              }}
            >
              <div>
                <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: '0 0 0.25rem 0', color: 'var(--df-text-main)' }}>
                  Contrôle de Gestion &amp; TCO au Kilomètre / Heure
                </h1>
                <p style={{ fontSize: '0.80rem', color: 'var(--df-text-secondary)', margin: 0 }}>
                  Décomposition analytique des coûts d&apos;exploitation et suivi des écarts budgétaires.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', background: 'var(--df-bg-surface-2)', padding: '3px', borderRadius: 'var(--df-radius-md)', border: '1px solid var(--df-border-subtle)' }}>
                  <button
                    type="button"
                    onClick={() => setActiveView('ANALYTICAL')}
                    style={{
                      padding: '0.40rem 0.75rem',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      borderRadius: 'var(--df-radius-sm)',
                      background: activeView === 'ANALYTICAL' ? 'var(--df-accent-blue)' : 'transparent',
                      color: activeView === 'ANALYTICAL' ? '#FFFFFF' : 'var(--df-text-secondary)',
                      border: 'none',
                      cursor: 'pointer',
                    }}
                  >
                    Vue Analytique
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveView('COST_TWIN')}
                    style={{
                      padding: '0.40rem 0.75rem',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      borderRadius: 'var(--df-radius-sm)',
                      background: activeView === 'COST_TWIN' ? 'var(--df-accent-blue)' : 'transparent',
                      color: activeView === 'COST_TWIN' ? '#FFFFFF' : 'var(--df-text-secondary)',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                    }}
                  >
                    <span style={{ fontSize: '9px', fontWeight: 800, padding: '1px 4px', borderRadius: '3px', background: 'rgba(245,158,11,0.2)', color: '#F59E0B' }}>
                      MODE 0 &amp; 1
                    </span>
                    Jumeau de Coût DZD/km
                  </button>
                </div>
                {activeView === 'ANALYTICAL' && (
                  <Button variant="primary" size="sm" onClick={handleOpenAdd}>
                    <IconPlus size={14} />
                    <span>Nouvelle Fiche TCO</span>
                  </Button>
                )}
              </div>
            </div>

            {activeView === 'ANALYTICAL' ? (
              <TcoAnalyticalView
                totalRecordsCount={tcoRecords.length}
                filteredData={filteredData}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
                onOpenAdd={handleOpenAdd}
                onOpenEdit={handleOpenEdit}
                onDelete={(id, plate) => setDeleteTarget({ id, plate })}
              />
            ) : (
              <TcoCostTwinView costTwins={costTwins} />
            )}
          </main>
        </div>
      </div>

      {isModalOpen && (
        <TcoRecordModal
          isOpen={isModalOpen}
          editingRecord={editingRecord}
          onClose={() => setIsModalOpen(false)}
          onSave={saveRecord}
        />
      )}

      <ConfirmDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
        title="Supprimer la fiche TCO"
        description={`Confirmez-vous la suppression définitive de la fiche analytique TCO pour le véhicule ${deleteTarget?.plate} ?`}
        confirmLabel="Supprimer"
        cancelLabel="Annuler"
        variant="danger"
      />
    </div>
  );
}
