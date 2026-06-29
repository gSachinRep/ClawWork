import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const IDLE_TIMEOUT_MS = 5 * 60 * 1000;
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];

// Wipes the in-memory vault encryption key after a period of inactivity so a
// device left unattended doesn't leave the vault decryptable.
export default function AutoLock() {
  const { user, vaultKey, lock } = useAuth();
  const navigate = useNavigate();
  const timerRef = useRef(null);

  useEffect(() => {
    if (!user || !vaultKey) return;

    function reset() {
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        lock();
        navigate('/login');
      }, IDLE_TIMEOUT_MS);
    }

    ACTIVITY_EVENTS.forEach((event) => window.addEventListener(event, reset));
    reset();

    return () => {
      clearTimeout(timerRef.current);
      ACTIVITY_EVENTS.forEach((event) => window.removeEventListener(event, reset));
    };
  }, [user, vaultKey, lock, navigate]);

  return null;
}
