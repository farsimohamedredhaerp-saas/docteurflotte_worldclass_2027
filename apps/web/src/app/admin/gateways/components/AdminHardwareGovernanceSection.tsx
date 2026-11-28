'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AdminAssignDeviceDto,
  AdminGatewayDiscoveredDevice,
  AssetDeviceBinding,
  BindingApprovalStatus,
  PlatformTenant,
  TelematicsDevice,
} from '@docteurflotte/contracts';
import { AuthClient } from '../../../../lib/api-auth';
import { PlatformAdminClient } from '../../../../lib/api-platform-admin';
import {
  IconAlertTriangle,
  IconCheck,
  IconCpu,
  IconLink,
  IconRadio,
  IconRefreshCw,
  IconShieldCheck,
  IconX,
} from '../../../../components/navigation/TechIcons';

type BindingFilter = 'ALL' | BindingApprovalStatus;

const DEVICE_MODEL_OPTIONS = [
  'Sinocastel / Flespi',
  'Teltonika FMB920',
  'Teltonika FMC130',
  'Teltonika FMB003',
  'Teltonika FMC650',
  'Teltonika FMB140',
  'Ruptela HCV5',
  'Coban GPS-303',
  'Traccar Standard',
];

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 10px',
  borderRadius: '8px',
  border: '1px solid var(--df-border-subtle)',
  backgroundColor: 'var(--df-bg-surface-2)',
  color: 'var(--df-text-main)',
  fontSize: '12px',
  boxSizing: 'border-box',
};

export function AdminHardwareGovernanceSection() {
  const [tenants, setTenants] = useState<PlatformTenant[]>([]);
  const [devices, setDevices] = useState<TelematicsDevice[]>([]);
  const [bindings, setBindings] = useState<AssetDeviceBinding[]>([]);
  const [discoveredDevices, setDiscoveredDevices] = useState<AdminGatewayDiscoveredDevice[]>([]);
  const [hasScannedGateways, setHasScannedGateways] = useState(false);

  const [bindingFilter, setBindingFilter] = useState<BindingFilter>(
    BindingApprovalStatus.PENDING_ADMIN_APPROVAL,
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [isAssigning, setIsAssigning] = useState(false);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [rejectDraftId, setRejectDraftId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('Non conforme à la déclaration réglementaire');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const [assignForm, setAssignForm] = useState<AdminAssignDeviceDto>({
    uniqueId: '',
    hardwareImei: '',
    tenantId: '',
    name: '',
    model: 'Sinocastel / Flespi',
    syncToGateways: true,
    allowReassign: false,
  });

  const loadGovernanceData = useCallback(async () => {
    const session = AuthClient.getSession();
    if (!session.token) return;

    setIsLoading(true);
    try {
      const [tenantList, deviceList, bindingList] = await Promise.all([
        PlatformAdminClient.getTenants(session.token),
        PlatformAdminClient.getAllTelematicsDevices(session.token),
        PlatformAdminClient.getTelematicsBindings(session.token),
      ]);
      setTenants(tenantList);
      setDevices(deviceList);
      setBindings(bindingList);
      setAssignForm((prev) => ({
        ...prev,
        tenantId: prev.tenantId || tenantList[0]?.id || '',
      }));
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Erreur lors du chargement de la gouvernance matérielle.',
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadGovernanceData();
  }, [loadGovernanceData]);

  const handleScanGateways = async () => {
    const session = AuthClient.getSession();
    if (!session.token) return;

    setIsScanning(true);
    setFeedback(null);
    try {
      const found = await PlatformAdminClient.discoverGatewayDevices(session.token);
      setDiscoveredDevices(found);
      setHasScannedGateways(true);
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Impossible de scanner les passerelles Flespi / Traccar.',
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handlePrefillFromDevice = (params: {
    uniqueId: string;
    name: string;
    model?: string;
    hardwareImei?: string;
    tenantId?: string;
    allowReassign?: boolean;
  }) => {
    setAssignForm((prev) => ({
      ...prev,
      uniqueId: params.uniqueId,
      hardwareImei: params.hardwareImei || '',
      name: params.name,
      model: params.model || prev.model || 'Sinocastel / Flespi',
      tenantId: params.tenantId || prev.tenantId || tenants[0]?.id || '',
      allowReassign: Boolean(params.allowReassign),
    }));
  };

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const session = AuthClient.getSession();
    if (!session.token) return;

    setIsAssigning(true);
    setFeedback(null);
    try {
      const assigned = await PlatformAdminClient.assignTelematicsDevice(
        {
          uniqueId: assignForm.uniqueId.trim(),
          hardwareImei: assignForm.hardwareImei?.trim() || undefined,
          tenantId: assignForm.tenantId,
          name: assignForm.name.trim(),
          model: assignForm.model?.trim() || undefined,
          syncToGateways: assignForm.syncToGateways,
          allowReassign: assignForm.allowReassign,
        },
        session.token,
      );
      setFeedback({
        type: 'success',
        message: `Boîtier « ${assigned.uniqueId} » attribué exclusivement au tenant ${assigned.tenantName || assigned.tenantId}.`,
      });
      setAssignForm((prev) => ({
        ...prev,
        uniqueId: '',
        hardwareImei: '',
        name: '',
        allowReassign: false,
      }));
      await loadGovernanceData();
      if (hasScannedGateways) {
        await handleScanGateways();
      }
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : "Échec de l'attribution matérielle.",
      });
    } finally {
      setIsAssigning(false);
    }
  };

  const handleReviewBinding = async (
    bindingId: string,
    decision: 'APPROVE' | 'REJECT',
    reason?: string,
  ) => {
    const session = AuthClient.getSession();
    if (!session.token) return;

    if (decision === 'REJECT' && (!reason || reason.trim().length < 3)) {
      setFeedback({
        type: 'error',
        message: 'Veuillez préciser un motif de rejet réglementaire (min. 3 caractères).',
      });
      return;
    }

    setReviewingId(bindingId);
    setFeedback(null);
    try {
      const reviewed = await PlatformAdminClient.reviewTelematicsBinding(
        bindingId,
        {
          decision,
          rejectionReason: decision === 'REJECT' ? reason?.trim() : undefined,
        },
        session.token,
      );
      setRejectDraftId(null);
      setFeedback({
        type: 'success',
        message:
          decision === 'APPROVE'
            ? `Appairage validé et activé : ${reviewed.deviceUniqueId || ''} → ${reviewed.assetCode || reviewed.assetName || reviewed.assetId} (${reviewed.tenantName || reviewed.tenantId}).`
            : `Demande d'appairage rejetée / révoquée (${reviewed.assetCode || reviewed.assetName || reviewed.assetId}).`,
      });
      await loadGovernanceData();
    } catch (err: unknown) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : "Erreur lors de la révision de l'appairage.",
      });
    } finally {
      setReviewingId(null);
    }
  };

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const b of bindings) {
      if (b.approvalStatus === BindingApprovalStatus.PENDING_ADMIN_APPROVAL) pending += 1;
      else if (b.approvalStatus === BindingApprovalStatus.APPROVED) approved += 1;
      else if (b.approvalStatus === BindingApprovalStatus.REJECTED) rejected += 1;
    }
    return { pending, approved, rejected, total: bindings.length };
  }, [bindings]);

  const filteredBindings = useMemo(() => {
    if (bindingFilter === 'ALL') return bindings;
    return bindings.filter((b) => b.approvalStatus === bindingFilter);
  }, [bindings, bindingFilter]);

  return (
    <section style={{ marginTop: '28px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Feedback banner */}
      {feedback && (
        <div
          role="status"
          style={{
            padding: '12px 16px',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            backgroundColor:
              feedback.type === 'success' ? 'var(--df-status-ok-bg)' : 'var(--df-status-danger-bg)',
            border: `1px solid ${
              feedback.type === 'success'
                ? 'var(--df-status-ok-border)'
                : 'var(--df-status-danger-border)'
            }`,
            color:
              feedback.type === 'success'
                ? 'var(--df-status-ok-text)'
                : 'var(--df-status-danger-text)',
            fontSize: '13px',
            fontWeight: 600,
          }}
        >
          <span>{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Fermer"
            style={{
              background: 'transparent',
              border: 'none',
              color: 'inherit',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <IconX size={15} />
          </button>
        </div>
      )}

      {/* PANEL 1: VALIDATION RÉGLEMENTAIRE DES APPAIRAGES DZ */}
      <div
        style={{
          padding: '22px',
          borderRadius: '14px',
          backgroundColor: 'var(--df-bg-surface-1)',
          border: '1px solid var(--df-border-subtle)',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '12px',
            marginBottom: '14px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <IconShieldCheck size={18} style={{ color: 'var(--df-brand-primary)' }} />
              <h2 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--df-text-main)', margin: 0 }}>
                Validation Réglementaire des Appairages Véhicules (DZ)
              </h2>
              {counts.pending > 0 && (
                <span
                  style={{
                    fontSize: '11px',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: '999px',
                    backgroundColor: 'rgba(245, 158, 11, 0.16)',
                    border: '1px solid rgba(245, 158, 11, 0.4)',
                    color: '#f59e0b',
                  }}
                >
                  {counts.pending} en attente
                </span>
              )}
            </div>
            <p style={{ fontSize: '12px', color: 'var(--df-text-secondary)', margin: 0 }}>
              1 boîtier = 1 tenant. Chaque demande d&apos;affectation d&apos;un boîtier à un véhicule par un tenant exige votre approbation avant activation de la télémétrie.
            </p>
          </div>

          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
            {(
              [
                { id: BindingApprovalStatus.PENDING_ADMIN_APPROVAL, label: `En attente (${counts.pending})` },
                { id: BindingApprovalStatus.APPROVED, label: `Approuvés (${counts.approved})` },
                { id: BindingApprovalStatus.REJECTED, label: `Rejetés (${counts.rejected})` },
                { id: 'ALL', label: `Tous (${counts.total})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBindingFilter(tab.id)}
                style={{
                  padding: '6px 10px',
                  borderRadius: '8px',
                  fontSize: '12px',
                  fontWeight: 700,
                  cursor: 'pointer',
                  border: '1px solid var(--df-border-subtle)',
                  backgroundColor:
                    bindingFilter === tab.id ? 'var(--df-brand-primary)' : 'var(--df-bg-surface-2)',
                  color:
                    bindingFilter === tab.id ? 'var(--df-text-on-brand)' : 'var(--df-text-secondary)',
                }}
              >
                {tab.label}
              </button>
            ))}

            <button
              type="button"
              onClick={loadGovernanceData}
              disabled={isLoading}
              style={{
                padding: '6px 10px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: 600,
                cursor: 'pointer',
                border: '1px solid var(--df-border-medium)',
                backgroundColor: 'var(--df-bg-surface-2)',
                color: 'var(--df-text-main)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
              }}
            >
              <IconRefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
              Rafraîchir
            </button>
          </div>
        </div>

        {isLoading ? (
          <div style={{ padding: '18px', fontSize: '13px', color: 'var(--df-text-muted)' }}>
            Chargement des demandes d&apos;appairage...
          </div>
        ) : filteredBindings.length === 0 ? (
          <div
            style={{
              padding: '18px',
              borderRadius: '10px',
              backgroundColor: 'var(--df-bg-surface-2)',
              border: '1px solid var(--df-border-subtle)',
              fontSize: '13px',
              color: 'var(--df-text-muted)',
            }}
          >
            Aucun appairage dans cette catégorie.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
              <thead>
                <tr
                  style={{
                    borderBottom: '1px solid var(--df-border-subtle)',
                    color: 'var(--df-text-muted)',
                    fontSize: '11px',
                    textTransform: 'uppercase',
                  }}
                >
                  <th style={{ padding: '10px 8px' }}>Tenant</th>
                  <th style={{ padding: '10px 8px' }}>Véhicule / Actif</th>
                  <th style={{ padding: '10px 8px' }}>Boîtier GPS (UniqueID)</th>
                  <th style={{ padding: '10px 8px' }}>Demandeur / Horodatage</th>
                  <th style={{ padding: '10px 8px' }}>Statut Réglementaire</th>
                  <th style={{ padding: '10px 8px', textAlign: 'right' }}>Décision Admin SaaS</th>
                </tr>
              </thead>
              <tbody>
                {filteredBindings.map((b) => {
                  const isPending = b.approvalStatus === BindingApprovalStatus.PENDING_ADMIN_APPROVAL;
                  const isApprovedActive =
                    b.approvalStatus === BindingApprovalStatus.APPROVED && b.isActive;
                  const isRejectingThis = rejectDraftId === b.id;

                  return (
                    <tr key={b.id} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                      <td style={{ padding: '10px 8px', fontWeight: 700, color: 'var(--df-text-main)' }}>
                        {b.tenantName || b.tenantId}
                      </td>
                      <td style={{ padding: '10px 8px' }}>
                        <div style={{ fontWeight: 700, color: 'var(--df-text-main)' }}>
                          {b.assetName || b.assetId}
                        </div>
                        <div style={{ fontFamily: 'monospace', fontSize: '11px', color: 'var(--df-text-muted)' }}>
                          {b.assetCode || '—'}
                        </div>
                      </td>
                      <td style={{ padding: '10px 8px' }}>
                        <span
                          style={{
                            fontFamily: 'monospace',
                            fontWeight: 700,
                            color: 'var(--df-telemetry-cyan)',
                            padding: '2px 6px',
                            borderRadius: '4px',
                            backgroundColor: 'var(--df-bg-surface-2)',
                          }}
                        >
                          {b.deviceUniqueId || b.deviceId}
                        </span>
                        <div style={{ fontSize: '11px', color: 'var(--df-text-muted)', marginTop: '2px' }}>
                          {b.deviceName} {b.deviceModel ? `(${b.deviceModel})` : ''}
                        </div>
                      </td>
                      <td style={{ padding: '10px 8px', color: 'var(--df-text-secondary)' }}>
                        <div>{b.requestedByEmail || 'Tenant API'}</div>
                        <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>
                          {new Date(b.boundAt || b.createdAt).toLocaleString('fr-FR')}
                        </div>
                      </td>
                      <td style={{ padding: '10px 8px' }}>
                        {isPending && (
                          <span
                            style={{
                              padding: '3px 7px',
                              borderRadius: '5px',
                              fontSize: '11px',
                              fontWeight: 700,
                              backgroundColor: 'rgba(245, 158, 11, 0.14)',
                              border: '1px solid rgba(245, 158, 11, 0.35)',
                              color: '#f59e0b',
                            }}
                          >
                            En attente validation
                          </span>
                        )}
                        {b.approvalStatus === BindingApprovalStatus.APPROVED && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span
                              style={{
                                width: 'fit-content',
                                padding: '3px 7px',
                                borderRadius: '5px',
                                fontSize: '11px',
                                fontWeight: 700,
                                backgroundColor: b.isActive
                                  ? 'var(--df-status-ok-bg)'
                                  : 'var(--df-bg-surface-2)',
                                border: `1px solid ${
                                  b.isActive
                                    ? 'var(--df-status-ok-border)'
                                    : 'var(--df-border-subtle)'
                                }`,
                                color: b.isActive
                                  ? 'var(--df-status-ok-text)'
                                  : 'var(--df-text-muted)',
                              }}
                            >
                              {b.isActive ? 'Validé & Actif' : 'Approuvé (Dissocié)'}
                            </span>
                            {b.reviewedByEmail && (
                              <span style={{ fontSize: '10px', color: 'var(--df-text-muted)' }}>
                                Par {b.reviewedByEmail}
                              </span>
                            )}
                          </div>
                        )}
                        {b.approvalStatus === BindingApprovalStatus.REJECTED && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <span
                              style={{
                                width: 'fit-content',
                                padding: '3px 7px',
                                borderRadius: '5px',
                                fontSize: '11px',
                                fontWeight: 700,
                                backgroundColor: 'var(--df-status-danger-bg)',
                                border: '1px solid var(--df-status-danger-border)',
                                color: 'var(--df-status-danger-text)',
                              }}
                            >
                              Rejeté
                            </span>
                            {b.rejectionReason && (
                              <span style={{ fontSize: '11px', color: 'var(--df-text-secondary)' }}>
                                {b.rejectionReason}
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                        {isRejectingThis ? (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'flex-end' }}>
                            <input
                              type="text"
                              value={rejectReason}
                              onChange={(e) => setRejectReason(e.target.value)}
                              placeholder="Motif réglementaire du rejet..."
                              style={{ ...inputStyle, maxWidth: '260px', fontSize: '11px' }}
                            />
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                onClick={() => setRejectDraftId(null)}
                                style={{
                                  padding: '5px 9px',
                                  borderRadius: '6px',
                                  border: '1px solid var(--df-border-subtle)',
                                  backgroundColor: 'var(--df-bg-surface-2)',
                                  color: 'var(--df-text-secondary)',
                                  fontSize: '11px',
                                  cursor: 'pointer',
                                }}
                              >
                                Annuler
                              </button>
                              <button
                                type="button"
                                disabled={reviewingId === b.id}
                                onClick={() => handleReviewBinding(b.id, 'REJECT', rejectReason)}
                                style={{
                                  padding: '5px 10px',
                                  borderRadius: '6px',
                                  border: 'none',
                                  backgroundColor: 'var(--df-status-danger-text)',
                                  color: '#fff',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                Confirmer Rejet
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                            {isPending && (
                              <button
                                type="button"
                                disabled={reviewingId === b.id}
                                onClick={() => handleReviewBinding(b.id, 'APPROVE')}
                                style={{
                                  padding: '6px 11px',
                                  borderRadius: '7px',
                                  border: 'none',
                                  backgroundColor: 'var(--df-status-ok-text)',
                                  color: '#06281e',
                                  fontSize: '11px',
                                  fontWeight: 800,
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                }}
                              >
                                <IconCheck size={12} />
                                {reviewingId === b.id ? 'Validation...' : 'Approuver & Activer'}
                              </button>
                            )}
                            {(isPending || isApprovedActive) && (
                              <button
                                type="button"
                                disabled={reviewingId === b.id}
                                onClick={() => {
                                  setRejectDraftId(b.id);
                                  setRejectReason(
                                    isApprovedActive
                                      ? 'Révocation administrative réglementaire'
                                      : 'Non conforme à la déclaration réglementaire',
                                  );
                                }}
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '7px',
                                  border: '1px solid var(--df-status-danger-border)',
                                  backgroundColor: 'var(--df-status-danger-bg)',
                                  color: 'var(--df-status-danger-text)',
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                }}
                              >
                                {isApprovedActive ? 'Révoquer' : 'Rejeter'}
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* PANEL 2: ATTRIBUTION EXCLUSIVE BOÎTIERS GPS → TENANTS */}
      <div
        style={{
          padding: '22px',
          borderRadius: '14px',
          backgroundColor: 'var(--df-bg-surface-1)',
          border: '1px solid var(--df-border-subtle)',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
              <IconCpu size={18} style={{ color: 'var(--df-telemetry-cyan)' }} />
              <h2 style={{ fontSize: '16px', fontWeight: 800, color: 'var(--df-text-main)', margin: 0 }}>
                Attribution Exclusive des Boîtiers GPS aux Tenants ({devices.length})
              </h2>
            </div>
            <p style={{ fontSize: '12px', color: 'var(--df-text-secondary)', margin: 0 }}>
              Registre maître SaaS : un boîtier physique (UniqueID / IMEI) ne peut appartenir qu&apos;à une seule organisation cliente à la fois.
            </p>
          </div>

          <button
            type="button"
            disabled={isScanning}
            onClick={handleScanGateways}
            style={{
              padding: '8px 13px',
              borderRadius: '8px',
              border: '1px solid var(--df-status-info-border)',
              backgroundColor: 'var(--df-status-info-bg)',
              color: 'var(--df-status-info-text)',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
            }}
          >
            <IconRadio size={14} />
            {isScanning ? 'Scan Flespi & Traccar...' : 'Découvrir depuis Flespi & Traccar'}
          </button>
        </div>

        {/* Discovered gateway devices list */}
        {hasScannedGateways && (
          <div
            style={{
              padding: '14px',
              borderRadius: '10px',
              backgroundColor: 'var(--df-bg-surface-2)',
              border: '1px solid var(--df-border-subtle)',
            }}
          >
            <div style={{ fontSize: '12px', fontWeight: 700, color: 'var(--df-text-main)', marginBottom: '8px' }}>
              Boîtiers détectés sur les passerelles ({discoveredDevices.length})
            </div>
            {discoveredDevices.length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--df-text-muted)' }}>
                Aucun boîtier détecté ou synchronisation API REST désactivée sur les passerelles ci-dessus.
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '8px' }}>
                {discoveredDevices.map((gd) => (
                  <div
                    key={`${gd.provider}-${gd.externalId}-${gd.uniqueId}`}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      backgroundColor: 'var(--df-bg-surface-1)',
                      border: '1px solid var(--df-border-subtle)',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '8px',
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontFamily: 'monospace', fontSize: '12px', fontWeight: 700, color: 'var(--df-telemetry-cyan)' }}>
                        {gd.uniqueId}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--df-text-main)', fontWeight: 600 }}>
                        {gd.name} • {gd.provider === 'FLESPI_FAILOVER' ? 'Flespi' : 'Traccar'}
                      </div>
                      <div style={{ fontSize: '11px', color: gd.assignedTenantName ? 'var(--df-status-ok-text)' : '#f59e0b' }}>
                        {gd.assignedTenantName
                          ? `Attribué à : ${gd.assignedTenantName}`
                          : 'Non attribué (disponible)'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        handlePrefillFromDevice({
                          uniqueId: gd.uniqueId,
                          name: gd.name,
                          model: gd.model,
                          tenantId: gd.assignedTenantId,
                          allowReassign: Boolean(gd.assignedTenantId),
                        })
                      }
                      style={{
                        padding: '5px 9px',
                        borderRadius: '6px',
                        border: '1px solid var(--df-border-medium)',
                        backgroundColor: 'var(--df-bg-surface-2)',
                        color: 'var(--df-text-main)',
                        fontSize: '11px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      Pré-remplir
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Exclusive Assignment Form */}
        <form
          onSubmit={handleAssignSubmit}
          style={{
            padding: '16px',
            borderRadius: '10px',
            backgroundColor: 'var(--df-bg-surface-2)',
            border: '1px solid var(--df-border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: '12px',
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
                Tenant Bénéficiaire *
              </label>
              <select
                required
                value={assignForm.tenantId}
                onChange={(e) => setAssignForm((prev) => ({ ...prev, tenantId: e.target.value }))}
                style={inputStyle}
              >
                <option value="">-- Choisir un tenant --</option>
                {tenants.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.slug})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
                Identifiant Protocole / UniqueID *
              </label>
              <input
                type="text"
                required
                value={assignForm.uniqueId}
                onChange={(e) => setAssignForm((prev) => ({ ...prev, uniqueId: e.target.value }))}
                placeholder="ex: 168L1E2026008201 ou IMEI"
                style={{ ...inputStyle, fontFamily: 'monospace' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
                IMEI Matériel Gravé (optionnel)
              </label>
              <input
                type="text"
                value={assignForm.hardwareImei || ''}
                onChange={(e) => setAssignForm((prev) => ({ ...prev, hardwareImei: e.target.value }))}
                placeholder="ex: 860264050390591"
                style={{ ...inputStyle, fontFamily: 'monospace' }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
                Désignation du Boîtier *
              </label>
              <input
                type="text"
                required
                value={assignForm.name}
                onChange={(e) => setAssignForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="ex: Sinocastel Kangoo"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11px', color: 'var(--df-text-muted)', marginBottom: '4px' }}>
                Modèle Matériel
              </label>
              <select
                value={assignForm.model || 'Sinocastel / Flespi'}
                onChange={(e) => setAssignForm((prev) => ({ ...prev, model: e.target.value }))}
                style={inputStyle}
              >
                {DEVICE_MODEL_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', fontSize: '12px', color: 'var(--df-text-secondary)' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={assignForm.syncToGateways !== false}
                  onChange={(e) =>
                    setAssignForm((prev) => ({ ...prev, syncToGateways: e.target.checked }))
                  }
                />
                <span>Provisionner aussi sur Traccar / Flespi</span>
              </label>

              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', color: assignForm.allowReassign ? '#f59e0b' : undefined }}>
                <input
                  type="checkbox"
                  checked={Boolean(assignForm.allowReassign)}
                  onChange={(e) =>
                    setAssignForm((prev) => ({ ...prev, allowReassign: e.target.checked }))
                  }
                />
                <IconAlertTriangle size={13} />
                <span>Réattribuer si déjà assigné à un autre tenant (révoque l&apos;ancien appairage)</span>
              </label>
            </div>

            <button
              type="submit"
              disabled={isAssigning || !assignForm.tenantId || !assignForm.uniqueId || !assignForm.name}
              style={{
                padding: '9px 16px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: 'var(--df-brand-primary)',
                color: 'var(--df-text-on-brand)',
                fontSize: '12px',
                fontWeight: 800,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                opacity: isAssigning ? 0.6 : 1,
              }}
            >
              <IconLink size={13} />
              {isAssigning ? 'Attribution...' : 'Attribuer exclusivement au Tenant'}
            </button>
          </div>
        </form>

        {/* Global Assigned Devices Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
            <thead>
              <tr
                style={{
                  borderBottom: '1px solid var(--df-border-subtle)',
                  color: 'var(--df-text-muted)',
                  fontSize: '11px',
                  textTransform: 'uppercase',
                }}
              >
                <th style={{ padding: '10px 8px' }}>UniqueID Protocole</th>
                <th style={{ padding: '10px 8px' }}>IMEI Matériel</th>
                <th style={{ padding: '10px 8px' }}>Désignation / Modèle</th>
                <th style={{ padding: '10px 8px' }}>Tenant Propriétaire Exclusif</th>
                <th style={{ padding: '10px 8px' }}>Attribué par</th>
                <th style={{ padding: '10px 8px', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((d) => (
                <tr key={d.id} style={{ borderBottom: '1px solid var(--df-border-subtle)' }}>
                  <td style={{ padding: '10px 8px', fontFamily: 'monospace', fontWeight: 700, color: 'var(--df-telemetry-cyan)' }}>
                    {d.uniqueId}
                  </td>
                  <td style={{ padding: '10px 8px', fontFamily: 'monospace', color: 'var(--df-text-secondary)' }}>
                    {d.hardwareImei || '—'}
                  </td>
                  <td style={{ padding: '10px 8px' }}>
                    <div style={{ fontWeight: 700, color: 'var(--df-text-main)' }}>{d.name}</div>
                    <div style={{ fontSize: '11px', color: 'var(--df-text-muted)' }}>
                      {d.model || 'Standard'}
                    </div>
                  </td>
                  <td style={{ padding: '10px 8px', fontWeight: 700, color: 'var(--df-text-main)' }}>
                    {d.tenantName || d.tenantId}
                  </td>
                  <td style={{ padding: '10px 8px', color: 'var(--df-text-secondary)' }}>
                    <div>{d.assignedBy || 'Système'}</div>
                    {d.assignedAt && (
                      <div style={{ fontSize: '10px', color: 'var(--df-text-muted)' }}>
                        {new Date(d.assignedAt).toLocaleString('fr-FR')}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '10px 8px', textAlign: 'right' }}>
                    <button
                      type="button"
                      onClick={() =>
                        handlePrefillFromDevice({
                          uniqueId: d.uniqueId,
                          hardwareImei: d.hardwareImei,
                          name: d.name,
                          model: d.model,
                          tenantId: d.tenantId,
                          allowReassign: true,
                        })
                      }
                      style={{
                        padding: '5px 9px',
                        borderRadius: '6px',
                        border: '1px solid var(--df-border-subtle)',
                        backgroundColor: 'var(--df-bg-surface-2)',
                        color: 'var(--df-text-main)',
                        fontSize: '11px',
                        fontWeight: 600,
                        cursor: 'pointer',
                      }}
                    >
                      Réattribuer / Éditer
                    </button>
                  </td>
                </tr>
              ))}
              {devices.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: '14px 8px', color: 'var(--df-text-muted)', textAlign: 'center' }}>
                    Aucun boîtier attribué pour le moment.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </section>
  );
}
