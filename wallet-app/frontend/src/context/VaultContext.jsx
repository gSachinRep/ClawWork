import { createContext, useCallback, useContext, useState } from 'react';
import { api } from '../lib/api';
import { decryptJSON, encryptJSON } from '../lib/crypto';
import { useAuth } from './AuthContext';

const VaultContext = createContext(null);

export function VaultProvider({ children }) {
  const { vaultKey } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!vaultKey) return;
    setLoading(true);
    try {
      const { items: rows } = await api.listItems();
      const decrypted = await Promise.all(
        rows.map(async (row) => ({
          id: row.id,
          type: row.type,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          data: await decryptJSON(row.encryptedData, vaultKey),
        }))
      );
      setItems(decrypted);
    } finally {
      setLoading(false);
    }
  }, [vaultKey]);

  const addItem = useCallback(
    async (type, data) => {
      const encryptedData = await encryptJSON(data, vaultKey);
      const created = await api.createItem(type, encryptedData);
      setItems((prev) => [{ id: created.id, type, data, createdAt: created.createdAt, updatedAt: created.updatedAt }, ...prev]);
    },
    [vaultKey]
  );

  const updateItem = useCallback(
    async (id, type, data) => {
      const encryptedData = await encryptJSON(data, vaultKey);
      const updated = await api.updateItem(id, encryptedData);
      setItems((prev) => prev.map((item) => (item.id === id ? { ...item, data, updatedAt: updated.updatedAt } : item)));
    },
    [vaultKey]
  );

  const removeItem = useCallback(async (id) => {
    await api.deleteItem(id);
    setItems((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  return (
    <VaultContext.Provider value={{ items, loading, refresh, addItem, updateItem, removeItem, clear }}>
      {children}
    </VaultContext.Provider>
  );
}

export function useVault() {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used within VaultProvider');
  return ctx;
}
