import type { frDvir } from '../fr/dvir';

export const enDvir = {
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
  offlineNotice:
    'Offline Mode (No Coverage): Inspection recorded locally on device. Will auto-sync when network connectivity is restored.',
  offlineCriticalBlock:
    'Safety Block: Critical failure recorded locally. Vehicle operation blocked until cleared by workshop.',
  syncedNotice: 'Inspection report successfully synced with central server.',
} satisfies typeof frDvir;

