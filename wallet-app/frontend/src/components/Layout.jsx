import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, LogOut, ListChecks, KeyRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useVault } from '../context/VaultContext';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const { clear } = useVault();
  const navigate = useNavigate();

  function handleLogout() {
    clear();
    logout();
    navigate('/login');
  }

  return (
    <div className="min-h-full">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 font-semibold text-brand-700">
            <ShieldCheck className="w-5 h-5" />
            SecureVault
          </Link>
          <nav className="flex items-center gap-4 text-sm">
            <Link to="/" className="flex items-center gap-1 text-slate-600 hover:text-brand-700">
              <KeyRound className="w-4 h-4" /> Vault
            </Link>
            <Link to="/audit" className="flex items-center gap-1 text-slate-600 hover:text-brand-700">
              <ListChecks className="w-4 h-4" /> Activity
            </Link>
            <span className="text-slate-400">{user?.username}</span>
            <button onClick={handleLogout} className="flex items-center gap-1 text-slate-600 hover:text-red-600">
              <LogOut className="w-4 h-4" /> Sign out
            </button>
          </nav>
        </div>
      </header>
      <main className="max-w-4xl mx-auto px-4 py-6">{children}</main>
    </div>
  );
}
