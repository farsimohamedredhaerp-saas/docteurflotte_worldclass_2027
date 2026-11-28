'use client';

import React, { useState } from 'react';
import { IconCheck } from '../../navigation/TechIcons';
import type { TierId } from '../constants';

export function ParadigmAndTiersSection({ isAr, isLight }: { isAr: boolean; isLight: boolean }) {
  const [activeTier, setActiveTier] = useState<TierId>(2);

  return (
    <>
      {/* 3. MATRICE COMPARATIVE DES 5 GÉNÉRATIONS DE MAINTENANCE */}
      <section className="py-16 md:py-24 border-b border-slate-200 dark:border-slate-800/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-14">
            <h2 className="text-xs font-mono font-bold tracking-widest text-blue-600 dark:text-sky-400 uppercase mb-2">
              {isAr ? 'القفزة النوعية التكنولوجية' : 'L\'ÉVOLUTION DU PARADIGME INDUSTRIEL'}
            </h2>
            <h3
              className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-4"
              style={{ color: isLight ? '#0F172A' : '#FFFFFF' }}
            >
              {isAr ? 'مصفوفة الأجيال الخمسة لإدارة الأساطيل' : 'La Matrice des 5 Générations de Maintenance'}
            </h3>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
              {isAr
                ? 'لماذا تفشل أنظمة التتبع التقليدية في توفير عائد مالي حقيقي، وكيف تنفرد الصيانة 5.0 بالتوجيه الاقتصادي الحتمي.'
                : 'Pourquoi les solutions traditionnelles de géolocalisation passive restent limitées et comment la Maintenance 5.0 transforme chaque signal en décision financière.'}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
            {/* 1.0 */}
            <div
              className="p-4 rounded-lg border flex flex-col justify-between"
              style={{
                backgroundColor: isLight ? '#FFFFFF' : '#0B0F19',
                borderColor: isLight ? '#E2E8F0' : '#1E293B',
              }}
            >
              <div>
                <span className="text-xs font-mono font-bold text-slate-400">1.0</span>
                <h4 className="text-sm font-bold mt-1 text-slate-700 dark:text-slate-300">
                  {isAr ? 'العلاجية / التفاعلية' : 'Réactive'}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  {isAr
                    ? 'إصلاح بعد الكسر على الطريق. تكاليف جر شاقة وتوقف مكلف للإنتاج.'
                    : 'Attendre la casse sur route. Dépannage d\'urgence, remorquage lourd et arrêt brutal de mission.'}
                </p>
              </div>
              <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] font-mono text-red-500 font-bold">
                {isAr ? 'خسائر مالية قصوى' : 'Pertes d\'exploitation max'}
              </div>
            </div>

            {/* 2.0 */}
            <div
              className="p-4 rounded-lg border flex flex-col justify-between"
              style={{
                backgroundColor: isLight ? '#FFFFFF' : '#0B0F19',
                borderColor: isLight ? '#E2E8F0' : '#1E293B',
              }}
            >
              <div>
                <span className="text-xs font-mono font-bold text-slate-400">2.0</span>
                <h4 className="text-sm font-bold mt-1 text-slate-700 dark:text-slate-300">
                  {isAr ? 'الوقائية العمياء' : 'Préventive Aveugle'}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  {isAr
                    ? 'جدول زمني أو كيلومتري ثابت. تبديل زيوت وقطع ما زالت قابلة للاستعمال.'
                    : 'Intervalles fixes (tous les 10 000 km). Fluides et plaquettes jetés prématurément.'}
                </p>
              </div>
              <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] font-mono text-amber-500 font-bold">
                {isAr ? 'هدر قطع وزيوت صالحة' : 'Gaspillage de consommables'}
              </div>
            </div>

            {/* 3.0 */}
            <div
              className="p-4 rounded-lg border flex flex-col justify-between"
              style={{
                backgroundColor: isLight ? '#FFFFFF' : '#0B0F19',
                borderColor: isLight ? '#E2E8F0' : '#1E293B',
              }}
            >
              <div>
                <span className="text-xs font-mono font-bold text-slate-400">3.0</span>
                <h4 className="text-sm font-bold mt-1 text-slate-700 dark:text-slate-300">
                  {isAr ? 'المشروطة بالحساسات' : 'Conditionnelle'}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  {isAr
                    ? 'أضواء لوحة القيادة. التنبيه يأتي متأخراً بعد أن يكون التلف قد بدأ بالفعل.'
                    : 'Voyants tableau de bord. Alerte tardive (>95°C) alors que l\'usure mécanique est amorcée.'}
                </p>
              </div>
              <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] font-mono text-amber-500 font-bold">
                {isAr ? 'تدخل متأخر بعد الإجهاد' : 'Alerte post-dégradation'}
              </div>
            </div>

            {/* 4.0 */}
            <div
              className="p-4 rounded-lg border flex flex-col justify-between"
              style={{
                backgroundColor: isLight ? '#FFFFFF' : '#0B0F19',
                borderColor: isLight ? '#E2E8F0' : '#1E293B',
              }}
            >
              <div>
                <span className="text-xs font-mono font-bold text-slate-400">4.0</span>
                <h4 className="text-sm font-bold mt-1 text-slate-700 dark:text-slate-300">
                  {isAr ? 'التنبؤية الإحصائية' : 'Prédictive ML'}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-2 leading-relaxed">
                  {isAr
                    ? 'نماذج إحصائية احتمالية (صندوق أسود). إنذارات كاذبة وبدون تسعير مالي.'
                    : 'Modèles statistiques boîte noire. Faux positifs fréquents et zéro chiffrage en DZD.'}
                </p>
              </div>
              <div className="mt-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-[10px] font-mono text-blue-500 font-bold">
                {isAr ? 'احتمالات بدون قرار مالي' : 'Probabiliste sans ROI'}
              </div>
            </div>

            {/* 5.0 SOUVERAINE DOCTEURFLOTTE */}
            <div
              className="p-4 rounded-lg border-2 flex flex-col justify-between shadow-md relative overflow-hidden"
              style={{
                backgroundColor: isLight ? '#EFF6FF' : '#0B1528',
                borderColor: isLight ? '#2563EB' : '#38BDF8',
              }}
            >
              <div className="absolute top-0 right-0 bg-blue-600 text-[9px] font-mono text-white px-2 py-0.5 rounded-bl font-bold">
                DOCTEURFLOTTE
              </div>
              <div>
                <span className="text-xs font-mono font-bold text-blue-600 dark:text-sky-400">5.0</span>
                <h4 className="text-sm font-extrabold mt-1 text-blue-600 dark:text-sky-300">
                  {isAr ? 'التوجيهية السيادية' : 'Prescriptive 5.0'}
                </h4>
                <p className="text-xs text-slate-700 dark:text-slate-300 mt-2 leading-relaxed font-medium">
                  {isAr
                    ? 'فيزياء حتمية بتكلفة 0 دج. موازنة مالية تلقائية (تكلفة التدخل مقابل خطر التوقف)، ومساعد ورشة محلي.'
                    : 'Physique déterministe à 0 DA. Arbitrage financier SAD → ADS (Action immédiate vs Risque d\'inaction en DZD).'}
                </p>
              </div>
              <div className="mt-4 pt-2 border-t border-blue-200 dark:border-blue-900 text-[10px] font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                {isAr ? 'قرار مالي واقتصادي حتمي' : 'Décision opposable en DZD'}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. ARCHITECTURE « OEM-FIRST & HARDWARE-AGNOSTIC » À 3 MODES */}
      <section id="paliers" className="py-16 md:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-3xl mx-auto mb-12">
            <h2 className="text-xs font-mono font-bold tracking-widest text-blue-600 dark:text-sky-400 uppercase mb-2">
              {isAr ? 'مرونة تشغيلية تامة' : 'AGNOSTIQUE MATÉRIEL & IMMÉDIATETÉ'}
            </h2>
            <h3
              className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-4"
              style={{ color: isLight ? '#0F172A' : '#FFFFFF' }}
            >
              {isAr ? 'هندسة تشغيلية ثلاثية الأنماط (من اليوم الأول)' : 'Architecture à 3 Paliers d\'Exploitation'}
            </h3>
            <p className="text-sm leading-relaxed text-slate-500">
              {isAr
                ? 'استغلال فوري من اليوم الأول دون انتظار تركيب أجهزة، مع قابلية الترقية التلقائية عند ربط التليماتيكس المتقدمة.'
                : 'Déploiement instantané dès le Jour 1 sans attendre l\'installation de boîtiers, avec transition fluide vers la télémétrie profonde.'}
            </p>
          </div>

          <div className="flex justify-center mb-8">
            <div
              className="p-1 rounded-lg border inline-flex gap-1"
              style={{
                backgroundColor: isLight ? '#EDF2F7' : '#111827',
                borderColor: isLight ? '#CBD5E1' : '#1E293B',
              }}
            >
              {([0, 1, 2] as const).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => setActiveTier(tier)}
                  className="px-4 py-2 rounded text-xs font-bold transition-all cursor-pointer"
                  style={{
                    backgroundColor: activeTier === tier ? (isLight ? '#FFFFFF' : '#1E293B') : 'transparent',
                    color: activeTier === tier ? (isLight ? '#1D4ED8' : '#38BDF8') : (isLight ? '#64748B' : '#94A3B8'),
                    boxShadow: activeTier === tier ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
                  }}
                >
                  {tier === 0 && (isAr ? 'النمط 0 : صفر جهاز (تصريحي)' : 'Mode 0 : Zéro Boîtier')}
                  {tier === 1 && (isAr ? 'النمط 1 : تموضع وتتبع (GPS)' : 'Mode 1 : GPS Standard')}
                  {tier === 2 && (isAr ? 'النمط 2 : ناقل المحرك (CAN / J1939)' : 'Mode 2 : Full CAN / IoT')}
                </button>
              ))}
            </div>
          </div>

          <div
            className="p-6 md:p-8 rounded-xl border backdrop-blur-md transition-all"
            style={{
              backgroundColor: isLight ? '#FFFFFF' : '#0B111E',
              borderColor: isLight ? '#CBD5E1' : '#1E293B',
            }}
          >
            {activeTier === 0 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-emerald-500 font-bold">
                    {isAr ? 'استغلال فوري' : 'DÉMARRAGE IMMÉDIAT J+1'}
                  </span>
                  <h4 className="text-lg font-bold mt-1">{isAr ? 'تتبع ذكي بصفر أجهزة مركبة' : 'Exploitation sans Aucun Matériel'}</h4>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    {isAr
                      ? 'إدراج وصولات الوقود (مسح OCR)، مطابقة المسافات عبر التوجيه الطبوغرافي، وفحوصات السلامة الميدانية DVIR بدون إنترنت.'
                      : 'Réconciliation des tickets et cartes carburant, contrôle odométrique via routage topographique local, et formulaires d\'inspection DVIR mobiles PWA.'}
                  </p>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <IconCheck size={14} className="text-emerald-500 shrink-0" />
                    <span>{isAr ? 'استيراد ومسح وصولات الوقود' : 'Scanner OCR & Rapprochement Carburant'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <IconCheck size={14} className="text-emerald-500 shrink-0" />
                    <span>{isAr ? 'توجيه طبوغرافي وحساب المسافات' : 'Routage topographique Valhalla auto-hébergé'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <IconCheck size={14} className="text-emerald-500 shrink-0" />
                    <span>{isAr ? 'تطبيق DVIR بدون إنترنت بهواتف السائقين' : 'PWA Mobile d\'inspection DVIR Offline-First'}</span>
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                    {isAr ? 'العائد على الاستثمار الفوري :' : 'Bénéfice Immédiat :'}
                  </span>
                  <p className="text-slate-500 text-[11px] leading-relaxed">
                    {isAr
                      ? 'كشف الفوارق الكيلومترية ومطابقة كميات الوقود المصرحة دون شراء أي جهاز.'
                      : 'Détection des anomalies de facturation carburant et dérive odométrique dès le premier jour, sans investissement matériel.'}
                  </p>
                </div>
              </div>
            )}

            {activeTier === 1 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-blue-500 font-bold">
                    {isAr ? 'المستوى الكلاسيكي المتقدم' : 'INGESTION TRACCAR AUTO-HÉBERGÉE'}
                  </span>
                  <h4 className="text-lg font-bold mt-1">{isAr ? 'تتبع جغرافي وسلوكي دقيق' : 'Géolocalisation & Éco-Conduite'}</h4>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    {isAr
                      ? 'استقبال إحداثيات GPS، سرعة الحركة، التباطؤ والتسارع الحاد، مع مراقبة مسارات الممرات الحيوية عبر 58 ولاية.'
                      : 'Ingestion haute fréquence, surveillance des vitesses, accélérations/freinages violents et respect des corridors routiers des 58 Wilayas.'}
                  </p>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <IconCheck size={14} className="text-blue-500 shrink-0" />
                    <span>{isAr ? 'خادم تتبع محلي سيادي' : 'Traccar 6.x souverain sans dépendance étrangère'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <IconCheck size={14} className="text-blue-500 shrink-0" />
                    <span>{isAr ? 'مراقبة الممرات الكبرى (طريق الوحدة الأفريقية، شرق-غرب)' : 'Corridors RN1 Transsaharienne & Autoroute A1'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <IconCheck size={14} className="text-blue-500 shrink-0" />
                    <span>{isAr ? 'تخزين وإعادة إرسال عند الخروج من المناطق البيضاء' : 'Résilience Store-and-Forward dans les zones blanches'}</span>
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                    {isAr ? 'ميزة المنصة :' : 'Spécificité DocteurFlotte :'}
                  </span>
                  <p className="text-slate-500 text-[11px] leading-relaxed">
                    {isAr
                      ? 'معالجة الدفعات المتأخرة دون اختلال الترتيب الزمني بفضل تقنية TimescaleDB.'
                      : 'Absorption fluide des rafales télématiques lors du retour de couverture 4G après les traversées sahariennes.'}
                  </p>
                </div>
              </div>
            )}

            {activeTier === 2 && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div>
                  <span className="text-[10px] font-mono uppercase tracking-wider text-purple-500 font-bold">
                    {isAr ? 'الصيانة 5.0 الكاملة' : 'TÉLÉMÉTRIE MOTEUR PROFONDE'}
                  </span>
                  <h4 className="text-lg font-bold mt-1">{isAr ? 'ربط مباشر بحاسوب المحرك (CAN / J1939)' : 'Bus CAN & J1939 Poids Lourds'}</h4>
                  <p className="text-xs text-slate-500 mt-2 leading-relaxed">
                    {isAr
                      ? 'قراءة عزم المحرك، درجات حرارة الزيت والماء، انخفاض جهد الإقلاع، انسداد فلتر الجسيمات، وانزلاق علبة السرعات.'
                      : 'Acquisition des PGNs critiques : couple moteur, températures d\'huile et de liquide de refroidissement, chute de tension démarreur, contre-pression FAP.'}
                  </p>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <IconCheck size={14} className="text-purple-500 shrink-0" />
                    <span>{isAr ? 'تغذية التوأم الرقمي للأعضاء الستة' : 'Alimentation directe du Jumeau Numérique 6 Organes'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <IconCheck size={14} className="text-purple-500 shrink-0" />
                    <span>{isAr ? 'كشف سحب الوقود عبر خوارزمية CUSUM' : 'Détection micro-fuite carburant & CUSUM Page-Hinkley'}</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <IconCheck size={14} className="text-purple-500 shrink-0" />
                    <span>{isAr ? 'تشخيص أكواد الأعطال (DTC) مع كتيبات الصانع' : 'Décodage DTC instantané & fiches techniques OEM'}</span>
                  </div>
                </div>
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs">
                  <span className="font-bold text-slate-700 dark:text-slate-200 block mb-1">
                    {isAr ? 'الأثر المالي المباشر :' : 'Impact Économique :'}
                  </span>
                  <p className="text-slate-500 text-[11px] leading-relaxed">
                    {isAr
                      ? 'تجنب كسر المحركات في الطرق الصحراوية بتوفير يتجاوز 400 000 دج لكل عطب يتم تداركه.'
                      : 'Élimination des casses moteur sur route et remplacement ciblé à l\'atelier avant immobilisation lourde.'}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>
    </>
  );
}

