'use client';

import React from 'react';
import { IconShieldCheck, IconCheck } from '../../navigation/TechIcons';

export function CusumAndWilayasSection({ isAr, isLight }: { isAr: boolean; isLight: boolean }) {
  return (
    <>
      {/* 6. HUISSIER CUSUM ANTI-FRAUDE & DOSSIER TECHNIQUE PDF (SHA-256) */}
      <section id="carburant" className="py-16 md:py-24 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 items-center">
            <div>
              <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300 mb-3">
                <IconShieldCheck size={12} />
                <span>{isAr ? 'الإثبات القانوني ومكافحة السرقة' : 'HUISSIER JURIDIQUE & TRAÇABILITÉ CARBURANT'}</span>
              </div>
              <h3
                className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-4"
                style={{ color: isLight ? '#0F172A' : '#FFFFFF' }}
              >
                {isAr
                  ? 'كشف سحب الوقود عبر خوارزمية CUSUM والتعويض الطبوغرافي'
                  : 'Détection Infaillible des Siphonnages par CUSUM & Dossier PDF Opposable'}
              </h3>
              <p className="text-sm leading-relaxed text-slate-500 mb-6">
                {isAr
                  ? 'القضاء التام على الإنذارات الكاذبة الناتجة عن ميلان الشاحنات في المنحدرات والمنعرجات بفضل ربط نموذج الارتفاع الطبوغرافي بموضع مقياس الخزان. وعند التأكد من السرقة، تصدر المنصة تلقائياً ملف إثبات تقني موقع ببصمة SHA-256 صالح للإجراءات التأديبية والقانونية.'
                  : 'Fini les fausses alertes provoquées par le ballottement en virage ou le dévers routier dans les Gorges de la Chiffa. Notre algorithme CUSUM intègre la topographie réelle de la route. En cas de vol avéré, un Dossier d\'Expertise Technique (DET) infalsifiable avec empreinte SHA-256 est généré en 1 clic.'}
              </p>

              <div className="space-y-3">
                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                    <IconCheck size={14} />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold">{isAr ? 'تعويض ميلان الطريق والمنحدرات' : 'Compensation Topographique Valhalla'}</h5>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {isAr ? 'حساب زاوية ميلان الخزان وموضع الحساس لإلغاء التغيرات الوهمية في المنسوب.' : 'Élimine 100 % des faux positifs lors des montées et descentes de cols.'}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-6 h-6 rounded bg-blue-100 dark:bg-blue-900/30 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                    <IconCheck size={14} />
                  </div>
                  <div>
                    <h5 className="text-xs font-bold">{isAr ? 'ملف إثبات تقني موقع إلكترونياً (SHA-256)' : 'Dossier d\'Expertise Technique Opposable'}</h5>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {isAr ? 'تقرير رسمي فوري يتضمن منحنى السحب، الإحداثيات، والتوقيت لتقديمه للإدارة.' : 'Rapport PDF infalsifiable recevable en commission de discipline et aux contentieux.'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div
              className="p-6 rounded-xl border font-mono text-xs shadow-xl"
              style={{
                backgroundColor: isLight ? '#FFFFFF' : '#0B111E',
                borderColor: isLight ? '#CBD5E1' : '#1E293B',
              }}
            >
              <div className="flex justify-between items-center pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                  <span className="font-bold text-red-600 dark:text-red-400">DOSSIER TECHNIQUE : DET-2026-0841</span>
                </div>
                <span className="text-[10px] text-slate-400">SHA-256 : 9e4b...d12a</span>
              </div>

              <div className="py-4 space-y-2.5 text-[11px]">
                <div className="flex justify-between text-slate-500">
                  <span>Véhicule concerné :</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200">Tracteur Routier SNVI TB400 (Flotte Fret)</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Localisation précise :</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200">RN1 PK 214 (Wilaya de Ghardaïa)</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Chute nette réservoir :</span>
                  <span className="font-bold text-red-500">-78 Litres en 14 minutes</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Statut moteur :</span>
                  <span className="font-bold text-slate-700 dark:text-slate-200">Arrêté / Contact coupé à 02:43</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Validation topographique :</span>
                  <span className="font-bold text-emerald-500">Pente route 0.2 % (Faux positif exclu)</span>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-between items-center text-[10px]">
                <span className="text-slate-400">Préjudice chiffré : 2 262 DZD</span>
                <span className="px-2 py-0.5 rounded bg-red-500/10 text-red-500 font-bold border border-red-500/20">
                  SIPHONNAGE CONFIRMÉ
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 7. MATRICE BIOCLIMATIQUE & SÉVÉRITÉ DES 58 WILAYAS D'ALGÉRIE */}
      <section id="wilayas" className="py-16 md:py-24 border-t border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <h2 className="text-xs font-mono font-bold tracking-widest text-emerald-600 dark:text-emerald-400 uppercase mb-2">
              {isAr ? 'الواقع الجزائري أولاً' : 'CALIBRAGE BIOCLIMATIQUE NATIONAL'}
            </h2>
            <h3
              className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-4"
              style={{ color: isLight ? '#0F172A' : '#FFFFFF' }}
            >
              {isAr ? 'معايرة دقيقة لظروف التشغيل عبر 58 ولاية' : 'Calibrage Physique sur les 58 Wilayas d\'Algérie'}
            </h3>
            <p className="text-sm leading-relaxed text-slate-500">
              {isAr
                ? 'الشاحنة التي تشتغل في رطوبة وازدحام العاصمة ليست كالشاحنة التي تعبر صقيع الهضاب العليا أو تواجه رمال وحرارة حاسي مسعود بـ 49 درجة مئوية.'
                : 'Les moteurs subissent des contraintes radicalement différentes selon la zone géographique. Nos modèles appliquent les coefficients de sévérité exacts de chaque Wilaya.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {[
              {
                zone: 'ZONE 1',
                color: 'text-blue-500',
                title: isAr ? 'الساحل والشريط التلي' : 'Littoral & Tell',
                desc: isAr
                  ? 'رطوبة بحرية عالية، تآكل كهروكيميائي، وازدحام مروري حضري يسبب فترات سكون طويلة بمحرك شغال.'
                  : 'Humidité saline, corrosion châssis et trafic urbain dense générant du ralenti prolongé.',
                cities: 'Alger • Oran • Annaba',
              },
              {
                zone: 'ZONE 2',
                color: 'text-sky-500',
                title: isAr ? 'الهضاب العليا والسهوب' : 'Hauts-Plateaux',
                desc: isAr
                  ? 'فوارق حرارية شاسعة (-5 درجات شتاء إلى 40 صيفاً)، مما يجهد خلايا البطارية وبدء التشغيل الصباحي.'
                  : 'Amplitudes thermiques violentes (-5°C l\'hiver à 40°C l\'été), stress maximal au démarrage.',
                cities: 'Sétif • Djelfa • Batna',
              },
              {
                zone: 'ZONE 3',
                color: 'text-amber-500',
                title: isAr ? 'سلسلة جبال الأطلس' : 'Gorges & Relief Atlas',
                desc: isAr
                  ? 'منحدرات حادة مستمرة تتطلب كبحاً متواصلاً، وتسارع في تآكل بطانات الفرامل وحرارة سائل التبريد.'
                  : 'Fortes déclivités continues, surchauffe du système de freinage et stress thermique culasse.',
                cities: 'Médéa • Bouira • Kherrata',
              },
              {
                zone: 'ZONE 4',
                color: 'text-red-500',
                title: isAr ? 'الصحراء الكبرى وحقول الطاقة' : 'Sahara Profond',
                desc: isAr
                  ? 'حرارة قصوى حتى 49 مئوية، غبار وسيليكا تسد الفلاتر، وتكلفة نجدة وجر مضاعفة في المسالك المعزولة (75 000 دج).'
                  : 'Canicule jusqu\'à 49°C, silice abrasive et forfait de dépannage calibré à 75 000 DZD au Sud.',
                cities: 'Ouargla • In Salah • Tamanrasset',
              },
            ].map((z) => (
              <div
                key={z.zone}
                className="p-5 rounded-xl border flex flex-col justify-between"
                style={{
                  backgroundColor: isLight ? '#FFFFFF' : '#0B111E',
                  borderColor: isLight ? '#E2E8F0' : '#1E293B',
                }}
              >
                <div>
                  <span className={`text-[10px] font-mono font-bold ${z.color}`}>{z.zone}</span>
                  <h4 className="text-base font-bold mt-1">{z.title}</h4>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">{z.desc}</p>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] font-mono text-slate-400">
                  {z.cities}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}

