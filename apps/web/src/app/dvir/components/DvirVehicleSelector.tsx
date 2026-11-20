'use client';

import React from 'react';
import { Badge } from '@/components/Badge';
import { Card } from '@/components/ui/Card';
import { IconTruck } from '@/components/navigation/TechIcons';
import { VehicleSilhouette } from '@/components/ui/VehicleSilhouette';
import { VehicleProfile, DvirLanguage } from '../types';
import { DVIR_I18N } from '../lib/dvirConstants';
import { formatNumber } from '@/lib/formatters';

export interface DvirVehicleSelectorProps {
  vehicles: VehicleProfile[];
  selectedAssetId: string;
  onSelectVehicle: (id: string) => void;
  selectedVehicle: VehicleProfile | null;
  language: DvirLanguage;
}

export const DvirVehicleSelector: React.FC<DvirVehicleSelectorProps> = ({
  vehicles,
  selectedAssetId,
  onSelectVehicle,
  selectedVehicle,
  language,
}) => {
  const t = DVIR_I18N[language] || DVIR_I18N.fr;

  return (
    <Card variant="default" padding="md" className="mb-6 bg-white dark:bg-[#111827]">
      <div className="flex items-center gap-2 mb-3">
        <IconTruck size={18} className="text-blue-500" />
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
          {t.vehicleSelectorTitle}
        </h2>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-center">
        <div className="md:col-span-2">
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
            {t.vehicleFleetLabel}
          </label>
          <select
            value={selectedAssetId}
            onChange={(e) => onSelectVehicle(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">{t.chooseVehiclePlaceholder}</option>
            {vehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.plate} — {v.name} ({v.wilaya})
              </option>
            ))}
          </select>
        </div>

        {selectedVehicle && (
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 text-xs space-y-2">
            <div className="flex items-center gap-3 pb-2 border-b border-slate-200/80 dark:border-slate-800">
              <div className="w-12 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                <VehicleSilhouette brand={selectedVehicle.name} category={selectedVehicle.category} size="sm" />
              </div>
              <div>
                <div className="font-bold text-slate-900 dark:text-slate-100">{selectedVehicle.plate}</div>
                <div className="text-[11px] text-slate-500">{selectedVehicle.name}</div>
              </div>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">
                {language === 'ar' ? 'السائق المعتاد :' : language === 'en' ? 'Regular Driver:' : 'Chauffeur habituel :'}
              </span>
              <strong className="text-slate-900 dark:text-slate-100">{selectedVehicle.driverName}</strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">
                {language === 'ar' ? 'العداد التليماتيكي :' : language === 'en' ? 'Telematics Odometer:' : 'Odomètre télématique :'}
              </span>
              <strong className="font-mono text-blue-600 dark:text-blue-400 df-number-isolated">
                {formatNumber(selectedVehicle.odometerKm, language)} km
              </strong>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-slate-500">
                {language === 'ar' ? 'آخر معاينة :' : language === 'en' ? 'Last Inspection:' : 'Dernier contrôle :'}
              </span>
              <Badge variant={selectedVehicle.lastInspectionResult === 'PASS' ? 'ok' : 'danger'}>
                {selectedVehicle.lastInspectionResult === 'PASS'
                  ? (language === 'ar' ? 'سليم' : language === 'en' ? 'Pass' : 'Conforme')
                  : (language === 'ar' ? 'عطب' : language === 'en' ? 'Defect' : 'Défaut')}
              </Badge>
            </div>
          </div>
        )}
      </div>
    </Card>
  );
};
