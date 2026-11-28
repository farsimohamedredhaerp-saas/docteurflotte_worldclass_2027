'use client';

import React from 'react';
import { IconLock } from '@/components/navigation/TechIcons';
import type { FiscalAuditSeal } from '@docteurflotte/contracts';

export function FiscalSealsTab({ seals }: { seals: FiscalAuditSeal[] }) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-bold text-[var(--df-text-main)]">
        Journal des Scellés Cryptographiques Immuables
      </h2>
      <p className="text-xs text-[var(--df-text-muted)]">
        Toutes les déclarations scellées génèrent une empreinte SHA-256 et une Merkle leaf rendant le dossier opposable en cas de contrôle fiscal DGI.
      </p>

      {seals.length === 0 ? (
        <div className="text-center py-12 border border-dashed border-[var(--df-border-subtle)] rounded-2xl text-[var(--df-text-muted)] text-sm">
          Aucun scellé fiscal n’a encore été généré.
        </div>
      ) : (
        <div className="space-y-3">
          {seals.map((seal) => (
            <div
              key={seal.id}
              className="p-4 rounded-xl border border-[var(--df-border-subtle)] bg-[var(--df-bg-surface-elevated)] flex flex-col md:flex-row md:items-center justify-between gap-3 text-sm"
            >
              <div>
                <div className="flex items-center gap-2">
                  <IconLock size={14} className="text-emerald-500" />
                  <span className="font-bold text-[var(--df-text-main)]">Déclaration G50</span>
                  <span className="text-xs font-mono text-[var(--df-text-muted)]">ID: {seal.declarationId}</span>
                </div>
                <div className="text-xs font-mono text-[var(--df-text-muted)] mt-1 break-all">
                  SHA-256: {seal.sha256Hash}
                </div>
              </div>
              <div className="text-right shrink-0">
                <span className="text-xs text-[var(--df-text-muted)]">
                  Scellé le {new Date(seal.sealedAt).toLocaleString('fr-DZ')}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

