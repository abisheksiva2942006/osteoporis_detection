import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { LogOut, Menu, RefreshCw, ShieldAlert } from 'lucide-react';
import { AIResultsPage } from './components/AIResultsPage';
import { AuthGatePage } from './components/AuthGatePage';
import { DashboardPage } from './components/DashboardPage';
import { GradCamPage } from './components/GradCamPage';
import { NewAnalysisPage } from './components/NewAnalysisPage';
import { OpenSourcePage } from './components/OpenSourcePage';
import { PatientHistoryPage } from './components/PatientHistoryPage';
import { PatientRegistrationPage } from './components/PatientRegistrationPage';
import { PdfReportsPage } from './components/PdfReportsPage';
import { ScanHistoryPage } from './components/ScanHistoryPage';
import { SettingsPage } from './components/SettingsPage';
import { Sidebar } from './components/Sidebar';
import { DEMO_PATIENTS, createDemoScans } from './data/demoRecords';
import {
  deletePatient,
  deleteScan,
  fetchModelHealth,
  fetchPatients,
  fetchScans,
} from './services/api';
import type {
  AppPage,
  AuthUser,
  ModelHealthStatus,
  PatientRecord,
  ScanRecord,
} from './types/osteoscan';

const PAGE_TITLES: Record<AppPage, string> = {
  'open-source': 'Open Source Overview',
  dashboard: 'Medical Dashboard',
  'patient-registration': 'Patient Registration',
  'new-analysis': 'New X-Ray Analysis',
  'ai-results': 'AI Results',
  gradcam: 'Grad-CAM Visualization',
  'patient-history': 'Patient History',
  'scan-history': 'Scan History',
  'pdf-reports': 'PDF Reports',
  settings: 'Settings',
};

export default function App() {
  // Authentication state held strictly in React memory (never localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [currentPage, setCurrentPage] = useState<AppPage>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [livePatients, setLivePatients] = useState<PatientRecord[]>([]);
  const [liveScans, setLiveScans] = useState<ScanRecord[]>([]);
  const [demoScans, setDemoScans] = useState<ScanRecord[]>([]);
  // Fresh workspace by default: demo sample records are OFF unless explicitly toggled on in Settings
  const [demoModeEnabled, setDemoModeEnabled] = useState<boolean>(false);

  const [modelHealth, setModelHealth] = useState<ModelHealthStatus | null>(null);
  const [selectedScan, setSelectedScan] = useState<ScanRecord | null>(null);
  const [pendingScanFile, setPendingScanFile] = useState<File | null>(null);
  const pendingBlobUrlRef = useRef<string | null>(null);
  const [preselectedPatientId, setPreselectedPatientId] = useState<string | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState<boolean>(false);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);

  const clearPendingPrediction = useCallback(() => {
    setPendingScanFile(null);
    if (pendingBlobUrlRef.current && pendingBlobUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(pendingBlobUrlRef.current);
    }
    pendingBlobUrlRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      if (pendingBlobUrlRef.current && pendingBlobUrlRef.current.startsWith('blob:')) {
        URL.revokeObjectURL(pendingBlobUrlRef.current);
      }
    };
  }, []);

  const refreshHealth = useCallback(async (tokenOverride?: string | null) => {
    const tokenToUse = tokenOverride !== undefined ? tokenOverride : authToken;
    try {
      const health = await fetchModelHealth(tokenToUse);
      setModelHealth(health);
    } catch {
      setModelHealth({
        connected: false,
        configured: false,
        source: 'none',
        endpointDisplay: 'Unavailable',
        modelName: 'MobileNetV2 (TensorFlow / Keras · 3-Class)',
        classes: ['Normal', 'Osteopenia', 'Osteoporosis'],
        fractureModule: {
          implemented: false,
          status: 'Modular endpoint reserved (/api/analyze/fracture) — Not yet implemented',
        },
        persistenceMode: 'Authenticated Workspace Datastore',
        message: 'AI model not connected',
      });
    }
  }, [authToken]);

  const loadWorkspaceData = useCallback(async (token: string) => {
    setLoadingWorkspace(true);
    setWorkspaceError(null);
    try {
      const [patientsData, scansData] = await Promise.all([
        fetchPatients(token),
        fetchScans(token),
      ]);
      setLivePatients(patientsData);
      setLiveScans(scansData);
      setSelectedScan(scansData[0] || null);
      setPreselectedPatientId(patientsData[0]?.patientId || null);
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Unable to load workspace records.');
    } finally {
      setLoadingWorkspace(false);
    }
  }, []);

  useEffect(() => {
    setDemoScans(createDemoScans());
    void refreshHealth(null);
  }, [refreshHealth]);

  const handleAuthenticated = (token: string, user: AuthUser) => {
    setAuthToken(token);
    setCurrentUser(user);
    setCurrentPage((prev) => (prev === 'open-source' ? 'dashboard' : prev));
    void refreshHealth(token);
    void loadWorkspaceData(token);
  };

  const handleLogout = () => {
    clearPendingPrediction();
    setAuthToken(null);
    setCurrentUser(null);
    setLivePatients([]);
    setLiveScans([]);
    setSelectedScan(null);
    setPreselectedPatientId(null);
    setDemoModeEnabled(false);
    setWorkspaceError(null);
  };

  const availableScans = useMemo(() => {
    const base = demoModeEnabled ? [...liveScans, ...demoScans] : liveScans;
    if (selectedScan?.isUnsaved && !base.some((s) => s.scanId === selectedScan.scanId)) {
      return [selectedScan, ...base];
    }
    return base;
  }, [liveScans, demoScans, demoModeEnabled, selectedScan]);

  const handleSelectScanAndNavigate = (scan: ScanRecord, targetPage: AppPage) => {
    setSelectedScan(scan);
    setCurrentPage(targetPage);
  };

  const handlePatientRegistered = (patient: PatientRecord) => {
    setLivePatients((prev) => [patient, ...prev]);
    setPreselectedPatientId(patient.patientId);
  };

  const handleStartScanForPatient = (patientId: string) => {
    setPreselectedPatientId(patientId);
    setCurrentPage('new-analysis');
  };

  const handlePredictionSuccess = (unsavedScan: ScanRecord, file: File) => {
    if (pendingBlobUrlRef.current && pendingBlobUrlRef.current.startsWith('blob:')) {
      URL.revokeObjectURL(pendingBlobUrlRef.current);
    }
    pendingBlobUrlRef.current = unsavedScan.imageUrl;
    setPendingScanFile(file);
    setSelectedScan(unsavedScan);
    setCurrentPage('ai-results');
  };

  const handleScanSaved = (savedScan: ScanRecord) => {
    clearPendingPrediction();
    setLiveScans((prev) => [savedScan, ...prev]);
    setSelectedScan(savedScan);
  };

  const handleDeletePatient = async (patientId: string) => {
    if (!authToken) return;
    try {
      await deletePatient(authToken, patientId);
      setLivePatients((prev) => prev.filter((p) => p.patientId !== patientId));
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Failed to delete patient.');
    }
  };

  const handleDeleteScan = async (scanId: string) => {
    if (!authToken) return;
    try {
      await deleteScan(authToken, scanId);
      setLiveScans((prev) => prev.filter((s) => s.scanId !== scanId));
      if (selectedScan?.scanId === scanId) {
        setSelectedScan(null);
      }
    } catch (err) {
      setWorkspaceError(err instanceof Error ? err.message : 'Failed to delete scan.');
    }
  };

  if (currentPage === 'open-source') {
    return (
      <OpenSourcePage
        onNavigate={(page) => setCurrentPage(page)}
        modelHealth={modelHealth}
        isAuthenticated={Boolean(authToken && currentUser)}
      />
    );
  }

  if (!authToken || !currentUser) {
    return (
      <AuthGatePage
        onAuthenticated={handleAuthenticated}
        onBackToOpenSource={() => setCurrentPage('open-source')}
      />
    );
  }

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        modelHealth={modelHealth}
        demoModeEnabled={demoModeEnabled}
        currentUser={currentUser}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-slate-200 px-5 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-xs sm:text-sm text-slate-500 flex items-center gap-2 truncate">
              <span className="font-semibold text-[#0C1B33]">OSTEOSCAN AI</span>
              <span aria-hidden="true">/</span>
              <span className="truncate">{PAGE_TITLES[currentPage]}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void refreshHealth()}
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>{modelHealth?.connected ? 'Model Online' : 'AI model not connected'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCurrentPage('open-source')}
              className="px-3 py-1.5 rounded-lg bg-[#E6F0FB] hover:bg-blue-100 text-xs font-semibold text-[#0C1B33] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Source Page
            </button>

            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Sign Out</span>
            </button>
          </div>
        </header>

        <main className="flex-1 px-5 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {workspaceError && (
            <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800 flex items-center justify-between">
              <span>{workspaceError}</span>
              <button
                type="button"
                onClick={() => setWorkspaceError(null)}
                className="font-semibold underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {loadingWorkspace ? (
            <div className="space-y-4">
              <div className="h-8 w-64 rounded-lg bg-slate-200 animate-pulse" />
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div key={idx} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
                ))}
              </div>
              <div className="h-64 rounded-xl bg-white border border-slate-200 animate-pulse" />
            </div>
          ) : (
            <>
              {currentPage === 'dashboard' && (
                <DashboardPage
                  liveScans={liveScans}
                  demoScans={demoScans}
                  demoModeEnabled={demoModeEnabled}
                  modelHealth={modelHealth}
                  patientCount={livePatients.length}
                  onSelectScan={handleSelectScanAndNavigate}
                  onNavigate={setCurrentPage}
                />
              )}

              {currentPage === 'patient-registration' && (
                <PatientRegistrationPage
                  authToken={authToken}
                  patients={livePatients}
                  onPatientRegistered={handlePatientRegistered}
                  onStartScanForPatient={handleStartScanForPatient}
                />
              )}

              {currentPage === 'new-analysis' && (
                <NewAnalysisPage
                  authToken={authToken}
                  patients={livePatients}
                  demoScans={demoScans}
                  demoModeEnabled={demoModeEnabled}
                  preselectedPatientId={preselectedPatientId}
                  modelHealth={modelHealth}
                  onPredictionSuccess={handlePredictionSuccess}
                  onInspectDemoScan={(scan) => handleSelectScanAndNavigate(scan, 'ai-results')}
                  onNavigate={setCurrentPage}
                />
              )}

              {currentPage === 'ai-results' && (
                <AIResultsPage
                  authToken={authToken}
                  scan={selectedScan}
                  availableScans={availableScans}
                  patients={livePatients}
                  pendingScanFile={pendingScanFile}
                  modelHealth={modelHealth}
                  onSelectScan={setSelectedScan}
                  onScanSaved={handleScanSaved}
                  onNavigate={setCurrentPage}
                />
              )}

              {currentPage === 'gradcam' && (
                <GradCamPage
                  authToken={authToken}
                  scan={selectedScan}
                  availableScans={availableScans}
                  onSelectScan={setSelectedScan}
                  onNavigate={setCurrentPage}
                />
              )}

              {currentPage === 'patient-history' && (
                <PatientHistoryPage
                  livePatients={livePatients}
                  demoPatients={DEMO_PATIENTS}
                  liveScans={liveScans}
                  demoScans={demoScans}
                  demoModeEnabled={demoModeEnabled}
                  onDeletePatient={handleDeletePatient}
                  onSelectScan={handleSelectScanAndNavigate}
                  onNavigate={setCurrentPage}
                  onStartScanForPatient={handleStartScanForPatient}
                />
              )}

              {currentPage === 'scan-history' && (
                <ScanHistoryPage
                  liveScans={liveScans}
                  demoScans={demoScans}
                  demoModeEnabled={demoModeEnabled}
                  onSelectScan={handleSelectScanAndNavigate}
                  onDeleteScan={handleDeleteScan}
                />
              )}

              {currentPage === 'pdf-reports' && (
                <PdfReportsPage
                  authToken={authToken}
                  scan={selectedScan}
                  availableScans={availableScans}
                  onSelectScan={setSelectedScan}
                  onNavigate={setCurrentPage}
                />
              )}

              {currentPage === 'settings' && (
                <SettingsPage
                  authToken={authToken}
                  modelHealth={modelHealth}
                  onRefreshHealth={() => refreshHealth(authToken)}
                  demoModeEnabled={demoModeEnabled}
                  onToggleDemoMode={(enabled) => {
                    setDemoModeEnabled(enabled);
                    if (!enabled && selectedScan?.recordType === 'DEMO_SAMPLE') {
                      setSelectedScan(liveScans[0] || null);
                    } else if (enabled && !selectedScan) {
                      setSelectedScan(liveScans[0] || demoScans[0] || null);
                    }
                  }}
                />
              )}
            </>
          )}
        </main>

        <footer className="border-t border-slate-200 bg-white px-5 lg:px-8 py-3.5 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>
              Medical Research Screening Disclaimer: OSTEOSCAN AI is a decision-support screening prototype and not a substitute for DXA or clinical diagnosis.
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-400">OSTEOSCAN AI</span>
        </footer>
      </div>
    </div>
  );
}
