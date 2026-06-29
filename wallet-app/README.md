# SecureVault

A biometric-secured digital vault for passwords, payment cards, secure notes, and documents.

## Security architecture

- **Biometric authentication (WebAuthn/FIDO2)**: Account registration and login use platform
  authenticators (Face ID, Touch ID, Windows Hello, Android fingerprint). The server only stores
  a public key and never sees biometric data.
- **Zero-knowledge encryption**: All vault items are encrypted client-side with AES-256-GCM using
  a randomly generated "vault key". The vault key itself is wrapped with a key derived from the
  user's master password via PBKDF2 (310,000 iterations, SHA-256). The master password is never
  transmitted to the server, and the server only ever stores ciphertext.
- **Auto-lock**: The in-memory vault key is wiped after 5 minutes of inactivity, requiring the
  master password (after biometric re-auth) to unlock again.
- **Audit log**: Every login attempt and vault item change is recorded with timestamp, IP, and
  user agent, visible to the account owner.
- **Rate limiting**: Authentication endpoints are rate-limited to slow down brute-force attempts.

## Project structure

```
backend/   Express API: WebAuthn registration/login, encrypted vault storage, audit log (SQLite)
frontend/  React + Vite + Tailwind UI
```

## Running locally

### Backend

```bash
cd backend
cp .env.example .env
npm install
npm run dev
```

The API listens on `http://localhost:4000`.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

The app is served at `http://localhost:5173` and proxies `/api` requests to the backend.

> **Note:** WebAuthn requires a secure context. `localhost` is treated as secure by browsers, so
> biometric registration/login works out of the box in local development. For deployment, the app
> must be served over HTTPS and `RP_ID`/`ORIGIN` in `backend/.env` must match the deployed domain.

## How it works

1. **Register**: Choose a username and a master password. Your browser prompts for a biometric
   (Face ID/Touch ID/fingerprint) to create a platform credential. A random vault key is generated
   and encrypted with a key derived from your master password before being sent to the server.
2. **Login**: Biometric authentication proves your identity to the server and returns your
   encrypted vault key and salt. Your master password (entered locally) derives the key needed to
   decrypt the vault key — decryption happens entirely in the browser.
3. **Vault items**: Every item you add is encrypted in the browser before being sent to the
   server, and decrypted in the browser after being fetched. The server only ever handles
   ciphertext.
