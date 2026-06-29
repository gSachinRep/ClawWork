import { useEffect, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { api } from '../lib/api';

const ACTION_LABELS = {
  account_created: 'Account created (biometric registration)',
  login_success: 'Signed in with biometrics',
  login_failed: 'Failed biometric sign-in attempt',
  item_created: 'Vault item created',
  item_updated: 'Vault item updated',
  item_deleted: 'Vault item deleted',
};

export default function AuditLog() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .auditLog()
      .then((res) => setEvents(res.events))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div>
      <h1 className="text-xl font-semibold mb-4">Account activity</h1>
      {loading && <p className="text-slate-500 text-sm">Loading...</p>}

      <div className="space-y-2">
        {events.map((event) => (
          <div key={event.id} className="bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between">
            <div>
              <p className="text-sm font-medium text-slate-800">{ACTION_LABELS[event.action] || event.action}</p>
              <p className="text-xs text-slate-500">
                {event.ip && `${event.ip} · `}
                {event.userAgent}
              </p>
            </div>
            <span className="text-xs text-slate-400 whitespace-nowrap">
              {formatDistanceToNow(new Date(event.createdAt), { addSuffix: true })}
            </span>
          </div>
        ))}

        {!loading && events.length === 0 && <p className="text-sm text-slate-500">No activity yet.</p>}
      </div>
    </div>
  );
}
