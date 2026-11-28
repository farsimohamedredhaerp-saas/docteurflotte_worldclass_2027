import { BadRequestException } from '@nestjs/common';
import { SmsUcs2OptimizerService } from '../security/sms-ucs2-optimizer.service';
import { NotificationService } from './notification.service';

describe('NotificationService (ENACTA J-30/J-15/J-7, R1, OT)', () => {
  const smsOptimizer = new SmsUcs2OptimizerService();
  let mockDb: { withTenantContext: jest.Mock };
  let service: NotificationService;

  beforeEach(() => {
    mockDb = {
      withTenantContext: jest.fn((_t, cb) =>
        cb({ query: jest.fn().mockResolvedValue({ rows: [{ id: 'log-1' }] }) }),
      ),
    };
    service = new NotificationService(mockDb as any, smsOptimizer);
  });

  it('bloque les URLs internes/SSRF si ALLOW_INTERNAL_GATEWAYS n’est pas activé', () => {
    delete process.env.ALLOW_INTERNAL_GATEWAYS;
    expect(() => service.assertSafeGatewayUrl('http://127.0.0.1:8080/hook')).toThrow(
      BadRequestException,
    );
    expect(() => service.assertSafeGatewayUrl('http://169.254.169.254/latest')).toThrow(
      BadRequestException,
    );
  });

  it('enregistre une alerte ENACTA J-7 en file locale hors-ligne si aucun gateway SMTP n’est configuré', async () => {
    delete process.env.EMAIL_WEBHOOK_URL;
    delete process.env.NOTIFICATION_WEBHOOK_URL;

    const results = await service.notifyEnactaExpiry('tenant-1', {
      vehicleCode: '00421-116-16',
      daysRemaining: 7,
      expiryDate: '2026-12-03',
      recipients: ['parc@entreprise.dz'],
    });

    expect(results).toHaveLength(1);
    expect(results[0].eventType).toBe('ENACTA_EXPIRY_J7');
    expect(results[0].status).toBe('QUEUED_OFFLINE');
    expect(mockDb.withTenantContext).toHaveBeenCalledTimes(1);
  });

  it('compresse automatiquement un SMS critique dépassant 1 segment via SmsUcs2OptimizerService', async () => {
    delete process.env.SMS_GATEWAY_URL;
    const results = await service.notifyCriticalSafetyBlock('tenant-1', {
      vehicleCode: '00421-116-16',
      reason: 'Défaut majeur système de freinage APS détecté lors de la ronde DVIR avant départ',
      source: 'DVIR',
      workOrderId: 'ot-991',
      recipients: ['+213550001122'],
      channel: 'SMS',
    });

    expect(results).toHaveLength(1);
    expect(results[0].eventType).toBe('DVIR_CRITICAL_BLOCK');
    expect(results[0].segmentsCount).toBe(1);
  });
});

