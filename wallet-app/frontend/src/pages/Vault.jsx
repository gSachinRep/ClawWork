import { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useVault } from '../context/VaultContext';
import ItemEditor from '../components/ItemEditor';
import ItemCard from '../components/ItemCard';

export default function Vault() {
  const { items, loading, refresh, addItem, updateItem, removeItem } = useVault();
  const [editing, setEditing] = useState(null);

  useEffect(() => {
    refresh();
  }, [refresh]);

  async function handleSave(type, data) {
    if (editing && editing !== 'new') {
      await updateItem(editing.id, type, data);
    } else {
      await addItem(type, data);
    }
    setEditing(null);
  }

  async function handleDelete(id) {
    if (confirm('Delete this item? This cannot be undone.')) {
      await removeItem(id);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold">Your vault</h1>
        <button
          onClick={() => setEditing('new')}
          className="flex items-center gap-1 rounded-lg bg-brand-600 text-white px-3 py-2 text-sm font-medium hover:bg-brand-700"
        >
          <Plus className="w-4 h-4" /> Add item
        </button>
      </div>

      {loading && <p className="text-slate-500 text-sm">Decrypting vault...</p>}

      {!loading && items.length === 0 && (
        <div className="text-center text-slate-500 py-16 border border-dashed border-slate-300 rounded-xl">
          Your vault is empty. Add a password, card, note, or document to get started.
        </div>
      )}

      <div className="space-y-2">
        {items.map((item) => (
          <ItemCard key={item.id} item={item} onEdit={setEditing} onDelete={handleDelete} />
        ))}
      </div>

      {editing && (
        <ItemEditor
          initialType={editing === 'new' ? 'password' : editing.type}
          initialData={editing === 'new' ? {} : editing.data}
          onSave={handleSave}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
