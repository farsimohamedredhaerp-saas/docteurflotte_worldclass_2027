import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { DatabaseService } from '../database/database.service';

export type StorageCategory =
  | 'DVIR_PHOTO'
  | 'NAFTAL_TICKET'
  | 'ACCIDENT_PV'
  | 'FISCAL_G50'
  | 'OEM_MANUAL';

export interface StoredObjectMetadata {
  id: string;
  tenantId: string;
  bucket: string;
  objectKey: string;
  originalFilename: string;
  contentType: string;
  sizeBytes: number;
  category: StorageCategory;
  sha256Hex: string;
  uploadedBy?: string;
  createdAt: string;
}

const ALLOWED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'text/csv',
  'application/json',
]);

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 Mo

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly bucket = process.env.S3_BUCKET || process.env.MINIO_BUCKET || 'docteurflotte-files';
  private readonly region = process.env.S3_REGION || 'dz-alg-1';

  constructor(private readonly databaseService: DatabaseService) {}

  private getS3Config(): {
    endpoint: string;
    accessKey: string;
    secretKey: string;
  } | null {
    const endpoint = process.env.S3_ENDPOINT || process.env.MINIO_ENDPOINT;
    const accessKey = process.env.S3_ACCESS_KEY || process.env.MINIO_ROOT_USER;
    const secretKey = process.env.S3_SECRET_KEY || process.env.MINIO_ROOT_PASSWORD;

    if (endpoint && accessKey && secretKey) {
      return { endpoint: endpoint.replace(/\/+$/, ''), accessKey, secretKey };
    }
    if (process.env.NODE_ENV === 'production') {
      throw new InternalServerErrorException(
        'Stockage objet souverain (S3_ENDPOINT / MINIO_ENDPOINT) non configuré en production.',
      );
    }
    return null;
  }

  sanitizeFilename(rawName: string): string {
    const base = path.basename(rawName || 'file.bin').replace(/[^a-zA-Z0-9._-]/g, '_');
    return base.slice(0, 120) || 'file.bin';
  }

  validateFileConstraints(contentType: string, sizeBytes: number): void {
    if (!ALLOWED_MIME_TYPES.has(contentType)) {
      throw new BadRequestException(
        `Type MIME non autorisé (${contentType}). Formats acceptés : JPEG, PNG, WEBP, PDF, CSV, JSON.`,
      );
    }
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_FILE_SIZE_BYTES) {
      throw new BadRequestException(
        `Taille de fichier invalide (${sizeBytes} octets). Maximum autorisé : ${MAX_FILE_SIZE_BYTES} octets.`,
      );
    }
  }

  buildObjectKey(tenantId: string, category: StorageCategory, filename: string): string {
    const safeName = this.sanitizeFilename(filename);
    const id = crypto.randomUUID();
    return `tenants/${tenantId}/${category.toLowerCase()}/${id}-${safeName}`;
  }

  /**
   * Génère une URL présignée AWS Signature v4 compatible MinIO / S3 sans SDK tiers lourd.
   */
  generatePresignedS3Url(params: {
    method: 'GET' | 'PUT';
    objectKey: string;
    expiresSeconds?: number;
    endpoint: string;
    accessKey: string;
    secretKey: string;
  }): string {
    const expires = Math.min(3600, Math.max(60, params.expiresSeconds ?? 900));
    const parsed = new URL(params.endpoint);
    const host = parsed.host;
    const basePath = parsed.pathname.replace(/\/+$/, '');
    const canonicalUri = `${basePath}/${this.bucket}/${params.objectKey}`
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/')
      .replace(/^%2F/, '/');

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = `${dateStamp}/${this.region}/s3/aws4_request`;

    const queryEntries: [string, string][] = [
      ['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'],
      ['X-Amz-Credential', `${params.accessKey}/${credentialScope}`],
      ['X-Amz-Date', amzDate],
      ['X-Amz-Expires', String(expires)],
      ['X-Amz-SignedHeaders', 'host'],
    ];
    queryEntries.sort((a, b) => a[0].localeCompare(b[0]));

    const canonicalQuery = queryEntries
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
      .join('&');

    const canonicalHeaders = `host:${host}\n`;
    const canonicalRequest = [
      params.method,
      canonicalUri,
      canonicalQuery,
      canonicalHeaders,
      'host',
      'UNSIGNED-PAYLOAD',
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      crypto.createHash('sha256').update(canonicalRequest).digest('hex'),
    ].join('\n');

    const hmac = (key: Buffer | string, data: string) =>
      crypto.createHmac('sha256', key).update(data).digest();
    const kDate = hmac(`AWS4${params.secretKey}`, dateStamp);
    const kRegion = hmac(kDate, this.region);
    const kService = hmac(kRegion, 's3');
    const kSigning = hmac(kService, 'aws4_request');
    const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

    return `${parsed.protocol}//${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  }

  async uploadBuffer(params: {
    tenantId: string;
    uploadedBy?: string;
    category: StorageCategory;
    filename: string;
    contentType: string;
    buffer: Buffer;
  }): Promise<StoredObjectMetadata> {
    this.validateFileConstraints(params.contentType, params.buffer.byteLength);

    const safeName = this.sanitizeFilename(params.filename);
    const objectKey = this.buildObjectKey(params.tenantId, params.category, safeName);
    const sha256Hex = crypto.createHash('sha256').update(params.buffer).digest('hex');
    const s3 = this.getS3Config();

    if (s3) {
      const putUrl = this.generatePresignedS3Url({
        method: 'PUT',
        objectKey,
        expiresSeconds: 300,
        endpoint: s3.endpoint,
        accessKey: s3.accessKey,
        secretKey: s3.secretKey,
      });

      const res = await fetch(putUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': params.contentType,
          'Content-Length': String(params.buffer.byteLength),
        },
        body: new Uint8Array(params.buffer),
      });
      if (!res.ok) {
        throw new InternalServerErrorException(
          `Échec upload MinIO/S3 (HTTP ${res.status}).`,
        );
      }
    } else {
      const localRoot = path.resolve(process.cwd(), '.storage');
      const fullLocalPath = path.resolve(localRoot, objectKey);
      if (!fullLocalPath.startsWith(localRoot + path.sep)) {
        throw new BadRequestException('Chemin de stockage invalide.');
      }
      fs.mkdirSync(path.dirname(fullLocalPath), { recursive: true });
      fs.writeFileSync(fullLocalPath, params.buffer);
    }

    return this.databaseService.withTenantContext(params.tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO storage_objects (
          tenant_id, bucket, object_key, original_filename, content_type,
          size_bytes, category, sha256_hex, uploaded_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING id, tenant_id, bucket, object_key, original_filename, content_type, size_bytes, category, sha256_hex, uploaded_by, created_at`,
        [
          params.tenantId,
          this.bucket,
          objectKey,
          safeName,
          params.contentType,
          params.buffer.byteLength,
          params.category,
          sha256Hex,
          params.uploadedBy || null,
        ],
      );
      return this.mapRow(res.rows[0]);
    });
  }

  async createUploadUrl(params: {
    tenantId: string;
    uploadedBy?: string;
    category: StorageCategory;
    filename: string;
    contentType: string;
    sizeBytes: number;
  }): Promise<{ metadata: StoredObjectMetadata; uploadUrl: string | null }> {
    this.validateFileConstraints(params.contentType, params.sizeBytes);
    const safeName = this.sanitizeFilename(params.filename);
    const objectKey = this.buildObjectKey(params.tenantId, params.category, safeName);
    const s3 = this.getS3Config();

    const uploadUrl = s3
      ? this.generatePresignedS3Url({
          method: 'PUT',
          objectKey,
          expiresSeconds: 600,
          endpoint: s3.endpoint,
          accessKey: s3.accessKey,
          secretKey: s3.secretKey,
        })
      : null;

    const metadata = await this.databaseService.withTenantContext(params.tenantId, async (client) => {
      const res = await client.query(
        `INSERT INTO storage_objects (
          tenant_id, bucket, object_key, original_filename, content_type,
          size_bytes, category, sha256_hex, uploaded_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
        RETURNING id, tenant_id, bucket, object_key, original_filename, content_type, size_bytes, category, sha256_hex, uploaded_by, created_at`,
        [
          params.tenantId,
          this.bucket,
          objectKey,
          safeName,
          params.contentType,
          params.sizeBytes,
          params.category,
          'PENDING_CLIENT_UPLOAD',
          params.uploadedBy || null,
        ],
      );
      return this.mapRow(res.rows[0]);
    });

    return { metadata, uploadUrl };
  }

  async listObjects(tenantId: string, category?: StorageCategory): Promise<StoredObjectMetadata[]> {
    return this.databaseService.withTenantContext(tenantId, async (client) => {
      const res = category
        ? await client.query(
            `SELECT * FROM storage_objects WHERE category = $1 ORDER BY created_at DESC LIMIT 100`,
            [category],
          )
        : await client.query(`SELECT * FROM storage_objects ORDER BY created_at DESC LIMIT 100`);
      return res.rows.map((r: any) => this.mapRow(r));
    });
  }

  async getDownloadUrl(
    tenantId: string,
    objectId: string,
  ): Promise<{ object: StoredObjectMetadata; downloadUrl: string | null }> {
    const obj = await this.databaseService.withTenantContext(tenantId, async (client) => {
      const res = await client.query(`SELECT * FROM storage_objects WHERE id = $1`, [objectId]);
      if (res.rowCount === 0) {
        throw new NotFoundException('Document introuvable dans ce tenant.');
      }
      return this.mapRow(res.rows[0]);
    });

    const s3 = this.getS3Config();
    const downloadUrl = s3
      ? this.generatePresignedS3Url({
          method: 'GET',
          objectKey: obj.objectKey,
          expiresSeconds: 300,
          endpoint: s3.endpoint,
          accessKey: s3.accessKey,
          secretKey: s3.secretKey,
        })
      : null;

    return { object: obj, downloadUrl };
  }

  private mapRow(row: any): StoredObjectMetadata {
    return {
      id: row.id,
      tenantId: row.tenant_id,
      bucket: row.bucket,
      objectKey: row.object_key,
      originalFilename: row.original_filename,
      contentType: row.content_type,
      sizeBytes: Number(row.size_bytes),
      category: row.category as StorageCategory,
      sha256Hex: row.sha256_hex,
      uploadedBy: row.uploaded_by || undefined,
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
    };
  }
}

