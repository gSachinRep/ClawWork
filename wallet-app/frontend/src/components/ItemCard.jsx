import { useState } from 'react';
import { CreditCard, Eye, EyeOff, FileText, KeyRound, StickyNote, Trash2 } from 'lucide-react';

const ICONS = {
  password: KeyRound,
  card: CreditCard,
  note: StickyNote,
  document: FileText,
};

const SECRET_FIELDS = {
  password: 'password',
  card: 'cardNumber',
};

export default function ItemCard({ item, onEdit, onDelete }) {
  const [revealed, setRevealed] = useState(false);
  const Icon = ICONS[item.type] || FileText;
  const secretField = SECRET_FIELDS[item.type];

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 flex items-start gap-3">
      <div className="mt-0.5 text-brand-600">
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between">
          <button onClick={() => onEdit(item)} className="font-medium text-slate-800 hover:text-brand-700 truncate text-left">
            {item.data.title || 'Untitled'}
          </button>
          <div className="flex items-center gap-2">
            {secretField && (
              <button onClick={() => setRevealed((r) => !r)} className="text-slate-400 hover:text-slate-600">
                {revealed ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            )}
            <button onClick={() => onDelete(item.id)} className="text-slate-400 hover:text-red-600">
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {item.type === 'password' && (
          <p className="text-sm text-slate-500 truncate">
            {item.data.username}
            {item.data.username && ' · '}
            {revealed ? item.data.password : item.data.password ? '••••••••' : ''}
          </p>
        )}

        {item.type === 'card' && (
          <p className="text-sm text-slate-500 truncate">
            {item.data.cardholderName}
            {item.data.cardholderName && ' · '}
            {revealed ? item.data.cardNumber : item.data.cardNumber ? '•••• •••• •••• ••••' : ''}
          </p>
        )}

        {(item.type === 'note' || item.type === 'document') && (
          <p className="text-sm text-slate-500 truncate">{item.data.content}</p>
        )}
      </div>
    </div>
  );
}
