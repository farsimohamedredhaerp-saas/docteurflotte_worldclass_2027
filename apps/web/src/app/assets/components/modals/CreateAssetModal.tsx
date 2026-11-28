'use client';

import React, { useState } from 'react';
import { AssetCategory, MeterType, TelematicsDevice, UserRole } from '@docteurflotte/contracts';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/Button';
import { IconCpu, IconRadio, IconSearch } from '@/components/navigation/TechIcons';
import { useDemoMode } from '@/context/DemoModeContext';
import { CreateAssetFormData } from '../../types';

export interface CreateAssetModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: CreateAssetFormData) => Promise<boolean>;
  onResolveOem: (query: string) => Promise<Partial<CreateAssetFormData> | null>;
  availableDevices?: TelematicsDevice[];
  isSubmitting: boolean;
  isResolvingOem: boolean;
}

type TelematicsLinkMode = 'NONE' | 'NEW_IMEI' | 'EXISTING_DEVICE';

const defaultForm: CreateAssetFormData = {
  name: '',
  code: '',
  category: AssetCategory.HEAVY_TRUCK,
  brand: '',
  model: '',
  year: new Date().getFullYear(),
  primaryMeterType: MeterType.ODOMETER_KM,
  initialMeterValue: 0,
  maintenanceIntervalValue: 10000,
  telematicsDeviceId: '',
  telematicsImei: '',
  telematicsDeviceName: '',
  telematicsDeviceModel: 'Teltonika FMB920',
  syncToGateways: true,
};

export const CreateAssetModal: React.FC<CreateAssetModalProps> = ({
  isOpen,
  onClose,
  onSubmit,
  onResolveOem,
  availableDevices = [],
  isSubmitting,
  isResolvingOem,
}) => {
  const { session } = useDemoMode();
  const isPlatformAdmin = session?.user?.role === UserRole.PLATFORM_ADMIN;
  const [oemQuery, setOemQuery] = useState('');
  const [linkMode, setLinkMode] = useState<TelematicsLinkMode>('NONE');
  const [formData, setFormData] = useState<CreateAssetFormData>(defaultForm);

  const handleOemSearch = async () => {
    if (!oemQuery.trim()) return;
    const resolved = await onResolveOem(oemQuery);
    if (resolved) setFormData((prev) => ({ ...prev, ...resolved }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: CreateAssetFormData = {
      ...formData,
      telematicsDeviceId:
        linkMode === 'EXISTING_DEVICE' ? formData.telematicsDeviceId || undefined : undefined,
      telematicsImei:
        linkMode === 'NEW_IMEI' ? formData.telematicsImei?.trim() || undefined : undefined,
      telematicsDeviceName:
        linkMode === 'NEW_IMEI' ? formData.telematicsDeviceName?.trim() || undefined : undefined,
      telematicsDeviceModel:
        linkMode === 'NEW_IMEI' ? formData.telematicsDeviceModel?.trim() || undefined : undefined,
      syncToGateways: linkMode === 'NEW_IMEI' ? formData.syncToGateways !== false : undefined,
    };

    if (await onSubmit(payload)) {
      setFormData(defaultForm);
      setLinkMode('NONE');
      setOemQuery('');
      onClose();
    }
  };

  const inputClass = 'w-full px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100';

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Enregistrer un Nouvel Actif de Flotte"
      subtitle="Immatriculation, rattachement de jauge et importation de fiche constructeur OEM"
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* BANDEAU RECHERCHE OEM RMI */}
        <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-900/60">
          <div className="flex items-center gap-2 mb-2 text-xs font-bold text-indigo-900 dark:text-indigo-200">
            <IconCpu size={14} className="text-indigo-600 dark:text-indigo-400" />
            <span>Résolution Automatique Constructeur OEM (RMI Scraper)</span>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={oemQuery}
              onChange={(e) => setOemQuery(e.target.value)}
              placeholder="VIN (17 car.) ou Marque/Modèle (ex: Renault K480, Shacman X3000)..."
              className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-indigo-200 dark:border-indigo-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder-indigo-300 dark:placeholder-indigo-600 focus:outline-none"
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleOemSearch}
              disabled={isResolvingOem || !oemQuery.trim()}
              className="inline-flex items-center gap-1"
            >
              <IconSearch size={12} />
              <span>{isResolvingOem ? 'Scraping...' : 'Résoudre OEM'}</span>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Code / Immatriculation *</label>
            <input
              type="text"
              value={formData.code}
              onChange={(e) => setFormData({ ...formData, code: e.target.value })}
              placeholder="16-10492-00"
              required
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Désignation *</label>
            <input
              type="text"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              placeholder="Tracteur Routier Renault K480"
              required
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Catégorie</label>
            <select
              value={formData.category}
              onChange={(e) => setFormData({ ...formData, category: e.target.value as AssetCategory })}
              className={inputClass}
            >
              <option value={AssetCategory.HEAVY_TRUCK}>Poids Lourd</option>
              <option value={AssetCategory.ROAD_VEHICLE}>Véhicule Utilitaire / Léger</option>
              <option value={AssetCategory.CONSTRUCTION_EQUIPMENT}>Engin BTP / Minier</option>
              <option value={AssetCategory.INDUSTRIAL_MACHINE}>Machine Industrielle</option>
              <option value={AssetCategory.OTHER}>Autre Équipement</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Marque</label>
            <input
              type="text"
              value={formData.brand}
              onChange={(e) => setFormData({ ...formData, brand: e.target.value })}
              placeholder="Renault, Shacman..."
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Modèle</label>
            <input
              type="text"
              value={formData.model}
              onChange={(e) => setFormData({ ...formData, model: e.target.value })}
              placeholder="K480, X3000..."
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Type de compteur</label>
            <select
              value={formData.primaryMeterType}
              onChange={(e) => setFormData({ ...formData, primaryMeterType: e.target.value as MeterType })}
              className={inputClass}
            >
              <option value={MeterType.ODOMETER_KM}>Kilomètres (km)</option>
              <option value={MeterType.ENGINE_HOURS}>Heures moteur (h)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Relevé initial</label>
            <input
              type="number"
              min="0"
              value={formData.initialMeterValue}
              onChange={(e) => setFormData({ ...formData, initialMeterValue: parseFloat(e.target.value) || 0 })}
              className={inputClass}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">Intervalle révision</label>
            <input
              type="number"
              min="500"
              step="500"
              value={formData.maintenanceIntervalValue}
              onChange={(e) => setFormData({ ...formData, maintenanceIntervalValue: parseFloat(e.target.value) || 10000 })}
              className={inputClass}
            />
          </div>
        </div>

        {/* ASSOCIATION BOÎTIER TÉLÉMATIQUE (OPTIONNEL) */}
        <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
              <IconRadio size={14} className="text-blue-600 dark:text-sky-400" />
              <span>Boîtier Télématique &amp; IMEI (Optionnel — Mode 1 / Mode 2)</span>
            </div>
            <div className="flex gap-1.5">
              {(
                [
                  { id: 'NONE', label: 'Aucun (Mode 0)' },
                  ...(isPlatformAdmin ? [{ id: 'NEW_IMEI' as const, label: 'Nouvel IMEI (Admin)' }] : []),
                  { id: 'EXISTING_DEVICE', label: `Boîtier attribué (${availableDevices.length})` },
                ] as Array<{ id: TelematicsLinkMode; label: string }>
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLinkMode(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                    linkMode === tab.id
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {linkMode === 'NEW_IMEI' && isPlatformAdmin && (
            <div className="space-y-2.5 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    IMEI / Unique ID *
                  </label>
                  <input
                    type="text"
                    required
                    pattern="[A-Za-z0-9_-]{5,32}"
                    value={formData.telematicsImei || ''}
                    onChange={(e) => setFormData({ ...formData, telematicsImei: e.target.value })}
                    placeholder="864200051234567"
                    className={`${inputClass} font-mono`}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Modèle du Boîtier
                  </label>
                  <select
                    value={formData.telematicsDeviceModel || 'Teltonika FMB920'}
                    onChange={(e) =>
                      setFormData({ ...formData, telematicsDeviceModel: e.target.value })
                    }
                    className={inputClass}
                  >
                    <option value="Teltonika FMB920">Teltonika FMB920 (GNSS)</option>
                    <option value="Teltonika FMC130">Teltonika FMC130 (4G LTE)</option>
                    <option value="Teltonika FMB003">Teltonika FMB003 (OBD-II)</option>
                    <option value="Teltonika FMC650">Teltonika FMC650 (CAN J1939)</option>
                    <option value="Teltonika FMB140">Teltonika FMB140 (CAN / Reefer)</option>
                    <option value="Coban GPS-303">Coban GPS-303</option>
                    <option value="Ruptela HCV5">Ruptela HCV5 (CAN Poids Lourds)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Libellé Terminal (optionnel)
                  </label>
                  <input
                    type="text"
                    value={formData.telematicsDeviceName || ''}
                    onChange={(e) =>
                      setFormData({ ...formData, telematicsDeviceName: e.target.value })
                    }
                    placeholder="Auto (code + nom)"
                    className={inputClass}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-[11px] font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formData.syncToGateways !== false}
                  onChange={(e) =>
                    setFormData({ ...formData, syncToGateways: e.target.checked })
                  }
                />
                <span>
                  Provisionner automatiquement ce boîtier dans Traccar Self-Hosted &amp; Flespi (si REST API activée dans Admin)
                </span>
              </label>
            </div>
          )}

          {linkMode === 'EXISTING_DEVICE' && (
            <div className="pt-1 space-y-2">
              {availableDevices.length === 0 ? (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Aucun boîtier attribué disponible. Demandez l&apos;attribution d&apos;un boîtier GPS à l&apos;administrateur SaaS DocteurFlotte, puis revenez lier ce véhicule.
                </p>
              ) : (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Sélectionner un boîtier attribué *
                  </label>
                  <select
                    required
                    value={formData.telematicsDeviceId || ''}
                    onChange={(e) =>
                      setFormData({ ...formData, telematicsDeviceId: e.target.value })
                    }
                    className={inputClass}
                  >
                    <option value="">-- Choisir un boîtier (IMEI / UniqueID) --</option>
                    {availableDevices.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.uniqueId} — {d.name} ({d.model || 'GPS'})
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1.5">
                    L&apos;appairage sera soumis au statut En attente de validation réglementaire Admin SaaS avant activation du flux GPS.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200 dark:border-slate-800">
          <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={isSubmitting}>
            Annuler
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={isSubmitting}>
            {isSubmitting ? 'Enregistrement...' : 'Enregistrer cet actif'}
          </Button>
        </div>
      </form>
    </Modal>
  );
};
