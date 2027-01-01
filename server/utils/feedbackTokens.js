import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const encryptionKey = () => createHash('sha256').update(process.env.JWT_SECRET || '').digest();

export const hashFeedbackToken = (token) => createHash('sha256').update(token).digest('hex');

export function encryptFeedbackToken(token) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString('base64url')).join('.');
}

export function decryptFeedbackToken(encryptedValue) {
  const [ivValue, tagValue, dataValue] = String(encryptedValue || '').split('.');
  if (!ivValue || !tagValue || !dataValue) return null;
  try {
    const decipher = createDecipheriv('aes-256-gcm', encryptionKey(), Buffer.from(ivValue, 'base64url'));
    decipher.setAuthTag(Buffer.from(tagValue, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(dataValue, 'base64url')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
