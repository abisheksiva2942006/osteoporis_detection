import { useMemo, useState } from 'react';
import { History, Search, Trash2 } from 'lucide-react';
import { ClassificationLabel, OriginLabel } from './ClassificationLabel';
import type { AppPage, BoneClass, ScanRecord } from '../types/osteoscan';

interface ScanHistoryPageProps {
  liveScans: ScanRecord[];
  demoScans: ScanRecord[];
  demoModeEnabled: boolean;
  onSelectScan: (scan: ScanRecord, page: AppPage) => void;
  onDeleteScan: (scanId: string) => void;
}

export function ScanHistoryPage({
  liveScans,
  demoScans,
  demoModeEnabled,
  onSelectScan,
  onDeleteScan,
}: ScanHistoryPageProps) {
  const [query, setQuery] = useState('');
  const [classFilter, setClassFilter] = useState<'All' | BoneClass>('All');
  const [originFilter, setOriginFilter] = useState<'all' | 'live' | 'demo'>('all');

  const combined = useMemo(() => {
    const base = demoModeEnabled ? [...liveScans, ...demoScans] : liveScans;
    return base.filter((scan) => {
      if (originFilter === 'live' && scan.recordType !== 'LIVE_MODEL') return false;
      if (originFilter === 'demo' && scan.recordType !== 'DEMO_SAMPLE') return false;
      if (classFilter !== 'All' && scan.predictedClass !== classFilter) return false;
      const q = query.trim().toLowerCase();
      if (!q) return true;
      return (
        scan.scanId.toLowerCase().includes(q) ||
        scan.patientId.toLowerCase().includes(q) ||
        scan.patientName.toLowerCase().includes(q)
      );
    });
  }, [liveScans, demoScans, demoModeEnabled, originFilter, classFilter, query]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-[#0C1B33]">Scan History</h1>
        <p className="mt-1 text-sm text-slate-600">
          Complete archive of spinal radiograph classifications with strict separation between live FastAPI outputs and demo previews.
        </p>
      </div>

      {/* Filters Toolbar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by Scan ID, Patient ID, or Name..."
            className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            aria-label="Filter by bone condition class"
            value={classFilter}
            onChange={(e) => setClassFilter(e.target.value as 'All' | BoneClass)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800"
          >
            <option value="All">All Classes</option>
            <option value="Normal">Normal</option>
            <option value="Osteopenia">Osteopenia</option>
            <option value="Osteoporosis">Osteoporosis</option>
          </select>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => setOriginFilter('all')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                originFilter === 'all' ? 'bg-white text-[#0C1B33] shadow-sm' : 'text-slate-600'
              }`}
            >
              All
            </button>
            <button
              type="button"
              onClick={() => setOriginFilter('live')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                originFilter === 'live' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600'
              }`}
            >
              Live Only
            </button>
            <button
              type="button"
              onClick={() => setOriginFilter('demo')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                originFilter === 'demo' ? 'bg-white text-amber-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Demo Only
            </button>
          </div>
        </div>
      </div>

      {/* Scans Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
        {combined.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <History className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
            <div className="text-sm font-semibold text-slate-800">No matching scans found</div>
            <p className="text-xs text-slate-500">
              Adjust your search filters or run a new X-ray classification.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Scan ID</th>
                  <th className="py-3 px-4">Patient</th>
                  <th className="py-3 px-4">Origin</th>
                  <th className="py-3 px-4">Class</th>
                  <th className="py-3 px-4 text-right">Normal</th>
                  <th className="py-3 px-4 text-right">Osteopenia</th>
                  <th className="py-3 px-4 text-right">Osteoporosis</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-6 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {combined.map((scan) => (
                  <tr key={scan.scanId} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-6 font-mono text-xs text-slate-700 whitespace-nowrap">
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
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {(scan.probabilities.Normal * 100).toFixed(1)}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {(scan.probabilities.Osteopenia * 100).toFixed(1)}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums">
                      {(scan.probabilities.Osteoporosis * 100).toFixed(1)}%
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
                      <button
                        type="button"
                        onClick={() => onSelectScan(scan, 'pdf-reports')}
                        className="text-xs font-semibold text-[#0C1B33] hover:underline cursor-pointer"
                      >
                        PDF
                      </button>
                      {scan.recordType === 'LIVE_MODEL' && (
                        <button
                          type="button"
                          onClick={() => onDeleteScan(scan.scanId)}
                          className="inline-flex items-center text-slate-400 hover:text-rose-700 cursor-pointer"
                          aria-label={`Delete ${scan.scanId}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
