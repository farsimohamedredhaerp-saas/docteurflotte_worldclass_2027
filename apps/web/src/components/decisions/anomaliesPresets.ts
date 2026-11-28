export interface ProactiveDriftCard {
  id: string;
  vehiclePlate: string;
  subsystem: string;
  anomalyType: string;
  severity: 'WARNING' | 'CRITICAL';
  metric: string;
  drift: string;
  physicalLaw: string;
  estimatedCostDzd: number;
  inactionRiskDzd: number;
  cooldownHoursRemaining: number;
  status: 'ACTIVE_CARD' | 'SNOOZED' | 'WORK_ORDER_CREATED';
}

export const INITIAL_PROACTIVE_CARDS: ProactiveDriftCard[] = [
  {
    id: 'anom-kerax-001',
    vehiclePlate: '00412-116-17',
    subsystem: 'MOTEUR',
    anomalyType: 'DÉRIVE THERMIQUE LENTE RADIATEUR',
    severity: 'WARNING',
    metric: 'Température Liquide Refroidissement',
    drift: '+4.5°C sur 10 jours à charge égale (88.0°C -> 92.5°C)',
    physicalLaw: 'Dérive transfert convectif radiateur (poussières / sable Tell-Atlas)',
    estimatedCostDzd: 18000,
    inactionRiskDzd: 350000,
    cooldownHoursRemaining: 71,
    status: 'ACTIVE_CARD',
  },
  {
    id: 'anom-actros-002',
    vehiclePlate: '01894-112-16',
    subsystem: 'FREINAGE',
    anomalyType: 'USURE ACCÉLÉRÉE ARCHARD GARNITURES',
    severity: 'CRITICAL',
    metric: 'Épaisseur Plaquettes Essieu 1 (Knorr SN7)',
    drift: '3.8 mm (Cote critique ENACTA: 3.0 mm, RUL estimée: 12 jours)',
    physicalLaw: 'Loi d Archard W = k·F·d/H (Traversée descendante Gorges de la Chiffa)',
    estimatedCostDzd: 44000,
    inactionRiskDzd: 220000,
    cooldownHoursRemaining: 68,
    status: 'ACTIVE_CARD',
  },
];

