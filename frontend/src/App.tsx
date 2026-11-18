import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import React, { useEffect, useState } from 'react';
import axios from 'axios';
import MainLayout from './components/layout/MainLayout';
import Dashboard from './pages/Dashboard';
import Login from './pages/Login';
import SignUp from './pages/SignUp';
import TopologyCanvas from './pages/TopologyCanvas';
import Analytics from './pages/Analytics';
import Actuations from './pages/Actuations';
import DataDisplay from './pages/DataDisplay';
import Alerts from './pages/Alerts';
import UserManagement from './pages/UserManagement';
import TopologyManagement from './pages/TopologyManagement';
import { getBackendUrl } from './utils/apiUrl';
import './index.css';

// Global axios defaults
axios.defaults.withCredentials = true;

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);

  useEffect(() => {
    axios.get(`${getBackendUrl()}/api/auth/me`)
      .then(() => setIsAuthenticated(true))
      .catch(() => setIsAuthenticated(false));
  }, []);

  if (isAuthenticated === null) {
    return (
      <div style={{
        height: '100vh', background: '#f3f3f3',
        display: 'flex', flexDirection: 'column',
        alignItems: 'center', justifyContent: 'center', gap: 16,
      }}>
        {/* Spinner */}
        <div style={{
          width: 44, height: 44, borderRadius: '50%',
          border: '3px solid rgba(0,255,255,0.20)',
          borderTopColor: '#00ffff',
          animation: 'spin 0.8s linear infinite',
        }} />
        <span style={{
          fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif",
          fontSize: 14, fontWeight: 600, color: '#9ca3af', letterSpacing: '-0.2px',
        }}>
          Authenticating…
        </span>
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (!isAuthenticated) return <Navigate to="/login" replace />;
  return children;
}


function App() {
  return (
    <Router>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/" element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }>
          <Route index element={<Navigate to="/topology/1" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="topology/:id" element={<TopologyCanvas />} />
          <Route path="data" element={<Navigate to="/data/1" replace />} />
          <Route path="data/:id" element={<DataDisplay />} />
          <Route path="analytics" element={<Navigate to="/analytics/1" replace />} />
          <Route path="analytics/:id" element={<Analytics />} />
          <Route path="actuations" element={<Navigate to="/actuations/1" replace />} />
          <Route path="actuations/:id" element={<Actuations />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="topologies" element={<TopologyManagement />} />
          <Route path="user-management" element={<UserManagement />} />
        </Route>
      </Routes>
    </Router>
  );
}

export default App;
