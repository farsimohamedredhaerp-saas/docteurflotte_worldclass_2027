'use client';

import React from 'react';
import { Badge } from '../../Badge';

interface DemoBannerProps {
  hasToken: boolean;
  onExitDemo: () => void;
}

export function DemoBanner({ hasToken, onExitDemo }: DemoBannerProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-4 flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-xs font-medium"
    >
      <div className="flex items-center gap-2">
        <Badge variant="demo">MODE DÉMO 58 WILAYAS</Badge>
        <span>Vous explorez actuellement la flotte de démonstration synthétique.</span>
      </div>
      {hasToken && (
        <button
          onClick={onExitDemo}
          className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-100 text-[11px] font-bold transition-colors cursor-pointer"
        >
          Basculer sur mon espace réel
        </button>
      )}
    </div>
  );
}

