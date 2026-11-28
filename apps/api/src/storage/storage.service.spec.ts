import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { StorageService } from './storage.service';

describe('StorageService (MinIO / S3 Souverain)', () => {
  const originalEnv = { ...process.env };
  let mockDb: { withTenantContext: jest.Mock };
  let service: StorageService;

  beforeEach(() => {
    process.env = { ...originalEnv };
    mockDb = { withTenantContext: jest.fn() };
    service = new StorageService(mockDb as any);
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('rejette les types MIME dangereux et les fichiers vides ou > 10 Mo', () => {
    expect(() => service.validateFileConstraints('application/x-msdownload', 1024)).toThrow(
      BadRequestException,
    );
    expect(() => service.validateFileConstraints('image/jpeg', 0)).toThrow(BadRequestException);
    expect(() => service.validateFileConstraints('image/jpeg', 15 * 1024 * 1024)).toThrow(
      BadRequestException,
    );
  });

  it('assainit les noms de fichiers contre le path traversal et préfixe par tenantId', () => {
    const key = service.buildObjectKey('tenant-123', 'DVIR_PHOTO', '../../etc/passwd.jpg');
    expect(key.startsWith('tenants/tenant-123/dvir_photo/')).toBe(true);
    expect(key).not.toContain('..');
    expect(key.endsWith('-passwd.jpg')).toBe(true);
  });

  it('génère une URL présignée S3/MinIO AWS4-HMAC-SHA256 valide', () => {
    const url = service.generatePresignedS3Url({
      method: 'PUT',
      objectKey: 'tenants/t1/dvir_photo/abc-photo.jpg',
      endpoint: 'http://minio:9000',
      accessKey: 'minioadmin',
      secretKey: 'miniosecretkey',
      expiresSeconds: 300,
    });

    expect(url).toContain('http://minio:9000/docteurflotte-files/tenants/t1/dvir_photo/abc-photo.jpg');
    expect(url).toContain('X-Amz-Algorithm=AWS4-HMAC-SHA256');
    expect(url).toContain('X-Amz-Signature=');
  });

  it('refuse en mode fail-closed en production sans S3_ENDPOINT configuré', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.S3_ENDPOINT;
    delete process.env.MINIO_ENDPOINT;

    await expect(
      service.createUploadUrl({
        tenantId: 't-1',
        category: 'FISCAL_G50',
        filename: 'g50.pdf',
        contentType: 'application/pdf',
        sizeBytes: 2048,
      }),
    ).rejects.toBeInstanceOf(InternalServerErrorException);
  });
});

