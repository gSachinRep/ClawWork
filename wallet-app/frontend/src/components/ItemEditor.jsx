import { useState } from 'react';
import { X } from 'lucide-react';

const FIELD_DEFS = {
  password: [
    { key: 'title', label: 'Title', required: true },
    { key: 'username', label: 'Username / Email' },
    { key: 'password', label: 'Password', type: 'password' },
    { key: 'url', label: 'Website' },
    { key: 'notes', label: 'Notes', type: 'textarea' },
  ],
  card: [
    { key: 'title', label: 'Title', required: true },
    { key: 'cardholderName', label: 'Cardholder name' },
    { key: 'cardNumber', label: 'Card number', type: 'password' },
    { key: 'expiry', label: 'Expiry (MM/YY)' },
    { key: 'cvv', label: 'CVV', type: 'password' },
    { key: 'notes', label: 'Notes', type: 'textarea' },
  ],
  note: [
    { key: 'title', label: 'Title', required: true },
    { key: 'content', label: 'Note', type: 'textarea' },
  ],
  document: [
    { key: 'title', label: 'Title', required: true },
    { key: 'content', label: 'Document text', type: 'textarea' },
  ],
};

export default function ItemEditor({ initialType = 'password', initialData = {}, onSave, onClose }) {
  const [type, setType] = useState(initialType);
  const [data, setData] = useState(initialData);

  function setField(key, value) {
    setData((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(e) {
    e.preventDefault();
    onSave(type, data);
  }

  return (
    <div className="fixed inset-0 bg-black/30 flex items-center justify-center z-50 px-4">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-lg p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">{initialData.title ? 'Edit item' : 'New item'}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Type</label>
            <select
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
              value={type}
              onChange={(e) => setType(e.target.value)}
              disabled={!!initialData.title}
            >
              <option value="password">Password</option>
              <option value="card">Payment card</option>
              <option value="note">Secure note</option>
              <option value="document">Document</option>
            </select>
          </div>

          {FIELD_DEFS[type].map((field) => (
            <div key={field.key}>
              <label className="block text-sm font-medium text-slate-700 mb-1">{field.label}</label>
              {field.type === 'textarea' ? (
                <textarea
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  rows={3}
                  value={data[field.key] || ''}
                  onChange={(e) => setField(field.key, e.target.value)}
                />
              ) : (
                <input
                  type={field.type || 'text'}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  value={data[field.key] || ''}
                  onChange={(e) => setField(field.key, e.target.value)}
                  required={field.required}
                />
              )}
            </div>
          ))}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100">
              Cancel
            </button>
            <button type="submit" className="px-4 py-2 rounded-lg bg-brand-600 text-white hover:bg-brand-700">
              Save
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
