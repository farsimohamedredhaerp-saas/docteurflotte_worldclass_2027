import type { frNavigation } from '../fr/navigation';

export const enNavigation = {
  brand: 'DocteurFlotte',
  tagline: 'Maintenance 5.0 & Sovereign Telematics',
  links: {
    cockpit: 'Live Cockpit',
    digitalTwin: 'Digital Twin',
    map: 'Corridor Logistics Map',
    dvir: 'DVIR Inspection',
    workOrders: 'Work Orders (CMMS)',
    fuelScanner: 'Naftal & Fuel Scanner',
    coldChain: 'Cold Chain Monitoring',
    dispatch: 'Dispatch & Routing',
    settings: 'Settings',
    admin: 'Administration',
    copilot: 'Workshop AI Copilot',
    guide: 'Technical Guide',
  },
  user: {
    profile: 'My Profile',
    logout: 'Sign Out',
    switchTenant: 'Switch Organization',
    roles: {
      director: 'Fleet Director',
      manager: 'Fleet Manager',
      technician: 'Workshop Technician',
      driver: 'Driver',
    },
  },
  telemetryModes: {
    mode0: 'Tier 0 — Declarative / Fuel Cards',
    mode1: 'Tier 1 — Standard GNSS',
    mode2: 'Tier 2 — Full CAN / J1939',
  },
} satisfies typeof frNavigation;

