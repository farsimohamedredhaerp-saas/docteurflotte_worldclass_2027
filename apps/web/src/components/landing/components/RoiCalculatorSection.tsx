'use client';

import React, { useState, useMemo } from 'react';
import { SECTORS, type FleetSector } from '../constants';
import { computeRoi } from '../calculations';

export function RoiCalculatorSection({ isAr, isLight }: { isAr: boolean; isLight: boolean }) {
  const [fleetSize, setFleetSize] = useState<number>(45);
  const [monthlyKm, setMonthlyKm] = useState<number>(8500);
  const [fleetSector, setFleetSector] = useState<FleetSector>('FREIGHT');

  const calculatedSavings = useMemo(() => {
    return computeRoi(fleetSize, monthlyKm, fleetSector);
  }, [fleetSize, monthlyKm, fleetSector]);

  return (
    <section id="simulateur" className="py-16 md:py-24 border-t border-slate-200 dark:border-slate-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-14">
          <h2 className="text-xs font-mono font-bold tracking-widest text-emerald-600 dark:text-emerald-400 uppercase mb-2">
            {isAr ? 'الجدوى الاقتصادية والأرباح الصافية' : 'ACTUARIAT & ÉCONOMIE NETTE'}
          </h2>
          <h3
            className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-4"
            style={{ color: isLight ? '#0F172A' : '#FFFFFF' }}
          >
            {isAr ? 'حاسبة العائد المالي السنوي بالدينار الجزائري' : 'Simulateur d\'Économie Réelle sur Flotte'}
          </h3>
          <p className="text-sm leading-relaxed text-slate-500">
            {isAr
              ? 'حدد حجم أسطولك (من 5 إلى 1 000 مركبة) والمسافة الشهرية لمشاهدة حجم التوفير الحقيقي في فاتورة المحروقات، وحماية المحركات من الكسر، وتقليص أيام العطل.'
              : 'Ajustez la taille de votre parc (de 5 à 1 000 actifs) et vos kilomètres mensuels pour calculer immédiatement votre rentabilité nette annuelle en Dinars Algériens (DZD).'}
          </p>
        </div>

        <div
          className="p-6 md:p-10 rounded-2xl border backdrop-blur-md shadow-xl"
          style={{
            backgroundColor: isLight ? '#FFFFFF' : '#0B111E',
            borderColor: isLight ? '#CBD5E1' : '#1E293B',
          }}
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-6">
              <div>
                <label className="text-xs font-bold text-slate-600 dark:text-slate-300 block mb-2">
                  {isAr ? 'قطاع النشاط التشغيلي :' : 'Secteur d\'Activité Opérationnel :'}
                </label>
                <div className="grid grid-cols-2 gap-2 text-xs font-semibold">
                  {SECTORS.map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setFleetSector(sec.id)}
                      className="py-2 px-3 rounded-md border text-center transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-blue-500"
                      style={{
                        backgroundColor:
                          fleetSector === sec.id
                            ? (isLight ? '#EFF6FF' : '#1E3A8A')
                            : (isLight ? '#F8FAFC' : '#111827'),
                        borderColor:
                          fleetSector === sec.id
                            ? (isLight ? '#2563EB' : '#3B82F6')
                            : (isLight ? '#E2E8F0' : '#1E293B'),
                        color:
                          fleetSector === sec.id
                            ? (isLight ? '#1D4ED8' : '#FFFFFF')
                            : (isLight ? '#64748B' : '#94A3B8'),
                      }}
                    >
                      {isAr ? sec.labelAr : sec.labelFr}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5 text-xs font-bold">
                  <span>{isAr ? 'حجم الأسطول (من 5 إلى 1 000 مركبة) :' : 'Taille de la Flotte (5 à 1 000 Actifs Roulants) :'}</span>
                  <span className="font-mono text-sm text-blue-600 dark:text-sky-400 font-extrabold">
                    {fleetSize.toLocaleString()} {isAr ? 'مركبة' : 'véhicules'}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {[10, 30, 50, 100, 250, 500, 1000].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setFleetSize(preset)}
                      className="px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all cursor-pointer focus-visible:ring-2 focus-visible:ring-blue-500"
                      style={{
                        backgroundColor:
                          fleetSize === preset
                            ? (isLight ? '#2563EB' : '#3B82F6')
                            : (isLight ? '#F1F5F9' : '#1E293B'),
                        color: fleetSize === preset ? '#FFFFFF' : (isLight ? '#475569' : '#94A3B8'),
                        border: `1px solid ${
                          fleetSize === preset
                            ? (isLight ? '#1D4ED8' : '#60A5FA')
                            : (isLight ? '#E2E8F0' : '#334155')
                        }`,
                      }}
                    >
                      {preset === 1000 ? '1 000' : preset} {isAr ? 'مركبة' : 'act.'}
                    </button>
                  ))}
                </div>

                <input
                  type="range"
                  min={5}
                  max={1000}
                  step={5}
                  value={fleetSize}
                  onChange={(e) => setFleetSize(Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer"
                  aria-label={isAr ? 'حجم الأسطول' : 'Taille de la flotte'}
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-400">
                  <span>5</span>
                  <span>100</span>
                  <span>250</span>
                  <span>500</span>
                  <span>750</span>
                  <span>1 000</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between items-center mb-1.5 text-xs font-bold">
                  <span>{isAr ? 'المسافة المقطوعة شهرياً للمركبة :' : 'Kilométrage Mensuel Moyen par Actif :'}</span>
                  <span className="font-mono text-sm text-blue-600 dark:text-sky-400">
                    {monthlyKm.toLocaleString()} km
                  </span>
                </div>
                <input
                  type="range"
                  min={2000}
                  max={18000}
                  step={500}
                  value={monthlyKm}
                  onChange={(e) => setMonthlyKm(Number(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer"
                  aria-label={isAr ? 'المسافة الشهرية' : 'Kilométrage mensuel'}
                />
                <div className="flex justify-between text-[10px] font-mono text-slate-400">
                  <span>2 000 km</span>
                  <span>8 000 km</span>
                  <span>14 000 km</span>
                  <span>18 000 km</span>
                </div>
              </div>
            </div>

            <div
              className="lg:col-span-6 p-6 rounded-xl border flex flex-col justify-between"
              style={{
                backgroundColor: isLight ? '#F8FAFC' : '#070A10',
                borderColor: isLight ? '#CBD5E1' : '#1E293B',
              }}
              suppressHydrationWarning
            >
              <div>
                <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
                  <span className="text-xs font-mono font-bold text-slate-500 uppercase">
                    {isAr ? 'التقدير المالي المبرهن للأرباح السنوية' : 'Bilan Financier & Justification Actuarielle'}
                  </span>
                  <span
                    className="text-xs font-mono font-bold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20"
                    suppressHydrationWarning
                  >
                    ROI {calculatedSavings.netRoiRatio}x
                  </span>
                </div>

                <div className="py-4 space-y-4 font-mono text-xs">
                  <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800/80 bg-white/50 dark:bg-slate-900/40">
                    <div className="flex justify-between items-center mb-1">
                      <div className="flex items-center gap-1.5 font-sans font-semibold text-slate-700 dark:text-slate-300">
                        <span>{isAr ? 'توفير استهلاك وسحب الوقود :' : 'Économie Carburant & Siphonnage :'}</span>
                        <span
                          className="text-[10px] font-mono text-sky-600 dark:text-sky-400 bg-sky-500/10 px-1.5 py-0.2 rounded font-normal"
                          suppressHydrationWarning
                        >
                          ~{calculatedSavings.annualLitersSaved.toLocaleString()} L/an
                        </span>
                      </div>
                      <span className="font-bold text-sm text-slate-900 dark:text-white" suppressHydrationWarning>
                        {calculatedSavings.fuelSavingsDzd.toLocaleString()} DZD
                      </span>
                    </div>
                    <p className="font-sans text-[11px] text-slate-500 leading-tight">
                      {isAr ? calculatedSavings.fuelExplanationAr : calculatedSavings.fuelExplanationFr}
                    </p>
                  </div>

                  <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800/80 bg-white/50 dark:bg-slate-900/40">
                    <div className="flex justify-between items-center mb-1">
                      <div className="flex items-center gap-1.5 font-sans font-semibold text-slate-700 dark:text-slate-300">
                        <span>{isAr ? 'كوارث ميكانيكية متفادية :' : 'Casses Moteur & Organes Évitées :'}</span>
                        <span
                          className="text-[10px] font-mono text-amber-600 dark:text-amber-400 bg-amber-500/10 px-1.5 py-0.2 rounded font-normal"
                          suppressHydrationWarning
                        >
                          {calculatedSavings.criticalBreakdownsAvoidedPerYear} {isAr ? 'عطب جسيم' : 'avaries'}
                        </span>
                      </div>
                      <span className="font-bold text-sm text-slate-900 dark:text-white" suppressHydrationWarning>
                        {calculatedSavings.breakdownSavingsDzd.toLocaleString()} DZD
                      </span>
                    </div>
                    <p className="font-sans text-[11px] text-slate-500 leading-tight">
                      {isAr ? calculatedSavings.breakdownExplanationAr : calculatedSavings.breakdownExplanationFr}
                    </p>
                  </div>

                  <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800/80 bg-white/50 dark:bg-slate-900/40">
                    <div className="flex justify-between items-center mb-1">
                      <div className="flex items-center gap-1.5 font-sans font-semibold text-slate-700 dark:text-slate-300">
                        <span>{isAr ? 'أيام توقف مسترجعة :' : 'Jours d\'Immobilisation Sauvegardés :'}</span>
                        <span
                          className="text-[10px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded font-normal"
                          suppressHydrationWarning
                        >
                          {calculatedSavings.daysDowntimeSaved} {isAr ? 'يوم' : 'jours'}
                        </span>
                      </div>
                      <span className="font-bold text-sm text-slate-900 dark:text-white" suppressHydrationWarning>
                        {calculatedSavings.downtimeSavingsDzd.toLocaleString()} DZD
                      </span>
                    </div>
                    <p className="font-sans text-[11px] text-slate-500 leading-tight">
                      {isAr ? calculatedSavings.downtimeExplanationAr : calculatedSavings.downtimeExplanationFr}
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t-2 border-dashed border-slate-300 dark:border-slate-800">
                <div className="flex justify-between items-baseline mb-1">
                  <span className="text-[11px] font-bold text-slate-500 block">
                    {isAr ? 'صافي الربح السنوي المتوقع (دينار جزائري) :' : 'ÉCONOMIE NETTE TOTALE ANNUELLE :'}
                  </span>
                  <span className="text-[10px] font-mono text-slate-400">
                    {isAr ? 'بعد خصم تكاليف المنصة' : 'Net de redevance'}
                  </span>
                </div>
                <div
                  className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400 font-mono"
                  suppressHydrationWarning
                >
                  {calculatedSavings.totalSavingsDzd.toLocaleString()} DZD
                </div>
                <p className="text-[11px] text-slate-500 mt-2 font-sans leading-relaxed">
                  {isAr
                    ? 'محسوبة وفق الأسعار المقننة للوقود، وتكلفة الإخفاق الميكانيكي، وتكلفة التوقف اليومية المقدرة بـ 25 000 دج/يوم، مع احتساب اشتراك المنصة المخفض للأساطيل الكبرى.'
                    : 'Calcul actuariel déterministe fondé sur les tarifs administrés nationaux, les coûts de réfection moteur constatés et l\'indemnité journalière d\'arrêt (25 000 DZD/j), tarif grand compte dégressif inclus.'}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

