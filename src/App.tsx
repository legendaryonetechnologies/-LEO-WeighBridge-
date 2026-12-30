import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, Link } from 'react-router-dom';
import { ShieldAlert } from 'lucide-react';
import { AppShell } from './components/layout/AppShell';
import { ToastContainer, Card, Button } from './components/ui';
import { useWeighBridgeStore } from './store/useWeighBridgeStore';
import { canAccessModule, getRoleLabel } from './lib/permissions';
import type { ModuleKey } from './types/domain';

import { DashboardPage } from './pages/DashboardPage';
import { RegistryPage } from './pages/RegistryPage';
import { QueuePage } from './pages/QueuePage';
import { SecondReadingPage } from './pages/SecondReadingPage';
import { SlipsPage } from './pages/SlipsPage';
import { ShiftsPage } from './pages/ShiftsPage';
import { AccountsPage } from './pages/AccountsPage';
import { CommunicationsPage } from './pages/CommunicationsPage';
import { AssistantPage } from './pages/AssistantPage';
import { SettingsPage } from './pages/SettingsPage';

function RoleGuard({ moduleKey, children }: { moduleKey: ModuleKey; children: React.ReactNode }) {
  const activeRole = useWeighBridgeStore((s) => s.db.settings.activeRole);
  if (!canAccessModule(activeRole, moduleKey)) {
    return (
      <Card className="p-8 text-center space-y-3 max-w-lg mx-auto mt-10">
        <ShieldAlert className="w-8 h-8 text-amber-500 mx-auto" />
        <h2 className="text-base font-bold">Module restricted for current demo role</h2>
        <p className="text-xs text-[var(--text-muted)]">
          Your active demo role (<strong>{getRoleLabel(activeRole)}</strong>) does not have view permission for{' '}
          <strong className="capitalize">{moduleKey.replace('_', ' ')}</strong>. Switch roles from the header bar to inspect this screen.
        </p>
        <Link to="/">
          <Button size="sm">Return to Dashboard</Button>
        </Link>
      </Card>
    );
  }
  return <>{children}</>;
}

export function App() {
  return (
    <BrowserRouter>
      <AppShell>
        <Routes>
          <Route path="/" element={<DashboardPage />} />
          <Route path="/registry" element={<RoleGuard moduleKey="registry"><RegistryPage /></RoleGuard>} />
          <Route path="/queue" element={<RoleGuard moduleKey="queue"><QueuePage /></RoleGuard>} />
          <Route path="/second-reading" element={<RoleGuard moduleKey="second_reading"><SecondReadingPage /></RoleGuard>} />
          <Route path="/slips" element={<RoleGuard moduleKey="slips"><SlipsPage /></RoleGuard>} />
          <Route path="/shifts" element={<RoleGuard moduleKey="shifts"><ShiftsPage /></RoleGuard>} />
          <Route path="/accounts" element={<RoleGuard moduleKey="accounts"><AccountsPage /></RoleGuard>} />
          <Route path="/communications" element={<RoleGuard moduleKey="communications"><CommunicationsPage /></RoleGuard>} />
          <Route path="/assistant" element={<RoleGuard moduleKey="assistant"><AssistantPage /></RoleGuard>} />
          <Route path="/settings" element={<RoleGuard moduleKey="settings"><SettingsPage /></RoleGuard>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AppShell>
      <ToastContainer />
    </BrowserRouter>
  );
}

export default App;
