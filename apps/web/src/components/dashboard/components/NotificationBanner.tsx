'use client';

import React from 'react';
import { IconCheck, IconX } from '../../navigation/TechIcons';

interface NotificationBannerProps {
  message: string | null;
  onClose: () => void;
}

export function NotificationBanner({ message, onClose }: NotificationBannerProps) {
  if (!message) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mb-4 flex items-center justify-between gap-3 px-4 py-3 rounded-xl border border-blue-500/30 bg-blue-50/90 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200 shadow-sm transition-all"
    >
      <div className="flex items-center gap-2">
        <span className="text-emerald-600 dark:text-emerald-400">
          <IconCheck size={16} strokeWidth={2.5} />
        </span>
        <span className="text-xs font-semibold">{message}</span>
      </div>
      <button
        onClick={onClose}
        className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors p-1 cursor-pointer"
        aria-label="Fermer la notification"
      >
        <IconX size={14} />
      </button>
    </div>
  );
}

