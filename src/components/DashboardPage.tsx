import { useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  ScanLine,
  UserPlus,
  WifiOff,
} from 'lucide-react';
import { ClassificationLabel, OriginLabel } from './ClassificationLabel';
import type { AppPage, ModelHealthStatus, ScanRecord } from '../types/osteoscan';

interface DashboardPageProps {
  liveScans: ScanRecord[];
  demoScans: ScanRecord[];
  demoModeEnabled: boolean;
  modelHealth: ModelHealthStatus | null;
  patientCount: number;
  onSelectScan: (scan: ScanRecord, targetPage: AppPage) => void;
  onNavigate: (page: AppPage) => void;
}

type RecordFilter = 'all' | 'live' | 'demo';

export function DashboardPage({
  liveScans,
  demoScans,
  demoModeEnabled,
  modelHealth,
  patientCount,
  onSelectScan,
  onNavigate,
}: DashboardPageProps) {
  const [filter, setFilter] = useState<RecordFilter>('live');

  const combinedScans = useMemo(() => {
    if (filter === 'live') return liveScans;
    if (filter === 'demo') return demoModeEnabled ? demoScans : [];
    return demoModeEnabled ? [...liveScans, ...demoScans] : liveScans;
  }, [filter, liveScans, demoScans, demoModeEnabled]);

  const counts = useMemo(() => {
    const total = combinedScans.length;
    const normal = combinedScans.filter((s) => s.predictedClass === 'Normal').length;
    const osteopenia = combinedScans.filter((s) => s.predictedClass === 'Osteopenia').length;
    const osteoporosis = combinedScans.filter((s) => s.predictedClass === 'Osteoporosis').length;
    return { total, normal, osteopenia, osteoporosis };
  }, [combinedScans]);

  const pct = (val: number) => (counts.total > 0 ? ((val / counts.total) * 100).toFixed(1) : '0.0');

  return (
    <div className="space-y-6">
      {!modelHealth?.connected && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <WifiOff className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm text-amber-950">
              <div className="font-semibold">AI model not connected</div>
              <div className="text-xs text-amber-800 mt-0.5">
                {modelHealth?.reason ||
                  'Your external Python FastAPI MobileNetV2 service is not linked yet. Start inference_service/app.py with your trained Colab model and enter its HTTPS URL in Settings.'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="px-3.5 py-2 rounded-lg bg-white border border-amber-300 text-xs font-semibold text-amber-900 hover:bg-amber-100/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Connect FastAPI Model
          </button>
        </div>
      )}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0C1B33]">Medical Screening Dashboard</h1>
          <div className="mt-1 text-xs text-slate-500 flex flex-wrap items-center gap-2">
            <span>{patientCount} registered patients</span>
            <span aria-hidden="true">·</span>
            <span>{liveScans.length} live clinical scans</span>
            {demoModeEnabled && (
              <>
                <span aria-hidden="true">·</span>
                <span>{demoScans.length} optional demo previews</span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {demoModeEnabled && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
              <button
                type="button"
                onClick={() => setFilter('live')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'live' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Your Scans ({liveScans.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('demo')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'demo' ? 'bg-white text-amber-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Demo ({demoScans.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter('all')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  filter === 'all' ? 'bg-white text-[#0C1B33] shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Combined
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onNavigate('patient-registration')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-[#0C1B33] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <UserPlus className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <span>Register Patient</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('new-analysis')}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ScanLine className="w-4 h-4" aria-hidden="true" />
            <span>New X-Ray Analysis</span>
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total Scans</div>
          <div className="mt-2 font-mono text-3xl font-bold text-[#0C1B33] tabular-nums">
            {counts.total}
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {patientCount} registered patients
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Normal Cases</div>
          <div className="mt-2 font-mono text-3xl font-bold text-emerald-700 tabular-nums">
            {counts.normal}
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {pct(counts.normal)}% of scans
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Osteopenia Cases</div>
          <div className="mt-2 font-mono text-3xl font-bold text-amber-700 tabular-nums">
            {counts.osteopenia}
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {pct(counts.osteopenia)}% of scans
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Osteoporosis Cases</div>
          <div className="mt-2 font-mono text-3xl font-bold text-rose-700 tabular-nums">
            {counts.osteoporosis}
          </div>
          <div className="mt-2 text-xs text-slate-500 tabular-nums">
            {pct(counts.osteoporosis)}% of scans
          </div>
        </div>
      </div>

      {/* Distribution Analytics & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 shadow-xs">
          <div className="flex items-center justify-between gap-4">
            <h2 className="font-display text-base font-semibold text-[#0C1B33]">
              Class Distribution Statistics
            </h2>
            <span className="text-xs text-slate-500">3-Class Screening Breakdown</span>
          </div>

          <div className="mt-6 space-y-4">
            {[
              { label: 'Normal', count: counts.normal, barColor: 'bg-emerald-600' },
              { label: 'Osteopenia', count: counts.osteopenia, barColor: 'bg-amber-500' },
              { label: 'Osteoporosis', count: counts.osteoporosis, barColor: 'bg-rose-600' },
            ].map((row) => {
              const widthPct = counts.total > 0 ? Math.round((row.count / counts.total) * 100) : 0;
              return (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700">{row.label}</span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      {row.count} ({pct(row.count)}%)
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${row.barColor}`}
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-5 bg-[#F2F7FD] rounded-xl border border-slate-200 p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#0C1B33]">
              Fresh Clinical Workflow
            </h2>
            <p className="mt-1.5 text-sm text-slate-600">
              Start by registering your first patient profile, then upload a spinal X-ray for MobileNetV2 classification and Grad-CAM overlay.
            </p>
          </div>

          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('patient-registration')}
              className="flex items-center justify-between px-4 py-3 rounded-lg bg-white border border-slate-200 hover:border-teal-500 text-left text-xs font-semibold text-[#0C1B33] transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-teal-600" aria-hidden="true" />
                <span>Register Patient</span>
              </span>
              <ArrowUpRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('new-analysis')}
              className="flex items-center justify-between px-4 py-3 rounded-lg bg-[#0C1B33] hover:bg-[#15294A] text-left text-xs font-semibold text-white transition-colors cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-teal-300" aria-hidden="true" />
                <span>Upload X-Ray</span>
              </span>
              <ArrowUpRight className="w-4 h-4 text-slate-300" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Recent Scans Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <h2 className="font-display text-base font-semibold text-[#0C1B33]">Recent Scans</h2>
          {combinedScans.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('scan-history')}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 cursor-pointer"
            >
              View All Scans
            </button>
          )}
        </div>

        {combinedScans.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <ScanLine className="w-8 h-8 text-teal-600 mx-auto" aria-hidden="true" />
            <div className="text-sm font-semibold text-[#0C1B33]">Your workspace is clean and ready</div>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              No pre-loaded patient scans are included. Register a patient and upload a spinal X-ray to populate your live screening dashboard.
            </p>
            <div className="pt-2 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('patient-registration')}
                className="px-4 py-2 rounded-lg bg-[#0C1B33] text-white text-xs font-semibold cursor-pointer"
              >
                Register First Patient
              </button>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
              >
                Connect AI Model
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Scan ID</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Origin</th>
                  <th className="py-3 px-4">Prediction</th>
                  <th className="py-3 px-4 text-right">Top Probability</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {combinedScans.slice(0, 8).map((scan) => {
                  const topProb = Math.max(
                    scan.probabilities.Normal,
                    scan.probabilities.Osteopenia,
                    scan.probabilities.Osteoporosis
                  );
                  return (
                    <tr key={scan.scanId} className="hover:bg-slate-50/80 transition-colors">
                      <td className="py-3 px-6 font-mono text-xs font-medium text-slate-700 whitespace-nowrap">
                        {scan.scanId}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-900">{scan.patientName}</div>
                        <div className="text-xs font-mono text-slate-500">{scan.patientId}</div>
                      </td>
                      <td className="py-3 px-4">
                        <OriginLabel origin={scan.recordType} />
                      </td>
                      <td className="py-3 px-4">
                        <ClassificationLabel boneClass={scan.predictedClass} size="sm" />
                      </td>
                      <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-slate-800 tabular-nums">
                        {(topProb * 100).toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap tabular-nums">
                        {new Date(scan.scanDate).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-6 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => onSelectScan(scan, 'ai-results')}
                          className="text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
                        >
                          Results
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectScan(scan, 'gradcam')}
                          className="text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                        >
                          Grad-CAM
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
