export enum DeviceStatus {
  ONLINE = 'ONLINE',
  OFFLINE = 'OFFLINE',
  UNKNOWN = 'UNKNOWN',
}

export enum BindingApprovalStatus {
  PENDING_ADMIN_APPROVAL = 'PENDING_ADMIN_APPROVAL',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

export interface TelematicsDevice {
  id: string;
  tenantId: string;
  tenantName?: string;
  traccarId?: number;
  uniqueId: string; // Identifiant protocole réel (ex: IMEI Teltonika ou ident Sinocastel Flespi)
  hardwareImei?: string; // IMEI matériel gravé si distinct du uniqueId protocole
  name: string;
  model?: string;
  status: DeviceStatus;
  lastUpdate?: string;
  assignedBy?: string;
  assignedAt?: string;
  attributes?: Record<string, unknown>;
  createdAt: string;
}

export interface AssetDeviceBinding {
  id: string;
  tenantId: string;
  tenantName?: string;
  assetId: string;
  deviceId: string;
  boundAt: string;
  unboundAt?: string;
  isActive: boolean;
  approvalStatus: BindingApprovalStatus;
  requestedByEmail?: string;
  reviewedByEmail?: string;
  reviewedAt?: string;
  rejectionReason?: string;
  createdAt: string;
  // Données enrichies lors des requêtes
  assetName?: string;
  assetCode?: string;
  deviceName?: string;
  deviceUniqueId?: string;
  deviceModel?: string;
}

export interface AdminAssignDeviceDto {
  uniqueId: string;
  tenantId: string;
  name: string;
  model?: string;
  hardwareImei?: string;
  traccarId?: number;
  syncToGateways?: boolean;
  allowReassign?: boolean;
}

export interface AdminReviewBindingDto {
  decision: 'APPROVE' | 'REJECT';
  rejectionReason?: string;
}

export interface AdminGatewayDiscoveredDevice {
  provider: 'TRACCAR_SELF_HOSTED' | 'FLESPI_FAILOVER';
  externalId: number;
  uniqueId: string;
  name: string;
  model?: string;
  connected?: boolean;
  lastActiveAt?: string;
  assignedTenantId?: string;
  assignedTenantName?: string;
}

export interface CanonicalPosition {
  id: string;
  tenantId: string;
  traccarPositionId: string;
  deviceId: string;
  assetId?: string;
  latitude: number;
  longitude: number;
  speed: number; // km/h
  altitude?: number;
  course?: number;
  ignition: boolean;
  odometerKm?: number;
  engineHours?: number;
  recordedAt: string;
  createdAt: string;
  attributes?: Record<string, unknown>;
}

export interface RegisterDeviceDto {
  uniqueId: string;
  name: string;
  model?: string;
  traccarId?: number;
  attributes?: Record<string, unknown>;
  /** Synchroniser automatiquement vers les passerelles Traccar / Flespi configurées */
  syncToGateways?: boolean;
  /** Type de boîtier Flespi optionnel (override du défaut passerelle) */
  flespiDeviceTypeId?: number;
}

export interface GatewaySyncProviderReport {
  provider: 'TRACCAR_SELF_HOSTED' | 'FLESPI_FAILOVER';
  configured: boolean;
  enabled: boolean;
  pulledCount: number;
  createdInDbCount: number;
  updatedInDbCount: number;
  skippedCrossTenantCount: number;
  pushedCount: number;
  errors: string[];
}

export interface TelematicsSyncReport {
  syncedAt: string;
  totalDevicesSynced: number;
  providers: GatewaySyncProviderReport[];
}

export interface BindDeviceDto {
  assetId: string;
  deviceId: string;
}

export interface IngestPositionDto {
  traccarPositionId: string;
  uniqueId: string; // Utilisé pour retrouver le device
  latitude: number;
  longitude: number;
  speed: number;
  altitude?: number;
  course?: number;
  ignition: boolean;
  odometerKm?: number;
  engineHours?: number;
  recordedAt: string;
  attributes?: Record<string, unknown>;
}

export interface FleetLiveAsset {
  assetId: string;
  assetName: string;
  assetCode: string;
  assetCategory: string;
  brand?: string;
  model?: string;
  year?: number;
  primaryMeterType?: string;
  vin?: string | null;
  telemetryTier?: string;
  deviceId?: string;
  deviceUniqueId?: string;
  deviceName?: string;
  deviceModel?: string;
  deviceStatus: DeviceStatus;
  latitude?: number;
  longitude?: number;
  altitude?: number;
  course?: number;
  speed: number;
  ignition: boolean;
  lastRecordedAt?: string;
  currentMeterValue: number;
  nextMaintenanceMeterValue?: number;
  maintenanceDue: boolean;
  vhiScore?: number;
  vhiStatus?: string;
  bottleneckComponent?: string;
  physicsState?: Record<string, unknown> | null;
  recentPositions?: Array<{
    latitude: number;
    longitude: number;
    altitude?: number;
    course?: number;
    speed: number;
    recordedAt: string;
  }>;
  sourceProvider?: string;
  engineRpm?: number | null;
  engineLoadPct?: number | null;
  coolantTempC?: number | null;
  fuelLevelPct?: number | null;
  fuelRateLPerHour?: number | null;
  batteryVoltageV?: number | null;
  satellitesCount?: number | null;
  hdop?: number | null;
  gsmSignalDbm?: number | null;
  oilPressureKpa?: number | null;
  dtcCodes?: string[];
}

export interface TraccarGatewayHealth {
  connected: boolean;
  serverUrl: string;
  deviceCount: number;
  activeBindingsCount: number;
  lastSyncAt: string;
  queueSize: number;
  errorRate: number;
}
