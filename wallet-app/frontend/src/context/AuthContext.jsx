import { createContext, useCallback, useContext, useState } from 'react';
import { startAuthentication, startRegistration } from '@simplewebauthn/browser';
import { api, setAuthToken } from '../lib/api';
import {
  deriveMasterKey,
  generateSaltBase64,
  generateVaultKey,
  unwrapVaultKey,
  wrapVaultKey,
  PBKDF2_ITERATIONS_DEFAULT,
} from '../lib/crypto';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [vaultKey, setVaultKey] = useState(null);
  const [locked, setLocked] = useState(true);

  const register = useCallback(async (username, masterPassword) => {
    const options = await api.registerOptions(username);
    // Triggers the platform biometric prompt (Face ID / Touch ID / Windows Hello / fingerprint).
    const attestation = await startRegistration(options);

    const kdfSalt = generateSaltBase64();
    const masterKey = await deriveMasterKey(masterPassword, kdfSalt, PBKDF2_ITERATIONS_DEFAULT);
    const newVaultKey = await generateVaultKey();
    const encryptedVaultKey = await wrapVaultKey(newVaultKey, masterKey);

    const result = await api.registerVerify({
      username,
      attestation,
      kdfSalt,
      kdfIterations: PBKDF2_ITERATIONS_DEFAULT,
      encryptedVaultKey,
    });

    setAuthToken(result.token);
    setUser(result.user);
    setVaultKey(newVaultKey);
    setLocked(false);
    return result.user;
  }, []);

  const login = useCallback(async (username, masterPassword) => {
    const options = await api.loginOptions(username);
    // Triggers the platform biometric prompt.
    const assertion = await startAuthentication(options);
    const result = await api.loginVerify({ username, assertion });

    setAuthToken(result.token);
    setUser(result.user);

    const masterKey = await deriveMasterKey(masterPassword, result.user.kdfSalt, result.user.kdfIterations);
    const unwrapped = await unwrapVaultKey(result.user.encryptedVaultKey, masterKey);
    setVaultKey(unwrapped);
    setLocked(false);
    return result.user;
  }, []);

  const lock = useCallback(() => {
    setVaultKey(null);
    setLocked(true);
  }, []);

  const logout = useCallback(() => {
    setAuthToken(null);
    setUser(null);
    setVaultKey(null);
    setLocked(true);
  }, []);

  return (
    <AuthContext.Provider value={{ user, vaultKey, locked, register, login, lock, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
