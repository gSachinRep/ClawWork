import { Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { VaultProvider } from './context/VaultContext';
import Register from './pages/Register';
import Login from './pages/Login';
import Vault from './pages/Vault';
import AuditLog from './pages/AuditLog';
import Layout from './components/Layout';
import AutoLock from './components/AutoLock';

function ProtectedRoute({ children }) {
  const { user, vaultKey } = useAuth();
  if (!user || !vaultKey) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <AuthProvider>
      <VaultProvider>
        <AutoLock />
        <Routes>
          <Route path="/register" element={<Register />} />
          <Route path="/login" element={<Login />} />
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <Layout>
                  <Vault />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route
            path="/audit"
            element={
              <ProtectedRoute>
                <Layout>
                  <AuditLog />
                </Layout>
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </VaultProvider>
    </AuthProvider>
  );
}
