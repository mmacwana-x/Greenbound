// Note locking: a passcode turns into an AES-GCM key (PBKDF2, 310,000 rounds). Locked notes are stored encrypted.
// The key stays in memory only while unlocked; closing the app or tapping Lock forgets it.
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
let key = null;
const listeners = new Set();
const tell = () => listeners.forEach((f) => f(!!key));
export const onLockChange = (f) => { listeners.add(f); return () => listeners.delete(f); };
export const isUnlocked = () => !!key;
export function lockNow() { key = null; tell(); }

async function derive(pass, salt) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptWith(k, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(text));
  return { iv: b64(iv), ct: b64(ct) };
}
export async function decryptWith(k, box) {
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, k, unb64(box.ct));
  return dec.decode(pt);
}
// Returns the settings.lock record to store.
export async function createPasscode(pass) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  key = await derive(pass, salt); tell();
  return { salt: b64(salt), check: await encryptWith(key, 'greenbound') };
}
export async function unlock(pass, record) {
  const k = await derive(pass, unb64(record.salt));
  try { if ((await decryptWith(k, record.check)) !== 'greenbound') return false; } catch { return false; }
  key = k; tell(); return true;
}
export const seal = (text) => encryptWith(key, text);
export const open = (box) => decryptWith(key, box);
