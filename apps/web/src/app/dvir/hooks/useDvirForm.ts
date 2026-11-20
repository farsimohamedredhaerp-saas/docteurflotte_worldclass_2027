'use client';

import { useState, useCallback, useMemo, useEffect } from 'react';
import {
  DVIRChecklistItem,
  DVIRInspectionType,
  DVIRItemStatus,
  VehicleProfile,
  DvirLanguage,
} from '../types';
import { INITIAL_CHECKLIST } from '../lib/dvirConstants';
import { hasCriticalFailure, countChecklistDefects } from '../lib/dvirSelectors';
import { getCachedOfflineLocale, setCachedOfflineLocale } from '@/lib/offline-dvir-storage';

export function useDvirForm(vehicles: VehicleProfile[]) {
  const [language, setLanguageState] = useState<DvirLanguage>(() => {
    const cached = getCachedOfflineLocale();
    if (cached === 'ar' || cached === 'en' || cached === 'fr') {
      return cached;
    }
    return 'fr';
  });

  const [selectedAssetId, setSelectedAssetId] = useState<string>('');
  const [driverName, setDriverName] = useState<string>('');
  const [inspectionType, setInspectionType] = useState<DVIRInspectionType>(
    DVIRInspectionType.PRE_TRIP
  );
  const [odometerKm, setOdometerKm] = useState<number>(0);
  const [checklist, setChecklist] = useState<DVIRChecklistItem[]>(INITIAL_CHECKLIST);
  const [generalNotes, setGeneralNotes] = useState<string>('');
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);

  // Synchronisation avec l'événement global de bascule de langue (TopNavbar)
  useEffect(() => {
    const handleLocaleChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ locale: string }>;
      const loc = customEvent.detail?.locale;
      if (loc === 'fr' || loc === 'ar' || loc === 'en') {
        setLanguageState(loc);
        setCachedOfflineLocale(loc);
      }
    };

    window.addEventListener('df:locale-changed', handleLocaleChange);
    return () => {
      window.removeEventListener('df:locale-changed', handleLocaleChange);
    };
  }, []);

  const setLanguage = useCallback((newLang: DvirLanguage) => {
    setLanguageState(newLang);
    setCachedOfflineLocale(newLang);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('df_locale', newLang);
        document.cookie = `df_locale=${newLang}; path=/; max-age=31536000; SameSite=Lax`;
        const isRtl = newLang === 'ar';
        const root = document.documentElement;
        root.setAttribute('dir', isRtl ? 'rtl' : 'ltr');
        root.setAttribute('lang', newLang);
        if (isRtl) {
          root.classList.add('font-arabic');
          root.classList.remove('font-sans');
        } else {
          root.classList.add('font-sans');
          root.classList.remove('font-arabic');
        }
        window.dispatchEvent(
          new CustomEvent('df:locale-changed', { detail: { locale: newLang } })
        );
      } catch {
        // Ignore
      }
    }
  }, []);

  const selectedVehicle = useMemo(() => {
    return vehicles.find((v) => v.id === selectedAssetId) || null;
  }, [vehicles, selectedAssetId]);

  const selectVehicle = useCallback(
    (assetId: string) => {
      setSelectedAssetId(assetId);
      const v = vehicles.find((item) => item.id === assetId);
      if (v) {
        setDriverName(v.driverName);
        setOdometerKm(v.odometerKm);
      }
    },
    [vehicles]
  );

  const updateItemStatus = useCallback((code: string, status: DVIRItemStatus) => {
    setChecklist((prev) =>
      prev.map((item) => (item.code === code ? { ...item, status } : item))
    );
  }, []);

  const updateItemComment = useCallback((code: string, comment: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.code === code ? { ...item, comment } : item))
    );
  }, []);

  const updateItemPhoto = useCallback((code: string, photoUrl: string) => {
    setChecklist((prev) =>
      prev.map((item) => (item.code === code ? { ...item, photoUrl } : item))
    );
  }, []);

  const resetForm = useCallback(() => {
    setChecklist(INITIAL_CHECKLIST);
    setGeneralNotes('');
    setSignatureDataUrl(null);
  }, []);

  const hasCritical = useMemo(() => hasCriticalFailure(checklist), [checklist]);
  const defectCounts = useMemo(() => countChecklistDefects(checklist), [checklist]);

  return {
    language,
    setLanguage,
    selectedAssetId,
    selectVehicle,
    selectedVehicle,
    driverName,
    setDriverName,
    inspectionType,
    setInspectionType,
    odometerKm,
    setOdometerKm,
    checklist,
    updateItemStatus,
    updateItemComment,
    updateItemPhoto,
    generalNotes,
    setGeneralNotes,
    signatureDataUrl,
    setSignatureDataUrl,
    resetForm,
    hasCritical,
    defectCounts,
  };
}
