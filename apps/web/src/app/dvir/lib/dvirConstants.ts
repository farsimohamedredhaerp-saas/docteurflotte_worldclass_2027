import { DVIRChecklistItem, DVIRItemStatus, DvirLanguage } from '../types';

export const INITIAL_CHECKLIST: DVIRChecklistItem[] = [
  {
    code: 'TIRES',
    category: 'TIRES_BRAKES',
    label: 'Pneumatiques & Pression',
    description: 'Bandes de roulement, absence de hernies, coupures flanc, serrage goujons (>= 8.5 bars)',
    status: DVIRItemStatus.PASS,
  },
  {
    code: 'BRAKES',
    category: 'TIRES_BRAKES',
    label: 'Frein de Service & Frein de Parc',
    description: 'Pression circuit pneumatique >= 8 bars, étanchéité flexibles, course pédale',
    status: DVIRItemStatus.PASS,
  },
  {
    code: 'OIL_LEVEL',
    category: 'MECHANICAL',
    label: 'Niveau Huile Moteur & Liquide Refroidissement',
    description: 'Jauge huile moteur entre repères, niveau bocal liquide conforme sans fuite apparente',
    status: DVIRItemStatus.PASS,
  },
  {
    code: 'STEERING_SUSPENSION',
    category: 'MECHANICAL',
    label: 'Direction & Suspensions',
    description: 'Jeu au volant, état des lames de ressort et coussins pneumatiques sans affaissement',
    status: DVIRItemStatus.PASS,
  },
  {
    code: 'FIRE_EXTINGUISHER',
    category: 'SAFETY_EQUIPMENT',
    label: 'Extincteur Réglementaire Vérifié',
    description: 'Obligation légale Algérie : extincteur 6kg poudre ABC plombé avec date de validité visible',
    status: DVIRItemStatus.PASS,
  },
  {
    code: 'ENACTA_DOCS',
    category: 'REGULATORY_DOCS',
    label: 'PV Contrôle Technique ENACTA & Assurance',
    description: 'Présence physique en cabine du PV ENACTA non échu et de l’attestation SAA/CAAT en cours',
    status: DVIRItemStatus.PASS,
  },
  {
    code: 'LIGHTING_SIGNALS',
    category: 'LIGHTING',
    label: 'Feux & Signalisation',
    description: 'Feux de croisement, stop, clignotants, feux de détresse et bandes rétroréfléchissantes',
    status: DVIRItemStatus.PASS,
  },
];

export const CHECKLIST_AR: Record<string, { label: string; desc: string }> = {
  TIRES: {
    label: 'الإطارات والضغط الهوائي',
    desc: 'سلامة مداس العجلات، غياب التشققات أو الانتفاخات، إحكام براغي التثبيت (≥ 8.5 بار)',
  },
  BRAKES: {
    label: 'فرامل الخدمة والتوقف',
    desc: 'ضغط الهواء بالمكابح ≥ 8 بار، سلامة خراطيم الضغط، مسار دواسة الفرامل',
  },
  OIL_LEVEL: {
    label: 'مستوى زيت المحرك وسائل التبريد',
    desc: 'مستوى الزيت بين العلامتين، سائل التبريد كافٍ وبدون أي تسريب مرئي',
  },
  STEERING_SUSPENSION: {
    label: 'نظام التوجيه والتعليق',
    desc: 'حركة المقود العادية، سلامة صفائح النوابض والوسائد الهوائية',
  },
  FIRE_EXTINGUISHER: {
    label: 'مطفأة الحريق القانونية المصادق عليها',
    desc: 'إلزام قانوني بالجزائر: مطفأة 6 كغ مسحوق ABC مختومة وتاريخ صلاحيتها سارٍ',
  },
  ENACTA_DOCS: {
    label: 'شهادة المراقبة التقنية ENACTA والتأمين',
    desc: 'وجود الوثائق القانونية سارية المفعول داخل مقصورة القيادة',
  },
  LIGHTING_SIGNALS: {
    label: 'الإنارة والإشارات الضوئية',
    desc: 'أضواء التقاطع، التوقف، الإشارات الجانبية والشرائط العاكسة للضوء',
  },
};

export const CHECKLIST_EN: Record<string, { label: string; desc: string }> = {
  TIRES: {
    label: 'Tires & Pressure',
    desc: 'Tread depth, absence of bulges, sidewall cuts, wheel lug nut torque (>= 8.5 bars)',
  },
  BRAKES: {
    label: 'Service & Parking Brakes',
    desc: 'Pneumatic circuit pressure >= 8 bars, hose integrity, brake pedal travel',
  },
  OIL_LEVEL: {
    label: 'Engine Oil & Coolant Levels',
    desc: 'Dipstick within marks, coolant reservoir full without visible leaks',
  },
  STEERING_SUSPENSION: {
    label: 'Steering & Suspension',
    desc: 'Steering wheel play, leaf spring condition and air suspension bags without sag',
  },
  FIRE_EXTINGUISHER: {
    label: 'Certified Fire Extinguisher',
    desc: 'Algeria legal requirement: 6kg ABC powder sealed extinguisher with valid inspection tag',
  },
  ENACTA_DOCS: {
    label: 'ENACTA Technical Certificate & Insurance',
    desc: 'Physical presence in cab of valid ENACTA inspection certificate and active insurance card',
  },
  LIGHTING_SIGNALS: {
    label: 'Lights & Signaling',
    desc: 'Headlights, brake lights, indicators, hazard lights and retro-reflective safety strips',
  },
};

export function getChecklistLabels(
  code: string,
  lang: DvirLanguage,
  defaultItem: { label: string; description?: string }
): { label: string; desc: string } {
  if (lang === 'ar' && CHECKLIST_AR[code]) {
    return CHECKLIST_AR[code];
  }
  if (lang === 'en' && CHECKLIST_EN[code]) {
    return CHECKLIST_EN[code];
  }
  return { label: defaultItem.label, desc: defaultItem.description || '' };
}

export const DVIR_I18N = {
  fr: {
    pageTitle: 'DVIR Numérique & Inspection Véhicule Algérien',
    badge: 'Code de la Route & ENACTA',
    subtitle:
      'Driver Vehicle Inspection Report avant départ et fin de tournée. Remplissage automatique des caractéristiques télématiques lors du changement d’actif et blocage immédiat de départ en cas d’anomalie critique.',
    refreshBtn: 'Actualiser Télémétrie',
    workOrdersBtn: 'Ordres de Travail Atelier →',
    historyBtn: 'Registre des Rapports →',
    statTotal: 'Inspections Enregistrées',
    statTotalDesc: 'Total des fiches DVIR soumises',
    statPass: 'Véhicules Conformes (Pass)',
    statPassDesc: 'Autorisés à circuler sans réserve',
    statCritical: 'Anomalies Critiques',
    statCriticalDesc: 'Véhicules immobilisés pour sécurité',
    driverLabel: 'Conducteur / Opérateur',
    timingLabel: 'Moment du Contrôle',
    preTripOption: 'Pre-Trip (Avant départ tournée)',
    postTripOption: 'Post-Trip (Retour de mission / Dépôt)',
    odometerLabel: 'Relevé Odomètre au Tableau de Bord (km) *',
    checklistTitle: 'Points de Contrôle Légaux & Organes Mécaniques (7 Points Vitaux)',
    btnPass: 'Conforme',
    btnMinor: 'Mineur',
    btnCritical: 'Critique',
    btnSubmit: 'Certifier & Enregistrer l’Inspection DVIR',
    submitting: 'Certification et signature en cours...',
    notesLabel: 'Observations Générales du Conducteur / Atelier',
    onlineBadge: '● En ligne (Direct API)',
    offlineBadge: '● Hors-ligne (IndexedDB souverain)',
    pendingSyncBadge: 'en attente de sync',
    vehicleSelectorTitle: 'Sélection du Véhicule / Actif à Inspecter',
    vehicleFleetLabel: 'Actif de Flotte *',
    chooseVehiclePlaceholder: '-- Choisissez un véhicule pour l’inspection --',
    driverPlaceholder: 'Nom & Prénom du chauffeur...',
    notesPlaceholder: 'Remarques complémentaires sur le trajet, la météo, la charge utile...',
    signatureLabel: 'Signature Tactile du Chauffeur / Opérateur *',
    criticalWarningTitle: 'DÉFAILLANCE CRITIQUE DÉTECTÉE — VÉHICULE BLOQUÉ',
    criticalWarningDesc:
      'Conformément aux normes ENACTA et de sécurité routière, tout départ est consigné. Un ordre de travail atelier sera automatiquement ouvert.',
  },
  ar: {
    pageTitle: 'فحص المركبة الرقمي (DVIR) ومحضر المعاينة الميدانية',
    badge: 'مطابقة قانون المرور و ENACTA',
    subtitle:
      'محضر فحص المركبة الرقمي من السائق قبل الانطلاق وعند العودة. ملء تلقائي للبيانات التليماتيكية ومنع فوري للمهمة في حالة وجود عطب خطير يمس بالسلامة.',
    refreshBtn: 'تحديث التليماتيكس',
    workOrdersBtn: 'أوامر العمل بالورشة ←',
    historyBtn: 'سجل الفحوصات والتقارير ←',
    statTotal: 'الفحوصات المسجلة',
    statTotalDesc: 'إجمالي تقارير DVIR المعتمدة',
    statPass: 'مركبات مطابقة وجاهزة',
    statPassDesc: 'مرخص لها بالسير دون تحفظ',
    statCritical: 'أعطاب خطيرة موجبة للتوقيف',
    statCriticalDesc: 'مركبات موقوفة لأسباب أمنية',
    driverLabel: 'السائق / المشغل',
    timingLabel: 'وقت الفحص',
    preTripOption: 'قبل الانطلاق في المهمة (Pre-Trip)',
    postTripOption: 'عند العودة إلى الحظيرة (Post-Trip)',
    odometerLabel: 'قراءة عداد الكيلومترات باللوحة (كم) *',
    checklistTitle: 'نقاط المراقبة القانونية والأعضاء الميكانيكية (7 نقاط حيوية)',
    btnPass: 'سليم ومطابق',
    btnMinor: 'عطب خفيف',
    btnCritical: 'عطب خطير',
    btnSubmit: 'المصادقة وتوقيع محضر الفحص (DVIR)',
    submitting: 'جاري المصادقة والتوقيع الرقمي...',
    notesLabel: 'ملاحظات السائق أو فني الورشة',
    onlineBadge: '● متصل (مزامنة مباشرة مع الخادم)',
    offlineBadge: '● غير متصل (حفظ محلي مشفر IndexedDB)',
    pendingSyncBadge: 'في انتظار المزامنة',
    vehicleSelectorTitle: 'اختيار المركبة أو الشاحنة المعنية بالمعاينة',
    vehicleFleetLabel: 'المركبة من الحظيرة *',
    chooseVehiclePlaceholder: '-- اختر مركبة لإجراء الفحص --',
    driverPlaceholder: 'الاسم واللقب للسائق...',
    notesPlaceholder: 'ملاحظات إضافية حول المسار، حالة الطقس، الحمولة...',
    signatureLabel: 'التوقيع الرقمي للمشغل / السائق *',
    criticalWarningTitle: 'عطب أمني خطير مسجل — المركبة محظورة من الانطلاق',
    criticalWarningDesc:
      'وفقاً لتعليمات السلامة المرورية ومعايير ENACTA، يمنع انطلاق المركبة نهائياً. سيتم فتح أمر عمل صيانة بالورشة تلقائياً.',
  },
  en: {
    pageTitle: 'Digital DVIR & Fleet Vehicle Inspection',
    badge: 'Traffic Law & ENACTA Compliant',
    subtitle:
      'Driver Vehicle Inspection Report before departure and after trip completion. Automatic telematics ingestion and immediate departure block on critical failure.',
    refreshBtn: 'Refresh Telematics',
    workOrdersBtn: 'Workshop Work Orders →',
    historyBtn: 'Inspection Records →',
    statTotal: 'Recorded Inspections',
    statTotalDesc: 'Total submitted DVIR forms',
    statPass: 'Compliant Vehicles (Pass)',
    statPassDesc: 'Cleared for operation without reserve',
    statCritical: 'Critical Defects',
    statCriticalDesc: 'Vehicles grounded for safety',
    driverLabel: 'Driver / Operator',
    timingLabel: 'Inspection Timing',
    preTripOption: 'Pre-Trip (Before tour departure)',
    postTripOption: 'Post-Trip (Mission return / Depot)',
    odometerLabel: 'Dashboard Odometer Reading (km) *',
    checklistTitle: 'Regulatory Checklist & Mechanical Components (7 Vital Points)',
    btnPass: 'Pass',
    btnMinor: 'Minor',
    btnCritical: 'Critical',
    btnSubmit: 'Certify & Sign DVIR Inspection',
    submitting: 'Signing and certifying report...',
    notesLabel: 'Driver / Workshop General Observations',
    onlineBadge: '● Online (Direct API Sync)',
    offlineBadge: '● Offline (Sovereign Local IndexedDB)',
    pendingSyncBadge: 'pending sync',
    vehicleSelectorTitle: 'Vehicle / Fleet Asset Selection',
    vehicleFleetLabel: 'Fleet Asset *',
    chooseVehiclePlaceholder: '-- Select a vehicle for inspection --',
    driverPlaceholder: 'Driver Full Name...',
    notesPlaceholder: 'Additional observations on route, weather conditions, payload...',
    signatureLabel: 'Driver / Operator Touch Signature *',
    criticalWarningTitle: 'CRITICAL SAFETY DEFECT DETECTED — VEHICLE GROUNDED',
    criticalWarningDesc:
      'In compliance with ENACTA standards and road safety regulations, vehicle departure is strictly blocked. A workshop work order will be created automatically.',
  },
};
