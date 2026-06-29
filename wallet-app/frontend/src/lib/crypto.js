// Client-side cryptography for SecureVault.
//
// The server is zero-knowledge: it only ever stores ciphertext. The vault
// encryption key ("vault key") is a random AES-256 key generated on the
// client. It is wrapped (encrypted) with a key derived from the user's
// master password via PBKDF2, and the wrapped form is what gets stored on
// the server. The master password itself is never transmitted.

const PBKDF2_ITERATIONS_DEFAULT = 310000;

function toBase64(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

function fromBase64(b64) {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}

export function generateSaltBase64() {
  return toBase64(crypto.getRandomValues(new Uint8Array(16)));
}

export async function deriveMasterKey(masterPassword, saltBase64, iterations = PBKDF2_ITERATIONS_DEFAULT) {
  const baseKey = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(masterPassword),
    'PBKDF2',
    false,
    ['deriveKey']
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: fromBase64(saltBase64),
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['wrapKey', 'unwrapKey', 'encrypt', 'decrypt']
  );
}

export async function generateVaultKey() {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function wrapVaultKey(vaultKey, masterKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const raw = await crypto.subtle.exportKey('raw', vaultKey);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, masterKey, raw);
  return `${toBase64(iv)}.${toBase64(ciphertext)}`;
}

export async function unwrapVaultKey(wrapped, masterKey) {
  const [ivB64, ctB64] = wrapped.split('.');
  const iv = fromBase64(ivB64);
  const ciphertext = fromBase64(ctB64);
  const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, masterKey, ciphertext);
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
}

export async function encryptJSON(data, vaultKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, vaultKey, plaintext);
  return `${toBase64(iv)}.${toBase64(ciphertext)}`;
}

export async function decryptJSON(blob, vaultKey) {
  const [ivB64, ctB64] = blob.split('.');
  const iv = fromBase64(ivB64);
  const ciphertext = fromBase64(ctB64);
  const plaintext = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, vaultKey, ciphertext);
  return JSON.parse(new TextDecoder().decode(plaintext));
}

export { PBKDF2_ITERATIONS_DEFAULT };
