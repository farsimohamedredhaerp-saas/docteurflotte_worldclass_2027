'use client';

import React, { useState } from 'react';
import {
  IconFuel,
  IconZap,
  IconCompass,
  IconActivity,
  IconLayers,
  IconWrench,
} from '../../navigation/TechIcons';
import type { OrganId } from '../constants';

const ORGANS_CONFIG: ReadonlyArray<{
  id: OrganId;
  labelFr: string;
  labelAr: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
}> = [
  { id: 'OIL', labelFr: 'Huile Moteur', labelAr: 'زيت المحرك', icon: IconFuel },
  { id: 'BATTERY', labelFr: 'Batterie & Démarrage', labelAr: 'البطارية والإقلاع', icon: IconZap },
  { id: 'BRAKES', labelFr: 'Garnitures Freins', labelAr: 'فرامل التوقف', icon: IconCompass },
  { id: 'COOLING', labelFr: 'Circuit Culasse/Eau', labelAr: 'التبريد ورأس الأسطوانة', icon: IconActivity },
  { id: 'DPF', labelFr: 'Filtre FAP & Suie', labelAr: 'فلتر الجسيمات FAP', icon: IconLayers },
  { id: 'TRANSMISSION', labelFr: 'Boîte & Pont', labelAr: 'علبة السرعات والجسور', icon: IconWrench },
];

export function DigitalTwinSection({ isAr, isLight }: { isAr: boolean; isLight: boolean }) {
  const [activeOrgan, setActiveOrgan] = useState<OrganId>('OIL');

  return (
    <section id="organes" className="py-16 md:py-24 border-t border-slate-200 dark:border-slate-800">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <h2 className="text-xs font-mono font-bold tracking-widest text-blue-600 dark:text-sky-400 uppercase mb-2">
            {isAr ? 'الذكاء الاصطناعي الشفاف (XAI)' : 'PHYSIQUE EXPLICABLE SANS BOÎTE NOIRE'}
          </h2>
          <h3
            className="text-2xl sm:text-3xl font-extrabold tracking-tight mb-4"
            style={{ color: isLight ? '#0F172A' : '#FFFFFF' }}
          >
            {isAr ? 'التوأم الرقمي للأعضاء الستة الحيوية' : 'Le Jumeau Numérique des 6 Organes d\'Usure'}
          </h3>
          <p className="text-sm leading-relaxed text-slate-500">
            {isAr
              ? 'نمذجة فيزيائية دقيقة ومفسرة لكل عضو ميكانيكي. لا نعتمد على التخمين، بل على قوانين الفيزياء الحرارية، الكيميائية، والميكانيكية.'
              : 'Chaque organe dispose de sa loi physique explicable et de son modèle d\'usure calibré sur les contraintes routières et climatiques nationales.'}
          </p>
        </div>

        {/* Grille des 6 Organes */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2 mb-8">
          {ORGANS_CONFIG.map((org) => {
            const IconComponent = org.icon;
            const isSelected = activeOrgan === org.id;
            return (
              <button
                key={org.id}
                type="button"
                onClick={() => setActiveOrgan(org.id)}
                className="p-3 rounded-lg border text-center transition-all flex flex-col items-center gap-2 cursor-pointer focus-visible:ring-2 focus-visible:ring-blue-500"
                style={{
                  backgroundColor: isSelected
                    ? (isLight ? '#EFF6FF' : '#1E293B')
                    : (isLight ? '#FFFFFF' : '#0B111E'),
                  borderColor: isSelected
                    ? (isLight ? '#2563EB' : '#38BDF8')
                    : (isLight ? '#E2E8F0' : '#1E293B'),
                  color: isSelected
                    ? (isLight ? '#1D4ED8' : '#38BDF8')
                    : (isLight ? '#64748B' : '#94A3B8'),
                }}
              >
                <IconComponent size={20} strokeWidth={2.2} />
                <span className="text-[11px] font-bold font-sans">{isAr ? org.labelAr : org.labelFr}</span>
              </button>
            );
          })}
        </div>

        {/* Détail Technique de l'Organe Sélectionné */}
        <div
          className="p-6 md:p-8 rounded-xl border backdrop-blur-md"
          style={{
            backgroundColor: isLight ? '#FFFFFF' : '#0B111E',
            borderColor: isLight ? '#CBD5E1' : '#1E293B',
          }}
        >
          {activeOrgan === 'OIL' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div>
                <span className="text-xs font-mono font-bold text-amber-500 uppercase">
                  {"LOI THERMIQUE D'ARRHENIUS (Ea/R = 6 500 K)"}
                </span>
                <h4 className="text-xl font-bold mt-1">
                  {isAr ? 'أكسدة وتدهور زيت المحرك' : 'Cinétique d\'Oxydation de l\'Huile Moteur'}
                </h4>
                <p className="text-xs leading-relaxed text-slate-500 mt-3">
                  {isAr
                    ? 'حساب التدهور الكيميائي الحقيقي بناءً على الحرارة اللحظية للزيت، وفترات دوران المحرك في حالة سكون مع تشغيل المكيف في حرارة الصحراء.'
                    : 'Calcul du vieillissement thermique réel. La vitesse d\'oxydation double tous les 10°C au-delà de 90°C. Ajustement strict selon la sévérité bioclimatique saharienne.'}
                </p>
                <div className="mt-4 space-y-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                  <div>• Paramètre critique : Viscosité cinématique résiduelle (cSt)</div>
                  <div>• Seuil d&apos;alerte : Dégradation &gt; 80 % ou suie &gt; 3.5 %</div>
                </div>
              </div>
              <div className="p-5 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs space-y-2 border border-slate-800">
                <div className="text-emerald-400 font-bold text-[10px]">SIMULATION ARBITRAGE SAD ➔ ADS :</div>
                <div className="text-slate-300">Véhicule : Tracteur Routier 4x2 (Mission Alger-Ouargla)</div>
                <div className="text-amber-400">RUL Huile estimée : 1 200 km (Arrhenius Ea/R=6500K)</div>
                <div className="pt-2 border-t border-slate-800 text-slate-400">
                  Action préventive : Vidange atelier (Coût : 28 500 DZD) vs Risque inaction : Casse embiellage (Coût estimé : 650 000 DZD).
                </div>
                <div className="text-emerald-400 font-bold">ÉCONOMIE NETTE PRÉSERVÉE : 621 500 DZD</div>
              </div>
            </div>
          )}

          {activeOrgan === 'BATTERY' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div>
                <span className="text-xs font-mono font-bold text-sky-500 uppercase">
                  MODÈLE CVHI (CRANKING VOLTAGE HEALTH INDEX)
                </span>
                <h4 className="text-xl font-bold mt-1">
                  {isAr ? 'جهد بدء التشغيل ومقاومة البطارية' : 'Santé Dynamique de la Batterie au Démarrage'}
                </h4>
                <p className="text-xs leading-relaxed text-slate-500 mt-3">
                  {isAr
                    ? 'قياس انخفاض الجهد الأدنى أثناء تشغيل المحرك (Vmin). الإنذار التلقائي إذا نزل الجهد عن 9.60 فولت قبل أن يتعطل الشاحن في منطقة نائية.'
                    : 'Capture haute fréquence de la chute de tension sous démarreur (Vmin). Détection de la hausse d\'impédance interne avant la panne brutale au premier démarrage matinal.'}
                </p>
                <div className="mt-4 space-y-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                  <div>• Seuil critique : Vmin &lt; 9.60 V (Circuit 12V) / 19.20 V (Circuit 24V)</div>
                  <div>• Détection alternateur : Tension de charge &lt; 27.2 V en roulage</div>
                </div>
              </div>
              <div className="p-5 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs space-y-2 border border-slate-800">
                <div className="text-emerald-400 font-bold text-[10px]">SIMULATION ARBITRAGE SAD ➔ ADS :</div>
                <div className="text-slate-300">Actif : Semi-remorque Citerne Hydrocarbures</div>
                <div className="text-amber-400">Vmin mesuré : 9.15 V à 05:30 (SOH Critique : 38 %)</div>
                <div className="pt-2 border-t border-slate-800 text-slate-400">
                  Action préventive : Remplacement batterie au dépôt (Coût : 32 000 DZD) vs Risque : Dépannage autoroutier A1 + retard citerne (Coût estimé : 125 000 DZD).
                </div>
                <div className="text-emerald-400 font-bold">ÉCONOMIE NETTE PRÉSERVÉE : 93 000 DZD</div>
              </div>
            </div>
          )}

          {activeOrgan === 'BRAKES' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div>
                <span className="text-xs font-mono font-bold text-red-500 uppercase">
                  {"LOIS TRIBOLOGIQUES D'ARCHARD & DÉVERS ROUTIER"}
                </span>
                <h4 className="text-xl font-bold mt-1">
                  {isAr ? 'تآكل بطانات وأقراص الفرامل' : 'Usure Tribologique des Garnitures de Frein'}
                </h4>
                <p className="text-xs leading-relaxed text-slate-500 mt-3">
                  {isAr
                    ? 'حساب الطاقة الحركية المبددة على أقراص الفرامل مع خصم تفعيل المبدئ الهيدروليكي (Retarder) وتأثير المنحدرات الحادة في الطرق الجبلية.'
                    : 'Intégration de l\'énergie dissipée cumulée (1/2 m Δv²) compensée par les descentes topographiques et déduction faite du freinage par ralentisseur hydraulique J1939.'}
                </p>
                <div className="mt-4 space-y-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                  <div>• Paramètre : Énergie dissipée par essieu (MJ)</div>
                  <div>• Compensation : Ralentisseur hydraulique / sur échappement</div>
                </div>
              </div>
              <div className="p-5 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs space-y-2 border border-slate-800">
                <div className="text-emerald-400 font-bold text-[10px]">SIMULATION ARBITRAGE SAD ➔ ADS :</div>
                <div className="text-slate-300">Actif : Camion Porteur 8x4 Carrière (Col des Caravanes)</div>
                <div className="text-amber-400">Épaisseur restante estimée : 3.8 mm (Seuil mini : 3.0 mm)</div>
                <div className="pt-2 border-t border-slate-800 text-slate-400">
                  Action préventive : Remplacement plaquettes planifié (Coût : 45 000 DZD) vs Risque : Usure disques métal sur métal (Coût estimé : 240 000 DZD).
                </div>
                <div className="text-emerald-400 font-bold">ÉCONOMIE NETTE PRÉSERVÉE : 195 000 DZD</div>
              </div>
            </div>
          )}

          {activeOrgan === 'COOLING' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div>
                <span className="text-xs font-mono font-bold text-blue-500 uppercase">
                  MODÈLE THERMIQUE EWMA (DIFFÉRENTIEL HUILE/EAU)
                </span>
                <h4 className="text-xl font-bold mt-1">
                  {isAr ? 'نظام التبريد ووقاية رأس الأسطوانة' : 'Différentiel Thermique & Prévention Culasse'}
                </h4>
                <p className="text-xs leading-relaxed text-slate-500 mt-3">
                  {isAr
                    ? 'مراقبة الفارق الحراري بين زيت المحرك وسائل التبريد لمنع اعوجاج رأس الأسطوانة، خاصة في المرتفعات الجبلية وحرارة الصيف.'
                    : 'Modélisation différentielle ΔT = |Thuile - Teau|. Détection précoce du colmatage radiateur et de la défaillance thermostat avant rupture du joint de culasse.'}
                </p>
                <div className="mt-4 space-y-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                  <div>• Alerte précoce : Résidu thermique &gt; +7.5°C sur 15 min</div>
                  <div>• Protection absolue : Arrêt prescriptif avant voilage culasse</div>
                </div>
              </div>
              <div className="p-5 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs space-y-2 border border-slate-800">
                <div className="text-emerald-400 font-bold text-[10px]">SIMULATION ARBITRAGE SAD ➔ ADS :</div>
                <div className="text-slate-300">Actif : Autocar Interwilayas 55 Places</div>
                <div className="text-amber-400">Résidu EWMA : +8.2°C dans la montée de Bouira</div>
                <div className="pt-2 border-t border-slate-800 text-slate-400">
                  Action préventive : Nettoyage faisceau radiateur (Coût : 15 000 DZD) vs Risque : Voilage culasse moteur (Coût estimé : 480 000 DZD).
                </div>
                <div className="text-emerald-400 font-bold">ÉCONOMIE NETTE PRÉSERVÉE : 465 000 DZD</div>
              </div>
            </div>
          )}

          {activeOrgan === 'DPF' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div>
                <span className="text-xs font-mono font-bold text-purple-500 uppercase">
                  BILAN MASSIQUE DE SUIE (DARCY-FORCHHEIMER)
                </span>
                <h4 className="text-xl font-bold mt-1">
                  {isAr ? 'تراكم السخام وانسداد فلتر FAP' : 'Contre-Pression & Accumulation de Suie FAP'}
                </h4>
                <p className="text-xs leading-relaxed text-slate-500 mt-3">
                  {isAr
                    ? 'قياس انخفاض الضغط عبر فلتر الجسيمات لمنع انسداده التام، مع توجيه السائقين لدورات التجديد على الطرق السريعة.'
                    : 'Calcul de la perméabilité du filtre d\'échappement. Déclenchement de régénérations passives programmées évitant le remplacement coûteux du filtre colmaté.'}
                </p>
                <div className="mt-4 space-y-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                  <div>• Seuil de colmatage : ΔP &gt; 45 mbar à régime stabilisé</div>
                  <div>• Algorithme : Recommandation d&apos;itinéraire de décalaminage</div>
                </div>
              </div>
              <div className="p-5 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs space-y-2 border border-slate-800">
                <div className="text-emerald-400 font-bold text-[10px]">SIMULATION ARBITRAGE SAD ➔ ADS :</div>
                <div className="text-slate-300">Actif : Fourgonnette Livraison Urbaine Grand Alger</div>
                <div className="text-amber-400">Masse suie : 38 g (Seuil régénération forcée : 40 g)</div>
                <div className="pt-2 border-t border-slate-800 text-slate-400">
                  Action : Régénération active sur voie rapide (Coût : 4 500 DZD) vs Risque : FAP colmaté irréversible (Coût estimé : 280 000 DZD).
                </div>
                <div className="text-emerald-400 font-bold">ÉCONOMIE NETTE PRÉSERVÉE : 275 500 DZD</div>
              </div>
            </div>
          )}

          {activeOrgan === 'TRANSMISSION' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
              <div>
                <span className="text-xs font-mono font-bold text-amber-500 uppercase">
                  MICRO-GLISSEMENT SOUS COUPLE J1939 (SPN 524 / 191)
                </span>
                <h4 className="text-xl font-bold mt-1">
                  {isAr ? 'انزلاق علبة السرعات وزيت الجسور' : 'Micro-Glissement Transmission & Huile de Pont'}
                </h4>
                <p className="text-xs leading-relaxed text-slate-500 mt-3">
                  {isAr
                    ? 'مقارنة نسبة دوران المحرك وسرعة عمود نقل الحركة تحت الحمل الثقيل لكشف تآكل أسطوانة القابض قبل انقطاع الدوران.'
                    : 'Détection du patinage de l\'embrayage sous couple maximal et surveillance du cisaillement thermique des huiles de pont lourd 80W90.'}
                </p>
                <div className="mt-4 space-y-1 font-mono text-xs text-slate-600 dark:text-slate-300">
                  <div>• Rapport dynamique : Vitesse arbre entrée vs sortie boîte</div>
                  <div>• Seuil d&apos;usure embrayage : Glissement &gt; 3.2 % sous couple max</div>
                </div>
              </div>
              <div className="p-5 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs space-y-2 border border-slate-800">
                <div className="text-emerald-400 font-bold text-[10px]">SIMULATION ARBITRAGE SAD ➔ ADS :</div>
                <div className="text-slate-300">Actif : Benne Céréalière 40 Tonnes (Hauts-Plateaux)</div>
                <div className="text-amber-400">Micro-glissement détecté : 4.1 % en montée 6ème</div>
                <div className="pt-2 border-t border-slate-800 text-slate-400">
                  Action : Remplacement kit embrayage programmé (Coût : 85 000 DZD) vs Risque : Rupture sur RN5 + remorquage (Coût estimé : 380 000 DZD).
                </div>
                <div className="text-emerald-400 font-bold">ÉCONOMIE NETTE PRÉSERVÉE : 295 000 DZD</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

