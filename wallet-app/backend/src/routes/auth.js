import express from 'express';
import jwt from 'jsonwebtoken';
import { nanoid } from 'nanoid';
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from '@simplewebauthn/server';
import db from '../db.js';
import { logAction } from '../utils/audit.js';

const router = express.Router();

const RP_NAME = process.env.RP_NAME || 'SecureVault';
const RP_ID = process.env.RP_ID || 'localhost';
const ORIGIN = process.env.ORIGIN || 'http://localhost:5173';
const CHALLENGE_TTL_MS = 5 * 60 * 1000;

function saveChallenge(key, challenge) {
  db.prepare(
    `INSERT INTO challenges (key, challenge, expires_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET challenge = excluded.challenge, expires_at = excluded.expires_at`
  ).run(key, challenge, Date.now() + CHALLENGE_TTL_MS);
}

function takeChallenge(key) {
  const row = db.prepare('SELECT challenge, expires_at FROM challenges WHERE key = ?').get(key);
  db.prepare('DELETE FROM challenges WHERE key = ?').run(key);
  if (!row || row.expires_at < Date.now()) return null;
  return row.challenge;
}

function issueToken(user) {
  return jwt.sign({ sub: user.id, username: user.username }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '15m',
  });
}

function base64ToUint8(b64) {
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

function uint8ToBase64(u8) {
  return Buffer.from(u8).toString('base64');
}

// ---- Registration ----

router.post('/register/options', async (req, res) => {
  const { username } = req.body;
  if (!username || typeof username !== 'string' || username.length < 3) {
    return res.status(400).json({ error: 'Username must be at least 3 characters' });
  }

  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    return res.status(409).json({ error: 'Username already taken' });
  }

  const userId = nanoid();

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: RP_ID,
    userName: username,
    userID: new TextEncoder().encode(userId),
    attestationType: 'none',
    authenticatorSelection: {
      residentKey: 'required',
      userVerification: 'required',
      authenticatorAttachment: 'platform',
    },
  });

  saveChallenge(`reg:${username}`, options.challenge);
  saveChallenge(`reg-uid:${username}`, userId);

  res.json(options);
});

router.post('/register/verify', async (req, res) => {
  const { username, attestation, kdfSalt, kdfIterations, encryptedVaultKey } = req.body;

  const expectedChallenge = takeChallenge(`reg:${username}`);
  const userId = takeChallenge(`reg-uid:${username}`);

  if (!expectedChallenge || !userId) {
    return res.status(400).json({ error: 'Registration session expired, please retry' });
  }

  if (!kdfSalt || !encryptedVaultKey) {
    return res.status(400).json({ error: 'Missing encryption parameters' });
  }

  let verification;
  try {
    verification = await verifyRegistrationResponse({
      response: attestation,
      expectedChallenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
    });
  } catch (err) {
    return res.status(400).json({ error: `Biometric verification failed: ${err.message}` });
  }

  if (!verification.verified || !verification.registrationInfo) {
    return res.status(400).json({ error: 'Biometric verification failed' });
  }

  const { credentialID, credentialPublicKey, counter, credentialDeviceType, credentialBackedUp } = verification.registrationInfo;

  const now = Date.now();
  db.prepare(
    `INSERT INTO users (id, username, kdf_salt, kdf_iterations, encrypted_vault_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(userId, username, kdfSalt, kdfIterations || 310000, encryptedVaultKey, now);

  db.prepare(
    `INSERT INTO credentials (id, user_id, public_key, counter, transports, device_type, backed_up, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    credentialID,
    userId,
    uint8ToBase64(credentialPublicKey),
    counter,
    JSON.stringify(attestation.response.transports || []),
    credentialDeviceType,
    credentialBackedUp ? 1 : 0,
    now
  );

  logAction(userId, 'account_created', req, { username });

  const user = { id: userId, username };
  res.json({ token: issueToken(user), user: { id: userId, username, kdfSalt, kdfIterations: kdfIterations || 310000 } });
});

// ---- Login ----

router.post('/login/options', async (req, res) => {
  const { username } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  if (!user) {
    return res.status(404).json({ error: 'Account not found' });
  }

  const creds = db.prepare('SELECT * FROM credentials WHERE user_id = ?').all(user.id);

  const options = await generateAuthenticationOptions({
    rpID: RP_ID,
    userVerification: 'required',
    allowCredentials: creds.map((c) => ({
      id: c.id,
      transports: JSON.parse(c.transports || '[]'),
    })),
  });

  saveChallenge(`auth:${username}`, options.challenge);
  res.json(options);
});

router.post('/login/verify', async (req, res) => {
  const { username, assertion } = req.body;

  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
  const expectedChallenge = takeChallenge(`auth:${username}`);
  if (!user || !expectedChallenge) {
    return res.status(400).json({ error: 'Login session expired, please retry' });
  }

  const credential = db.prepare('SELECT * FROM credentials WHERE id = ? AND user_id = ?').get(assertion.id, user.id);
  if (!credential) {
    return res.status(400).json({ error: 'Unknown credential' });
  }

  let verification;
  try {
    verification = await verifyAuthenticationResponse({
      response: assertion,
      expectedChallenge,
      expectedOrigin: ORIGIN,
      expectedRPID: RP_ID,
      authenticator: {
        credentialID: credential.id,
        credentialPublicKey: base64ToUint8(credential.public_key),
        counter: credential.counter,
        transports: JSON.parse(credential.transports || '[]'),
      },
    });
  } catch (err) {
    logAction(user.id, 'login_failed', req, { reason: err.message });
    return res.status(400).json({ error: `Biometric verification failed: ${err.message}` });
  }

  if (!verification.verified) {
    logAction(user.id, 'login_failed', req, { reason: 'not verified' });
    return res.status(400).json({ error: 'Biometric verification failed' });
  }

  db.prepare('UPDATE credentials SET counter = ? WHERE id = ?').run(
    verification.authenticationInfo.newCounter,
    credential.id
  );

  logAction(user.id, 'login_success', req, {});

  res.json({
    token: issueToken(user),
    user: {
      id: user.id,
      username: user.username,
      kdfSalt: user.kdf_salt,
      kdfIterations: user.kdf_iterations,
      encryptedVaultKey: user.encrypted_vault_key,
    },
  });
});

export default router;
