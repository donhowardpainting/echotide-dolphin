/** The most the Workers runtime allows. */
const ITERATIONS = 100_000;
const encoder = new TextEncoder();
const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const toBase64 = (b: Uint8Array) => btoa(String.fromCharCode(...b));
const fromBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function pbkdf2(secret: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), 'PBKDF2', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256));
}

/** Takes as long whether the first byte differs or the last. */
function sameBytes(a: Uint8Array, b: Uint8Array) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ (b[i] ?? 0);
  return diff === 0;
}

/** `pbkdf2_sha256$100000$<salt>$<hash>` */
export async function hashSecret(secret: string) {
  const salt = random(16);
  return `pbkdf2_sha256$${ITERATIONS}$${toBase64(salt)}$${toBase64(await pbkdf2(secret, salt, ITERATIONS))}`;
}

/** With nothing to compare against it does the same work and says no, so the time taken does not tell whether there is such an account. */
export async function verifySecret(secret: string, stored: string | null) {
  const [scheme, iterations, salt, hash] = stored?.split('$') ?? [];
  if (scheme !== 'pbkdf2_sha256' || !salt || !hash) { await pbkdf2(secret, random(16), ITERATIONS); return false; }
  return sameBytes(fromBase64(hash), await pbkdf2(secret, fromBase64(salt), Number(iterations)));
}

export async function sha256Hex(s: string) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const newToken = () => toBase64(random(32)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** No I, L, O, 0 or 1: nothing that can be misread off a piece of paper. */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newRecoveryCode() {
  const fair = 256 - (256 % ALPHABET.length);
  let s = '';
  while (s.length < 12) for (const b of random(16)) if (b < fair && s.length < 12) s += ALPHABET[b % ALPHABET.length];
  return formatCode(s);
}
const formatCode = (s: string) => `ECHO-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
/** However it was typed, the way it was made; null if it cannot be one. */
export function cleanRecoveryCode(raw: string) {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length === 16 && s.startsWith('ECHO') ? formatCode(s.slice(4)) : null;
}
