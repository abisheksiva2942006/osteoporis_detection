import {
  Activity,
  Bone,
  FileBarChart2,
  FileText,
  FolderClock,
  Globe,
  History,
  LayoutDashboard,
  LogOut,
  ScanLine,
  Settings,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import type { AppPage, AuthUser, ModelHealthStatus } from '../types/osteoscan';

interface SidebarProps {
  currentPage: AppPage;
  onNavigate: (page: AppPage) => void;
  modelHealth: ModelHealthStatus | null;
  demoModeEnabled: boolean;
  currentUser: AuthUser;
  onLogout: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: AppPage;
  label: string;
  icon: typeof LayoutDashboard;
  group: 'Overview' | 'Clinical Workflow' | 'Records & System';
}> = [
  { id: 'open-source', label: 'Open Source Web Page', icon: Globe, group: 'Overview' },
  { id: 'dashboard', label: 'Medical Dashboard', icon: LayoutDashboard, group: 'Overview' },
  { id: 'patient-registration', label: 'Patient Registration', icon: UserPlus, group: 'Clinical Workflow' },
  { id: 'new-analysis', label: 'New X-Ray Analysis', icon: ScanLine, group: 'Clinical Workflow' },
  { id: 'ai-results', label: 'AI Results', icon: Activity, group: 'Clinical Workflow' },
  { id: 'gradcam', label: 'Grad-CAM Visualization', icon: FileBarChart2, group: 'Clinical Workflow' },
  { id: 'patient-history', label: 'Patient History', icon: FolderClock, group: 'Records & System' },
  { id: 'scan-history', label: 'Scan History', icon: History, group: 'Records & System' },
  { id: 'pdf-reports', label: 'PDF Reports', icon: FileText, group: 'Records & System' },
  { id: 'settings', label: 'Settings', icon: Settings, group: 'Records & System' },
];

export function Sidebar({
  currentPage,
  onNavigate,
  modelHealth,
  demoModeEnabled,
  currentUser,
  onLogout,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const groups: Array<'Overview' | 'Clinical Workflow' | 'Records & System'> = [
    'Overview',
    'Clinical Workflow',
    'Records & System',
  ];

  const isConnected = Boolean(modelHealth?.connected);

  const navContent = (
    <div className="flex flex-col h-full bg-[#0B172A] text-slate-100 border-r border-slate-800/80 select-none">
      {/* Brand Block */}
      <div className="flex items-center justify-between px-5 py-5 border-b border-slate-800/80">
        <button
          type="button"
          onClick={() => {
            onNavigate('open-source');
            onCloseMobile();
          }}
          className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 rounded-lg cursor-pointer"
        >
          <div className="w-9 h-9 rounded-lg bg-teal-600/20 border border-teal-500/40 flex items-center justify-center text-teal-300 shrink-0">
            <Bone className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="font-display font-bold text-sm tracking-wide text-white whitespace-nowrap">
              OSTEOSCAN AI
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              Intelligent Bone Health Analysis
            </div>
          </div>
        </button>

        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary Workspace Navigation">
        {groups.map((group) => (
          <div key={group}>
            <div className="px-3 mb-2 text-[11px] font-medium tracking-wide text-slate-400">
              {group}
            </div>
            <div className="space-y-1">
              {NAV_ITEMS.filter((item) => item.group === group).map((item) => {
                const Icon = item.icon;
                const active = currentPage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.id);
                      onCloseMobile();
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400 cursor-pointer ${
                      active
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Account & Honest Model Connectivity Box */}
      <div className="p-4 border-t border-slate-800/80 space-y-3 bg-[#081224]">
        <div className="flex items-start gap-2.5 text-xs">
          {isConnected ? (
            <Wifi className="w-4 h-4 text-teal-400 shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <WifiOff className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div className="min-w-0">
            <div className={`font-semibold ${isConnected ? 'text-teal-300' : 'text-amber-300'}`}>
              {isConnected ? 'LIVE MODEL MODE' : 'AI model not connected'}
            </div>
            <div className="text-[11px] text-slate-400 truncate">
              {isConnected
                ? modelHealth?.endpointDisplay || 'osteoscan_model.keras'
                : modelHealth?.reason || 'Model unavailable'}
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-[11px]">
          <span className="text-slate-400">Workspace Data</span>
          <span className={demoModeEnabled ? 'text-amber-300 font-medium' : 'text-teal-300 font-medium'}>
            {demoModeEnabled ? 'Live + Demo' : 'Fresh (User Only)'}
          </span>
        </div>

        <div className="pt-2 border-t border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">{currentUser.fullName}</div>
            <div className="text-[11px] text-slate-400 truncate">{currentUser.email}</div>
          </div>
          <button
            type="button"
            onClick={onLogout}
            className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 shrink-0 cursor-pointer"
            title="Sign Out"
            aria-label="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-66 shrink-0 h-screen sticky top-0">{navContent}</aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{navContent}</div>
        </div>
      )}
    </>
  );
}
