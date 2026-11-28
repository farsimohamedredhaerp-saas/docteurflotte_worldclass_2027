'use client';

import React from 'react';

export function DashboardFooter() {
  return (
    <footer className="pt-6 border-t border-slate-200/90 dark:border-slate-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
      <div>
        DocteurFlotte © 2026-2027 — Console d&apos;Opérations et Maintenance 5.0 des Actifs Connectés.
      </div>
      <div className="font-mono flex items-center gap-4 text-[11px]">
        <span>PostgreSQL RLS</span>
        <span>Redis 7.2</span>
        <span>Traccar Gateway</span>
        <span>Loi 18-07 ANPDP</span>
      </div>
    </footer>
  );
}

