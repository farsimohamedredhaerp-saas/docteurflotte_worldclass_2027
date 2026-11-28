import * as crypto from 'crypto';

const ALGORITHM = 'aes-256-gcm';
const DEV_FALLBACK_KEY_MATERIAL =
  'docteurflotte_dev_jwt_secret_must_be_set_in_production_environment_32chars';

function deriveEncryptionKey(): Buffer {
  const configured =
    process.env.TELEMATICS_ENCRYPTION_KEY?.trim() ||
    process.env.JWT_SECRET?.trim();
  const isProd = process.env.NODE_ENV === 'production';

  if (isProd && (!configured || configured.length < 32)) {
    throw new Error(
      'SECURITY: TELEMATICS_ENCRYPTION_KEY ou JWT_SECRET (min 32 car.) requis en production pour chiffrer les jetons REST.',
    );
  }

  return crypto
    .createHash('sha256')
    .update(configured || DEV_FALLBACK_KEY_MATERIAL)
    .digest();
}

/**
 * Chiffre un secret applicatif (token REST sortant Traccar / Flespi) en AES-256-GCM.
 */
export function encryptGatewaySecret(plaintext: string): string {
  const key = deriveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Déchiffre un secret chiffré par encryptGatewaySecret. Retourne null si invalide ou absent.
 */
export function decryptGatewaySecret(payload: string | null | undefined): string | null {
  if (!payload || typeof payload !== 'string') return null;
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;

  try {
    const key = deriveEncryptionKey();
    const iv = Buffer.from(parts[1], 'hex');
    const tag = Buffer.from(parts[2], 'hex');
    const ciphertext = Buffer.from(parts[3], 'hex');
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

